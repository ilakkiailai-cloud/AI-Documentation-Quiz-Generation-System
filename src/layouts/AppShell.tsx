import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  FilePlus2,
  Files,
  GraduationCap,
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Mic,
  Search,
  Settings,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dashboardApi, documentsApi, quizzesApi } from '../services/api';
import type { ActivityFeedItem, DocumentItem, NavTab, QuizItem } from '../types';

interface AppShellProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onOpenDocument: (docId: number) => void;
  onStartQuiz: (quizId: number) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'generate-doc', label: 'Generate Documentation', icon: FilePlus2 },
  { id: 'quiz-studio', label: 'Quiz Generator', icon: BookOpen },
  { id: 'audio-notes', label: 'Audio Transcription', icon: Mic },
  { id: 'video-studio', label: 'Explainer Video', icon: Video },
  { id: 'documents', label: 'My Documents', icon: Files },
  { id: 'quizzes', label: 'My Quizzes', icon: ListChecks },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeTab,
  onNavigate,
  onOpenDocument,
  onStartQuiz,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Global Topbar Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDocs, setSearchDocs] = useState<DocumentItem[]>([]);
  const [searchQuizzes, setSearchQuizzes] = useState<QuizItem[]>([]);
  const searchRef = useRef<HTMLDivElement | null>(null);

  // Notifications Popover (real recent workspace items)
  const [notifOpen, setNotifOpen] = useState(false);
  const [activityItems, setActivityItems] = useState<ActivityFeedItem[]>([]);
  const [unreadCleared, setUnreadCleared] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchDocs([]);
      setSearchQuizzes([]);
      return;
    }
    const timer = setTimeout(() => {
      Promise.all([documentsApi.list({ q }), quizzesApi.list({ q })])
        .then(([docRes, quizRes]) => {
          setSearchDocs(docRes.documents.slice(0, 4));
          setSearchQuizzes(quizRes.quizzes.slice(0, 4));
          setSearchOpen(true);
        })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleOpenNotifications = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      dashboardApi
        .recentActivity()
        .then((res) => setActivityItems(res.activityFeed.slice(0, 5)))
        .catch(() => {});
    }
  };

  const initials = (user?.name || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarNav = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shrink-0">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            DocuQuiz Studio
          </span>
        </div>

        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-3">
        <button
          type="button"
          onClick={() => void logout()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-slate-200 bg-white">
        <div className="sticky top-0 h-screen">{renderSidebarNav()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 bg-white border-r border-slate-200">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div ref={searchRef} className="relative w-full max-w-md sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => {
                  if (searchQuery.trim()) setSearchOpen(true);
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents & quizzes..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />

              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-full z-40 mt-2 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  {searchDocs.length === 0 && searchQuizzes.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-500">
                      No matching documents or quizzes.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {searchDocs.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            Documents
                          </p>
                          {searchDocs.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                onOpenDocument(d.id);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-50"
                            >
                              <span className="font-medium text-slate-800 truncate">
                                {d.original_filename}
                              </span>
                              <span className="text-slate-400 shrink-0 ml-2">
                                {d.document_type}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchQuizzes.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            Quizzes
                          </p>
                          {searchQuizzes.map((q) => (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                onStartQuiz(q.id);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-50"
                            >
                              <span className="font-medium text-slate-800 truncate">
                                {q.title}
                              </span>
                              <span className="text-slate-400 shrink-0 ml-2">
                                {q.difficulty}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={handleOpenNotifications}
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                aria-label="Recent notifications"
              >
                <Bell className="h-4 w-4" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Recent Workspace Activity
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUnreadCleared(true);
                        setNotifOpen(false);
                      }}
                      className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      {unreadCleared ? 'Cleared' : 'Dismiss'}
                    </button>
                  </div>
                  {activityItems.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      No recent activity yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 mt-1">
                      {activityItems.map((item, idx) => (
                        <li key={`${item.kind}-${item.id}-${idx}`} className="py-2.5">
                          <p className="text-xs font-medium text-slate-900 truncate">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.detail}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* User Profile Button */}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-50 text-xs font-bold text-indigo-700">
                {initials}
              </span>
              <span className="hidden sm:block text-xs font-medium text-slate-800 max-w-[120px] truncate">
                {user?.name}
              </span>
            </button>
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
