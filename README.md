# AI-Driven Documentation & Quiz Generation System

An AI-powered learning and productivity web platform that transforms uploaded study documents (PDF, DOCX, TXT), pasted notes, and recorded lecture audio into structured documentation, interactive auto-graded quizzes, and short explainer videos—backed by Cloud SQL for PostgreSQL and Google Sign-In.

---

## Project Abstract

Students, educators, and engineers spend significant manual effort condensing dense textbooks, lecture recordings, and technical specifications into revision notes and self-assessment tests. **AI-Driven Documentation & Quiz Generation System** automates this workflow using Google's Gemini models (`@google/genai`), Cloud SQL for PostgreSQL with Drizzle ORM, and Firebase Authentication. Users sign in with Google, upload documents or record audio lectures, generate structured study guides, create customizable quizzes (MCQ, True/False, Fill in the Blanks), and generate explainer videos from concepts or saved documents.

---

## Key Features

1. **Google Sign-In & Per-User Isolation**: Firebase Authentication (`signInWithPopup` + server-side `firebase-admin` JWT verification) with user-scoped PostgreSQL persistence.
2. **Document Upload & Text Extraction**: Drag-and-drop upload for PDF (`pdf-parse`), DOCX (`mammoth`), and TXT files up to 10 MB; scanned-PDF detection; editable extracted text preview.
3. **AI Documentation Studio** (`gemini-4-hydrogen`):
   - Formats: *Detailed Documentation*, *Short Notes*, *Chapter-wise Notes*, *Study Materials*, *Important Questions and Answers*, *Technical Documentation*.
   - Options: *Simple English* / *Standard English* and *Detailed explanation* / *Short explanation*.
   - Built-in Markdown preview, live editor, PDF (`pdfkit`) & TXT download, print view, and clipboard copy.
4. **AI Quiz Generator & Runner** (`gemini-4-hydrogen`):
   - Question types: *MCQ*, *True or False*, *Fill in the Blanks*, or *Mixed*.
   - Difficulty: *Easy*, *Medium*, *Hard*; Question count: *5*, *10*, *15*, *20*.
   - Interactive runner with Question Navigator, optional timer, submission confirmation modal, pre-submission answer concealment, automated scoring, and on-demand deeper AI explanations.
5. **Audio Lecture Transcription** (`gemini-3.5-transcribe`):
   - Browser microphone recording with live audio level visualization, audio file upload (`.webm`, `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`), accurate transcription, history storage in PostgreSQL, and one-click handoff into Documentation or Quiz generation.
6. **AI Explainer Video Studio** (`gemini-omni-1.2-flash` via Interactions API):
   - Text-to-video generation seeded from custom prompts or saved study documents, with selectable `16:9` (Landscape) or `9:16` (Portrait) aspect ratios, duration (`5s`–`15s`), resolution (`360p`–`1080p`), authenticated video playback, and MP4 download.
7. **Dashboard & History**: PostgreSQL-backed KPIs, score progression chart, recent activity feed, searchable libraries, and full attempt review archive.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, `react-markdown`, Firebase Web SDK
- **Backend**: Node.js, Express, TypeScript (`tsx` / native Node TypeScript), `firebase-admin`
- **Database**: Cloud SQL for PostgreSQL + Drizzle ORM (`drizzle-orm`, `pg`)
- **AI Integration**: Google Gemini API (`@google/genai`)
  - `gemini-4-hydrogen` (Documentation, Quizzes, Deeper Explanations)
  - `gemini-3.5-transcribe` (Audio Transcription)
  - `gemini-omni-1.2-flash` (Text-to-Video via Interactions API)
- **Document Processing & Export**: `pdf-parse`, `mammoth`, `multer`, `pdfkit`

---

## Database Schema (Cloud SQL PostgreSQL)

Managed via Drizzle ORM (`src/db/schema.ts`):

1. `users` (`id`, `uid`, `name`, `email`, `created_at`)
2. `documents` (`id`, `user_id`, `original_filename`, `extracted_text`, `generated_content`, `document_type`, `language_style`, `explanation_depth`, `created_at`, `updated_at`)
3. `quizzes` (`id`, `user_id`, `document_id`, `title`, `difficulty`, `question_types`, `total_questions`, `created_at`)
4. `questions` (`id`, `quiz_id`, `question_text`, `question_type`, `options`, `correct_answer`, `explanation`, `difficulty`)
5. `quiz_attempts` (`id`, `user_id`, `quiz_id`, `score`, `percentage`, `correct_count`, `incorrect_count`, `unanswered_count`, `time_taken_seconds`, `completed_at`)
6. `user_answers` (`id`, `attempt_id`, `question_id`, `selected_answer`, `is_correct`)
7. `generated_videos` (`id`, `user_id`, `document_id`, `prompt`, `aspect_ratio`, `duration`, `resolution`, `mime_type`, `video_data_url`, `created_at`)
8. `audio_transcriptions` (`id`, `user_id`, `title`, `mime_type`, `transcript`, `duration_seconds`, `created_at`)

---

## REST API Reference

All `/api/*` endpoints (except `/api/health`) require `Authorization: Bearer <Firebase ID Token>`.

### Auth & Profile
- `GET /api/auth/me` — Verify Firebase token and sync/return user profile
- `PUT /api/auth/profile` — Update user display name

### Documents
- `POST /api/documents/upload` — Upload PDF/DOCX/TXT and extract text
- `POST /api/documents/generate` — Generate and save AI documentation
- `GET /api/documents` — List and filter user documents
- `GET /api/documents/:id` — Fetch full document details
- `PUT /api/documents/:id` — Save edits to document title or Markdown content
- `DELETE /api/documents/:id` — Delete a user document
- `GET /api/documents/:id/export?format=pdf|txt` — Download formatted PDF or TXT

### Quizzes
- `POST /api/quizzes/generate` — Generate and store an AI quiz
- `GET /api/quizzes` — List user quizzes with attempt counts and best scores
- `GET /api/quizzes/:id` — Fetch quiz questions (omits answers before submission)
- `POST /api/quizzes/:id/submit` — Evaluate answers, persist attempt, return explanations
- `GET /api/quizzes/:id/attempts` — List attempts for a specific quiz
- `GET /api/quizzes/attempts/:attemptId` — Review a past quiz attempt
- `POST /api/quizzes/:id/explain` — Generate deeper AI explanation for a question
- `DELETE /api/quizzes/:id` — Delete a quiz and its attempts

### Audio & Video
- `POST /api/audio/transcribe` — Transcribe recorded or uploaded audio via `gemini-3.5-transcribe`
- `GET /api/audio` — List user audio transcriptions
- `DELETE /api/audio/:id` — Delete an audio transcription
- `POST /api/videos/generate` — Generate explainer video via `gemini-omni-1.2-flash` (`16:9` or `9:16`)
- `GET /api/videos` — List user generated videos
- `GET /api/videos/:id/stream` — Stream generated MP4 bytes
- `DELETE /api/videos/:id` — Delete a generated video

### Dashboard
- `GET /api/dashboard/stats` — Aggregate metrics & score trend
- `GET /api/dashboard/recent-activity` — Recent documents, quizzes, and activity feed

---

## Verification

```bash
node --test tests/api.test.ts
npm run lint
npm run build
```
