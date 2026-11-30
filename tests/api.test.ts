import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.ts';
import { generateDocumentPdfBuffer } from '../server/pdfExport.ts';
import { extractTextFromBuffer } from '../server/extract.ts';

let server: http.Server;
let baseUrl = '';

test.before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

async function apiJson(
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; data: Record<string, unknown> }> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

test('Health endpoint returns ok', async () => {
  const res = await apiJson('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'ok');
});

test('Auth protection: rejects unauthenticated access across all protected routes', async () => {
  const endpoints: Array<{ method: string; path: string }> = [
    { method: 'GET', path: '/api/auth/me' },
    { method: 'PUT', path: '/api/auth/profile' },
    { method: 'GET', path: '/api/documents' },
    { method: 'POST', path: '/api/documents/generate' },
    { method: 'GET', path: '/api/quizzes' },
    { method: 'POST', path: '/api/quizzes/generate' },
    { method: 'GET', path: '/api/dashboard/stats' },
    { method: 'GET', path: '/api/videos' },
    { method: 'POST', path: '/api/videos/generate' },
    { method: 'GET', path: '/api/audio' },
    { method: 'POST', path: '/api/audio/transcribe' },
  ];

  for (const ep of endpoints) {
    const res = await apiJson(ep.path, { method: ep.method });
    assert.equal(res.status, 401, `${ep.method} ${ep.path} should require Firebase Bearer auth`);
  }

  // Invalid Bearer token is also rejected
  const invalidTokenRes = await apiJson('/api/documents', {
    headers: { Authorization: 'Bearer not-a-valid-firebase-jwt' },
  });
  assert.equal(invalidTokenRes.status, 401);
});

test('Extraction pipeline: extracts TXT text and rejects unsupported formats or invalid PDFs', async () => {
  const txtRes = await extractTextFromBuffer(
    Buffer.from('Operating systems manage CPU scheduling, memory allocation, and file systems efficiently.'),
    'os_notes.txt',
    'text/plain'
  );
  assert.ok(txtRes.extractedText.includes('CPU scheduling'));
  assert.ok(txtRes.wordCount >= 10);

  await assert.rejects(
    () => extractTextFromBuffer(Buffer.from('#!/bin/sh\necho hi'), 'script.sh', 'text/plain'),
    /Unsupported/i
  );

  await assert.rejects(
    () => extractTextFromBuffer(Buffer.from('Not actually a PDF'), 'fake.pdf', 'application/pdf'),
    /valid PDF/i
  );
});

test('PDF Export: generates valid PDF buffer with header and multi-section Markdown', async () => {
  const pdfBuffer = await generateDocumentPdfBuffer({
    title: 'DBMS Normalization Guide',
    documentType: 'Study Materials',
    languageStyle: 'Standard English',
    explanationDepth: 'Detailed explanation',
    generatedContent:
      '# DBMS Normalization\n\n## Normal Forms\n\n- **1NF**: Atomic values\n- **2NF**: Eliminates partial dependencies\n- **3NF**: Eliminates transitive dependencies',
    createdAt: new Date().toISOString(),
  });
  assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdfBuffer.length > 500);
});
