import { Router, type Response } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import {
  ExtractionError,
  MAX_FILE_SIZE_BYTES,
  extractTextFromBuffer,
  sanitizeFilename,
} from '../extract.ts';
import {
  AIServiceError,
  DOCUMENTATION_FORMATS,
  EXPLANATION_DEPTHS,
  LANGUAGE_STYLES,
  generateStructuredDocumentation,
  type DocumentationFormat,
  type ExplanationDepth,
  type LanguageStyle,
} from '../gemini.ts';
import { generateDocumentPdfBuffer } from '../pdfExport.ts';
import {
  createDocumentRecord,
  deleteUserDocument,
  getUserDocumentById,
  listUserDocuments,
  updateUserDocument,
} from '../../src/db/repositories.ts';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

router.use(requireAuth);

router.post('/upload', (req: AuthenticatedRequest, res: Response) => {
  upload.single('file')(req, res, async (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File exceeds the maximum allowed size of 10 MB.' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Failed to read uploaded file.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT file to upload.' });
      return;
    }

    try {
      const extracted = await extractTextFromBuffer(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      res.json(extracted);
    } catch (extractErr) {
      if (extractErr instanceof ExtractionError) {
        res.status(extractErr.statusCode).json({ error: extractErr.message });
        return;
      }
      res.status(500).json({ error: 'Unexpected error while extracting text from file.' });
    }
  });
});

router.post('/generate', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText.trim() : '';
  const originalFilename =
    typeof req.body?.originalFilename === 'string' && req.body.originalFilename.trim()
      ? sanitizeFilename(req.body.originalFilename.trim())
      : 'Pasted Notes';
  const titleHint = typeof req.body?.title === 'string' ? req.body.title.trim() : '';

  const format = req.body?.documentType as DocumentationFormat;
  const languageStyle = (req.body?.languageStyle as LanguageStyle) || 'Standard English';
  const explanationDepth =
    (req.body?.explanationDepth as ExplanationDepth) || 'Detailed explanation';

  if (sourceText.length < 30) {
    res.status(400).json({
      error: 'Please provide at least 30 characters of source text before generating documentation.',
    });
    return;
  }

  if (!DOCUMENTATION_FORMATS.includes(format)) {
    res.status(400).json({ error: 'Invalid documentation format selected.' });
    return;
  }

  if (!LANGUAGE_STYLES.includes(languageStyle)) {
    res.status(400).json({ error: 'Invalid language style selected.' });
    return;
  }

  if (!EXPLANATION_DEPTHS.includes(explanationDepth)) {
    res.status(400).json({ error: 'Invalid explanation depth selected.' });
    return;
  }

  try {
    const generatedContent = await generateStructuredDocumentation({
      sourceText,
      format,
      languageStyle,
      explanationDepth,
      titleHint: titleHint || undefined,
    });

    const displayName = titleHint || originalFilename;
    const saved = await createDocumentRecord({
      userId,
      originalFilename: displayName,
      extractedText: sourceText,
      generatedContent,
      documentType: format,
      languageStyle,
      explanationDepth,
    });

    res.status(201).json({
      document: {
        id: saved.id,
        user_id: saved.userId,
        original_filename: saved.originalFilename,
        extracted_text: saved.extractedText,
        generated_content: saved.generatedContent,
        document_type: saved.documentType,
        language_style: saved.languageStyle,
        explanation_depth: saved.explanationDepth,
        created_at: saved.createdAt.toISOString(),
        updated_at: saved.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate documentation.',
    });
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';

  try {
    const documents = await listUserDocuments({
      userId,
      search: search || undefined,
      typeFilter: typeFilter || undefined,
    });
    res.json({ documents });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load documents.',
    });
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const doc = await getUserDocumentById(docId, userId);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: doc });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load document.',
    });
  }
});

router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  const title =
    typeof req.body?.original_filename === 'string' ? req.body.original_filename.trim() : undefined;
  const generatedContent =
    typeof req.body?.generated_content === 'string' ? req.body.generated_content : undefined;

  if (generatedContent !== undefined && generatedContent.trim().length === 0) {
    res.status(400).json({ error: 'Document content cannot be empty.' });
    return;
  }

  if (title !== undefined && title.length === 0) {
    res.status(400).json({ error: 'Document title cannot be empty.' });
    return;
  }

  try {
    const updated = await updateUserDocument(docId, userId, {
      originalFilename: title,
      generatedContent,
    });
    if (!updated) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: updated });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update document.',
    });
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const docId = Number(req.params.id);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const deleted = await deleteUserDocument(docId, userId);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ message: 'Document deleted successfully.' });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to delete document.',
    });
  }
});

router.get('/:id/export', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const docId = Number(req.params.id);
  const format = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'pdf';

  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const doc = await getUserDocumentById(docId, userId);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const baseFilename = sanitizeFilename(doc.original_filename.replace(/\.[^.]+$/, ''));

    if (format === 'txt') {
      const header = [
        doc.original_filename,
        `Format: ${doc.document_type} | Style: ${doc.language_style} | Depth: ${doc.explanation_depth}`,
        `Generated: ${new Date(doc.created_at).toLocaleString('en-US')}`,
        '='.repeat(72),
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.txt"`);
      res.send(header + doc.generated_content);
      return;
    }

    if (format === 'pdf') {
      const pdfBuffer = await generateDocumentPdfBuffer({
        title: doc.original_filename,
        documentType: doc.document_type,
        languageStyle: doc.language_style,
        explanationDepth: doc.explanation_depth,
        generatedContent: doc.generated_content,
        createdAt: doc.created_at,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.pdf"`);
      res.send(pdfBuffer);
      return;
    }

    res.status(400).json({ error: 'Invalid export format. Use "pdf" or "txt".' });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate export.',
    });
  }
});

export default router;
