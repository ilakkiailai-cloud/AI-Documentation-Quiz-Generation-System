import React, { useState } from 'react';
import { BookOpen, CheckCircle2, FileText, GraduationCap, Loader2, Mic, Video } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing. Please try again.');
      } else if (msg.includes('popup-blocked')) {
        setError('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left editorial showcase panel */}
      <div className="relative hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between bg-slate-900 text-white overflow-hidden">
        {!imgError ? (
          <img
            src="/src/assets/images/auth_study_editorial_1795951823216.jpg"
            alt="Organized study notebooks and writing instruments"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35" />

        <div className="relative z-10 p-10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              DocuQuiz Studio
            </span>
          </div>
        </div>

        <div className="relative z-10 p-10 space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-bold leading-tight text-white">
              Turn raw study material into structured documentation, videos, and interactive quizzes.
            </h1>
            <p className="text-sm leading-relaxed text-slate-200 max-w-md">
              Upload PDF, DOCX, or TXT files, record voice notes, generate 16:9 or 9:16 explainer videos, and evaluate your mastery with instant explanations.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/15 pt-6 text-sm text-slate-200">
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>Multi-format text extraction and 6 AI documentation styles</span>
            </div>
            <div className="flex items-center gap-3">
              <BookOpen className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>Customizable MCQ, True/False, and Fill-in-the-Blanks quizzes</span>
            </div>
            <div className="flex items-center gap-3">
              <Mic className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>Live microphone recording with instant audio transcription</span>
            </div>
            <div className="flex items-center gap-3">
              <Video className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>AI text-to-video concept explainers in 16:9 and 9:16</span>
            </div>
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-4 w-4 text-indigo-300 shrink-0" />
              <span>Private workspace backed by Cloud SQL PostgreSQL</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Google Sign-In Card */}
      <div className="flex min-h-screen items-center justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md space-y-7">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 lg:hidden mb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                DocuQuiz Studio
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Sign in to your workspace
            </h2>
            <p className="text-sm text-slate-600">
              AI-Driven Documentation &amp; Quiz Generation System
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

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <p className="text-sm leading-relaxed text-slate-600">
              Use your Google account to access your private library of generated study documentation, quizzes, voice transcriptions, and explainer videos.
            </p>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  Signing in...
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Continue with Google
                </>
              )}
            </button>
          </div>

          <p className="text-center text-xs text-slate-500">
            All documents, generated study notes, quizzes, transcripts, and videos are securely scoped to your account.
          </p>
        </div>
      </div>
    </div>
  );
}
