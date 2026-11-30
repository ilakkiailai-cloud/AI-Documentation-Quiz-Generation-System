/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthPage } from './components/AuthPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './layouts/AppShell';
import { AudioNotesPage } from './pages/AudioNotesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { GenerateDocPage } from './pages/GenerateDocPage';
import { HistoryPage } from './pages/HistoryPage';
import { QuizStudioPage } from './pages/QuizStudioPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { SettingsPage } from './pages/SettingsPage';
import { VideoStudioPage } from './pages/VideoStudioPage';
import type { NavTab } from './types';

function WorkspaceApp() {
  const { user, initializing } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [quizDocId, setQuizDocId] = useState<number | null>(null);
  const [activeQuizId, setActiveQuizId] = useState<number | null>(null);
  const [reviewAttemptId, setReviewAttemptId] = useState<number | null>(null);
  const [handoffText, setHandoffText] = useState<string | null>(null);
  const [handoffTitle, setHandoffTitle] = useState<string | null>(null);
  const [defaultTimerEnabled, setDefaultTimerEnabled] = useState(true);

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">Loading your study workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const handleNavigate = (tab: NavTab) => {
    if (tab !== 'generate-doc') {
      setSelectedDocId(null);
    }
    if (tab !== 'quiz-studio') {
      setQuizDocId(null);
      setActiveQuizId(null);
      setReviewAttemptId(null);
    }
    if (tab !== 'generate-doc' && tab !== 'quiz-studio') {
      setHandoffText(null);
      setHandoffTitle(null);
    }
    setActiveTab(tab);
  };

  const handleOpenDocument = (docId: number) => {
    setHandoffText(null);
    setHandoffTitle(null);
    setSelectedDocId(docId);
    setActiveTab('generate-doc');
  };

  const handleGenerateQuizFromDoc = (docId: number) => {
    setHandoffText(null);
    setHandoffTitle(null);
    setActiveQuizId(null);
    setReviewAttemptId(null);
    setQuizDocId(docId);
    setActiveTab('quiz-studio');
  };

  const handleStartQuiz = (quizId: number) => {
    setHandoffText(null);
    setHandoffTitle(null);
    setQuizDocId(null);
    setReviewAttemptId(null);
    setActiveQuizId(quizId);
    setActiveTab('quiz-studio');
  };

  const handleReviewAttempt = (attemptId: number) => {
    setHandoffText(null);
    setHandoffTitle(null);
    setQuizDocId(null);
    setActiveQuizId(null);
    setReviewAttemptId(attemptId);
    setActiveTab('quiz-studio');
  };

  const handleSendTranscriptToDocs = (transcript: string, title: string) => {
    setSelectedDocId(null);
    setHandoffText(transcript);
    setHandoffTitle(title);
    setActiveTab('generate-doc');
  };

  const handleSendTranscriptToQuiz = (transcript: string, title: string) => {
    setQuizDocId(null);
    setActiveQuizId(null);
    setReviewAttemptId(null);
    setHandoffText(transcript);
    setHandoffTitle(title);
    setActiveTab('quiz-studio');
  };

  return (
    <AppShell
      activeTab={activeTab}
      onNavigate={handleNavigate}
      onOpenDocument={handleOpenDocument}
      onStartQuiz={handleStartQuiz}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          onNavigate={handleNavigate}
          onOpenDocument={handleOpenDocument}
          onStartQuiz={handleStartQuiz}
        />
      )}

      {activeTab === 'generate-doc' && (
        <GenerateDocPage
          initialDocumentId={selectedDocId}
          initialSourceText={handoffText}
          initialTitle={handoffTitle}
          onGenerateQuizFromDoc={handleGenerateQuizFromDoc}
        />
      )}

      {activeTab === 'quiz-studio' && (
        <QuizStudioPage
          initialQuizId={activeQuizId}
          initialDocumentId={quizDocId}
          initialAttemptId={reviewAttemptId}
          initialSourceText={handoffText}
          initialTitle={handoffTitle}
          defaultTimerEnabled={defaultTimerEnabled}
          onClearPreselection={() => {
            setActiveQuizId(null);
            setQuizDocId(null);
            setReviewAttemptId(null);
            setHandoffText(null);
            setHandoffTitle(null);
          }}
        />
      )}

      {activeTab === 'audio-notes' && (
        <AudioNotesPage
          onSendToDocumentation={handleSendTranscriptToDocs}
          onSendToQuiz={handleSendTranscriptToQuiz}
        />
      )}

      {activeTab === 'video-studio' && <VideoStudioPage />}

      {activeTab === 'documents' && (
        <DocumentsPage
          onOpenDocument={handleOpenDocument}
          onGenerateQuizFromDoc={handleGenerateQuizFromDoc}
          onNavigate={handleNavigate}
        />
      )}

      {activeTab === 'quizzes' && (
        <QuizzesPage onStartQuiz={handleStartQuiz} onNavigate={handleNavigate} />
      )}

      {activeTab === 'history' && (
        <HistoryPage
          onOpenDocument={handleOpenDocument}
          onReviewAttempt={handleReviewAttempt}
          onRetakeQuiz={handleStartQuiz}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          defaultTimerEnabled={defaultTimerEnabled}
          onChangeDefaultTimer={setDefaultTimerEnabled}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceApp />
    </AuthProvider>
  );
}
