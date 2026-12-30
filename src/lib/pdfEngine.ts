import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export interface PdfSearchMatch {
  page: number;
  snippet: string;
  count: number;
}

export async function loadPdfJsDoc(
  bytes: Uint8Array,
  password?: string
): Promise<pdfjsLib.PDFDocumentProxy> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const task = pdfjsLib.getDocument({
    data: copy,
    password: password || undefined,
    useSystemFonts: true,
  });
  return task.promise;
}

export async function destroyPdfDoc(doc: pdfjsLib.PDFDocumentProxy | null | undefined): Promise<void> {
  if (!doc) return;
  try {
    const maybe = doc as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    if (typeof maybe.destroy === 'function') {
      await maybe.destroy();
    } else if (typeof maybe.cleanup === 'function') {
      await maybe.cleanup();
    }
  } catch {
    // ignore cleanup errors
  }
}

export async function renderPageToCanvas(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.25,
  viewRotation = 0
): Promise<{ width: number; height: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale, rotation: viewRotation });
  const renderViewport = page.getViewport({ scale: scale * dpr, rotation: viewRotation });

  canvas.width = Math.max(1, Math.floor(renderViewport.width));
  canvas.height = Math.max(1, Math.floor(renderViewport.height));
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas rendering context.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  }).promise;

  return { width: viewport.width, height: viewport.height };
}

export async function generateThumbnailDataUrl(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber = 1,
  targetWidth = 280
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = targetWidth / Math.max(baseViewport.width, 1);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas.toDataURL('image/jpeg', 0.72);
}

export async function inspectPdfBytes(bytes: Uint8Array): Promise<{
  pageCount: number;
  thumbnailDataUrl: string;
}> {
  let doc: pdfjsLib.PDFDocumentProxy | null = null;
  try {
    doc = await loadPdfJsDoc(bytes);
    const pageCount = doc.numPages;
    const thumbnailDataUrl = await generateThumbnailDataUrl(doc, 1, 280).catch(() => '');
    return { pageCount, thumbnailDataUrl };
  } catch (err) {
    // If password protected or non-standard, fallback safely with 1/0 count check
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('password')) {
      throw new Error('PASSWORD_REQUIRED');
    }
    throw err;
  } finally {
    await destroyPdfDoc(doc);
  }
}

export async function extractTextByPage(
  bytes: Uint8Array,
  maxPages = 150
): Promise<Array<{ page: number; text: string; lines: string[] }>> {
  const doc = await loadPdfJsDoc(bytes);
  try {
    const count = Math.min(doc.numPages, maxPages);
    const pages: Array<{ page: number; text: string; lines: string[] }> = [];
    for (let i = 1; i <= count; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const rowMap = new Map<number, Array<{ x: number; str: string }>>();

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const textItem = item as { str: string; transform: number[] };
        const str = textItem.str;
        if (!str.trim()) continue;
        const yBucket = Math.round(textItem.transform[5] / 4) * 4;
        const arr = rowMap.get(yBucket) || [];
        arr.push({ x: textItem.transform[4], str });
        rowMap.set(yBucket, arr);
      }

      const sortedRows = Array.from(rowMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) =>
          items
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .filter(Boolean);

      pages.push({
        page: i,
        lines: sortedRows,
        text: sortedRows.join('\n'),
      });
    }
    return pages;
  } finally {
    await destroyPdfDoc(doc);
  }
}

export async function extractCombinedTextForAI(bytes: Uint8Array, maxPages = 80): Promise<string> {
  const pages = await extractTextByPage(bytes, maxPages);
  return pages
    .map((p) => `[Page ${p.page}]\n${p.text || '(No selectable text detected on this page.)'}`)
    .join('\n\n')
    .slice(0, 160000);
}

export interface PdfAiPageImage {
  dataUrl: string;
  mimeType: 'image/jpeg';
  name: string;
  pageNumber: number;
}

export interface PdfAiContext {
  text: string;
  pageCount: number;
  scannedPages: number[];
  pageImages: PdfAiPageImage[];
  hasSelectableText: boolean;
}

/**
 * Extracts selectable text from a PDF and automatically renders scanned / image-based
 * pages (with little or no selectable text) to optimized JPEG images so the multimodal
 * AI assistant can read printed text, handwriting, tables, formulas, and diagrams directly.
 */
export async function extractPdfContextForAI(
  bytes: Uint8Array,
  options?: {
    maxTextPages?: number;
    maxVisualPages?: number;
    onProgress?: (status: string) => void;
  }
): Promise<PdfAiContext> {
  const maxTextPages = options?.maxTextPages ?? 80;
  const maxVisualPages = options?.maxVisualPages ?? 6;
  const onProgress = options?.onProgress;

  const doc = await loadPdfJsDoc(bytes);
  try {
    const totalPages = doc.numPages;
    const textLimit = Math.min(totalPages, maxTextPages);
    const extracted: Array<{ page: number; text: string; isScanned: boolean }> = [];

    onProgress?.('Reading PDF...');
    for (let i = 1; i <= textLimit; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const rowMap = new Map<number, Array<{ x: number; str: string }>>();

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const textItem = item as { str: string; transform: number[] };
        const str = textItem.str;
        if (!str.trim()) continue;
        const yBucket = Math.round(textItem.transform[5] / 4) * 4;
        const arr = rowMap.get(yBucket) || [];
        arr.push({ x: textItem.transform[4], str });
        rowMap.set(yBucket, arr);
      }

      const sortedRows = Array.from(rowMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) =>
          items
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
        )
        .filter(Boolean);

      const pageText = sortedRows.join('\n').trim();
      // Pages with fewer than 50 non-whitespace characters (e.g. blank text layer,
      // scanner watermark only, or diagram/formula sheets) are read visually via Vision
      const compactLen = pageText.replace(/\s+/g, '').length;
      const isScanned = compactLen < 50;
      extracted.push({ page: i, text: pageText, isScanned });
    }

    const scannedPages = extracted.filter((p) => p.isScanned).map((p) => p.page);
    const hasSelectableText = extracted.some((p) => !p.isScanned);
    const pagesToRender = scannedPages.slice(0, maxVisualPages);
    const pageImages: PdfAiPageImage[] = [];

    if (pagesToRender.length > 0) {
      // Scale dimensions and quality adaptively so multi-page payloads stay well under Vercel's 4.5 MB limit
      const maxDim =
        pagesToRender.length <= 2 ? 1500 : pagesToRender.length <= 4 ? 1280 : 1100;
      const quality =
        pagesToRender.length <= 2 ? 0.82 : pagesToRender.length <= 4 ? 0.74 : 0.66;
      const maxTotalBase64Chars = 2_800_000;
      let usedBase64Chars = 0;

      for (let idx = 0; idx < pagesToRender.length; idx++) {
        const pageNum = pagesToRender[idx];
        onProgress?.(`Reading scanned page ${idx + 1}/${pagesToRender.length}...`);
        const page = await doc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const maxSide = Math.max(baseViewport.width, baseViewport.height, 1);
        const scale = Math.min(2.4, maxDim / maxSide);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (usedBase64Chars + dataUrl.length > maxTotalBase64Chars && quality > 0.52) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        }
        if (usedBase64Chars + dataUrl.length > maxTotalBase64Chars) {
          break;
        }
        usedBase64Chars += dataUrl.length;
        pageImages.push({
          dataUrl,
          mimeType: 'image/jpeg',
          name: `Page ${pageNum}`,
          pageNumber: pageNum,
        });
      }
    }

    const renderedPageSet = new Set(pageImages.map((img) => img.pageNumber));
    const combinedText = extracted
      .map((p) => {
        if (p.isScanned && renderedPageSet.has(p.page)) {
          const hint = p.text ? `\nPartial text layer: ${p.text}` : '';
          return `[Page ${p.page}]\n(Scanned/image page attached visually as an image — read all printed or handwritten text, equations, tables, and diagrams directly from the attached page image.)${hint}`;
        }
        if (p.isScanned) {
          return `[Page ${p.page}]\n(Scanned page beyond the ${pageImages.length} visual page image(s) attached. If needed, mention that only the first ${pageImages.length} scanned pages were analyzed visually.)`;
        }
        return `[Page ${p.page}]\n${p.text}`;
      })
      .join('\n\n')
      .slice(0, 160000);

    return {
      text: combinedText,
      pageCount: totalPages,
      scannedPages,
      pageImages,
      hasSelectableText,
    };
  } finally {
    await destroyPdfDoc(doc);
  }
}

export async function searchInsidePdf(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  query: string
): Promise<PdfSearchMatch[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches: PdfSearchMatch[] = [];
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const fullText = content.items
      .map((it) => ('str' in it ? (it as { str: string }).str : ''))
      .join(' ')
      .replace(/\s+/g, ' ');
    const lower = fullText.toLowerCase();
    let idx = lower.indexOf(q);
    if (idx === -1) continue;
    let count = 0;
    let firstIdx = idx;
    while (idx !== -1) {
      count++;
      idx = lower.indexOf(q, idx + q.length);
    }
    const start = Math.max(0, firstIdx - 36);
    const end = Math.min(fullText.length, firstIdx + q.length + 52);
    const snippet = (start > 0 ? '…' : '') + fullText.slice(start, end) + (end < fullText.length ? '…' : '');
    matches.push({ page: i, snippet, count });
  }
  return matches;
}

export function downloadBytes(
  bytes: Uint8Array | Blob,
  fileName: string,
  mimeType = 'application/pdf'
): void {
  const blob =
    bytes instanceof Blob
      ? bytes
      : new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
          type: mimeType,
        });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareOrDownloadFile(
  bytes: Uint8Array,
  fileName: string,
  mimeType = 'application/pdf'
): Promise<'shared' | 'downloaded'> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer as ArrayBuffer], fileName, { type: mimeType });
  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: fileName,
        files: [file],
      });
      return 'shared';
    } catch {
      // User cancelled or share failed; fall back silently to download if needed
      return 'shared';
    }
  }
  downloadBytes(bytes, fileName, mimeType);
  return 'downloaded';
}

export async function printPdfBytes(bytes: Uint8Array): Promise<void> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60_000);
    }
  };
}

export async function generateWelcomePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const navy = rgb(0.08, 0.1, 0.14);
  const cobalt = rgb(0.86, 0.15, 0.15);
  const muted = rgb(0.4, 0.43, 0.48);
  const lineCol = rgb(0.9, 0.91, 0.93);

  // Page 1: Executive Overview
  const p1 = doc.addPage([612, 792]);
  p1.drawText('PDFLY', { x: 56, y: 720, size: 12, font: fontBold, color: cobalt });
  p1.drawText('Welcome Guide & Reference', { x: 56, y: 678, size: 30, font: fontBold, color: navy });
  p1.drawText('A starter document demonstrating reading, annotation, conversion, and AI analysis.', {
    x: 56,
    y: 650,
    size: 12,
    font: fontRegular,
    color: muted,
  });
  p1.drawLine({ start: { x: 56, y: 628 }, end: { x: 556, y: 628 }, thickness: 1, color: lineCol });

  p1.drawText('1. Workspace Architecture', { x: 56, y: 590, size: 16, font: fontBold, color: navy });
  const intro = [
    'PDFLY processes every PDF operation directly in your browser for speed and privacy.',
    'Original PDF files remain stored locally in IndexedDB, allowing offline viewing on',
    'desktop, tablet, and Android devices. When you sign in with Google, your folder',
    'structure, starred flags, bookmarks, and reading progress synchronize with Firebase.',
  ];
  intro.forEach((l, i) => {
    p1.drawText(l, { x: 56, y: 564 - i * 19, size: 11.5, font: fontRegular, color: navy });
  });

  p1.drawText('2. Included Capabilities', { x: 56, y: 460, size: 16, font: fontBold, color: navy });
  const tableRows = [
    ['Category', 'Supported Workflows', 'Output Format'],
    ['Edit & Annotate', 'Text, highlight, underline, shapes, draw, signatures', 'PDF'],
    ['Convert', 'PDF to Word, Excel, PowerPoint, JPG/PNG, and reverse', 'DOCX / XLSX / PPTX'],
    ['Organize', 'Merge, split, extract, reorder, rotate, duplicate, compress', 'PDF / ZIP'],
    ['Security', 'AES-256 password protect, authorized unlock, permanent redact', 'Encrypted PDF'],
    ['Scanner & OCR', 'Camera capture, edge detection, searchable OCR layer', 'Searchable PDF'],
  ];

  let ty = 428;
  tableRows.forEach((row, idx) => {
    const isHeader = idx === 0;
    if (isHeader) {
      p1.drawRectangle({ x: 56, y: ty - 6, width: 500, height: 24, color: rgb(0.95, 0.96, 0.98) });
    }
    p1.drawText(row[0], { x: 64, y: ty, size: 9.5, font: isHeader ? fontBold : fontRegular, color: navy });
    p1.drawText(row[1], { x: 180, y: ty, size: 9.5, font: isHeader ? fontBold : fontRegular, color: navy });
    p1.drawText(row[2], { x: 452, y: ty, size: 9.5, font: isHeader ? fontBold : fontMono, color: isHeader ? navy : muted });
    p1.drawLine({ start: { x: 56, y: ty - 8 }, end: { x: 556, y: ty - 8 }, thickness: 0.5, color: lineCol });
    ty -= 28;
  });

  p1.drawText('Page 1 of 3', { x: 56, y: 42, size: 9, font: fontRegular, color: muted });
  p1.drawText('PDFLY – Smart PDF Tools', { x: 438, y: 42, size: 9, font: fontRegular, color: muted });

  // Page 2: Quantitative Example & Math Equation for AI Assistant Testing
  const p2 = doc.addPage([612, 792]);
  p2.drawText('3. Sample Study Note & Mathematical Model', { x: 56, y: 716, size: 16, font: fontBold, color: navy });
  const eqLines = [
    'Use the AI PDF Assistant tab to summarize this document, generate a quiz, or ask',
    'for a step-by-step explanation of the compound growth formula below:',
  ];
  eqLines.forEach((l, i) => {
    p2.drawText(l, { x: 56, y: 686 - i * 19, size: 11.5, font: fontRegular, color: navy });
  });

  p2.drawRectangle({ x: 56, y: 586, width: 500, height: 58, color: rgb(0.95, 0.96, 0.99), borderColor: lineCol, borderWidth: 1 });
  p2.drawText('A(t) = P * (1 + r / n)^(n * t)', { x: 84, y: 610, size: 15, font: fontMono, color: cobalt });
  p2.drawText('Where P = principal, r = annual nominal rate, n = compounding periods per year, t = years.', {
    x: 84,
    y: 594,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  p2.drawText('Quarterly Sample Projection (P = $10,000, r = 6%, n = 4)', {
    x: 56,
    y: 544,
    size: 12,
    font: fontBold,
    color: navy,
  });

  const projRows = [
    ['Year', 'Compounding Periods (n*t)', 'Projected Balance (USD)'],
    ['Year 1', '4', '$10,613.64'],
    ['Year 3', '12', '$11,956.18'],
    ['Year 5', '20', '$13,468.55'],
    ['Year 10', '40', '$18,140.18'],
  ];
  let py = 514;
  projRows.forEach((r, idx) => {
    const isH = idx === 0;
    p2.drawText(r[0], { x: 64, y: py, size: 10, font: isH ? fontBold : fontRegular, color: navy });
    p2.drawText(r[1], { x: 220, y: py, size: 10, font: isH ? fontBold : fontMono, color: navy });
    p2.drawText(r[2], { x: 420, y: py, size: 10, font: isH ? fontBold : fontMono, color: navy });
    p2.drawLine({ start: { x: 56, y: py - 7 }, end: { x: 556, y: py - 7 }, thickness: 0.5, color: lineCol });
    py -= 26;
  });

  p2.drawText('Try running "PDF to Excel" on this document to export these figures into a workbook.', {
    x: 56,
    y: 356,
    size: 10.5,
    font: fontRegular,
    color: muted,
  });
  p2.drawText('Page 2 of 3', { x: 56, y: 42, size: 9, font: fontRegular, color: muted });
  p2.drawText('PDFLY – Smart PDF Tools', { x: 438, y: 42, size: 9, font: fontRegular, color: muted });

  // Page 3: Security & Offline Checklist
  const p3 = doc.addPage([612, 792]);
  p3.drawText('4. Security & Privacy Standards', { x: 56, y: 716, size: 16, font: fontBold, color: navy });
  const secItems = [
    'Password Protection: Encrypt outgoing PDFs using AES-256 directly in the browser.',
    'Authorized Unlock: Remove protection when you supply the valid document password.',
    'Permanent Redaction: Redacted regions are overwritten with solid opaque blocks and',
    'can also be flattened during export so sensitive underlying text is removed.',
    'Digital Signatures: Draw, type, or upload a signature and stamp it onto any page.',
    'Offline Readiness: IndexedDB keeps your imported documents available without a network.',
  ];
  secItems.forEach((l, i) => {
    p3.drawText(l, { x: 56, y: 682 - i * 22, size: 11, font: fontRegular, color: navy });
  });

  p3.drawText('5. Keyboard & Mobile Tips', { x: 56, y: 510, size: 16, font: fontBold, color: navy });
  const tips = [
    'Use the bottom navigation bar on mobile for one-handed access to Home, Tools, Scan, AI, and Files.',
    'Toggle Dark Reading Mode inside the PDF reader to reduce eye strain at night.',
    'Bookmark key pages while reading; PDFLY automatically saves your current page.',
    'Use the Scan tab to photograph paper receipts, contracts, or textbook pages and run OCR.',
  ];
  tips.forEach((l, i) => {
    p3.drawText(l, { x: 56, y: 478 - i * 22, size: 11, font: fontRegular, color: navy });
  });

  p3.drawText('Page 3 of 3', { x: 56, y: 42, size: 9, font: fontRegular, color: muted });
  p3.drawText('PDFLY – Smart PDF Tools', { x: 438, y: 42, size: 9, font: fontRegular, color: muted });

  return doc.save();
}
