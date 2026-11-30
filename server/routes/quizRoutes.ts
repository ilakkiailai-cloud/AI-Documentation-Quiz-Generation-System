import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import {
  AIServiceError,
  QUESTION_TYPE_OPTIONS,
  QUIZ_DIFFICULTIES,
  generateDetailedQuestionExplanation,
  generateStructuredQuiz,
  type QuestionTypeOption,
  type QuizDifficulty,
} from '../gemini.ts';
import {
  createQuizWithQuestions,
  deleteUserQuiz,
  getQuestionWithContext,
  getQuizAttemptDetail,
  getQuizWithAnswersForSubmission,
  getUserDocumentById,
  getUserQuizForAttempt,
  listQuizAttempts,
  listUserQuizzes,
  saveQuizAttempt,
} from '../../src/db/repositories.ts';

const router = Router();
router.use(requireAuth);

const ALLOWED_COUNTS = new Set([5, 10, 15, 20]);

function normalizeAnswerForComparison(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

router.post('/generate', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const documentId = req.body?.documentId ? Number(req.body.documentId) : null;
  let sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText.trim() : '';
  let title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';

  const difficulty = req.body?.difficulty as QuizDifficulty;
  const questionTypeOption = req.body?.questionType as QuestionTypeOption;
  const numQuestions = Number(req.body?.numQuestions);

  if (!QUIZ_DIFFICULTIES.includes(difficulty)) {
    res.status(400).json({ error: 'Invalid difficulty level. Choose Easy, Medium, or Hard.' });
    return;
  }

  if (!QUESTION_TYPE_OPTIONS.includes(questionTypeOption)) {
    res.status(400).json({ error: 'Invalid question type selection.' });
    return;
  }

  if (!ALLOWED_COUNTS.has(numQuestions)) {
    res.status(400).json({ error: 'Question count must be 5, 10, 15, or 20.' });
    return;
  }

  try {
    if (documentId !== null) {
      if (!Number.isInteger(documentId) || documentId <= 0) {
        res.status(400).json({ error: 'Invalid source document ID.' });
        return;
      }
      const doc = await getUserDocumentById(documentId, userId);
      if (!doc) {
        res.status(404).json({ error: 'Source document not found.' });
        return;
      }

      if (!sourceText) {
        sourceText = doc.generated_content || doc.extracted_text;
      }
      if (!title) {
        title = `${doc.original_filename} — ${difficulty} Quiz`;
      }
    }

    if (sourceText.length < 40) {
      res.status(400).json({
        error: 'Please provide at least 40 characters of source material to generate a quiz.',
      });
      return;
    }

    if (!title) {
      title = `Study Quiz (${difficulty})`;
    }

    const generatedQuestions = await generateStructuredQuiz({
      sourceText,
      questionTypeOption,
      difficulty,
      numQuestions,
    });

    const created = await createQuizWithQuestions({
      userId,
      documentId,
      title,
      difficulty,
      questionTypes: questionTypeOption,
      items: generatedQuestions,
    });

    res.status(201).json(created);
  } catch (err) {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate quiz.',
    });
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty.trim() : '';

  try {
    const quizzes = await listUserQuizzes({
      userId,
      search: search || undefined,
      difficulty: difficulty || undefined,
    });
    res.json({ quizzes });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quizzes.',
    });
  }
});

router.get('/attempts/:attemptId', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const attemptId = Number(req.params.attemptId);
  if (!Number.isInteger(attemptId) || attemptId <= 0) {
    res.status(400).json({ error: 'Invalid attempt ID.' });
    return;
  }

  try {
    const detail = await getQuizAttemptDetail(attemptId, userId);
    if (!detail) {
      res.status(404).json({ error: 'Quiz attempt not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load attempt details.',
    });
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const quizId = Number(req.params.id);
  if (!Number.isInteger(quizId) || quizId <= 0) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const data = await getUserQuizForAttempt(quizId, userId);
    if (!data) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load quiz.',
    });
  }
});

router.post('/:id/submit', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const quizId = Number(req.params.id);
  if (!Number.isInteger(quizId) || quizId <= 0) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const found = await getQuizWithAnswersForSubmission(quizId, userId);
    if (!found) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const { quiz, questions } = found;
    if (questions.length === 0) {
      res.status(400).json({ error: 'This quiz has no questions.' });
      return;
    }

    const answersInput =
      req.body?.answers && typeof req.body.answers === 'object'
        ? (req.body.answers as Record<string, string>)
        : {};
    const timeTakenSeconds = Math.max(0, Math.round(Number(req.body?.timeTakenSeconds) || 0));

    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const evaluated = questions.map((q) => {
      const rawSelected = answersInput[String(q.id)];
      const selectedAnswer = typeof rawSelected === 'string' ? rawSelected.trim() : '';

      if (!selectedAnswer) {
        unansweredCount += 1;
        return {
          question: q,
          selectedAnswer: null,
          isCorrect: false,
        };
      }

      const isCorrect =
        normalizeAnswerForComparison(selectedAnswer) ===
        normalizeAnswerForComparison(q.correctAnswer);

      if (isCorrect) {
        correctCount += 1;
      } else {
        incorrectCount += 1;
      }

      return {
        question: q,
        selectedAnswer,
        isCorrect,
      };
    });

    const totalQuestions = questions.length;
    const percentage = Number(((correctCount / totalQuestions) * 100).toFixed(1));

    const attempt = await saveQuizAttempt({
      userId,
      quizId,
      score: correctCount,
      percentage,
      correctCount,
      incorrectCount,
      unansweredCount,
      timeTakenSeconds,
      answers: evaluated.map((item) => ({
        questionId: item.question.id,
        selectedAnswer: item.selectedAnswer,
        isCorrect: item.isCorrect,
      })),
    });

    const results = evaluated.map((item) => ({
      question_id: item.question.id,
      question_text: item.question.questionText,
      question_type: item.question.questionType,
      options: item.question.options,
      selected_answer: item.selectedAnswer,
      correct_answer: item.question.correctAnswer,
      explanation: item.question.explanation,
      difficulty: item.question.difficulty,
      is_correct: item.isCorrect,
    }));

    res.status(201).json({
      attempt,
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
      passed: percentage >= 60,
      results,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to submit quiz.',
    });
  }
});

router.get('/:id/attempts', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const quizId = Number(req.params.id);
  if (!Number.isInteger(quizId) || quizId <= 0) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const data = await listQuizAttempts(quizId, userId);
    if (!data) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load attempts.',
    });
  }
});

router.post('/:id/explain', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const quizId = Number(req.params.id);
  const questionId = Number(req.body?.questionId);
  const userAnswer = typeof req.body?.userAnswer === 'string' ? req.body.userAnswer : null;

  if (!Number.isInteger(quizId) || !Number.isInteger(questionId)) {
    res.status(400).json({ error: 'Invalid quiz or question ID.' });
    return;
  }

  try {
    const ctx = await getQuestionWithContext(questionId, quizId, userId);
    if (!ctx) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const explanation = await generateDetailedQuestionExplanation({
      questionText: ctx.questionText,
      options: ctx.options,
      correctAnswer: ctx.correctAnswer,
      userAnswer,
      sourceContext: ctx.sourceContext,
    });

    res.json({ explanation });
  } catch (err) {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate explanation.',
    });
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const quizId = Number(req.params.id);
  if (!Number.isInteger(quizId) || quizId <= 0) {
    res.status(400).json({ error: 'Invalid quiz ID.' });
    return;
  }

  try {
    const deleted = await deleteUserQuiz(quizId, userId);
    if (!deleted) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    res.json({ message: 'Quiz deleted successfully.' });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete quiz.',
    });
  }
});

export default router;
