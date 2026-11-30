import PDFDocument from 'pdfkit';

export interface PdfExportOptions {
  title: string;
  documentType: string;
  languageStyle: string;
  explanationDepth: string;
  generatedContent: string;
  createdAt: string;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

export function generateDocumentPdfBuffer(options: PdfExportOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 64, bottom: 64, left: 56, right: 56 },
        bufferPages: true,
        info: {
          Title: options.title,
          Author: 'AI-Driven Documentation & Quiz Generation System',
          Subject: options.documentType,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err: Error) => reject(err));

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const formattedDate = new Date(options.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      // Header Banner
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#4F46E5')
        .text('AI-DRIVEN DOCUMENTATION & QUIZ GENERATION SYSTEM', {
          width: pageWidth,
        });

      doc.moveDown(0.35);

      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor('#0F172A')
        .text(options.title, {
          width: pageWidth,
        });

      doc.moveDown(0.35);

      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#64748B')
        .text(
          `Format: ${options.documentType}   |   Style: ${options.languageStyle}   |   Depth: ${options.explanationDepth}   |   Generated: ${formattedDate}`,
          { width: pageWidth }
        );

      doc.moveDown(0.6);
      doc
        .moveTo(doc.page.margins.left, doc.y)
        .lineTo(doc.page.width - doc.page.margins.right, doc.y)
        .strokeColor('#E2E8F0')
        .lineWidth(1)
        .stroke();

      doc.moveDown(0.9);

      const lines = options.generatedContent.replace(/\r\n/g, '\n').split('\n');
      let inCodeBlock = false;

      for (const rawLine of lines) {
        const line = rawLine.trimEnd();

        if (line.trim().startsWith('```')) {
          inCodeBlock = !inCodeBlock;
          doc.moveDown(0.3);
          continue;
        }

        if (inCodeBlock) {
          doc
            .font('Courier')
            .fontSize(9.5)
            .fillColor('#1E293B')
            .text(line || ' ', {
              width: pageWidth - 16,
              indent: 12,
              lineGap: 2,
            });
          continue;
        }

        if (!line.trim()) {
          doc.moveDown(0.45);
          continue;
        }

        // H1
        if (/^#\s+/.test(line)) {
          const text = stripInlineMarkdown(line.replace(/^#\s+/, ''));
          doc.moveDown(0.5);
          doc
            .font('Helvetica-Bold')
            .fontSize(16)
            .fillColor('#0F172A')
            .text(text, { width: pageWidth, lineGap: 3 });
          doc.moveDown(0.25);
          continue;
        }

        // H2
        if (/^##\s+/.test(line)) {
          const text = stripInlineMarkdown(line.replace(/^##\s+/, ''));
          doc.moveDown(0.55);
          doc
            .font('Helvetica-Bold')
            .fontSize(13.5)
            .fillColor('#1E1B4B')
            .text(text, { width: pageWidth, lineGap: 2 });
          doc.moveDown(0.2);
          continue;
        }

        // H3 / H4
        if (/^#{3,4}\s+/.test(line)) {
          const text = stripInlineMarkdown(line.replace(/^#{3,4}\s+/, ''));
          doc.moveDown(0.35);
          doc
            .font('Helvetica-Bold')
            .fontSize(11.5)
            .fillColor('#334155')
            .text(text, { width: pageWidth, lineGap: 2 });
          doc.moveDown(0.15);
          continue;
        }

        // Horizontal rule
        if (/^[-*_]{3,}$/.test(line.trim())) {
          doc.moveDown(0.4);
          doc
            .moveTo(doc.page.margins.left, doc.y)
            .lineTo(doc.page.width - doc.page.margins.right, doc.y)
            .strokeColor('#E2E8F0')
            .lineWidth(0.75)
            .stroke();
          doc.moveDown(0.4);
          continue;
        }

        // Bullet list item
        if (/^\s*[-*+]\s+/.test(line)) {
          const indentLevel = Math.min(3, Math.floor((line.match(/^\s*/)?.[0].length ?? 0) / 2));
          const text = stripInlineMarkdown(line.replace(/^\s*[-*+]\s+/, ''));
          doc
            .font('Helvetica')
            .fontSize(10.5)
            .fillColor('#1E293B')
            .text(`•  ${text}`, doc.page.margins.left + 12 + indentLevel * 12, doc.y, {
              width: pageWidth - 12 - indentLevel * 12,
              lineGap: 3,
            });
          doc.moveDown(0.15);
          continue;
        }

        // Numbered list item
        const numberedMatch = /^\s*(\d+\.)\s+(.*)$/.exec(line);
        if (numberedMatch) {
          const text = stripInlineMarkdown(numberedMatch[2]);
          doc
            .font('Helvetica')
            .fontSize(10.5)
            .fillColor('#1E293B')
            .text(`${numberedMatch[1]}  ${text}`, doc.page.margins.left + 10, doc.y, {
              width: pageWidth - 10,
              lineGap: 3,
            });
          doc.moveDown(0.15);
          continue;
        }

        // Blockquote
        if (/^>\s+/.test(line)) {
          const text = stripInlineMarkdown(line.replace(/^>\s+/, ''));
          doc
            .font('Helvetica-Oblique')
            .fontSize(10.5)
            .fillColor('#475569')
            .text(text, doc.page.margins.left + 14, doc.y, {
              width: pageWidth - 14,
              lineGap: 3,
            });
          doc.moveDown(0.2);
          continue;
        }

        // Standard paragraph
        doc
          .font('Helvetica')
          .fontSize(10.5)
          .fillColor('#1E293B')
          .text(stripInlineMarkdown(line), doc.page.margins.left, doc.y, {
            width: pageWidth,
            lineGap: 3.5,
          });
        doc.moveDown(0.2);
      }

      // Add page numbers & footer on every buffered page
      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        const footerY = doc.page.height - 42;
        doc
          .moveTo(doc.page.margins.left, footerY - 8)
          .lineTo(doc.page.width - doc.page.margins.right, footerY - 8)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();

        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#64748B')
          .text(
            'AI-Driven Documentation & Quiz Generation System',
            doc.page.margins.left,
            footerY,
            { width: pageWidth * 0.65, lineBreak: false }
          );

        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#64748B')
          .text(
            `Page ${i + 1} of ${range.count}`,
            doc.page.margins.left,
            footerY,
            { width: pageWidth, align: 'right', lineBreak: false }
          );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
