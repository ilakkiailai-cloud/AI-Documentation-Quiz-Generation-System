import path from 'path';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/octet-stream', // some browsers send octet-stream for .docx or .txt
]);

export interface ExtractionResult {
  filename: string;
  extension: string;
  extractedText: string;
  wordCount: number;
  charCount: number;
  pageCount?: number;
}

export class ExtractionError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ExtractionError';
    this.statusCode = statusCode;
  }
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'document.txt').replace(/[^\w.\- ]+/g, '_').trim();
  return base || 'document.txt';
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<ExtractionResult> {
  if (!buffer || buffer.length === 0) {
    throw new ExtractionError('The uploaded file is empty.', 400);
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ExtractionError('File exceeds the maximum allowed size of 10 MB.', 413);
  }

  const safeName = sanitizeFilename(originalName);
  const ext = path.extname(safeName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new ExtractionError(
      'Unsupported file format. Please upload a PDF (.pdf), Word (.docx), or Plain Text (.txt) file.',
      400
    );
  }

  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new ExtractionError(
      `Invalid file MIME type (${mimeType}). Only PDF, DOCX, and TXT files are accepted.`,
      400
    );
  }

  let rawText = '';
  let pageCount: number | undefined;

  if (ext === '.pdf') {
    // Verify PDF magic header (%PDF-)
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new ExtractionError('The uploaded file does not appear to be a valid PDF document.', 400);
    }

    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      rawText = (result.text ?? '').trim();
      pageCount = result.total;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse PDF file.';
      if (msg.toLowerCase().includes('password')) {
        throw new ExtractionError(
          'This PDF is password-protected. Please unlock the PDF or paste its text manually.',
          422
        );
      }
      throw new ExtractionError(
        'Could not extract text from the uploaded PDF. The file may be corrupted or encrypted.',
        422
      );
    } finally {
      await parser.destroy().catch(() => {});
    }

    // Detect scanned / image-only PDFs
    const meaningfulChars = rawText.replace(/\s+/g, '');
    if (meaningfulChars.length < 30) {
      throw new ExtractionError(
        'This PDF appears to be scanned or image-based with no selectable text. OCR is not supported in the current version. Please upload a text-based PDF, DOCX, TXT file, or paste your content manually.',
        422
      );
    }
  } else if (ext === '.docx') {
    // Verify ZIP/OOXML magic bytes (PK\x03\x04)
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new ExtractionError('The uploaded file does not appear to be a valid DOCX document.', 400);
    }

    try {
      const result = await mammoth.extractRawText({ buffer });
      rawText = (result.value ?? '').trim();
    } catch {
      throw new ExtractionError('Could not extract text from the uploaded DOCX file.', 422);
    }

    if (rawText.replace(/\s+/g, '').length < 10) {
      throw new ExtractionError(
        'No readable text was found inside the uploaded DOCX file. Please check the document or paste text manually.',
        422
      );
    }
  } else if (ext === '.txt') {
    // Reject binary files masquerading as .txt (check for null bytes in sample)
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
    if (sample.includes(0x00)) {
      throw new ExtractionError('The uploaded TXT file contains binary data and cannot be processed.', 400);
    }

    rawText = buffer.toString('utf8').replace(/^\uFEFF/, '').trim();
    if (rawText.replace(/\s+/g, '').length < 10) {
      throw new ExtractionError('The uploaded TXT file has too little text to process.', 400);
    }
  }

  // Normalize excessive blank lines while preserving paragraph structure
  const normalizedText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  const words = normalizedText.split(/\s+/).filter(Boolean);

  return {
    filename: safeName,
    extension: ext,
    extractedText: normalizedText,
    wordCount: words.length,
    charCount: normalizedText.length,
    pageCount,
  };
}
