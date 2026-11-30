import { GoogleGenAI, Type, type Schema } from '@google/genai';

const GEMINI_MODEL = 'gemini-4-hydrogen';

export const DOCUMENTATION_FORMATS = [
  'Detailed Documentation',
  'Short Notes',
  'Chapter-wise Notes',
  'Study Materials',
  'Important Questions and Answers',
  'Technical Documentation',
] as const;

export type DocumentationFormat = (typeof DOCUMENTATION_FORMATS)[number];

export const LANGUAGE_STYLES = ['Simple English', 'Standard English'] as const;
export type LanguageStyle = (typeof LANGUAGE_STYLES)[number];

export const EXPLANATION_DEPTHS = ['Detailed explanation', 'Short explanation'] as const;
export type ExplanationDepth = (typeof EXPLANATION_DEPTHS)[number];

export const QUIZ_DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
export type QuizDifficulty = (typeof QUIZ_DIFFICULTIES)[number];

export const QUESTION_TYPE_OPTIONS = [
  'Multiple Choice Questions (MCQ)',
  'True or False',
  'Fill in the Blanks',
  'Mixed (MCQ, True/False & Fill in the Blanks)',
] as const;
export type QuestionTypeOption = (typeof QUESTION_TYPE_OPTIONS)[number];

export interface GeneratedQuestion {
  question_text: string;
  question_type: 'MCQ' | 'True or False' | 'Fill in the Blanks';
  options: string[];
  correct_answer: string;
  explanation: string;
  difficulty: QuizDifficulty;
}

export class AIServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'AIServiceError';
    this.statusCode = statusCode;
  }
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AIServiceError(
      'Gemini API key is not configured on the server. Please add a valid GEMINI_API_KEY in Settings > Secrets.',
      503
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): AIServiceError {
  if (err instanceof AIServiceError) return err;
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return new AIServiceError(
      'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.',
      503
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new AIServiceError(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      429
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new AIServiceError(
      'Configured Gemini model was unavailable. Please try again shortly.',
      502
    );
  }
  return new AIServiceError(`AI generation failed: ${raw}`, 502);
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const mapped = mapGeminiError(err);
      // Do not retry auth/key errors
      if (mapped.statusCode === 503) {
        throw mapped;
      }
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
  }
  throw mapGeminiError(lastError);
}

/**
 * A. Documentation Generation Prompt
 */
export async function generateStructuredDocumentation(params: {
  sourceText: string;
  format: DocumentationFormat;
  languageStyle: LanguageStyle;
  explanationDepth: ExplanationDepth;
  titleHint?: string;
}): Promise<string> {
  const ai = getClient();

  const systemInstruction = `You are an expert academic and technical documentation architect.
Your task is to transform user-supplied source material into clean, well-structured Markdown documentation.

STRICT GROUNDING RULES:
1. Base every definition, fact, example, advantage, disadvantage, and application strictly on the supplied source material.
2. Do NOT invent external facts, statistics, or claims not supported by the source text. If a section such as "Advantages and Disadvantages" or "Applications" is not supported by the source material, omit that subsection gracefully rather than fabricating information.
3. Preserve the original technical/academic meaning accurately.
4. Avoid unnecessary repetition or filler.
5. Format cleanly in Markdown using # for the main title, ## for major sections, ### for subheadings, bulleted/numbered lists, bold key terms, and clean code blocks when relevant.

REQUESTED FORMAT: ${params.format}
LANGUAGE STYLE: ${params.languageStyle} (${params.languageStyle === 'Simple English' ? 'clear, accessible vocabulary and short sentences suitable for quick comprehension' : 'formal, precise academic and professional English'})
EXPLANATION DEPTH: ${params.explanationDepth} (${params.explanationDepth === 'Short explanation' ? 'concise, high-signal points without lengthy prose' : 'thorough explanations with clear context, examples from the text, and nuanced breakdown'})

FORMAT-SPECIFIC STRUCTURE:
- Detailed Documentation: Title (#), Introduction, Core Definitions, Main Headings & Subheadings with full explanations, Key Important Points, Examples (if present), Advantages & Disadvantages (if supported), Applications (if supported), Conclusion.
- Short Notes: Title (#), Quick Summary, Key Definitions, Bullet-point Revision Highlights, Crucial Takeaways.
- Chapter-wise Notes: Title (#), Overview, organized sequential Chapters/Modules (## Chapter 1: ..., ## Chapter 2: ...) with subtopics, key points, and end-of-chapter recaps.
- Study Materials: Title (#), Learning Objectives, Concept Breakdowns, Memory Aids / Key Terms Glossary, Worked Examples (if present), Review Summary.
- Important Questions and Answers: Title (#), Topic Overview, Categorized Important Questions (Short Answer & Long Answer) with comprehensive, source-grounded model answers.
- Technical Documentation: Title (#), Overview & Purpose, Architecture / Core Components, Specifications & Terminology, Usage / Implementation Details (with code/steps if in source), Considerations & Limitations, Summary.`;

  const clippedSource = params.sourceText.slice(0, 60000);
  const userPrompt = `${params.titleHint ? `Suggested Title: ${params.titleHint}\n\n` : ''}SOURCE MATERIAL:\n"""\n${clippedSource}\n"""\n\nGenerate the ${params.format} in Markdown now.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new AIServiceError('The AI returned an empty documentation response. Please try again.', 502);
    }
    return text;
  });
}

const quizResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      description: 'Array of generated assessment questions strictly grounded in the source content.',
      items: {
        type: Type.OBJECT,
        properties: {
          question_text: {
            type: Type.STRING,
            description: 'Clear, unambiguous question text. For Fill in the Blanks, include "_____" where the missing term belongs.',
          },
          question_type: {
            type: Type.STRING,
            description: 'Must be exactly one of: "MCQ", "True or False", or "Fill in the Blanks".',
          },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'For MCQ: exactly 4 distinct plausible options. For True or False: ["True", "False"]. For Fill in the Blanks: empty array [].',
          },
          correct_answer: {
            type: Type.STRING,
            description: 'For MCQ: exact string matching one of the 4 options. For True or False: "True" or "False". For Fill in the Blanks: the exact concise missing word or short phrase.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Clear explanation referencing why the correct answer is right based on the source text.',
          },
          difficulty: {
            type: Type.STRING,
            description: 'Difficulty level: "Easy", "Medium", or "Hard".',
          },
        },
        required: ['question_text', 'question_type', 'options', 'correct_answer', 'explanation', 'difficulty'],
      },
    },
  },
  required: ['questions'],
};

function validateAndNormalizeQuestions(
  rawList: unknown[],
  requestedDifficulty: QuizDifficulty,
  requestedCount: number,
  allowedTypes: Set<'MCQ' | 'True or False' | 'Fill in the Blanks'>
): GeneratedQuestion[] {
  const seenPrompts = new Set<string>();
  const validated: GeneratedQuestion[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    const questionText = typeof obj.question_text === 'string' ? obj.question_text.trim() : '';
    const rawType = typeof obj.question_type === 'string' ? obj.question_type.trim() : '';
    const explanation = typeof obj.explanation === 'string' ? obj.explanation.trim() : '';
    let correctAnswer = typeof obj.correct_answer === 'string' ? obj.correct_answer.trim() : '';

    if (!questionText || !explanation || !correctAnswer) continue;

    // Normalize question_type
    let questionType: 'MCQ' | 'True or False' | 'Fill in the Blanks';
    if (rawType === 'MCQ' || rawType.toLowerCase().includes('multiple')) {
      questionType = 'MCQ';
    } else if (rawType === 'True or False' || rawType.toLowerCase().includes('true')) {
      questionType = 'True or False';
    } else if (rawType === 'Fill in the Blanks' || rawType.toLowerCase().includes('fill')) {
      questionType = 'Fill in the Blanks';
    } else {
      continue;
    }

    if (!allowedTypes.has(questionType)) {
      // If user asked for a specific single type, enforce it if possible
      if (allowedTypes.size === 1) {
        continue;
      }
    }

    const dedupeKey = questionText.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenPrompts.has(dedupeKey)) continue;

    let options: string[] = Array.isArray(obj.options)
      ? obj.options.filter((o): o is string => typeof o === 'string').map((o) => o.trim()).filter(Boolean)
      : [];

    if (questionType === 'MCQ') {
      // Deduplicate options while preserving order
      const uniqueOpts: string[] = [];
      const optKeys = new Set<string>();
      for (const opt of options) {
        const k = opt.toLowerCase();
        if (!optKeys.has(k)) {
          optKeys.add(k);
          uniqueOpts.push(opt);
        }
      }
      if (uniqueOpts.length < 4) continue;
      options = uniqueOpts.slice(0, 4);

      // Ensure correct_answer matches one of the 4 options cleanly
      const matchIdx = options.findIndex((o) => o.toLowerCase() === correctAnswer.toLowerCase());
      if (matchIdx === -1) {
        // Check if correct_answer was a letter like "A" or "B"
        const letterMatch = /^([A-D])$/i.exec(correctAnswer);
        if (letterMatch) {
          const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
          if (options[idx]) {
            correctAnswer = options[idx];
          } else {
            continue;
          }
        } else {
          continue;
        }
      } else {
        correctAnswer = options[matchIdx];
      }
    } else if (questionType === 'True or False') {
      options = ['True', 'False'];
      const lowerAns = correctAnswer.toLowerCase();
      if (lowerAns === 'true' || lowerAns === 't') {
        correctAnswer = 'True';
      } else if (lowerAns === 'false' || lowerAns === 'f') {
        correctAnswer = 'False';
      } else {
        continue;
      }
    } else {
      // Fill in the Blanks
      options = [];
      if (!questionText.includes('_____') && !questionText.includes('___')) {
        // Keep clean question prompt; UI handles fill-in-blank cleanly
      }
    }

    const rawDiff = typeof obj.difficulty === 'string' ? obj.difficulty.trim() : requestedDifficulty;
    const difficulty: QuizDifficulty =
      rawDiff === 'Easy' || rawDiff === 'Medium' || rawDiff === 'Hard' ? rawDiff : requestedDifficulty;

    seenPrompts.add(dedupeKey);
    validated.push({
      question_text: questionText,
      question_type: questionType,
      options,
      correct_answer: correctAnswer,
      explanation,
      difficulty,
    });

    if (validated.length >= requestedCount) break;
  }

  return validated;
}

/**
 * B. Quiz Generation Prompt
 */
export async function generateStructuredQuiz(params: {
  sourceText: string;
  questionTypeOption: QuestionTypeOption;
  difficulty: QuizDifficulty;
  numQuestions: number;
}): Promise<GeneratedQuestion[]> {
  const ai = getClient();

  const allowedTypes = new Set<'MCQ' | 'True or False' | 'Fill in the Blanks'>();
  let typeInstruction = '';
  if (params.questionTypeOption === 'Multiple Choice Questions (MCQ)') {
    allowedTypes.add('MCQ');
    typeInstruction = 'Generate ONLY "MCQ" questions. Each MCQ MUST have exactly 4 distinct, meaningful options and exactly 1 unambiguously correct answer matching one option verbatim.';
  } else if (params.questionTypeOption === 'True or False') {
    allowedTypes.add('True or False');
    typeInstruction = 'Generate ONLY "True or False" questions. Set options to ["True", "False"] and correct_answer to "True" or "False".';
  } else if (params.questionTypeOption === 'Fill in the Blanks') {
    allowedTypes.add('Fill in the Blanks');
    typeInstruction = 'Generate ONLY "Fill in the Blanks" questions. Include "_____" inside question_text for the missing key term, set options to [], and set correct_answer to the exact concise missing term or short phrase (1-3 words).';
  } else {
    allowedTypes.add('MCQ');
    allowedTypes.add('True or False');
    allowedTypes.add('Fill in the Blanks');
    typeInstruction = 'Generate a balanced mix of "MCQ", "True or False", and "Fill in the Blanks" questions.';
  }

  const difficultyGuide: Record<QuizDifficulty, string> = {
    Easy: 'Direct recall of key definitions, terms, and explicitly stated facts from the source text.',
    Medium: 'Conceptual understanding, relationships between ideas, and application of principles from the source text.',
    Hard: 'Deep analysis, multi-concept synthesis, edge cases, and subtle distinctions grounded strictly in the source text.',
  };

  const systemInstruction = `You are an expert educational assessment designer.
Generate exactly ${params.numQuestions} unique, high-quality quiz questions strictly grounded in the provided source text.

STRICT RULES:
1. Every question, option, correct answer, and explanation MUST come strictly from the supplied source material. Never invent external facts.
2. Avoid duplicate or near-duplicate questions.
3. ${typeInstruction}
4. Difficulty level: ${params.difficulty} — ${difficultyGuide[params.difficulty]}.
5. Never use "All of the above" or "None of the above" unless strictly necessary; prefer 4 meaningful, plausible distractors for MCQs.
6. Return valid JSON matching the exact schema.`;

  const clippedSource = params.sourceText.slice(0, 60000);
  const userPrompt = `SOURCE CONTENT:\n"""\n${clippedSource}\n"""\n\nGenerate ${params.numQuestions} ${params.difficulty} questions (${params.questionTypeOption}).`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: quizResponseSchema,
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      throw new AIServiceError('The AI returned an empty response while generating the quiz.', 502);
    }

    let parsed: { questions?: unknown[] };
    try {
      parsed = JSON.parse(rawJson) as { questions?: unknown[] };
    } catch {
      throw new AIServiceError('The AI returned malformed JSON for the quiz. Please try again.', 502);
    }

    if (!parsed || !Array.isArray(parsed.questions)) {
      throw new AIServiceError('The AI response was missing the questions array.', 502);
    }

    const validated = validateAndNormalizeQuestions(
      parsed.questions,
      params.difficulty,
      params.numQuestions,
      allowedTypes
    );

    if (validated.length === 0) {
      throw new AIServiceError(
        'Could not generate valid questions from this content. Ensure the source text has sufficient informative material and try again.',
        422
      );
    }

    return validated;
  }, 2);
}

/**
 * C. Question Explanation Prompt
 */
export async function generateDetailedQuestionExplanation(params: {
  questionText: string;
  options: string[];
  correctAnswer: string;
  userAnswer: string | null;
  sourceContext?: string;
}): Promise<string> {
  const ai = getClient();

  const systemInstruction = `You are a patient, clear academic tutor.
Explain why the correct answer is right—and if the student selected a different answer, briefly clarify the misconception—using only the provided source context and the question details. Keep the explanation concise (3-5 sentences), clear, and encouraging.`;

  const contextBlock = params.sourceContext
    ? `\nSource Context Excerpt:\n"""\n${params.sourceContext.slice(0, 12000)}\n"""\n`
    : '';

  const userPrompt = `Question: ${params.questionText}
${params.options.length > 0 ? `Options: ${params.options.join(' | ')}` : ''}
Correct Answer: ${params.correctAnswer}
Student's Answer: ${params.userAnswer || 'Unanswered'}${contextBlock}
Provide a helpful, source-grounded explanation.`;

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new AIServiceError('Unable to generate an expanded explanation at this time.', 502);
    }
    return text;
  });
}

/**
 * D. Audio Transcription using gemini-3.5-transcribe
 */
export async function transcribeAudioBuffer(params: {
  audioBuffer: Buffer;
  mimeType: string;
  contextHint?: string;
}): Promise<string> {
  const ai = getClient();

  const cleanMime = params.mimeType.split(';')[0].trim() || 'audio/webm';
  const audioPart = {
    inlineData: {
      mimeType: cleanMime,
      data: params.audioBuffer.toString('base64'),
    },
  };

  const instruction = params.contextHint
    ? `Transcribe this audio recording accurately into clean, well-punctuated text. Topic context: ${params.contextHint}`
    : 'Transcribe this audio recording accurately into clean, well-punctuated text.';

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [audioPart, { text: instruction }],
      },
    });

    const transcript = (response.text ?? '').trim();
    if (!transcript) {
      throw new AIServiceError(
        'No speech could be transcribed from the audio recording. Please try speaking clearly and recording again.',
        422
      );
    }
    return transcript;
  }, 2);
}

/**
 * E. Text-to-Video Generation using gemini-omni-1.2-flash via Interactions API
 */
export const VIDEO_ASPECT_RATIOS = ['16:9', '9:16'] as const;
export type VideoAspectRatio = (typeof VIDEO_ASPECT_RATIOS)[number];

export const VIDEO_DURATIONS = ['5s', '8s', '10s', '12s', '15s'] as const;
export type VideoDuration = (typeof VIDEO_DURATIONS)[number];

export const VIDEO_RESOLUTIONS = ['360p', '720p', '1080p'] as const;
export type VideoResolution = (typeof VIDEO_RESOLUTIONS)[number];

export async function generateVideoFromText(params: {
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
}): Promise<{ videoBase64: string; mimeType: string }> {
  const ai = getClient();

  try {
    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: params.prompt,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: params.aspectRatio,
          duration: params.duration,
          resolution: params.resolution,
        },
      },
      { timeout: 300000 }
    );

    const videoPart = interaction.output_video;
    if (videoPart?.data) {
      return {
        videoBase64: videoPart.data,
        mimeType: videoPart.mime_type || 'video/mp4',
      };
    }

    // Fallback: inspect model_output steps if output_video helper was empty
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        const videoContent = step.content.find((c) => c.type === 'video');
        if (videoContent && 'data' in videoContent && typeof videoContent.data === 'string') {
          const mimeType =
            'mime_type' in videoContent && typeof videoContent.mime_type === 'string'
              ? videoContent.mime_type
              : 'video/mp4';
          return {
            videoBase64: videoContent.data,
            mimeType,
          };
        }
      }
    }

    throw new AIServiceError(
      'Video generation completed without returning video data. Please try refining your prompt.',
      502
    );
  } catch (err) {
    throw mapGeminiError(err);
  }
}

