import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ApiError, documentsApi } from '../services/api';
import type { DocumentItem, NavTab } from '../types';

const FORMAT_FILTERS = [
  'All',
  'Detailed Documentation',
  'Short Notes',
  'Chapter-wise Notes',
  'Study Materials',
  'Important Questions and Answers',
  'Technical Documentation',
];

interface DocumentsPageProps {
  onOpenDocument: (docId: number) => void;
  onGenerateQuizFromDoc: (docId: number) => void;
  onNavigate: (tab: NavTab) => void;
}

export function DocumentsPage({
  onOpenDocument,
  onGenerateQuizFromDoc,
  onNavigate,
}: DocumentsPageProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { documents: list } = await documentsApi.list({
        q: search.trim() || undefined,
        type: typeFilter,
      });
      setDocuments(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDocuments();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDocuments]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete document.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            My Documents
          </h1>
          <p className="text-sm text-slate-600">
            Open, edit, export as PDF or TXT, or turn any saved document into a practice quiz.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('generate-doc')}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Document
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved documents by title or content..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FORMAT_FILTERS.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setTypeFilter(fmt)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === fmt
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No documents found
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {search || typeFilter !== 'All'
              ? 'Try clearing your search or selecting a different documentation format.'
              : 'Upload a PDF, DOCX, or TXT file to generate your first structured study document.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('generate-doc')}
            className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Create Documentation
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc.id)}
                  className="text-left font-display text-base font-semibold text-slate-900 hover:text-indigo-600 truncate block max-w-full"
                >
                  {doc.original_filename}
                </button>
                <p className="text-xs text-slate-500">
                  {doc.document_type} · {doc.language_style} · {doc.explanation_depth} · Updated{' '}
                  {new Date(doc.updated_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
                {doc.preview && (
                  <p className="text-xs text-slate-600 line-clamp-1 max-w-2xl">
                    {doc.preview.replace(/[#*_`]/g, '')}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open / Edit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void documentsApi.exportFile(doc.id, 'pdf', doc.original_filename)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => onGenerateQuizFromDoc(doc.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(doc)}
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete ${doc.original_filename}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Document?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.original_filename}"? This action cannot be undone.`}
        confirmLabel="Delete Document"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
