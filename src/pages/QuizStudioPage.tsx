import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  Timer,
  Upload,
  XCircle,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ApiError, documentsApi, quizzesApi } from '../services/api';
import type {
  DocumentItem,
  EvaluatedQuestionResult,
  QuestionItem,
  QuestionTypeOption,
  QuizAttempt,
  QuizDifficulty,
  QuizItem,
} from '../types';

const DIFFICULTIES: QuizDifficulty[] = ['Easy', 'Medium', 'Hard'];
const QUESTION_COUNTS = [5, 10, 15, 20];
const QUESTION_TYPES: QuestionTypeOption[] = [
  'Multiple Choice Questions (MCQ)',
  'True or False',
  'Fill in the Blanks',
  'Mixed (MCQ, True/False & Fill in the Blanks)',
];

interface QuizStudioPageProps {
  initialQuizId?: number | null;
  initialDocumentId?: number | null;
  initialAttemptId?: number | null;
  initialSourceText?: string | null;
  initialTitle?: string | null;
  defaultTimerEnabled?: boolean;
  onClearPreselection?: () => void;
}

export function QuizStudioPage({
  initialQuizId,
  initialDocumentId,
  initialAttemptId,
  initialSourceText,
  initialTitle,
  defaultTimerEnabled = true,
  onClearPreselection,
}: QuizStudioPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Mode: 'configure' | 'taking' | 'results'
  const [stage, setStage] = useState<'configure' | 'taking' | 'results'>('configure');

  // Configuration State
  const [savedDocs, setSavedDocs] = useState<DocumentItem[]>([]);
  const [sourceMode, setSourceMode] = useState<'document' | 'paste' | 'upload'>('document');
  const [selectedDocId, setSelectedDocId] = useState<number | ''>('');
  const [sourceText, setSourceText] = useState('');
  const [uploadedName, setUploadedName] = useState('');
  const [extracting, setExtracting] = useState(false);

  const [quizTitle, setQuizTitle] = useState('');
  const [questionType, setQuestionType] = useState<QuestionTypeOption>(
    'Multiple Choice Questions (MCQ)'
  );
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('Medium');
  const [numQuestions, setNumQuestions] = useState<number>(5);
  const [generating, setGenerating] = useState(false);

  // Interactive Quiz Runner State
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timerEnabled, setTimerEnabled] = useState(defaultTimerEnabled);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Results State
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [results, setResults] = useState<EvaluatedQuestionResult[]>([]);
  const [passed, setPassed] = useState(false);
  const [deepExplanations, setDeepExplanations] = useState<Record<number, string>>({});
  const [loadingExplainId, setLoadingExplainId] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);

  // Load saved documents for source selector
  useEffect(() => {
    documentsApi
      .list()
      .then(({ documents }) => {
        setSavedDocs(documents);
        if (initialSourceText) {
          setSourceMode('paste');
        } else if (initialDocumentId) {
          setSourceMode('document');
          setSelectedDocId(initialDocumentId);
        } else if (documents.length > 0 && !selectedDocId) {
          setSelectedDocId(documents[0].id);
        } else if (documents.length === 0) {
          setSourceMode('paste');
        }
      })
      .catch(() => {});
  }, [initialDocumentId, initialSourceText]);

  useEffect(() => {
    if (!initialSourceText) return;
    setSourceMode('paste');
    setSourceText(initialSourceText);
    if (initialTitle) {
      setQuizTitle(`${initialTitle} Quiz`);
    }
    setActiveQuiz(null);
    setAttempt(null);
    setResults([]);
    setStage('configure');
    setError(null);
  }, [initialSourceText, initialTitle]);

  // Load existing quiz if launched from Dashboard / My Quizzes
  useEffect(() => {
    if (!initialQuizId) return;
    let active = true;
    setError(null);
    quizzesApi
      .get(initialQuizId)
      .then(({ quiz, questions: loadedQuestions }) => {
        if (!active) return;
        setActiveQuiz(quiz);
        setQuestions(loadedQuestions);
        setCurrentIdx(0);
        setAnswers({});
        setElapsedSeconds(0);
        setAttempt(null);
        setResults([]);
        setDeepExplanations({});
        setStage('taking');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load quiz.');
      });
    return () => {
      active = false;
    };
  }, [initialQuizId]);

  // Load past attempt review if launched from History
  useEffect(() => {
    if (!initialAttemptId) return;
    let active = true;
    setError(null);
    quizzesApi
      .getAttemptDetail(initialAttemptId)
      .then(({ attempt: loadedAttempt, results: loadedResults }) => {
        if (!active) return;
        setAttempt(loadedAttempt);
        setResults(loadedResults);
        setPassed(loadedAttempt.percentage >= 60);
        setActiveQuiz({
          id: loadedAttempt.quiz_id,
          user_id: loadedAttempt.user_id,
          document_id: null,
          title: loadedAttempt.quiz_title || 'Quiz Review',
          difficulty: loadedAttempt.difficulty || 'Medium',
          question_types: 'Mixed',
          total_questions: loadedAttempt.total_questions || loadedResults.length,
          created_at: loadedAttempt.completed_at,
        });
        setDeepExplanations({});
        setStage('results');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load attempt details.');
      });
    return () => {
      active = false;
    };
  }, [initialAttemptId]);

  // Quiz timer tick
  useEffect(() => {
    if (stage !== 'taking' || !timerEnabled) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [stage, timerEnabled]);

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleFileUpload = async (file: File) => {
    setError(null);
    setExtracting(true);
    try {
      const res = await documentsApi.upload(file);
      setUploadedName(res.filename);
      setSourceText(res.extractedText);
      if (!quizTitle.trim()) {
        setQuizTitle(`${res.filename.replace(/\.[^.]+$/, '')} Quiz`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to extract text from file.');
    } finally {
      setExtracting(false);
    }
  };

  const handleGenerateQuiz = async () => {
    setError(null);
    if (sourceMode === 'document' && !selectedDocId) {
      setError('Please select a saved document or switch to Paste Text / Upload File.');
      return;
    }
    if (sourceMode !== 'document' && sourceText.trim().length < 40) {
      setError('Please provide at least 40 characters of content to generate a quiz.');
      return;
    }

    setGenerating(true);
    try {
      const res = await quizzesApi.generate({
        documentId: sourceMode === 'document' ? Number(selectedDocId) : null,
        sourceText: sourceMode === 'document' ? undefined : sourceText.trim(),
        title: quizTitle.trim() || undefined,
        difficulty,
        questionType,
        numQuestions,
      });

      setActiveQuiz(res.quiz);
      setQuestions(res.questions);
      setCurrentIdx(0);
      setAnswers({});
      setElapsedSeconds(0);
      setAttempt(null);
      setResults([]);
      setDeepExplanations({});
      setStage('taking');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await quizzesApi.submit(activeQuiz.id, {
        answers,
        timeTakenSeconds: timerEnabled ? elapsedSeconds : 0,
      });
      setShowSubmitConfirm(false);
      setAttempt(res.attempt);
      setResults(res.results);
      setPassed(res.passed);
      setStage('results');
    } catch (err) {
      setShowSubmitConfirm(false);
      setError(err instanceof ApiError ? err.message : 'Failed to submit quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetakeQuiz = async () => {
    if (!activeQuiz) return;
    setError(null);
    try {
      const res = await quizzesApi.get(activeQuiz.id);
      setActiveQuiz(res.quiz);
      setQuestions(res.questions);
      setCurrentIdx(0);
      setAnswers({});
      setElapsedSeconds(0);
      setAttempt(null);
      setResults([]);
      setDeepExplanations({});
      setStage('taking');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to restart quiz.');
    }
  };

  const handleAskDeeperExplanation = async (q: EvaluatedQuestionResult) => {
    if (!activeQuiz) return;
    setLoadingExplainId(q.question_id);
    try {
      const { explanation } = await quizzesApi.explainQuestion(activeQuiz.id, {
        questionId: q.question_id,
        userAnswer: q.selected_answer,
      });
      setDeepExplanations((prev) => ({ ...prev, [q.question_id]: explanation }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate explanation.');
    } finally {
      setLoadingExplainId(null);
    }
  };

  const resetToConfigure = () => {
    setStage('configure');
    setActiveQuiz(null);
    setQuestions([]);
    setAttempt(null);
    setResults([]);
    onClearPreselection?.();
  };

  // ==================== STAGE 1: CONFIGURE ====================
  if (stage === 'configure') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            AI Quiz Generator
          </h1>
          <p className="text-sm text-slate-600">
            Generate customizable assessments from your saved documentation, uploaded files, or pasted study notes.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Source Selector */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Choose Study Material
              </h2>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSourceMode('document')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'document'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Saved Document
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('upload')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('paste')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    sourceMode === 'paste'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paste Text
                </button>
              </div>
            </div>

            {sourceMode === 'document' && (
              <div className="space-y-3">
                <label htmlFor="quiz-doc-select" className="block text-xs font-medium text-slate-700">
                  Select from My Documents
                </label>
                {savedDocs.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      No saved documents available yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Switch to Upload File or Paste Text to generate a quiz immediately.
                    </p>
                  </div>
                ) : (
                  <select
                    id="quiz-doc-select"
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {savedDocs.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.original_filename} ({doc.document_type})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {sourceMode === 'upload' && (
              <div className="space-y-4">
                <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <Upload className="mx-auto h-6 w-6 text-indigo-600" />
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    {extracting ? 'Extracting text...' : 'Upload PDF, DOCX, or TXT'}
                  </p>
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Choose File
                  </button>
                  {uploadedName && (
                    <p className="mt-2 text-xs text-slate-600">
                      Loaded: <span className="font-semibold">{uploadedName}</span>
                    </p>
                  )}
                </div>

                {sourceText && (
                  <textarea
                    rows={6}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                )}
              </div>
            )}

            {sourceMode === 'paste' && (
              <div>
                <label htmlFor="quiz-paste-text" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Source Material
                </label>
                <textarea
                  id="quiz-paste-text"
                  rows={10}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="Paste the lecture notes, chapter text, or documentation content you want to be quizzed on..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            )}
          </section>

          {/* Quiz Options */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-5 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Quiz Configuration
              </h2>

              <div>
                <label htmlFor="quiz-title-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Quiz Title (Optional)
                </label>
                <input
                  id="quiz-title-input"
                  type="text"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  placeholder="e.g., Unit 2 Revision Check"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="quiz-type-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Question Type
                </label>
                <select
                  id="quiz-type-select"
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as QuestionTypeOption)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {QUESTION_TYPES.map((qt) => (
                    <option key={qt} value={qt}>
                      {qt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Difficulty Level
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        difficulty === lvl
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Number of Questions
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {QUESTION_COUNTS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setNumQuestions(cnt)}
                      className={`font-mono-num rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        numQuestions === cnt
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Timer className="h-4 w-4 text-slate-500" />
                  <span className="text-xs font-medium text-slate-700">
                    Enable Quiz Timer
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={timerEnabled}
                  onClick={() => setTimerEnabled((prev) => !prev)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    timerEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      timerEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={generating || extracting}
                onClick={handleGenerateQuiz}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating {numQuestions} Questions...
                  </>
                ) : (
                  <>
                    <BookOpen className="h-4 w-4" />
                    Generate Quiz
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ==================== STAGE 2: INTERACTIVE QUIZ RUNNER ====================
  if (stage === 'taking' && activeQuiz && questions.length > 0) {
    const currentQ = questions[currentIdx];
    const answeredCount = questions.filter((q) => Boolean(answers[String(q.id)]?.trim())).length;
    const unansweredCount = questions.length - answeredCount;
    const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);

    return (
      <div className="space-y-6">
        {/* Quiz Top Bar */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {activeQuiz.title}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeQuiz.difficulty} · Question{' '}
              <span className="font-mono-num font-semibold text-slate-700">
                {currentIdx + 1} of {questions.length}
              </span>
              {' · '}
              <span className="font-mono-num">
                {answeredCount}/{questions.length} answered
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setTimerEnabled((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              {timerEnabled ? (
                <span className="font-mono-num font-semibold">{formatTimer(elapsedSeconds)}</span>
              ) : (
                <span>Timer Off</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              Submit Quiz
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Question Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-4">
                <span>
                  Question {currentIdx + 1} · {currentQ.question_type}
                </span>
                <span>{currentQ.difficulty}</span>
              </div>

              <h2 className="font-display text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl">
                {currentQ.question_text}
              </h2>

              <div className="mt-6 space-y-3">
                {currentQ.question_type === 'Fill in the Blanks' ? (
                  <div>
                    <label
                      htmlFor={`blank-input-${currentQ.id}`}
                      className="block text-xs font-medium text-slate-600 mb-2"
                    >
                      Type your answer below:
                    </label>
                    <input
                      id={`blank-input-${currentQ.id}`}
                      type="text"
                      value={answers[String(currentQ.id)] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [String(currentQ.id)]: e.target.value,
                        }))
                      }
                      placeholder="Enter the missing word or phrase..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                ) : (
                  currentQ.options.map((opt, idx) => {
                    const selected = answers[String(currentQ.id)] === opt;
                    const optionLetter = String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [String(currentQ.id)]: opt,
                          }))
                        }
                        className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                            selected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {optionLetter}
                        </span>
                        <span className="text-sm leading-relaxed">{opt}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Finish &amp; Submit
                </button>
              )}
            </div>
          </section>

          {/* Question Navigation Panel */}
          <aside className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 h-fit">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Question Navigator
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Jump to any question directly
            </p>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = Boolean(answers[String(q.id)]?.trim());
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`font-mono-num h-10 rounded-lg border text-xs font-semibold transition-colors ${
                      isCurrent
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : isAnswered
                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Answered</span>
                <span className="font-mono-num font-semibold text-slate-900">{answeredCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Remaining</span>
                <span className="font-mono-num font-semibold text-slate-900">{unansweredCount}</span>
              </div>
            </div>
          </aside>
        </div>

        <ConfirmModal
          open={showSubmitConfirm}
          title="Submit Quiz for Evaluation?"
          description={
            unansweredCount > 0
              ? `You still have ${unansweredCount} unanswered question${unansweredCount === 1 ? '' : 's'}. Submitting now will mark unanswered items as incorrect.`
              : 'All questions have been answered. Submit now to calculate your score and reveal detailed explanations.'
          }
          confirmLabel="Submit Quiz"
          busy={submitting}
          onConfirm={() => void handleSubmitQuiz()}
          onCancel={() => setShowSubmitConfirm(false)}
        />
      </div>
    );
  }

  // ==================== STAGE 3: EVALUATION RESULTS ====================
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {activeQuiz?.title || 'Quiz Results'}
          </h1>
          <p className="text-sm text-slate-600">
            Evaluation summary and question-by-question answer review
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {activeQuiz && (
            <button
              type="button"
              onClick={() => void handleRetakeQuiz()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake Quiz
            </button>
          )}
          <button
            type="button"
            onClick={resetToConfigure}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
          >
            Generate Another Quiz
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {attempt && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-6">
            <div>
              <div className="flex items-center gap-2">
                {passed ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-600" />
                )}
                <span
                  className={`text-sm font-semibold ${
                    passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {passed ? 'Passed Assessment' : 'Needs Further Review (Pass threshold: 60%)'}
                </span>
              </div>
              <p className="font-mono-num mt-2 text-4xl font-bold text-slate-900">
                {attempt.percentage}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Final Score: <span className="font-mono-num font-semibold text-slate-700">{attempt.score} / {results.length}</span>
                {attempt.time_taken_seconds > 0 && (
                  <>
                    {' · '}Time taken:{' '}
                    <span className="font-mono-num">{formatTimer(attempt.time_taken_seconds)}</span>
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Total</p>
                <p className="font-mono-num mt-1 text-xl font-semibold text-slate-900">
                  {results.length}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3">
                <p className="text-xs text-emerald-700">Correct</p>
                <p className="font-mono-num mt-1 text-xl font-semibold text-emerald-800">
                  {attempt.correct_count}
                </p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50/60 px-4 py-3">
                <p className="text-xs text-red-700">Incorrect</p>
                <p className="font-mono-num mt-1 text-xl font-semibold text-red-800">
                  {attempt.incorrect_count}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Unanswered</p>
                <p className="font-mono-num mt-1 text-xl font-semibold text-slate-700">
                  {attempt.unanswered_count}
                </p>
              </div>
            </div>
          </div>

          {/* Question-by-Question Review */}
          <div className="mt-6 space-y-5">
            {results.map((item, idx) => (
              <div
                key={item.question_id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Question {idx + 1} · {item.question_type} · {item.difficulty}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      item.is_correct ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {item.is_correct ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />{' '}
                        {item.selected_answer ? 'Incorrect' : 'Unanswered'}
                      </>
                    )}
                  </span>
                </div>

                <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                  {item.question_text}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <span className="text-slate-500">Your Answer:</span>
                    <p
                      className={`mt-1 font-medium ${
                        item.is_correct ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {item.selected_answer || 'No answer selected'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                    <span className="text-emerald-700">Correct Answer:</span>
                    <p className="mt-1 font-semibold text-emerald-900">
                      {item.correct_answer}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3.5 text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">Explanation: </span>
                  {item.explanation}
                </div>

                {deepExplanations[item.question_id] ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                    <span className="font-semibold text-indigo-700">Tutor Clarification: </span>
                    {deepExplanations[item.question_id]}
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      disabled={loadingExplainId === item.question_id}
                      onClick={() => void handleAskDeeperExplanation(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
                    >
                      {loadingExplainId === item.question_id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating deeper explanation...
                        </>
                      ) : (
                        <>
                          <HelpCircle className="h-3.5 w-3.5" /> Ask AI for deeper explanation
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
