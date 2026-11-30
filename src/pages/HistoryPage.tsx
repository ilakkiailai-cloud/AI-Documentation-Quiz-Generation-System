import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  History as HistoryIcon,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { dashboardApi, documentsApi } from '../services/api';
import type { DocumentItem, QuizAttempt } from '../types';

interface HistoryPageProps {
  onOpenDocument: (docId: number) => void;
  onReviewAttempt: (attemptId: number) => void;
  onRetakeQuiz: (quizId: number) => void;
}

export function HistoryPage({
  onOpenDocument,
  onReviewAttempt,
  onRetakeQuiz,
}: HistoryPageProps) {
  const [filter, setFilter] = useState<'all' | 'attempts' | 'documents'>('all');
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([dashboardApi.recentActivity(), documentsApi.list()])
      .then(([actRes, docRes]) => {
        if (!active) return;
        setAttempts(actRes.recentAttempts);
        setDocuments(docRes.documents);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            History &amp; Activity Archive
          </h1>
          <p className="text-sm text-slate-600">
            Review past quiz attempt scores, inspect explanations, or reopen saved documentation.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Activity
          </button>
          <button
            type="button"
            onClick={() => setFilter('attempts')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'attempts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quiz Attempts
          </button>
          <button
            type="button"
            onClick={() => setFilter('documents')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === 'documents'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Documents
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {(filter === 'all' || filter === 'attempts') && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Quiz Attempts
                </h2>
              </div>

              {attempts.length === 0 ? (
                <div className="p-10 text-center">
                  <HistoryIcon className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-sm text-slate-600">No quiz attempts recorded yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Quiz Title</th>
                        <th className="px-4 py-3">Difficulty</th>
                        <th className="px-4 py-3 text-right">Score</th>
                        <th className="px-4 py-3 text-right">Accuracy</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Completed</th>
                        <th className="px-6 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attempts.map((a) => {
                        const passed = a.percentage >= 60;
                        return (
                          <tr key={a.id} className="hover:bg-slate-50/70">
                            <td className="px-6 py-3.5 font-medium text-slate-900">
                              {a.quiz_title}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {a.difficulty}
                            </td>
                            <td className="font-mono-num px-4 py-3.5 text-right text-slate-700">
                              {a.score}/{a.total_questions}
                            </td>
                            <td className="font-mono-num px-4 py-3.5 text-right font-semibold text-slate-900">
                              {a.percentage}%
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-medium ${
                                  passed ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {passed ? (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                {passed ? 'Passed' : 'Review'}
                              </span>
                            </td>
                            <td className="font-mono-num px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                              {formatDateTime(a.completed_at)}
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onReviewAttempt(a.id)}
                                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  Review Answers
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRetakeQuiz(a.quiz_id)}
                                  className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Retake
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {(filter === 'all' || filter === 'documents') && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Generated Documents Archive
                </h2>
              </div>

              {documents.length === 0 ? (
                <div className="p-10 text-center">
                  <FileText className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-sm text-slate-600">No documents saved yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {doc.original_filename}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {doc.document_type} · {doc.language_style} · Updated{' '}
                          {formatDateTime(doc.updated_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Document
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
