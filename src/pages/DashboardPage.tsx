import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  History,
  Plus,
  Upload,
} from 'lucide-react';
import { dashboardApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  ActivityFeedItem,
  DashboardStats,
  DocumentItem,
  NavTab,
  QuizItem,
  ScoreTrendPoint,
} from '../types';

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
  onOpenDocument: (docId: number) => void;
  onStartQuiz: (quizId: number) => void;
}

export function DashboardPage({
  onNavigate,
  onOpenDocument,
  onStartQuiz,
}: DashboardPageProps) {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [scoreTrend, setScoreTrend] = useState<ScoreTrendPoint[]>([]);
  const [recentDocs, setRecentDocs] = useState<DocumentItem[]>([]);
  const [recentQuizzes, setRecentQuizzes] = useState<QuizItem[]>([]);
  const [activityFeed, setActivityFeed] = useState<ActivityFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [statsRes, activityRes] = await Promise.all([
          dashboardApi.stats(),
          dashboardApi.recentActivity(),
        ]);
        if (!active) return;
        setStats(statsRes.stats);
        setScoreTrend(statsRes.scoreTrend);
        setRecentDocs(activityRes.recentDocuments);
        setRecentQuizzes(activityRes.recentQuizzes);
        setActivityFeed(activityRes.activityFeed);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/75 via-white to-slate-50 p-6 sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wide text-indigo-600">
              Learning Workspace
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back, {user?.name}
            </h1>
            <p className="max-w-2xl text-sm text-slate-600">
              Transform lecture notes, textbooks, and technical manuscripts into structured documentation and track your quiz readiness from one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('generate-doc')}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create Documentation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quiz-studio')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4 text-indigo-600" />
              Generate Quiz
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4 Database-Backed Statistics Cards */}
      <section aria-label="Workspace statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Documents Generated</span>
            <FileText className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="font-mono-num mt-3 text-3xl font-semibold text-slate-900">
            {stats?.totalDocuments ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Saved study &amp; technical guides</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Quizzes Created</span>
            <BookOpen className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="font-mono-num mt-3 text-3xl font-semibold text-slate-900">
            {stats?.totalQuizzes ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Assessments ready to attempt</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Quizzes Attempted</span>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="font-mono-num mt-3 text-3xl font-semibold text-slate-900">
            {stats?.totalAttempts ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Completed evaluations</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Average Quiz Score</span>
            <History className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="font-mono-num mt-3 text-3xl font-semibold text-slate-900">
            {stats?.totalAttempts ? `${stats.averageScore}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats?.totalAttempts ? `Personal best: ${stats.bestScore}%` : 'Attempt a quiz to track score'}
          </p>
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('generate-doc')}
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">Upload Document</p>
              <p className="mt-0.5 text-xs text-slate-500">Extract PDF, DOCX, or TXT</p>
            </div>
            <Upload className="h-4 w-4 text-slate-400 transition-colors group-hover:text-indigo-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('generate-doc')}
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">Create Documentation</p>
              <p className="mt-0.5 text-xs text-slate-500">Generate structured study notes</p>
            </div>
            <FileText className="h-4 w-4 text-slate-400 transition-colors group-hover:text-indigo-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('quiz-studio')}
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">Generate Quiz</p>
              <p className="mt-0.5 text-xs text-slate-500">MCQ, True/False &amp; Blanks</p>
            </div>
            <BookOpen className="h-4 w-4 text-slate-400 transition-colors group-hover:text-indigo-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">View History</p>
              <p className="mt-0.5 text-xs text-slate-500">Review attempts &amp; archive</p>
            </div>
            <History className="h-4 w-4 text-slate-400 transition-colors group-hover:text-indigo-600 shrink-0" />
          </button>
        </div>
      </section>

      {/* Learning Progress + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Learning Progress Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Learning Progress
              </h2>
              <p className="text-xs text-slate-500">
                Recent quiz attempt percentages across your last 8 assessments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quizzes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
            >
              All Quizzes <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {scoreTrend.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <p className="text-sm font-medium text-slate-700">No quiz attempts recorded yet</p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Generate a quiz from any uploaded document or study notes and submit an attempt to visualize your score progression.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quiz-studio')}
                className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
              >
                Create First Quiz
              </button>
            </div>
          ) : (
            <div className="mt-6">
              <div className="flex h-48 items-end gap-3 border-b border-slate-200 pb-2">
                {scoreTrend.map((pt, idx) => {
                  const heightPct = Math.max(8, Math.min(100, pt.percentage));
                  const barColor =
                    pt.percentage >= 80
                      ? 'bg-emerald-600'
                      : pt.percentage >= 60
                        ? 'bg-indigo-600'
                        : 'bg-amber-500';
                  return (
                    <div
                      key={pt.id}
                      className="flex flex-1 flex-col items-center justify-end gap-2 h-full min-w-0"
                      title={`${pt.title}: ${pt.percentage}%`}
                    >
                      <span className="font-mono-num text-[11px] font-medium text-slate-600">
                        {Math.round(pt.percentage)}%
                      </span>
                      <div className="flex w-full max-w-[44px] flex-1 items-end rounded-t-md bg-slate-100">
                        <div
                          className={`w-full rounded-t-md transition-all duration-300 ${barColor}`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-slate-500 truncate max-w-full">
                        #{idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>Passing benchmark: 60%</span>
                <span className="font-mono-num">
                  Showing latest {scoreTrend.length} attempt{scoreTrend.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Recent Activity Feed */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Learning Activity
              </h2>
              <p className="text-xs text-slate-500">Latest workspace actions</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
            >
              Full History <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {activityFeed.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-slate-700">Your activity timeline is empty</p>
              <p className="mt-1 text-xs text-slate-500">
                Start by uploading a file or pasting lecture notes.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {activityFeed.slice(0, 6).map((item, idx) => (
                <li key={`${item.kind}-${item.id}-${idx}`} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.kind === 'document'
                        ? 'Documentation'
                        : item.kind === 'quiz'
                          ? 'Quiz Created'
                          : 'Quiz Attempt'}
                      <span aria-hidden="true"> · </span>
                      {item.detail}
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {formatDate(item.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Documents & Recent Quizzes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Documents */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Documents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentDocs.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-600">No documents generated yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('generate-doc')}
                className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Generate your first document
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-2">
              {recentDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocument(doc.id)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-slate-50 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {doc.original_filename}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {doc.document_type} · {doc.language_style} · {formatDate(doc.updated_at)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Recent Quizzes */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Quizzes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('quizzes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentQuizzes.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-600">No quizzes created yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('quiz-studio')}
                className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Generate your first quiz
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-2">
              {recentQuizzes.map((quiz) => (
                <button
                  key={quiz.id}
                  type="button"
                  onClick={() => onStartQuiz(quiz.id)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-slate-50 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {quiz.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {quiz.difficulty} · {quiz.total_questions} questions
                      {quiz.best_percentage !== null && quiz.best_percentage !== undefined
                        ? ` · Best ${quiz.best_percentage}%`
                        : ' · Not attempted yet'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-indigo-600 whitespace-nowrap shrink-0">
                    {quiz.attempt_count ? 'Retake' : 'Start'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
