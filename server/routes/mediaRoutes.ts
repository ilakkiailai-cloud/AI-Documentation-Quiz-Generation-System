import { Router, type Response } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import {
  AIServiceError,
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATIONS,
  VIDEO_RESOLUTIONS,
  generateVideoFromText,
  transcribeAudioBuffer,
  type VideoAspectRatio,
  type VideoDuration,
  type VideoResolution,
} from '../gemini.ts';
import {
  createGeneratedVideoRecord,
  createTranscriptionRecord,
  deleteUserTranscription,
  deleteUserVideo,
  getUserDocumentById,
  getUserVideoById,
  listUserTranscriptions,
  listUserVideos,
} from '../../src/db/repositories.ts';

export const videoRouter = Router();
export const audioRouter = Router();

videoRouter.use(requireAuth);
audioRouter.use(requireAuth);

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
  'audio/x-m4a',
  'video/webm', // Chrome/Edge MediaRecorder sometimes labels audio-only webm as video/webm
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
  },
});

// ==================== TEXT-TO-VIDEO ROUTES (/api/videos) ====================

videoRouter.post('/generate', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const aspectRatio = (req.body?.aspectRatio || '16:9') as VideoAspectRatio;
  const duration = (req.body?.duration || '10s') as VideoDuration;
  const resolution = (req.body?.resolution || '720p') as VideoResolution;
  const documentId = req.body?.documentId ? Number(req.body.documentId) : null;

  if (prompt.length < 10 || prompt.length > 2000) {
    res.status(400).json({
      error: 'Please enter a descriptive video prompt between 10 and 2000 characters.',
    });
    return;
  }

  if (!VIDEO_ASPECT_RATIOS.includes(aspectRatio)) {
    res.status(400).json({ error: 'Aspect ratio must be either 16:9 (landscape) or 9:16 (portrait).' });
    return;
  }

  if (!VIDEO_DURATIONS.includes(duration)) {
    res.status(400).json({ error: 'Invalid video duration selected.' });
    return;
  }

  if (!VIDEO_RESOLUTIONS.includes(resolution)) {
    res.status(400).json({ error: 'Invalid video resolution selected.' });
    return;
  }

  try {
    if (documentId !== null) {
      if (!Number.isInteger(documentId) || documentId <= 0) {
        res.status(400).json({ error: 'Invalid source document ID.' });
        return;
      }
      const doc = await getUserDocumentById(documentId, userId);
      if (!doc) {
        res.status(404).json({ error: 'Source document not found.' });
        return;
      }
    }

    const { videoBase64, mimeType } = await generateVideoFromText({
      prompt,
      aspectRatio,
      duration,
      resolution,
    });

    const saved = await createGeneratedVideoRecord({
      userId,
      documentId,
      prompt,
      aspectRatio,
      duration,
      resolution,
      mimeType,
      videoBase64,
    });

    res.status(201).json({ video: saved });
  } catch (err) {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate video.',
    });
  }
});

videoRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const videos = await listUserVideos(req.user!.id);
    res.json({ videos });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load videos.',
    });
  }
});

videoRouter.get('/:id/stream', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const videoId = Number(req.params.id);
  if (!Number.isInteger(videoId) || videoId <= 0) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  try {
    const video = await getUserVideoById(videoId, userId);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }

    const buffer = Buffer.from(video.video_base64, 'base64');
    res.setHeader('Content-Type', video.mime_type || 'video/mp4');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to stream video.',
    });
  }
});

videoRouter.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const videoId = Number(req.params.id);
  if (!Number.isInteger(videoId) || videoId <= 0) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  try {
    const deleted = await deleteUserVideo(videoId, userId);
    if (!deleted) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    res.json({ message: 'Video deleted successfully.' });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete video.',
    });
  }
});

// ==================== AUDIO TRANSCRIPTION ROUTES (/api/audio) ====================

audioRouter.post('/transcribe', (req: AuthenticatedRequest, res: Response) => {
  audioUpload.single('audio')(req, res, async (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Audio recording exceeds the 25 MB limit.' });
        return;
      }
      res.status(400).json({ error: `Audio upload error: ${err.message}` });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Failed to receive audio upload.' });
      return;
    }

    if (!req.file || req.file.buffer.length === 0) {
      res.status(400).json({ error: 'Please record or select a non-empty audio file.' });
      return;
    }

    const baseMime = req.file.mimetype.split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      res.status(400).json({
        error: `Unsupported audio format (${baseMime}). Use WebM, MP3, MP4, WAV, or OGG.`,
      });
      return;
    }

    const normalizedMime = baseMime === 'video/webm' ? 'audio/webm' : baseMime;
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 120)
        : `Voice Note — ${new Date().toLocaleDateString('en-US')}`;
    const durationSeconds = Math.max(0, Math.round(Number(req.body?.durationSeconds) || 0));
    const contextHint =
      typeof req.body?.contextHint === 'string' ? req.body.contextHint.trim().slice(0, 200) : '';

    try {
      const transcript = await transcribeAudioBuffer({
        audioBuffer: req.file.buffer,
        mimeType: normalizedMime,
        contextHint: contextHint || undefined,
      });

      const saved = await createTranscriptionRecord({
        userId: req.user!.id,
        title,
        mimeType: normalizedMime,
        transcript,
        durationSeconds,
      });

      res.status(201).json({ transcription: saved });
    } catch (transcribeErr) {
      if (transcribeErr instanceof AIServiceError) {
        res.status(transcribeErr.statusCode).json({ error: transcribeErr.message });
        return;
      }
      res.status(500).json({
        error:
          transcribeErr instanceof Error
            ? transcribeErr.message
            : 'Failed to transcribe audio.',
      });
    }
  });
});

audioRouter.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const transcriptions = await listUserTranscriptions(req.user!.id);
    res.json({ transcriptions });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load transcriptions.',
    });
  }
});

audioRouter.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const transcriptionId = Number(req.params.id);
  if (!Number.isInteger(transcriptionId) || transcriptionId <= 0) {
    res.status(400).json({ error: 'Invalid transcription ID.' });
    return;
  }

  try {
    const deleted = await deleteUserTranscription(transcriptionId, userId);
    if (!deleted) {
      res.status(404).json({ error: 'Transcription not found.' });
      return;
    }
    res.json({ message: 'Transcription deleted successfully.' });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete transcription.',
    });
  }
});
