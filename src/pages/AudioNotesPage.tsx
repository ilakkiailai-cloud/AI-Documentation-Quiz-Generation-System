import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  Loader2,
  Mic,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ApiError, audioApi } from '../services/api';
import type { AudioTranscriptionItem } from '../types';

interface AudioNotesPageProps {
  onSendToDocumentation: (transcript: string, title: string) => void;
  onSendToQuiz: (transcript: string, title: string) => void;
}

export function AudioNotesPage({
  onSendToDocumentation,
  onSendToQuiz,
}: AudioNotesPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedFilename, setRecordedFilename] = useState('voice-recording.webm');

  const [title, setTitle] = useState('');
  const [contextHint, setContextHint] = useState('');
  const [transcribing, setTranscribing] = useState(false);

  const [transcriptions, setTranscriptions] = useState<AudioTranscriptionItem[]>([]);
  const [activeTranscript, setActiveTranscript] = useState<AudioTranscriptionItem | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AudioTranscriptionItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    audioApi
      .list()
      .then(({ transcriptions: list }) => {
        if (!active) return;
        setTranscriptions(list);
        if (list.length > 0) {
          setActiveTranscript(list[0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load saved transcriptions.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, [recordedUrl]);

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser. Try uploading an audio file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        const url = URL.createObjectURL(blob);
        const ext = finalMime.includes('mp4') ? 'm4a' : finalMime.includes('ogg') ? 'ogg' : 'webm';
        setRecordedBlob(blob);
        setRecordedUrl(url);
        setRecordedFilename(`voice-note.${ext}`);
      };

      // Setup Web Audio API analyser for live microphone level indicator
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }

      setElapsedSeconds(0);
      setRecordedBlob(null);
      recorder.start(250);
      setRecording(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setError('Microphone permission was denied. Please allow microphone access in your browser settings.');
      } else {
        setError('Could not access microphone. Ensure a microphone is connected or upload an audio file.');
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setRecording(false);
    setAudioLevel(0);
  };

  const handleAudioFilePick = (file: File) => {
    setError(null);
    if (file.size > 25 * 1024 * 1024) {
      setError('Audio file exceeds the 25 MB limit.');
      return;
    }
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    const url = URL.createObjectURL(file);
    setRecordedBlob(file);
    setRecordedUrl(url);
    setRecordedFilename(file.name);
    setElapsedSeconds(0);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleTranscribe = async () => {
    if (!recordedBlob) {
      setError('Please record audio with your microphone or select an audio file first.');
      return;
    }
    setError(null);
    setTranscribing(true);
    try {
      const { transcription } = await audioApi.transcribe({
        audioBlob: recordedBlob,
        filename: recordedFilename,
        title: title.trim() || `Voice Note — ${new Date().toLocaleDateString('en-US')}`,
        durationSeconds: elapsedSeconds,
        contextHint: contextHint.trim() || undefined,
      });
      setTranscriptions((prev) => [transcription, ...prev]);
      setActiveTranscript(transcription);
      setTitle('');
      setContextHint('');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to transcribe audio.'
      );
    } finally {
      setTranscribing(false);
    }
  };

  const handleCopy = async (item: AudioTranscriptionItem) => {
    try {
      await navigator.clipboard.writeText(item.transcript);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Failed to copy transcript to clipboard.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await audioApi.delete(deleteTarget.id);
      const remaining = transcriptions.filter((t) => t.id !== deleteTarget.id);
      setTranscriptions(remaining);
      if (activeTranscript?.id === deleteTarget.id) {
        setActiveTranscript(remaining[0] ?? null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete transcription.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Voice Notes &amp; Audio Transcription
        </h1>
        <p className="text-sm text-slate-600">
          Record lecture summaries or spoken study notes directly from your microphone and transcribe them into editable text.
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recorder & Controls */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            1. Record or Upload Audio
          </h2>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center space-y-4">
            <div className="flex items-center justify-center gap-3">
              {!recording ? (
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Mic className="h-4 w-4" />
                  Start Microphone Recording
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700"
                >
                  <Square className="h-4 w-4" />
                  Stop Recording ({formatDuration(elapsedSeconds)})
                </button>
              )}
            </div>

            {recording && (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-75"
                    style={{ width: `${Math.max(6, audioLevel)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600">
                  Listening via microphone · <span className="font-mono-num">{formatDuration(elapsedSeconds)}</span>
                </p>
              </div>
            )}

            {!recording && (
              <div className="pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.webm,.m4a,.ogg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAudioFilePick(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Or upload an existing audio file
                </button>
              </div>
            )}

            {recordedUrl && !recording && (
              <div className="space-y-2 border-t border-slate-200 pt-4 text-left">
                <p className="text-xs font-medium text-slate-700 truncate">
                  Ready to transcribe: {recordedFilename}
                </p>
                <audio controls src={recordedUrl} className="w-full h-9" />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="audio-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Note Title (Optional)
              </label>
              <input
                id="audio-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Data Structures Lecture Recap"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="audio-context" className="block text-xs font-medium text-slate-700 mb-1.5">
                Topic Context Hint (Optional)
              </label>
              <input
                id="audio-context"
                type="text"
                value={contextHint}
                onChange={(e) => setContextHint(e.target.value)}
                placeholder="e.g., AVL trees, database indexing, thermodynamics"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="button"
              disabled={!recordedBlob || recording || transcribing}
              onClick={() => void handleTranscribe()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {transcribing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Transcribing Audio...
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Transcribe Audio
                </>
              )}
            </button>
          </div>
        </section>

        {/* Active Transcript Viewer + Archive */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 lg:col-span-7">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              2. Transcript Output
            </h2>
            <p className="text-xs text-slate-500">
              Convert spoken transcripts directly into structured documentation or practice quizzes
            </p>
          </div>

          {activeTranscript ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                    {activeTranscript.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {new Date(activeTranscript.created_at).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {activeTranscript.duration_seconds > 0 &&
                      ` · ${formatDuration(activeTranscript.duration_seconds)}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeTranscript)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedId === activeTranscript.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === activeTranscript.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToDocumentation(activeTranscript.transcript, activeTranscript.title)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Create Docs
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToQuiz(activeTranscript.transcript, activeTranscript.title)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Generate Quiz
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                {activeTranscript.transcript}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center">
              <Mic className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No transcript selected yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Record a voice memo or upload an audio file on the left to generate a transcript.
              </p>
            </div>
          )}

          {/* Saved Transcriptions List */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Saved Transcriptions
            </h3>

            {loadingList ? (
              <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
            ) : transcriptions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Your transcribed voice notes will be saved here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {transcriptions.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      activeTranscript?.id === item.id ? 'bg-indigo-50/40' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTranscript(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 truncate">
                        {item.transcript}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Transcription?"
        description={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
