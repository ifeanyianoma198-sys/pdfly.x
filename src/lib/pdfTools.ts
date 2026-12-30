import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import type { PdfAnnotationItem } from '../types/pdf';
import { destroyPdfDoc, loadPdfJsDoc } from './pdfEngine';

function hexToRgb(hex = '#DC2626') {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0.11, 0.31, 0.85);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

async function dataUrlToUint8(dataUrl: string): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const ab = await blob.arrayBuffer();
  return { bytes: new Uint8Array(ab), isPng: blob.type.includes('png') };
}

function readJpegExifOrientation(bytes: ArrayBuffer): number {
  const view = new DataView(bytes);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return 1;

  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    if (marker === 0xffda || marker === 0xffd9) break;

    if (marker !== 0xffe1) {
      if ((marker & 0xff00) !== 0xff00) break;
      const length = view.getUint16(offset + 2, false);
      if (length < 2) break;
      offset += 2 + length;
      continue;
    }

    const segmentLength = view.getUint16(offset + 2, false);
    const exifStart = offset + 4;
    if (
      segmentLength < 8 ||
      exifStart + 6 > view.byteLength ||
      view.getUint32(exifStart, false) !== 0x45786966 ||
      view.getUint16(exifStart + 4, false) !== 0
    ) {
      offset += 2 + segmentLength;
      continue;
    }

    const tiffStart = exifStart + 6;
    if (tiffStart + 8 > view.byteLength) return 1;
    const byteOrder = view.getUint16(tiffStart, false);
    if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return 1;
    const littleEndian = byteOrder === 0x4949;
    const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
    const ifdStart = tiffStart + ifdOffset;
    if (ifdStart + 2 > view.byteLength) return 1;

    const count = view.getUint16(ifdStart, littleEndian);
    for (let i = 0; i < count; i++) {
      const entry = ifdStart + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      if (view.getUint16(entry, littleEndian) === 0x0112) {
        const orientation = view.getUint16(entry + 8, littleEndian);
        return orientation >= 1 && orientation <= 8 ? orientation : 1;
      }
    }
    return 1;
  }
  return 1;
}

async function rasterizeImageFileToJpeg(file: File): Promise<Uint8Array> {
  const url = URL.createObjectURL(file);
  let bitmap: ImageBitmap | null = null;
  try {
    let img: CanvasImageSource;
    let naturalWidth: number;
    let naturalHeight: number;
    let orientation = 1;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file, { imageOrientation: 'none' });
      img = bitmap;
      naturalWidth = bitmap.width;
      naturalHeight = bitmap.height;
      if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
        orientation = readJpegExifOrientation(await file.arrayBuffer());
      }
    } else {
      const el = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Unable to load image ${file.name}`));
        image.src = url;
      });
      img = el;
      naturalWidth = el.naturalWidth || el.width;
      naturalHeight = el.naturalHeight || el.height;
    }

    const swapsDimensions = orientation >= 5 && orientation <= 8;
    const outputWidth = swapsDimensions ? naturalHeight : naturalWidth;
    const outputHeight = swapsDimensions ? naturalWidth : naturalHeight;
    const maxSide = 4096;
    const resizeScale = Math.min(1, maxSide / Math.max(outputWidth, outputHeight));
    const canvasWidth = Math.max(1, Math.round(outputWidth * resizeScale));
    const canvasHeight = Math.max(1, Math.round(outputHeight * resizeScale));
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sx = canvasWidth / outputWidth;
    const sy = canvasHeight / outputHeight;
    ctx.save();
    switch (orientation) {
      case 2:
        ctx.translate(canvasWidth, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
        break;
      case 3:
        ctx.translate(canvasWidth, canvasHeight);
        ctx.rotate(Math.PI);
        ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
        break;
      case 4:
        ctx.translate(0, canvasHeight);
        ctx.scale(1, -1);
        ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
        break;
      case 5:
        ctx.transform(0, sy, sx, 0, 0, 0);
        ctx.drawImage(img, 0, 0, canvasHeight, canvasWidth);
        break;
      case 6:
        ctx.transform(0, sy, -sx, 0, canvasWidth, 0);
        ctx.drawImage(img, 0, 0, canvasHeight, canvasWidth);
        break;
      case 7:
        ctx.transform(0, -sy, -sx, 0, canvasWidth, canvasHeight);
        ctx.drawImage(img, 0, 0, canvasHeight, canvasWidth);
        break;
      case 8:
        ctx.transform(0, -sy, sx, 0, 0, canvasHeight);
        ctx.drawImage(img, 0, 0, canvasHeight, canvasWidth);
        break;
      default:
        ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
        break;
    }
    ctx.restore();
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image conversion failed'))),
        'image/jpeg',
        0.92
      );
    });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(url);
  }
}

export function parsePageRanges(rangeStr: string, totalPages: number): number[] {
  const cleaned = rangeStr.trim();
  if (!cleaned) return Array.from({ length: totalPages }, (_, i) => i);
  const result: number[] = [];
  const parts = cleaned.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes('-')) {
      const [aStr, bStr] = trimmed.split('-');
      const a = parseInt(aStr.trim(), 10);
      const b = parseInt(bStr.trim(), 10);
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        const start = Math.max(1, Math.min(a, b));
        const end = Math.min(totalPages, Math.max(a, b));
        for (let i = start; i <= end; i++) {
          result.push(i - 1);
        }
      }
    } else {
      const n = parseInt(trimmed, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= totalPages) {
        result.push(n - 1);
      }
    }
  }
  return result;
}

export async function applyAnnotationsToPdf(
  bytes: Uint8Array,
  annotations: PdfAnnotationItem[],
  flattenRedactions = true
): Promise<Uint8Array> {
  const hasRedaction = annotations.some((a) => a.type === 'redact');
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.page - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const px = ann.x * pw;
    const pyTop = ann.y * ph;
    const rw = (ann.width || 0.2) * pw;
    const rh = (ann.height || 0.05) * ph;
    const py = ph - pyTop;
    const color = hexToRgb(ann.color || '#DC2626');

    if (ann.type === 'text' && ann.text) {
      const fontSize = Math.max(8, Math.min(72, ann.fontSize || 14));
      const lines = ann.text.split('\n');
      lines.forEach((line, idx) => {
        const safeLine = line
          .replace(/[–—−]/g, '-')
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/×/g, '×')
          .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
        if (!safeLine) return;
        page.drawText(safeLine, {
          x: px,
          y: py - fontSize - idx * (fontSize * 1.25),
          size: fontSize,
          font,
          color,
          opacity: ann.opacity ?? 1,
        });
      });
    } else if (ann.type === 'highlight') {
      page.drawRectangle({
        x: px,
        y: py - rh,
        width: rw,
        height: rh,
        color: hexToRgb(ann.color || '#FACC15'),
        opacity: ann.opacity ?? 0.35,
      });
    } else if (ann.type === 'underline') {
      page.drawLine({
        start: { x: px, y: py - rh },
        end: { x: px + rw, y: py - rh },
        thickness: Math.max(1.5, ann.strokeWidth || 2),
        color: hexToRgb(ann.color || '#DC2626'),
      });
    } else if (ann.type === 'rect') {
      page.drawRectangle({
        x: px,
        y: py - rh,
        width: rw,
        height: rh,
        borderColor: color,
        borderWidth: ann.strokeWidth || 2,
      });
    } else if (ann.type === 'circle') {
      page.drawEllipse({
        x: px + rw / 2,
        y: py - rh / 2,
        xScale: Math.max(2, rw / 2),
        yScale: Math.max(2, rh / 2),
        borderColor: color,
        borderWidth: ann.strokeWidth || 2,
      });
    } else if (ann.type === 'redact') {
      page.drawRectangle({
        x: px,
        y: py - rh,
        width: rw,
        height: rh,
        color: rgb(0, 0, 0),
        opacity: 1,
      });
    } else if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
      for (let i = 1; i < ann.points.length; i++) {
        const prev = ann.points[i - 1];
        const curr = ann.points[i];
        page.drawLine({
          start: { x: prev.x * pw, y: ph - prev.y * ph },
          end: { x: curr.x * pw, y: ph - curr.y * ph },
          thickness: ann.strokeWidth || 2.2,
          color,
          opacity: ann.opacity ?? 1,
        });
      }
    } else if ((ann.type === 'image' || ann.type === 'signature') && ann.imageDataUrl) {
      // Ensure WebP/GIF/SVG image data URLs convert cleanly to PNG before embedding in PDF
      let safeDataUrl = ann.imageDataUrl;
      if (!safeDataUrl.startsWith('data:image/png') && !safeDataUrl.startsWith('data:image/jpeg') && !safeDataUrl.startsWith('data:image/jpg')) {
        const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode inserted image.'));
          el.src = safeDataUrl;
        });
        const c = document.createElement('canvas');
        c.width = imgEl.naturalWidth || 400;
        c.height = imgEl.naturalHeight || 200;
        const cctx = c.getContext('2d');
        if (cctx) {
          cctx.drawImage(imgEl, 0, 0);
          safeDataUrl = c.toDataURL('image/png');
        }
      }
      const { bytes: imgBytes, isPng } = await dataUrlToUint8(safeDataUrl);
      const img = isPng ? await doc.embedPng(imgBytes) : await doc.embedJpg(imgBytes);
      // Preserve natural aspect ratio (object-contain) inside the placed bounding box
      const fitScale = Math.min(rw / Math.max(img.width, 1), rh / Math.max(img.height, 1));
      const drawW = img.width * fitScale;
      const drawH = img.height * fitScale;
      const drawX = px + (rw - drawW) / 2;
      const drawY = py - rh + (rh - drawH) / 2;
      page.drawImage(img, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
        opacity: ann.opacity ?? 1,
      });
    }
  }

  const annotatedBytes = await doc.save();

  // For true permanent redaction, rasterize redacted pages so underlying text streams cannot be copied
  if (hasRedaction && flattenRedactions) {
    const redactedPages = new Set(annotations.filter((a) => a.type === 'redact').map((a) => a.page));
    const srcJs = await loadPdfJsDoc(annotatedBytes);
    const outDoc = await PDFDocument.create();
    const copyDoc = await PDFDocument.load(annotatedBytes);

    try {
      for (let p = 1; p <= srcJs.numPages; p++) {
        if (!redactedPages.has(p)) {
          const [copied] = await outDoc.copyPages(copyDoc, [p - 1]);
          outDoc.addPage(copied);
          continue;
        }
        const jsPage = await srcJs.getPage(p);
        const vp = jsPage.getViewport({ scale: 2 });
        const origSize = copyDoc.getPage(p - 1).getSize();
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable during redaction flattening.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await jsPage.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        const jpegBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Flatten failed'))), 'image/jpeg', 0.92);
        });
        const img = await outDoc.embedJpg(new Uint8Array(await jpegBlob.arrayBuffer()));
        const newPage = outDoc.addPage([origSize.width, origSize.height]);
        newPage.drawImage(img, { x: 0, y: 0, width: origSize.width, height: origSize.height });
      }
      return outDoc.save();
    } finally {
      await destroyPdfDoc(srcJs);
    }
  }

  return annotatedBytes;
}

export async function addPageNumbersToPdf(
  bytes: Uint8Array,
  options: {
    position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-center';
    format: 'number' | 'page-x-of-y';
    startAt: number;
    fontSize: number;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, i) => {
    const { width, height } = page.getSize();
    const num = options.startAt + i;
    const label = options.format === 'page-x-of-y' ? `Page ${num} of ${options.startAt + total - 1}` : `${num}`;
    const size = Math.max(8, Math.min(24, options.fontSize || 10));
    const textWidth = font.widthOfTextAtSize(label, size);
    const margin = 28;
    let x = (width - textWidth) / 2;
    let y = margin;

    if (options.position === 'bottom-right') {
      x = width - textWidth - margin;
    } else if (options.position === 'bottom-left') {
      x = margin;
    } else if (options.position === 'top-right') {
      x = width - textWidth - margin;
      y = height - margin - size;
    } else if (options.position === 'top-center') {
      y = height - margin - size;
    }

    page.drawText(label, { x, y, size, font, color: rgb(0.32, 0.36, 0.42) });
  });

  return doc.save();
}

export async function addWatermarkToPdf(
  bytes: Uint8Array,
  options: {
    text: string;
    opacity: number;
    fontSize: number;
    angle: number;
    colorHex: string;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = hexToRgb(options.colorHex || '#DC2626');
  const text = options.text.trim() || 'CONFIDENTIAL';
  const size = Math.max(14, Math.min(120, options.fontSize || 48));

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: width / 2 - tw / 2.6,
      y: height / 2 - size / 2,
      size,
      font,
      color,
      opacity: Math.max(0.05, Math.min(0.85, options.opacity || 0.2)),
      rotate: degrees(options.angle ?? 35),
    });
  }

  return doc.save();
}

export async function mergePdfBytes(inputs: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of inputs) {
    const src = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function splitPdfBytes(
  bytes: Uint8Array,
  baseName: string,
  mode: 'every-page' | 'fixed' | 'range',
  value: string | number
): Promise<Array<{ name: string; bytes: Uint8Array }>> {
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const stem = baseName.replace(/\.pdf$/i, '');
  const outputs: Array<{ name: string; bytes: Uint8Array }> = [];

  if (mode === 'every-page') {
    for (let i = 0; i < total; i++) {
      const out = await PDFDocument.create();
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
      outputs.push({ name: `${stem}_page_${i + 1}.pdf`, bytes: await out.save() });
    }
  } else if (mode === 'fixed') {
    const step = Math.max(1, Number(value) || 1);
    let part = 1;
    for (let i = 0; i < total; i += step) {
      const end = Math.min(total, i + step);
      const idxs = Array.from({ length: end - i }, (_, k) => i + k);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, idxs);
      copied.forEach((p) => out.addPage(p));
      outputs.push({ name: `${stem}_part_${part}.pdf`, bytes: await out.save() });
      part++;
    }
  } else {
    const idxs = parsePageRanges(String(value), total);
    if (!idxs.length) throw new Error('No valid page numbers specified.');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, idxs);
    copied.forEach((p) => out.addPage(p));
    outputs.push({ name: `${stem}_split.pdf`, bytes: await out.save() });
  }
  return outputs;
}

export async function extractPdfPages(bytes: Uint8Array, pageIndices: number[]): Promise<Uint8Array> {
  if (!pageIndices.length) throw new Error('Select at least one page to extract.');
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const valid = pageIndices.filter((i) => i >= 0 && i < src.getPageCount());
  if (!valid.length) throw new Error('Selected pages are out of range.');
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function deletePdfPages(bytes: Uint8Array, deleteIndices: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const drop = new Set(deleteIndices);
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !drop.has(i));
  if (!keep.length) throw new Error('Cannot delete every page in a document.');
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keep);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function reorderPdfPages(bytes: Uint8Array, newOrder: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const valid = newOrder.filter((i) => i >= 0 && i < src.getPageCount());
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function rotatePdfPages(
  bytes: Uint8Array,
  deltaDegrees: number,
  targetIndices?: number[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    if (targetIndices && targetIndices.length > 0 && !targetIndices.includes(i)) return;
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + deltaDegrees + 360) % 360));
  });
  return doc.save();
}

export async function duplicatePdfPages(bytes: Uint8Array, indicesToDup: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const dupSet = new Set(indicesToDup);
  const seq: number[] = [];
  for (let i = 0; i < src.getPageCount(); i++) {
    seq.push(i);
    if (dupSet.has(i)) seq.push(i);
  }
  const copied = await out.copyPages(src, seq);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function compressPdfBytes(
  bytes: Uint8Array,
  level: 'balanced' | 'strong'
): Promise<Uint8Array> {
  if (level === 'balanced') {
    const doc = await PDFDocument.load(bytes);
    const saved = await doc.save({ useObjectStreams: true });
    return saved.byteLength < bytes.byteLength ? saved : bytes;
  }

  // Strong compression re-renders pages to tuned JPEG resolution for significant size reduction on heavy PDFs
  const srcJs = await loadPdfJsDoc(bytes);
  const out = await PDFDocument.create();
  try {
    for (let p = 1; p <= srcJs.numPages; p++) {
      const page = await srcJs.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 1.35 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Compression failed'))), 'image/jpeg', 0.62);
      });
      const jpg = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const outPage = out.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(jpg, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    }
    return out.save({ useObjectStreams: true });
  } finally {
    await destroyPdfDoc(srcJs);
  }
}

export async function protectPdfWithPassword(
  bytes: Uint8Array,
  userPassword: string,
  ownerPassword?: string,
  permissions?: {
    allowPrinting: boolean;
    allowCopying: boolean;
    allowModifying: boolean;
  }
): Promise<Uint8Array> {
  if (!userPassword.trim()) throw new Error('Enter a password to protect this document.');
  const doc = await PDFDocument.load(bytes);
  doc.encrypt({
    userPassword: userPassword.trim(),
    ownerPassword: (ownerPassword || userPassword).trim(),
    permissions: {
      printing: permissions?.allowPrinting ? 'highResolution' : false,
      copying: Boolean(permissions?.allowCopying),
      modifying: Boolean(permissions?.allowModifying),
      annotating: Boolean(permissions?.allowModifying),
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: Boolean(permissions?.allowModifying),
    },
  });
  return doc.save();
}

export async function unlockPdfWithPassword(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  if (!password) throw new Error('Please enter the authorized document password.');
  const doc = await PDFDocument.load(bytes, { password });
  // Saving a freshly loaded doc without calling encrypt produces an unlocked PDF
  const out = await PDFDocument.create();
  const copied = await out.copyPages(doc, doc.getPageIndices());
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function createPdfFromText(
  title: string,
  content: string,
  fontSize = 11.5
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 54;
  const pageWidth = 612;
  const pageHeight = 792;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = fontSize * 1.48;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  if (title.trim()) {
    page.drawText(title.trim().slice(0, 120), {
      x: margin,
      y,
      size: 20,
      font: bold,
      color: rgb(0.07, 0.09, 0.15),
    });
    y -= 34;
    page.drawLine({
      start: { x: margin, y: y + 10 },
      end: { x: pageWidth - margin, y: y + 10 },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.92),
    });
    y -= 8;
  }

  const paragraphs = (content || ' ').split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= lineHeight * 0.7;
      if (y < margin + lineHeight) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      continue;
    }

    // Wrap paragraph safely
    const safePara = para.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
    const words = safePara.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
      } else {
        if (y < margin + lineHeight) {
          page = doc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
        page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.11, 0.14, 0.2) });
        y -= lineHeight;
        line = word;
      }
    }
    if (line) {
      if (y < margin + lineHeight) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.11, 0.14, 0.2) });
      y -= lineHeight;
    }
  }

  return doc.save();
}

export async function imagesToPdfBytes(files: File[]): Promise<Uint8Array> {
  if (!files.length) throw new Error('Select at least one image.');
  const doc = await PDFDocument.create();
  for (const file of files) {
    const jpgBytes = await rasterizeImageFileToJpeg(file);
    const img = await doc.embedJpg(jpgBytes);

    // Keep each image contained on a standard A4 page instead of creating a
    // pixel-sized PDF page or stretching/cropping the image.
    const isLandscape = img.width > img.height * 1.12;
    const pageWidth = isLandscape ? 841.89 : 595.28;
    const pageHeight = isLandscape ? 595.28 : 841.89;
    // Fill the page while preserving the full image with proportional contain.
    // No image pixels are cropped.
    const margin = 0;
    const availableWidth = pageWidth - margin * 2;
    const availableHeight = pageHeight - margin * 2;
    const scale = Math.min(
      availableWidth / Math.max(img.width, 1),
      availableHeight / Math.max(img.height, 1)
    );
    const drawWidth = img.width * scale;
    const drawHeight = img.height * scale;
    const offsetX = (pageWidth - drawWidth) / 2;
    const offsetY = (pageHeight - drawHeight) / 2;

    const page = doc.addPage([pageWidth, pageHeight]);
    page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: rgb(1, 1, 1) });
    page.drawImage(img, { x: offsetX, y: offsetY, width: drawWidth, height: drawHeight });
  }
  return doc.save();
}

export interface OcrLineBox {
  text: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
  imgW?: number;
  imgH?: number;
}

export async function ocrPagesToCleanTextPdf(
  title: string,
  pageTexts: string[],
  fontSize = 11
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28; // Standard A4 width (pt)
  const pageHeight = 841.89; // Standard A4 height (pt)
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = fontSize * 1.5;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  // Set PDF metadata title quietly without printing extra headers on the page
  if (title.trim()) {
    doc.setTitle(title.trim().slice(0, 100));
  }

  const nonEmptyPages = pageTexts.length ? pageTexts : [''];
  for (let pIdx = 0; pIdx < nonEmptyPages.length; pIdx++) {
    if (pIdx > 0) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }

    const body = (nonEmptyPages[pIdx] || '').trim();
    if (!body) continue;
    const paragraphs = body.split(/\r?\n/);

    for (const rawPara of paragraphs) {
      if (!rawPara.trim()) {
        y -= lineHeight * 0.65;
        if (y < margin) {
          page = doc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
        continue;
      }

      const safePara = rawPara.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
      const words = safePara.split(/\s+/);
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
          line = candidate;
        } else {
          if (y < margin) {
            page = doc.addPage([pageWidth, pageHeight]);
            y = pageHeight - margin;
          }
          page.drawText(line, {
            x: margin,
            y,
            size: fontSize,
            font,
            color: rgb(0.08, 0.08, 0.08),
          });
          y -= lineHeight;
          line = word;
        }
      }
      if (line) {
        if (y < margin) {
          page = doc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
        page.drawText(line, {
          x: margin,
          y,
          size: fontSize,
          font,
          color: rgb(0.08, 0.08, 0.08),
        });
        y -= lineHeight;
      }
    }
  }

  return doc.save();
}

export async function imageDataUrlsToSearchablePdf(
  pages: Array<{ dataUrl: string; ocrText: string; ocrLines?: OcrLineBox[] }>
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const item of pages) {
    const { bytes, isPng } = await dataUrlToUint8(item.dataUrl);
    const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

    // Fit cleanly onto a standard A4 page (portrait or landscape based on scan orientation)
    const isLandscape = img.width > img.height * 1.12;
    const pageW = isLandscape ? 841.89 : 595.28;
    const pageH = isLandscape ? 595.28 : 841.89;
    const margin = 8;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const scale = Math.min(availW / Math.max(img.width, 1), availH / Math.max(img.height, 1));
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const offsetX = (pageW - drawW) / 2;
    const offsetY = (pageH - drawH) / 2;

    const page = doc.addPage([pageW, pageH]);
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
    page.drawImage(img, { x: offsetX, y: offsetY, width: drawW, height: drawH });

    // Embed invisible searchable OCR text layer aligned to real bounding boxes when available
    const positionedLines = (item.ocrLines || []).filter(
      (l) => l.text && l.text.trim() && l.bbox && (l.imgW || img.width) > 0 && (l.imgH || img.height) > 0
    );

    if (positionedLines.length > 0) {
      for (const l of positionedLines) {
        const clean = l.text.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
        if (!clean || !l.bbox) continue;
        const srcW = l.imgW || img.width;
        const srcH = l.imgH || img.height;
        const sx = drawW / srcW;
        const sy = drawH / srcH;
        const boxW = Math.max(12, (l.bbox.x1 - l.bbox.x0) * sx);
        const boxH = Math.max(6, (l.bbox.y1 - l.bbox.y0) * sy);
        const x = offsetX + l.bbox.x0 * sx;
        const y = offsetY + drawH - l.bbox.y1 * sy;
        let size = Math.max(6, Math.min(28, boxH * 0.85));
        const rawWidth = font.widthOfTextAtSize(clean, size);
        if (rawWidth > boxW && rawWidth > 0) {
          size = Math.max(4, size * (boxW / rawWidth));
        }
        page.drawText(clean.slice(0, 220), {
          x: Math.max(0, Math.min(pageW - 8, x)),
          y: Math.max(2, Math.min(pageH - size, y)),
          size,
          font,
          opacity: 0.01,
          color: rgb(0, 0, 0),
        });
      }
    } else {
      const safeLines = (item.ocrText || '')
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      if (safeLines.length > 0) {
        const step = Math.max(9, Math.min(20, (drawH - 24) / safeLines.length));
        safeLines.forEach((line, idx) => {
          page.drawText(line.slice(0, 200), {
            x: offsetX + 12,
            y: Math.max(offsetY + 6, offsetY + drawH - 20 - idx * step),
            size: 9.5,
            font,
            opacity: 0.01,
            color: rgb(0, 0, 0),
          });
        });
      }
    }
  }

  return doc.save();
}
