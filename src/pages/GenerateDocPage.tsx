import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Printer,
  Save,
  Upload,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { ApiError, documentsApi } from '../services/api';
import type {
  DocumentItem,
  DocumentationFormat,
  ExplanationDepth,
  LanguageStyle,
} from '../types';

const DOC_FORMATS: DocumentationFormat[] = [
  'Detailed Documentation',
  'Short Notes',
  'Chapter-wise Notes',
  'Study Materials',
  'Important Questions and Answers',
  'Technical Documentation',
];

const LANGUAGE_STYLES: LanguageStyle[] = ['Simple English', 'Standard English'];
const EXPLANATION_DEPTHS: ExplanationDepth[] = ['Detailed explanation', 'Short explanation'];

interface GenerateDocPageProps {
  initialDocumentId?: number | null;
  initialSourceText?: string | null;
  initialTitle?: string | null;
  onGenerateQuizFromDoc: (docId: number) => void;
}

export function GenerateDocPage({
  initialDocumentId,
  initialSourceText,
  initialTitle,
  onGenerateQuizFromDoc,
}: GenerateDocPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Source Input State
  const [sourceMode, setSourceMode] = useState<'upload' | 'paste'>('upload');
  const [uploadedFilename, setUploadedFilename] = useState<string>('');
  const [fileMeta, setFileMeta] = useState<{
    wordCount: number;
    charCount: number;
    pageCount?: number;
  } | null>(null);
  const [sourceText, setSourceText] = useState('');
  const [extracting, setExtracting] = useState(false);

  // Generation Options State
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState<DocumentationFormat>('Detailed Documentation');
  const [languageStyle, setLanguageStyle] = useState<LanguageStyle>('Standard English');
  const [explanationDepth, setExplanationDepth] =
    useState<ExplanationDepth>('Detailed explanation');

  // Output & Editing State
  const [generating, setGenerating] = useState(false);
  const [activeDocument, setActiveDocument] = useState<DocumentItem | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdits, setSavingEdits] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'txt' | null>(null);

  // Messages
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDocumentId) return;
    let active = true;
    documentsApi
      .get(initialDocumentId)
      .then(({ document }) => {
        if (!active) return;
        setActiveDocument(document);
        setEditTitle(document.original_filename);
        setEditContent(document.generated_content || '');
        setSourceText(document.extracted_text || '');
        setTitle(document.original_filename);
        setDocumentType(document.document_type);
        setLanguageStyle(document.language_style);
        setExplanationDepth(document.explanation_depth);
        setViewMode('preview');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load document.');
      });
    return () => {
      active = false;
    };
  }, [initialDocumentId]);

  useEffect(() => {
    if (!initialSourceText) return;
    setSourceMode('paste');
    setSourceText(initialSourceText);
    if (initialTitle) {
      setTitle(initialTitle);
    }
    setUploadedFilename('');
    setFileMeta(null);
    setActiveDocument(null);
    setError(null);
    setStatusMessage(
      'Audio transcript loaded into the source editor. Choose your format and generate documentation.'
    );
  }, [initialSourceText, initialTitle]);

  const validateAndUploadFile = async (file: File) => {
    setError(null);
    setStatusMessage(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setError('Unsupported file type. Please choose a PDF (.pdf), Word (.docx), or Text (.txt) file.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB size limit.');
      return;
    }

    setExtracting(true);
    try {
      const result = await documentsApi.upload(file);
      setUploadedFilename(result.filename);
      setSourceText(result.extractedText);
      setFileMeta({
        wordCount: result.wordCount,
        charCount: result.charCount,
        pageCount: result.pageCount,
      });
      if (!title.trim()) {
        setTitle(result.filename.replace(/\.[^.]+$/, ''));
      }
      setStatusMessage(
        `Extracted ${result.wordCount.toLocaleString()} words from ${result.filename}. Review the extracted text below before generating.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to extract text from file.');
    } finally {
      setExtracting(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void validateAndUploadFile(file);
    }
  };

  const handleGenerate = async () => {
    setError(null);
    setStatusMessage(null);

    if (sourceText.trim().length < 30) {
      setError('Please upload a document or paste at least 30 characters of source text.');
      return;
    }

    setGenerating(true);
    try {
      const { document } = await documentsApi.generate({
        sourceText: sourceText.trim(),
        originalFilename: uploadedFilename || title.trim() || 'Study Notes',
        title: title.trim() || undefined,
        documentType,
        languageStyle,
        explanationDepth,
      });
      setActiveDocument(document);
      setEditTitle(document.original_filename);
      setEditContent(document.generated_content || '');
      setViewMode('preview');
      setStatusMessage('Documentation generated and saved to your library.');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to generate documentation.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!activeDocument) return;
    setError(null);
    setStatusMessage(null);
    setSavingEdits(true);
    try {
      const { document } = await documentsApi.update(activeDocument.id, {
        original_filename: editTitle.trim(),
        generated_content: editContent,
      });
      setActiveDocument(document);
      setViewMode('preview');
      setStatusMessage('Changes saved to your document.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleCopy = async () => {
    const content = viewMode === 'edit' ? editContent : activeDocument?.generated_content || '';
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard access failed. Please select and copy the text manually.');
    }
  };

  const handleExport = async (format: 'pdf' | 'txt') => {
    if (!activeDocument) return;
    setError(null);
    setExporting(format);
    try {
      await documentsApi.exportFile(
        activeDocument.id,
        format,
        activeDocument.original_filename
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    setViewMode('preview');
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const currentWordCount = sourceText.trim()
    ? sourceText.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Generate Documentation
          </h1>
          <p className="text-sm text-slate-600">
            Upload PDF, DOCX, or TXT files—or paste text directly—to generate structured documentation.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="no-print rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="no-print rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {statusMessage}
        </div>
      )}

      {/* Input & Configuration Grid */}
      <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Upload / Paste & Extracted Text */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              1. Source Content
            </h2>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSourceMode('upload')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sourceMode === 'upload'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('paste')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sourceMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Paste Text
              </button>
            </div>
          </div>

          {sourceMode === 'upload' && (
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragActive(false);
              }}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-indigo-500 bg-indigo-50/50'
                  : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void validateAndUploadFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                {extracting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Upload className="h-5 w-5" />
                )}
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900">
                {extracting
                  ? 'Extracting text from file...'
                  : 'Drag and drop your file here, or browse'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports PDF (.pdf), Word (.docx), and Plain Text (.txt) up to 10 MB
              </p>
              <button
                type="button"
                disabled={extracting}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                Select File
              </button>
              {uploadedFilename && fileMeta && (
                <p className="mt-3 text-xs text-slate-600">
                  Loaded: <span className="font-semibold text-slate-900">{uploadedFilename}</span>
                  {' · '}
                  <span className="font-mono-num">{fileMeta.wordCount.toLocaleString()}</span> words
                  {fileMeta.pageCount ? ` · ${fileMeta.pageCount} pages` : ''}
                </p>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="source-text-area" className="text-xs font-medium text-slate-700">
                Extracted / Source Text Preview
              </label>
              <span className="font-mono-num text-xs text-slate-500">
                {currentWordCount.toLocaleString()} words · {sourceText.length.toLocaleString()} chars
              </span>
            </div>
            <textarea
              id="source-text-area"
              rows={9}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Extracted document text will appear here, or paste your lecture notes, article, or textbook chapter directly..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </section>

        {/* Right: Documentation Configuration */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-5 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              2. Documentation Settings
            </h2>

            <div>
              <label htmlFor="doc-title-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Document Title
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Operating Systems — Process Scheduling"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="doc-format-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Documentation Format
              </label>
              <select
                id="doc-format-select"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value as DocumentationFormat)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {DOC_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Language Style
              </span>
              <div className="grid grid-cols-2 gap-2">
                {LANGUAGE_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setLanguageStyle(style)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      languageStyle === style
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Explanation Depth
              </span>
              <div className="grid grid-cols-2 gap-2">
                {EXPLANATION_DEPTHS.map((depth) => (
                  <button
                    key={depth}
                    type="button"
                    onClick={() => setExplanationDepth(depth)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      explanationDepth === depth
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {depth}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={generating || extracting}
              onClick={handleGenerate}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Documentation...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" />
                  Generate Documentation
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Generated Documentation Workspace */}
      {activeDocument && (
        <section className="print-only-content rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="no-print flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {activeDocument.original_filename}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {activeDocument.document_type} · {activeDocument.language_style} ·{' '}
                {activeDocument.explanation_depth} · Updated{' '}
                {new Date(activeDocument.updated_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'preview'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditTitle(activeDocument.original_filename);
                    setEditContent(activeDocument.generated_content || '');
                    setViewMode('edit');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'edit'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExport('txt')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting === 'txt' ? 'Exporting...' : 'TXT'}
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting === 'pdf' ? 'Exporting...' : 'PDF'}
              </button>

              <button
                type="button"
                onClick={() => onGenerateQuizFromDoc(activeDocument.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Generate Quiz
              </button>
            </div>
          </div>

          {viewMode === 'edit' ? (
            <div className="mt-6 space-y-4">
              <div>
                <label htmlFor="edit-doc-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Document Title
                </label>
                <input
                  id="edit-doc-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label htmlFor="edit-doc-body" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Markdown Content
                </label>
                <textarea
                  id="edit-doc-body"
                  rows={18}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white p-4 font-mono text-xs leading-6 text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEdits}
                  onClick={handleSaveEdits}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEdits ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 max-w-4xl">
              <MarkdownRenderer content={activeDocument.generated_content || ''} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
