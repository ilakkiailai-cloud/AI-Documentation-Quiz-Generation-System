import type {
  ActivityFeedItem,
  AudioTranscriptionItem,
  DashboardStats,
  DocumentItem,
  DocumentationFormat,
  EvaluatedQuestionResult,
  ExplanationDepth,
  GeneratedVideoItem,
  LanguageStyle,
  QuestionItem,
  QuestionTypeOption,
  QuizAttempt,
  QuizDifficulty,
  QuizItem,
  ScoreTrendPoint,
  User,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
} from '../types';

type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider | null = null;

export function setTokenProvider(provider: TokenProvider | null): void {
  tokenProvider = provider;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function getBearerHeader(): Promise<string | null> {
  if (!tokenProvider) return null;
  return await tokenProvider();
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await getBearerHeader();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const errData = (await res.json().catch(() => null)) as { error?: string } | null;
      if (errData?.error) message = errData.error;
    } else {
      const text = await res.text().catch(() => '');
      if (text) message = text;
    }
    throw new ApiError(message, res.status);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return undefined as T;
}

export const authApi = {
  me: () => request<{ user: User }>('/api/auth/me'),

  updateProfile: (data: { name: string }) =>
    request<{ user: User; message: string }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

export const documentsApi = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{
      filename: string;
      extension: string;
      extractedText: string;
      wordCount: number;
      charCount: number;
      pageCount?: number;
    }>('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
  },

  generate: (data: {
    sourceText: string;
    originalFilename?: string;
    title?: string;
    documentType: DocumentationFormat;
    languageStyle: LanguageStyle;
    explanationDepth: ExplanationDepth;
  }) =>
    request<{ document: DocumentItem }>('/api/documents/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  list: (params?: { q?: string; type?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.type && params.type !== 'All') search.set('type', params.type);
    const qs = search.toString();
    return request<{ documents: DocumentItem[] }>(`/api/documents${qs ? `?${qs}` : ''}`);
  },

  get: (id: number) => request<{ document: DocumentItem }>(`/api/documents/${id}`),

  update: (id: number, data: { original_filename?: string; generated_content?: string }) =>
    request<{ document: DocumentItem }>(`/api/documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  delete: (id: number) =>
    request<{ message: string }>(`/api/documents/${id}`, {
      method: 'DELETE',
    }),

  exportFile: async (id: number, format: 'pdf' | 'txt', suggestedName: string) => {
    const headers = new Headers();
    const token = await getBearerHeader();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(`/api/documents/${id}/export?format=${format}`, { headers });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new ApiError(errJson?.error || 'Export failed.', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanBase =
      suggestedName.replace(/\.[^.]+$/, '').replace(/[^\w.\- ]+/g, '_') || 'document';
    link.href = url;
    link.download = `${cleanBase}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};

export const quizzesApi = {
  generate: (data: {
    documentId?: number | null;
    sourceText?: string;
    title?: string;
    difficulty: QuizDifficulty;
    questionType: QuestionTypeOption;
    numQuestions: number;
  }) =>
    request<{ quiz: QuizItem; questions: QuestionItem[] }>('/api/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  list: (params?: { q?: string; difficulty?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.difficulty && params.difficulty !== 'All') {
      search.set('difficulty', params.difficulty);
    }
    const qs = search.toString();
    return request<{ quizzes: QuizItem[] }>(`/api/quizzes${qs ? `?${qs}` : ''}`);
  },

  get: (id: number) => request<{ quiz: QuizItem; questions: QuestionItem[] }>(`/api/quizzes/${id}`),

  submit: (id: number, data: { answers: Record<string, string>; timeTakenSeconds: number }) =>
    request<{
      attempt: QuizAttempt;
      quiz: QuizItem;
      passed: boolean;
      results: EvaluatedQuestionResult[];
    }>(`/api/quizzes/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  attempts: (id: number) =>
    request<{ quiz: QuizItem; attempts: QuizAttempt[] }>(`/api/quizzes/${id}/attempts`),

  getAttemptDetail: (attemptId: number) =>
    request<{ attempt: QuizAttempt; results: EvaluatedQuestionResult[] }>(
      `/api/quizzes/attempts/${attemptId}`
    ),

  explainQuestion: (quizId: number, data: { questionId: number; userAnswer: string | null }) =>
    request<{ explanation: string }>(`/api/quizzes/${quizId}/explain`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  delete: (id: number) =>
    request<{ message: string }>(`/api/quizzes/${id}`, {
      method: 'DELETE',
    }),
};

export const videosApi = {
  generate: (data: {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    duration: VideoDuration;
    resolution: VideoResolution;
    documentId?: number | null;
  }) =>
    request<{ video: GeneratedVideoItem }>('/api/videos/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  list: () => request<{ videos: GeneratedVideoItem[] }>('/api/videos'),

  fetchBlobUrl: async (videoId: number): Promise<string> => {
    const headers = new Headers();
    const token = await getBearerHeader();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(`/api/videos/${videoId}/stream`, { headers });
    if (!res.ok) {
      throw new ApiError('Failed to load video stream.', res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  delete: (id: number) =>
    request<{ message: string }>(`/api/videos/${id}`, {
      method: 'DELETE',
    }),
};

export const audioApi = {
  transcribe: (data: {
    audioBlob: Blob;
    filename: string;
    title: string;
    durationSeconds: number;
    contextHint?: string;
  }) => {
    const formData = new FormData();
    formData.append('audio', data.audioBlob, data.filename);
    formData.append('title', data.title);
    formData.append('durationSeconds', String(data.durationSeconds));
    if (data.contextHint) {
      formData.append('contextHint', data.contextHint);
    }
    return request<{ transcription: AudioTranscriptionItem }>('/api/audio/transcribe', {
      method: 'POST',
      body: formData,
    });
  },

  list: () => request<{ transcriptions: AudioTranscriptionItem[] }>('/api/audio'),

  delete: (id: number) =>
    request<{ message: string }>(`/api/audio/${id}`, {
      method: 'DELETE',
    }),
};

export const dashboardApi = {
  stats: () =>
    request<{ stats: DashboardStats; scoreTrend: ScoreTrendPoint[] }>('/api/dashboard/stats'),

  recentActivity: () =>
    request<{
      recentDocuments: DocumentItem[];
      recentQuizzes: QuizItem[];
      recentAttempts: QuizAttempt[];
      activityFeed: ActivityFeedItem[];
    }>('/api/dashboard/recent-activity'),
};
