import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Play, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ApiError, quizzesApi } from '../services/api';
import type { NavTab, QuizItem } from '../types';

const DIFFICULTY_FILTERS = ['All', 'Easy', 'Medium', 'Hard'];

interface QuizzesPageProps {
  onStartQuiz: (quizId: number) => void;
  onNavigate: (tab: NavTab) => void;
}

export function QuizzesPage({ onStartQuiz, onNavigate }: QuizzesPageProps) {
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuizItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { quizzes: list } = await quizzesApi.list({
        q: search.trim() || undefined,
        difficulty: difficultyFilter,
      });
      setQuizzes(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load quizzes.');
    } finally {
      setLoading(false);
    }
  }, [search, difficultyFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadQuizzes();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadQuizzes]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await quizzesApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadQuizzes();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete quiz.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            My Quizzes
          </h1>
          <p className="text-sm text-slate-600">
            Attempt or retake your saved quizzes and monitor best scores.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('quiz-studio')}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Generate Quiz
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quizzes by title or source document..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 shrink-0">
          {DIFFICULTY_FILTERS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setDifficultyFilter(lvl)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                difficultyFilter === lvl
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No quizzes found
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Create an interactive quiz from any saved document or pasted study text.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('quiz-studio')}
            className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Generate Quiz
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {quizzes.map((quiz) => (
            <div
              key={quiz.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                  {quiz.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {quiz.difficulty} ·{' '}
                  <span className="font-mono-num">{quiz.total_questions}</span> questions ·{' '}
                  {quiz.question_types}
                  {quiz.document_name ? ` · Source: ${quiz.document_name}` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {quiz.attempt_count ? (
                    <>
                      Attempts:{' '}
                      <span className="font-mono-num font-medium text-slate-700">
                        {quiz.attempt_count}
                      </span>
                      {' · '}Best Score:{' '}
                      <span className="font-mono-num font-semibold text-indigo-700">
                        {quiz.best_percentage}%
                      </span>
                    </>
                  ) : (
                    'Not attempted yet'
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartQuiz(quiz.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  {quiz.attempt_count ? 'Retake Quiz' : 'Start Quiz'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(quiz)}
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete ${quiz.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Quiz?"
        description={`Are you sure you want to delete "${deleteTarget?.title}" and all of its attempt records?`}
        confirmLabel="Delete Quiz"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
