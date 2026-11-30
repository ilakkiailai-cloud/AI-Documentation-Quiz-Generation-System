import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  originalFilename: text('original_filename').notNull(),
  extractedText: text('extracted_text').notNull(),
  generatedContent: text('generated_content').notNull(),
  documentType: text('document_type').notNull(),
  languageStyle: text('language_style').notNull().default('Standard English'),
  explanationDepth: text('explanation_depth').notNull().default('Detailed explanation'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const quizzes = pgTable('quizzes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  documentId: integer('document_id').references(() => documents.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  difficulty: text('difficulty').notNull(),
  questionTypes: text('question_types').notNull().default('MCQ'),
  totalQuestions: integer('total_questions').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  quizId: integer('quiz_id')
    .references(() => quizzes.id, { onDelete: 'cascade' })
    .notNull(),
  questionText: text('question_text').notNull(),
  questionType: text('question_type').notNull(),
  options: jsonb('options').$type<string[]>().notNull().default([]),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation').notNull(),
  difficulty: text('difficulty').notNull().default('Medium'),
});

export const quizAttempts = pgTable('quiz_attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  quizId: integer('quiz_id')
    .references(() => quizzes.id, { onDelete: 'cascade' })
    .notNull(),
  score: integer('score').notNull(),
  percentage: real('percentage').notNull(),
  correctCount: integer('correct_count').notNull(),
  incorrectCount: integer('incorrect_count').notNull(),
  unansweredCount: integer('unanswered_count').notNull(),
  timeTakenSeconds: integer('time_taken_seconds').notNull().default(0),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export const userAnswers = pgTable('user_answers', {
  id: serial('id').primaryKey(),
  attemptId: integer('attempt_id')
    .references(() => quizAttempts.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull(),
  selectedAnswer: text('selected_answer'),
  isCorrect: boolean('is_correct').notNull(),
});

export const generatedVideos = pgTable('generated_videos', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  documentId: integer('document_id').references(() => documents.id, {
    onDelete: 'set null',
  }),
  prompt: text('prompt').notNull(),
  aspectRatio: text('aspect_ratio').notNull().default('16:9'),
  duration: text('duration').notNull().default('10s'),
  resolution: text('resolution').notNull().default('720p'),
  mimeType: text('mime_type').notNull().default('video/mp4'),
  videoBase64: text('video_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const audioTranscriptions = pgTable('audio_transcriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  mimeType: text('mime_type').notNull().default('audio/webm'),
  transcript: text('transcript').notNull(),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  documents: many(documents),
  quizzes: many(quizzes),
  quizAttempts: many(quizAttempts),
  generatedVideos: many(generatedVideos),
  audioTranscriptions: many(audioTranscriptions),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  author: one(users, {
    fields: [documents.userId],
    references: [users.id],
  }),
  quizzes: many(quizzes),
  generatedVideos: many(generatedVideos),
}));

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  author: one(users, {
    fields: [quizzes.userId],
    references: [users.id],
  }),
  document: one(documents, {
    fields: [quizzes.documentId],
    references: [documents.id],
  }),
  questions: many(questions),
  attempts: many(quizAttempts),
}));

export const questionsRelations = relations(questions, ({ one, many }) => ({
  quiz: one(quizzes, {
    fields: [questions.quizId],
    references: [quizzes.id],
  }),
  userAnswers: many(userAnswers),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one, many }) => ({
  user: one(users, {
    fields: [quizAttempts.userId],
    references: [users.id],
  }),
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
  answers: many(userAnswers),
}));

export const userAnswersRelations = relations(userAnswers, ({ one }) => ({
  attempt: one(quizAttempts, {
    fields: [userAnswers.attemptId],
    references: [quizAttempts.id],
  }),
  question: one(questions, {
    fields: [userAnswers.questionId],
    references: [questions.id],
  }),
}));

export const generatedVideosRelations = relations(generatedVideos, ({ one }) => ({
  user: one(users, {
    fields: [generatedVideos.userId],
    references: [users.id],
  }),
  document: one(documents, {
    fields: [generatedVideos.documentId],
    references: [documents.id],
  }),
}));

export const audioTranscriptionsRelations = relations(audioTranscriptions, ({ one }) => ({
  user: one(users, {
    fields: [audioTranscriptions.userId],
    references: [users.id],
  }),
}));
