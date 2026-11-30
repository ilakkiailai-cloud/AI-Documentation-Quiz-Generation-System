import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  audioTranscriptions,
  documents,
  generatedVideos,
  questions,
  quizAttempts,
  quizzes,
  userAnswers,
} from './schema.ts';

function wrapDbError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error('Database operation failed. Please try again later.', { cause: error });
}

// ==================== DOCUMENTS ====================

export async function createDocumentRecord(params: {
  userId: number;
  originalFilename: string;
  extractedText: string;
  generatedContent: string;
  documentType: string;
  languageStyle: string;
  explanationDepth: string;
}) {
  try {
    const rows = await db
      .insert(documents)
      .values({
        userId: params.userId,
        originalFilename: params.originalFilename,
        extractedText: params.extractedText,
        generatedContent: params.generatedContent,
        documentType: params.documentType,
        languageStyle: params.languageStyle,
        explanationDepth: params.explanationDepth,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw wrapDbError('createDocumentRecord', error);
  }
}

export async function listUserDocuments(params: {
  userId: number;
  search?: string;
  typeFilter?: string;
}) {
  try {
    const conditions = [eq(documents.userId, params.userId)];

    if (params.typeFilter && params.typeFilter !== 'All') {
      conditions.push(eq(documents.documentType, params.typeFilter));
    }

    if (params.search) {
      const pattern = `%${params.search}%`;
      const searchCond = or(
        ilike(documents.originalFilename, pattern),
        ilike(documents.generatedContent, pattern)
      );
      if (searchCond) conditions.push(searchCond);
    }

    const rows = await db
      .select({
        id: documents.id,
        userId: documents.userId,
        originalFilename: documents.originalFilename,
        documentType: documents.documentType,
        languageStyle: documents.languageStyle,
        explanationDepth: documents.explanationDepth,
        generatedContent: documents.generatedContent,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(and(...conditions))
      .orderBy(desc(documents.updatedAt), desc(documents.id));

    return rows.map((row) => ({
      id: row.id,
      user_id: row.userId,
      original_filename: row.originalFilename,
      document_type: row.documentType,
      language_style: row.languageStyle,
      explanation_depth: row.explanationDepth,
      preview: row.generatedContent.slice(0, 240),
      content_length: row.generatedContent.length,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    }));
  } catch (error) {
    throw wrapDbError('listUserDocuments', error);
  }
}

export async function getUserDocumentById(docId: number, userId: number) {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      user_id: row.userId,
      original_filename: row.originalFilename,
      extracted_text: row.extractedText,
      generated_content: row.generatedContent,
      document_type: row.documentType,
      language_style: row.languageStyle,
      explanation_depth: row.explanationDepth,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  } catch (error) {
    throw wrapDbError('getUserDocumentById', error);
  }
}

export async function updateUserDocument(
  docId: number,
  userId: number,
  updates: { originalFilename?: string; generatedContent?: string }
) {
  try {
    const setData: {
      originalFilename?: string;
      generatedContent?: string;
      updatedAt: Date;
    } = { updatedAt: new Date() };

    if (updates.originalFilename !== undefined) {
      setData.originalFilename = updates.originalFilename;
    }
    if (updates.generatedContent !== undefined) {
      setData.generatedContent = updates.generatedContent;
    }

    const rows = await db
      .update(documents)
      .set(setData)
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .returning();

    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      user_id: row.userId,
      original_filename: row.originalFilename,
      extracted_text: row.extractedText,
      generated_content: row.generatedContent,
      document_type: row.documentType,
      language_style: row.languageStyle,
      explanation_depth: row.explanationDepth,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  } catch (error) {
    throw wrapDbError('updateUserDocument', error);
  }
}

export async function deleteUserDocument(docId: number, userId: number): Promise<boolean> {
  try {
    const rows = await db
      .delete(documents)
      .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
      .returning({ id: documents.id });
    return rows.length > 0;
  } catch (error) {
    throw wrapDbError('deleteUserDocument', error);
  }
}

// ==================== QUIZZES ====================

export async function createQuizWithQuestions(params: {
  userId: number;
  documentId: number | null;
  title: string;
  difficulty: string;
  questionTypes: string;
  items: Array<{
    question_text: string;
    question_type: string;
    options: string[];
    correct_answer: string;
    explanation: string;
    difficulty: string;
  }>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [quiz] = await tx
        .insert(quizzes)
        .values({
          userId: params.userId,
          documentId: params.documentId,
          title: params.title,
          difficulty: params.difficulty,
          questionTypes: params.questionTypes,
          totalQuestions: params.items.length,
        })
        .returning();

      const insertedQuestions = await tx
        .insert(questions)
        .values(
          params.items.map((item) => ({
            quizId: quiz.id,
            questionText: item.question_text,
            questionType: item.question_type,
            options: item.options,
            correctAnswer: item.correct_answer,
            explanation: item.explanation,
            difficulty: item.difficulty,
          }))
        )
        .returning({
          id: questions.id,
          quizId: questions.quizId,
          questionText: questions.questionText,
          questionType: questions.questionType,
          options: questions.options,
          difficulty: questions.difficulty,
        });

      return {
        quiz: {
          id: quiz.id,
          user_id: quiz.userId,
          document_id: quiz.documentId,
          title: quiz.title,
          difficulty: quiz.difficulty,
          question_types: quiz.questionTypes,
          total_questions: quiz.totalQuestions,
          created_at: quiz.createdAt.toISOString(),
        },
        questions: insertedQuestions.map((q) => ({
          id: q.id,
          quiz_id: q.quizId,
          question_text: q.questionText,
          question_type: q.questionType,
          options: q.options,
          difficulty: q.difficulty,
        })),
      };
    });
  } catch (error) {
    throw wrapDbError('createQuizWithQuestions', error);
  }
}

export async function listUserQuizzes(params: {
  userId: number;
  search?: string;
  difficulty?: string;
}) {
  try {
    const conditions = [eq(quizzes.userId, params.userId)];

    if (params.difficulty && params.difficulty !== 'All') {
      conditions.push(eq(quizzes.difficulty, params.difficulty));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      const searchCond = or(
        ilike(quizzes.title, pattern),
        ilike(documents.originalFilename, pattern)
      );
      if (searchCond) conditions.push(searchCond);
    }

    const quizRows = await db
      .select({
        id: quizzes.id,
        userId: quizzes.userId,
        documentId: quizzes.documentId,
        documentName: documents.originalFilename,
        title: quizzes.title,
        difficulty: quizzes.difficulty,
        questionTypes: quizzes.questionTypes,
        totalQuestions: quizzes.totalQuestions,
        createdAt: quizzes.createdAt,
      })
      .from(quizzes)
      .leftJoin(documents, eq(quizzes.documentId, documents.id))
      .where(and(...conditions))
      .orderBy(desc(quizzes.createdAt), desc(quizzes.id));

    const attemptStats = await db
      .select({
        quizId: quizAttempts.quizId,
        attemptCount: sql<number>`count(*)::int`,
        bestPercentage: sql<number | null>`max(${quizAttempts.percentage})`,
      })
      .from(quizAttempts)
      .where(eq(quizAttempts.userId, params.userId))
      .groupBy(quizAttempts.quizId);

    const statsMap = new Map(
      attemptStats.map((s) => [s.quizId, { count: s.attemptCount, best: s.bestPercentage }])
    );

    return quizRows.map((q) => {
      const stat = statsMap.get(q.id);
      return {
        id: q.id,
        user_id: q.userId,
        document_id: q.documentId,
        document_name: q.documentName ?? null,
        title: q.title,
        difficulty: q.difficulty,
        question_types: q.questionTypes,
        total_questions: q.totalQuestions,
        attempt_count: stat?.count ?? 0,
        best_percentage: stat?.best ?? null,
        created_at: q.createdAt.toISOString(),
      };
    });
  } catch (error) {
    throw wrapDbError('listUserQuizzes', error);
  }
}

export async function getUserQuizForAttempt(quizId: number, userId: number) {
  try {
    const rows = await db
      .select({
        id: quizzes.id,
        userId: quizzes.userId,
        documentId: quizzes.documentId,
        documentName: documents.originalFilename,
        title: quizzes.title,
        difficulty: quizzes.difficulty,
        questionTypes: quizzes.questionTypes,
        totalQuestions: quizzes.totalQuestions,
        createdAt: quizzes.createdAt,
      })
      .from(quizzes)
      .leftJoin(documents, eq(quizzes.documentId, documents.id))
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userId, userId)))
      .limit(1);

    const quiz = rows[0];
    if (!quiz) return null;

    // Strictly omit correctAnswer and explanation before submission
    const qRows = await db
      .select({
        id: questions.id,
        quizId: questions.quizId,
        questionText: questions.questionText,
        questionType: questions.questionType,
        options: questions.options,
        difficulty: questions.difficulty,
      })
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.id));

    return {
      quiz: {
        id: quiz.id,
        user_id: quiz.userId,
        document_id: quiz.documentId,
        document_name: quiz.documentName ?? null,
        title: quiz.title,
        difficulty: quiz.difficulty,
        question_types: quiz.questionTypes,
        total_questions: quiz.totalQuestions,
        created_at: quiz.createdAt.toISOString(),
      },
      questions: qRows.map((q) => ({
        id: q.id,
        quiz_id: q.quizId,
        question_text: q.questionText,
        question_type: q.questionType,
        options: q.options,
        difficulty: q.difficulty,
      })),
    };
  } catch (error) {
    throw wrapDbError('getUserQuizForAttempt', error);
  }
}

export async function getQuizWithAnswersForSubmission(quizId: number, userId: number) {
  try {
    const rows = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userId, userId)))
      .limit(1);

    const quiz = rows[0];
    if (!quiz) return null;

    const qRows = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.id));

    return { quiz, questions: qRows };
  } catch (error) {
    throw wrapDbError('getQuizWithAnswersForSubmission', error);
  }
}

export async function saveQuizAttempt(params: {
  userId: number;
  quizId: number;
  score: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  timeTakenSeconds: number;
  answers: Array<{
    questionId: number;
    selectedAnswer: string | null;
    isCorrect: boolean;
  }>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [attempt] = await tx
        .insert(quizAttempts)
        .values({
          userId: params.userId,
          quizId: params.quizId,
          score: params.score,
          percentage: params.percentage,
          correctCount: params.correctCount,
          incorrectCount: params.incorrectCount,
          unansweredCount: params.unansweredCount,
          timeTakenSeconds: params.timeTakenSeconds,
        })
        .returning();

      if (params.answers.length > 0) {
        await tx.insert(userAnswers).values(
          params.answers.map((ans) => ({
            attemptId: attempt.id,
            questionId: ans.questionId,
            selectedAnswer: ans.selectedAnswer,
            isCorrect: ans.isCorrect,
          }))
        );
      }

      return {
        id: attempt.id,
        user_id: attempt.userId,
        quiz_id: attempt.quizId,
        score: attempt.score,
        percentage: attempt.percentage,
        correct_count: attempt.correctCount,
        incorrect_count: attempt.incorrectCount,
        unanswered_count: attempt.unansweredCount,
        time_taken_seconds: attempt.timeTakenSeconds,
        completed_at: attempt.completedAt.toISOString(),
      };
    });
  } catch (error) {
    throw wrapDbError('saveQuizAttempt', error);
  }
}

export async function getQuizAttemptDetail(attemptId: number, userId: number) {
  try {
    const attemptRows = await db
      .select({
        id: quizAttempts.id,
        userId: quizAttempts.userId,
        quizId: quizAttempts.quizId,
        score: quizAttempts.score,
        percentage: quizAttempts.percentage,
        correctCount: quizAttempts.correctCount,
        incorrectCount: quizAttempts.incorrectCount,
        unansweredCount: quizAttempts.unansweredCount,
        timeTakenSeconds: quizAttempts.timeTakenSeconds,
        completedAt: quizAttempts.completedAt,
        quizTitle: quizzes.title,
        difficulty: quizzes.difficulty,
        totalQuestions: quizzes.totalQuestions,
        documentId: quizzes.documentId,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .where(and(eq(quizAttempts.id, attemptId), eq(quizAttempts.userId, userId)))
      .limit(1);

    const a = attemptRows[0];
    if (!a) return null;

    const answerRows = await db
      .select({
        questionId: userAnswers.questionId,
        selectedAnswer: userAnswers.selectedAnswer,
        isCorrect: userAnswers.isCorrect,
        questionText: questions.questionText,
        questionType: questions.questionType,
        options: questions.options,
        correctAnswer: questions.correctAnswer,
        explanation: questions.explanation,
        difficulty: questions.difficulty,
      })
      .from(userAnswers)
      .innerJoin(questions, eq(userAnswers.questionId, questions.id))
      .where(eq(userAnswers.attemptId, attemptId))
      .orderBy(asc(questions.id));

    return {
      attempt: {
        id: a.id,
        user_id: a.userId,
        quiz_id: a.quizId,
        quiz_title: a.quizTitle,
        difficulty: a.difficulty,
        total_questions: a.totalQuestions,
        score: a.score,
        percentage: a.percentage,
        correct_count: a.correctCount,
        incorrect_count: a.incorrectCount,
        unanswered_count: a.unansweredCount,
        time_taken_seconds: a.timeTakenSeconds,
        completed_at: a.completedAt.toISOString(),
      },
      results: answerRows.map((r) => ({
        question_id: r.questionId,
        selected_answer: r.selectedAnswer,
        is_correct: r.isCorrect,
        question_text: r.questionText,
        question_type: r.questionType,
        options: r.options,
        correct_answer: r.correctAnswer,
        explanation: r.explanation,
        difficulty: r.difficulty,
      })),
    };
  } catch (error) {
    throw wrapDbError('getQuizAttemptDetail', error);
  }
}

export async function listQuizAttempts(quizId: number, userId: number) {
  try {
    const quizRows = await db
      .select({
        id: quizzes.id,
        title: quizzes.title,
        difficulty: quizzes.difficulty,
        totalQuestions: quizzes.totalQuestions,
      })
      .from(quizzes)
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userId, userId)))
      .limit(1);

    const quiz = quizRows[0];
    if (!quiz) return null;

    const rows = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, quizId), eq(quizAttempts.userId, userId)))
      .orderBy(desc(quizAttempts.completedAt), desc(quizAttempts.id));

    return {
      quiz: {
        id: quiz.id,
        title: quiz.title,
        difficulty: quiz.difficulty,
        total_questions: quiz.totalQuestions,
      },
      attempts: rows.map((a) => ({
        id: a.id,
        user_id: a.userId,
        quiz_id: a.quizId,
        score: a.score,
        percentage: a.percentage,
        correct_count: a.correctCount,
        incorrect_count: a.incorrectCount,
        unanswered_count: a.unansweredCount,
        time_taken_seconds: a.timeTakenSeconds,
        completed_at: a.completedAt.toISOString(),
      })),
    };
  } catch (error) {
    throw wrapDbError('listQuizAttempts', error);
  }
}

export async function getQuestionWithContext(questionId: number, quizId: number, userId: number) {
  try {
    const rows = await db
      .select({
        questionText: questions.questionText,
        options: questions.options,
        correctAnswer: questions.correctAnswer,
        documentId: quizzes.documentId,
      })
      .from(questions)
      .innerJoin(quizzes, eq(questions.quizId, quizzes.id))
      .where(
        and(
          eq(questions.id, questionId),
          eq(questions.quizId, quizId),
          eq(quizzes.userId, userId)
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    let sourceContext = '';
    if (row.documentId) {
      const doc = await getUserDocumentById(row.documentId, userId);
      if (doc) {
        sourceContext = doc.extracted_text || doc.generated_content;
      }
    }

    return {
      questionText: row.questionText,
      options: row.options,
      correctAnswer: row.correctAnswer,
      sourceContext,
    };
  } catch (error) {
    throw wrapDbError('getQuestionWithContext', error);
  }
}

export async function deleteUserQuiz(quizId: number, userId: number): Promise<boolean> {
  try {
    const rows = await db
      .delete(quizzes)
      .where(and(eq(quizzes.id, quizId), eq(quizzes.userId, userId)))
      .returning({ id: quizzes.id });
    return rows.length > 0;
  } catch (error) {
    throw wrapDbError('deleteUserQuiz', error);
  }
}

// ==================== VIDEOS ====================

export async function createGeneratedVideoRecord(params: {
  userId: number;
  documentId: number | null;
  prompt: string;
  aspectRatio: string;
  duration: string;
  resolution: string;
  mimeType: string;
  videoBase64: string;
}) {
  try {
    const [row] = await db
      .insert(generatedVideos)
      .values({
        userId: params.userId,
        documentId: params.documentId,
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        duration: params.duration,
        resolution: params.resolution,
        mimeType: params.mimeType,
        videoBase64: params.videoBase64,
      })
      .returning();

    return {
      id: row.id,
      user_id: row.userId,
      document_id: row.documentId,
      prompt: row.prompt,
      aspect_ratio: row.aspectRatio,
      duration: row.duration,
      resolution: row.resolution,
      mime_type: row.mimeType,
      video_data_url: `data:${row.mimeType};base64,${row.videoBase64}`,
      created_at: row.createdAt.toISOString(),
    };
  } catch (error) {
    throw wrapDbError('createGeneratedVideoRecord', error);
  }
}

export async function listUserVideos(userId: number) {
  try {
    const rows = await db
      .select({
        id: generatedVideos.id,
        userId: generatedVideos.userId,
        documentId: generatedVideos.documentId,
        prompt: generatedVideos.prompt,
        aspectRatio: generatedVideos.aspectRatio,
        duration: generatedVideos.duration,
        resolution: generatedVideos.resolution,
        mimeType: generatedVideos.mimeType,
        createdAt: generatedVideos.createdAt,
      })
      .from(generatedVideos)
      .where(eq(generatedVideos.userId, userId))
      .orderBy(desc(generatedVideos.createdAt), desc(generatedVideos.id));

    return rows.map((row) => ({
      id: row.id,
      user_id: row.userId,
      document_id: row.documentId,
      prompt: row.prompt,
      aspect_ratio: row.aspectRatio,
      duration: row.duration,
      resolution: row.resolution,
      mime_type: row.mimeType,
      created_at: row.createdAt.toISOString(),
    }));
  } catch (error) {
    throw wrapDbError('listUserVideos', error);
  }
}

export async function getUserVideoById(videoId: number, userId: number) {
  try {
    const rows = await db
      .select()
      .from(generatedVideos)
      .where(and(eq(generatedVideos.id, videoId), eq(generatedVideos.userId, userId)))
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      user_id: row.userId,
      document_id: row.documentId,
      prompt: row.prompt,
      aspect_ratio: row.aspectRatio,
      duration: row.duration,
      resolution: row.resolution,
      mime_type: row.mimeType,
      video_base64: row.videoBase64,
      created_at: row.createdAt.toISOString(),
    };
  } catch (error) {
    throw wrapDbError('getUserVideoById', error);
  }
}

export async function deleteUserVideo(videoId: number, userId: number): Promise<boolean> {
  try {
    const rows = await db
      .delete(generatedVideos)
      .where(and(eq(generatedVideos.id, videoId), eq(generatedVideos.userId, userId)))
      .returning({ id: generatedVideos.id });
    return rows.length > 0;
  } catch (error) {
    throw wrapDbError('deleteUserVideo', error);
  }
}

// ==================== AUDIO TRANSCRIPTIONS ====================

export async function createTranscriptionRecord(params: {
  userId: number;
  title: string;
  mimeType: string;
  transcript: string;
  durationSeconds: number;
}) {
  try {
    const [row] = await db
      .insert(audioTranscriptions)
      .values({
        userId: params.userId,
        title: params.title,
        mimeType: params.mimeType,
        transcript: params.transcript,
        durationSeconds: params.durationSeconds,
      })
      .returning();

    return {
      id: row.id,
      user_id: row.userId,
      title: row.title,
      mime_type: row.mimeType,
      transcript: row.transcript,
      duration_seconds: row.durationSeconds,
      created_at: row.createdAt.toISOString(),
    };
  } catch (error) {
    throw wrapDbError('createTranscriptionRecord', error);
  }
}

export async function listUserTranscriptions(userId: number) {
  try {
    const rows = await db
      .select()
      .from(audioTranscriptions)
      .where(eq(audioTranscriptions.userId, userId))
      .orderBy(desc(audioTranscriptions.createdAt), desc(audioTranscriptions.id));

    return rows.map((row) => ({
      id: row.id,
      user_id: row.userId,
      title: row.title,
      mime_type: row.mimeType,
      transcript: row.transcript,
      duration_seconds: row.durationSeconds,
      created_at: row.createdAt.toISOString(),
    }));
  } catch (error) {
    throw wrapDbError('listUserTranscriptions', error);
  }
}

export async function deleteUserTranscription(
  transcriptionId: number,
  userId: number
): Promise<boolean> {
  try {
    const rows = await db
      .delete(audioTranscriptions)
      .where(
        and(
          eq(audioTranscriptions.id, transcriptionId),
          eq(audioTranscriptions.userId, userId)
        )
      )
      .returning({ id: audioTranscriptions.id });
    return rows.length > 0;
  } catch (error) {
    throw wrapDbError('deleteUserTranscription', error);
  }
}

// ==================== DASHBOARD ====================

export async function getUserDashboardStats(userId: number) {
  try {
    const [docCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(documents)
      .where(eq(documents.userId, userId));

    const [quizCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(quizzes)
      .where(eq(quizzes.userId, userId));

    const [attemptAgg] = await db
      .select({
        totalAttempts: sql<number>`count(*)::int`,
        avgScore: sql<number>`coalesce(avg(${quizAttempts.percentage}), 0)::float`,
        bestScore: sql<number>`coalesce(max(${quizAttempts.percentage}), 0)::float`,
      })
      .from(quizAttempts)
      .where(eq(quizAttempts.userId, userId));

    const trendRows = await db
      .select({
        id: quizAttempts.id,
        percentage: quizAttempts.percentage,
        completedAt: quizAttempts.completedAt,
        title: quizzes.title,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .where(eq(quizAttempts.userId, userId))
      .orderBy(desc(quizAttempts.completedAt), desc(quizAttempts.id))
      .limit(8);

    return {
      stats: {
        totalDocuments: docCount?.count ?? 0,
        totalQuizzes: quizCount?.count ?? 0,
        totalAttempts: attemptAgg?.totalAttempts ?? 0,
        averageScore: Number((attemptAgg?.avgScore ?? 0).toFixed(1)),
        bestScore: Number((attemptAgg?.bestScore ?? 0).toFixed(1)),
      },
      scoreTrend: trendRows.reverse().map((r) => ({
        id: r.id,
        percentage: r.percentage,
        completed_at: r.completedAt.toISOString(),
        title: r.title,
      })),
    };
  } catch (error) {
    throw wrapDbError('getUserDashboardStats', error);
  }
}

export async function getUserRecentActivity(userId: number) {
  try {
    const recentDocRows = await db
      .select({
        id: documents.id,
        userId: documents.userId,
        originalFilename: documents.originalFilename,
        documentType: documents.documentType,
        languageStyle: documents.languageStyle,
        explanationDepth: documents.explanationDepth,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(eq(documents.userId, userId))
      .orderBy(desc(documents.updatedAt), desc(documents.id))
      .limit(5);

    const allQuizzes = await listUserQuizzes({ userId });
    const recentQuizzes = allQuizzes.slice(0, 5);

    const recentAttemptRows = await db
      .select({
        id: quizAttempts.id,
        userId: quizAttempts.userId,
        quizId: quizAttempts.quizId,
        score: quizAttempts.score,
        percentage: quizAttempts.percentage,
        correctCount: quizAttempts.correctCount,
        incorrectCount: quizAttempts.incorrectCount,
        unansweredCount: quizAttempts.unansweredCount,
        timeTakenSeconds: quizAttempts.timeTakenSeconds,
        completedAt: quizAttempts.completedAt,
        quizTitle: quizzes.title,
        difficulty: quizzes.difficulty,
        totalQuestions: quizzes.totalQuestions,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .where(eq(quizAttempts.userId, userId))
      .orderBy(desc(quizAttempts.completedAt), desc(quizAttempts.id))
      .limit(8);

    const recentDocuments = recentDocRows.map((d) => ({
      id: d.id,
      user_id: d.userId,
      original_filename: d.originalFilename,
      document_type: d.documentType,
      language_style: d.languageStyle,
      explanation_depth: d.explanationDepth,
      created_at: d.createdAt.toISOString(),
      updated_at: d.updatedAt.toISOString(),
    }));

    const recentAttempts = recentAttemptRows.map((a) => ({
      id: a.id,
      user_id: a.userId,
      quiz_id: a.quizId,
      quiz_title: a.quizTitle,
      difficulty: a.difficulty,
      total_questions: a.totalQuestions,
      score: a.score,
      percentage: a.percentage,
      correct_count: a.correctCount,
      incorrect_count: a.incorrectCount,
      unanswered_count: a.unansweredCount,
      time_taken_seconds: a.timeTakenSeconds,
      completed_at: a.completedAt.toISOString(),
    }));

    const feed = [
      ...recentDocuments.map((d) => ({
        kind: 'document' as const,
        id: d.id,
        title: d.original_filename,
        detail: d.document_type,
        timestamp: d.updated_at,
      })),
      ...recentQuizzes.map((q) => ({
        kind: 'quiz' as const,
        id: q.id,
        title: q.title,
        detail: `${q.difficulty} · ${q.total_questions} questions`,
        timestamp: q.created_at,
      })),
      ...recentAttempts.map((a) => ({
        kind: 'attempt' as const,
        id: a.id,
        title: a.quiz_title,
        detail: `${Math.round(a.percentage)}% score`,
        timestamp: a.completed_at,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 12);

    return {
      recentDocuments,
      recentQuizzes,
      recentAttempts,
      activityFeed: feed,
    };
  } catch (error) {
    throw wrapDbError('getUserRecentActivity', error);
  }
}
