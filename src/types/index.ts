export type NavTab =
  | 'dashboard'
  | 'generate-doc'
  | 'quiz-studio'
  | 'audio-notes'
  | 'video-studio'
  | 'documents'
  | 'quizzes'
  | 'history'
  | 'settings';

export type DocumentationFormat =
  | 'Detailed Documentation'
  | 'Short Notes'
  | 'Chapter-wise Notes'
  | 'Study Materials'
  | 'Important Questions and Answers'
  | 'Technical Documentation';

export type LanguageStyle = 'Simple English' | 'Standard English';
export type ExplanationDepth = 'Detailed explanation' | 'Short explanation';
export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard';
export type QuestionTypeOption =
  | 'Multiple Choice Questions (MCQ)'
  | 'True or False'
  | 'Fill in the Blanks'
  | 'Mixed (MCQ, True/False & Fill in the Blanks)';

export type VideoAspectRatio = '16:9' | '9:16';
export type VideoDuration = '5s' | '8s' | '10s' | '12s' | '15s';
export type VideoResolution = '360p' | '720p' | '1080p';

export interface User {
  id: number;
  uid: string;
  name: string;
  email: string;
  created_at: string;
}

export interface DocumentItem {
  id: number;
  user_id: number;
  original_filename: string;
  extracted_text?: string;
  generated_content?: string;
  preview?: string;
  content_length?: number;
  document_type: DocumentationFormat;
  language_style: LanguageStyle;
  explanation_depth: ExplanationDepth;
  created_at: string;
  updated_at: string;
}

export interface QuizItem {
  id: number;
  user_id: number;
  document_id: number | null;
  document_name?: string | null;
  title: string;
  difficulty: QuizDifficulty;
  question_types: string;
  total_questions: number;
  attempt_count?: number;
  best_percentage?: number | null;
  created_at: string;
}

export interface QuestionItem {
  id: number;
  quiz_id: number;
  question_text: string;
  question_type: 'MCQ' | 'True or False' | 'Fill in the Blanks';
  options: string[];
  difficulty: QuizDifficulty;
}

export interface QuizAttempt {
  id: number;
  user_id: number;
  quiz_id: number;
  quiz_title?: string;
  difficulty?: QuizDifficulty;
  total_questions?: number;
  score: number;
  percentage: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
  completed_at: string;
}

export interface EvaluatedQuestionResult {
  question_id: number;
  question_text: string;
  question_type: 'MCQ' | 'True or False' | 'Fill in the Blanks';
  options: string[];
  selected_answer: string | null;
  correct_answer: string;
  explanation: string;
  difficulty: QuizDifficulty;
  is_correct: boolean;
}

export interface GeneratedVideoItem {
  id: number;
  user_id: number;
  document_id: number | null;
  prompt: string;
  aspect_ratio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  mime_type: string;
  video_data_url?: string;
  created_at: string;
}

export interface AudioTranscriptionItem {
  id: number;
  user_id: number;
  title: string;
  mime_type: string;
  transcript: string;
  duration_seconds: number;
  created_at: string;
}

export interface DashboardStats {
  totalDocuments: number;
  totalQuizzes: number;
  totalAttempts: number;
  averageScore: number;
  bestScore: number;
}

export interface ScoreTrendPoint {
  id: number;
  percentage: number;
  completed_at: string;
  title: string;
}

export interface ActivityFeedItem {
  kind: 'document' | 'quiz' | 'attempt';
  id: number;
  title: string;
  detail: string;
  timestamp: string;
}
