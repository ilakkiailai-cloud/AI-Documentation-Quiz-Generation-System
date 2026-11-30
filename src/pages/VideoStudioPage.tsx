import React, { useEffect, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Monitor,
  Smartphone,
  Trash2,
  Video,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ApiError, documentsApi, videosApi } from '../services/api';
import type {
  DocumentItem,
  GeneratedVideoItem,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
} from '../types';

const DURATIONS: VideoDuration[] = ['5s', '8s', '10s', '12s', '15s'];
const RESOLUTIONS: VideoResolution[] = ['360p', '720p', '1080p'];

export function VideoStudioPage() {
  const [savedDocs, setSavedDocs] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | ''>('');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [duration, setDuration] = useState<VideoDuration>('10s');
  const [resolution, setResolution] = useState<VideoResolution>('720p');

  const [generating, setGenerating] = useState(false);
  const [videos, setVideos] = useState<GeneratedVideoItem[]>([]);
  const [activeVideo, setActiveVideo] = useState<GeneratedVideoItem | null>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);
  const [loadingList, setLoadingList] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<GeneratedVideoItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([videosApi.list(), documentsApi.list()])
      .then(([vidRes, docRes]) => {
        if (!active) return;
        setVideos(vidRes.videos);
        setSavedDocs(docRes.documents);
        if (vidRes.videos.length > 0) {
          setActiveVideo(vidRes.videos[0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load video studio data.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Load authenticated video stream blob when selecting a saved video
  useEffect(() => {
    if (!activeVideo) {
      setActiveVideoUrl(null);
      return;
    }

    if (activeVideo.video_data_url) {
      setActiveVideoUrl(activeVideo.video_data_url);
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;
    setLoadingStream(true);

    videosApi
      .fetchBlobUrl(activeVideo.id)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdObjectUrl = blobUrl;
        setActiveVideoUrl(blobUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to stream saved video.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStream(false);
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [activeVideo]);

  const handleUseDocumentTopic = async (docId: number) => {
    setSelectedDocId(docId);
    try {
      const { document } = await documentsApi.get(docId);
      const snippet = (document.generated_content || document.extracted_text || '')
        .replace(/[#*_`>\n]+/g, ' ')
        .trim()
        .slice(0, 260);
      setPrompt(
        `Clean educational 3D explainer animation illustrating "${document.original_filename}": ${snippet}`
      );
    } catch {
      // ignore
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (prompt.trim().length < 10) {
      setError('Please describe the video scene in at least 10 characters.');
      return;
    }

    setGenerating(true);
    try {
      const { video } = await videosApi.generate({
        prompt: prompt.trim(),
        aspectRatio,
        duration,
        resolution,
        documentId: selectedDocId ? Number(selectedDocId) : null,
      });
      setVideos((prev) => [video, ...prev]);
      setActiveVideo(video);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to generate video.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!activeVideoUrl || !activeVideo) return;
    const link = document.createElement('a');
    link.href = activeVideoUrl;
    link.download = `explainer-video-${activeVideo.id}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await videosApi.delete(deleteTarget.id);
      const remaining = videos.filter((v) => v.id !== deleteTarget.id);
      setVideos(remaining);
      if (activeVideo?.id === deleteTarget.id) {
        setActiveVideo(remaining[0] ?? null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete video.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Text-to-Video Explainer Studio
        </h1>
        <p className="text-sm text-slate-600">
          Generate short concept explainer videos from text prompts or saved study materials in 16:9 landscape or 9:16 portrait format.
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
        {/* Video Prompt & Config */}
        <form
          onSubmit={handleGenerate}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-5"
        >
          <h2 className="font-display text-base font-semibold text-slate-900">
            1. Video Prompt &amp; Format
          </h2>

          {savedDocs.length > 0 && (
            <div>
              <label htmlFor="video-doc-seed" className="block text-xs font-medium text-slate-700 mb-1.5">
                Optional: Base Prompt on Saved Document
              </label>
              <select
                id="video-doc-seed"
                value={selectedDocId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setSelectedDocId('');
                  } else {
                    void handleUseDocumentTopic(Number(val));
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Write custom prompt manually</option>
                {savedDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.original_filename}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="video-prompt" className="block text-xs font-medium text-slate-700 mb-1.5">
              Video Scene Description
            </label>
            <textarea
              id="video-prompt"
              rows={5}
              required
              minLength={10}
              maxLength={2000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Clean isometric scientific animation showing how packets travel across routers on a network, crisp studio lighting, smooth camera orbit..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Aspect Ratio
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAspectRatio('16:9')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  aspectRatio === '16:9'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Monitor className="h-4 w-4" />
                16:9 Landscape
              </button>
              <button
                type="button"
                onClick={() => setAspectRatio('9:16')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  aspectRatio === '9:16'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                9:16 Portrait
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="video-duration" className="block text-xs font-medium text-slate-700 mb-1.5">
                Duration
              </label>
              <select
                id="video-duration"
                value={duration}
                onChange={(e) => setDuration(e.target.value as VideoDuration)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="video-resolution" className="block text-xs font-medium text-slate-700 mb-1.5">
                Resolution
              </label>
              <select
                id="video-resolution"
                value={resolution}
                onChange={(e) => setResolution(e.target.value as VideoResolution)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {RESOLUTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating Video (may take up to 1–2 min)...
              </>
            ) : (
              <>
                <Video className="h-4 w-4" />
                Generate Explainer Video
              </>
            )}
          </button>
        </form>

        {/* Video Player & Saved Library */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Video Preview &amp; Library
              </h2>
              <p className="text-xs text-slate-500">
                Play or download generated clips stored in your Cloud SQL workspace
              </p>
            </div>
            {activeVideoUrl && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download MP4
              </button>
            )}
          </div>

          {loadingStream ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : activeVideo && activeVideoUrl ? (
            <div className="space-y-3">
              <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-950 p-3">
                <video
                  key={activeVideo.id}
                  src={activeVideoUrl}
                  controls
                  className={
                    activeVideo.aspect_ratio === '9:16'
                      ? 'max-h-[420px] rounded-lg'
                      : 'w-full max-h-[380px] rounded-lg'
                  }
                />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900">{activeVideo.prompt}</p>
                <p className="text-xs text-slate-500">
                  {activeVideo.aspect_ratio} · {activeVideo.duration} · {activeVideo.resolution} ·{' '}
                  {new Date(activeVideo.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-12 text-center">
              <Film className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No videos generated yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Describe a visual concept on the left and choose 16:9 or 9:16 to render your first video.
              </p>
            </div>
          )}

          {/* Saved Videos List */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Generated Video History
            </h3>

            {loadingList ? (
              <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
            ) : videos.length === 0 ? (
              <p className="text-xs text-slate-500">
                Generated videos will appear here for playback and download.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {videos.map((v) => (
                  <div
                    key={v.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      activeVideo?.id === v.id ? 'bg-indigo-50/40' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveVideo(v)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">{v.prompt}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {v.aspect_ratio} · {v.duration} · {v.resolution}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(v)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                      aria-label="Delete video"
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
        title="Delete Video?"
        description="Are you sure you want to permanently remove this generated explainer video?"
        confirmLabel="Delete Video"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
