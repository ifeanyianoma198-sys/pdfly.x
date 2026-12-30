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

async function rasterizeImageFileToJpeg(file: File): Promise<Uint8Array> {
  const normalized = await normalizeImageFileToDataUrl(file, 4096, 'jpeg');
  const response = await fetch(normalized.dataUrl);
  return new Uint8Array(await response.arrayBuffer());
}

async function readExifOrientation(file: File): Promise<number> {
  if (!/\.(jpg|jpeg)$/i.test(file.name) && file.type !== 'image/jpeg') return 1;
  try {
    const bytes = new Uint8Array(await file.slice(0, 128 * 1024).arrayBuffer());
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;

    let offset = 2;
    while (offset + 3 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xda || marker === 0xd9) break;

      const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segmentLength < 2) break;

      if (marker === 0xe1) {
        if (offset + segmentLength > bytes.length) break;
        const exif = String.fromCharCode(...bytes.slice(offset + 2, offset + 8));
        if (exif !== 'Exif\0\0') break;

        const tiffOffset = offset + 8;
        if (tiffOffset + 8 > bytes.length) break;
        const view = new DataView(bytes.buffer, bytes.byteOffset + tiffOffset, segmentLength - 8);
        const byteOrder = view.getUint16(0, false);
        const littleEndian = byteOrder === 0x4949;
        const ifdOffset = view.getUint32(4, littleEndian);
        if (ifdOffset + 2 > view.byteLength) break;
        const entries = view.getUint16(ifdOffset, littleEndian);
        for (let i = 0; i < entries; i++) {
          const entryOffset = ifdOffset + 2 + i * 12;
          if (entryOffset + 10 >= view.byteLength) break;
          if (view.getUint16(entryOffset, littleEndian) === 0x0112) {
            return view.getUint16(entryOffset + 8, littleEndian);
          }
        }
        break;
      }

      offset += segmentLength;
    }
  } catch {
    return 1;
  }
  return 1;
}

function drawExifUpright(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  orientation: number
): void {
  const swap = orientation >= 5 && orientation <= 8;
  const temp = document.createElement('canvas');
  temp.width = swap ? sourceHeight : sourceWidth;
  temp.height = swap ? sourceWidth : sourceHeight;
  const tempCtx = temp.getContext('2d');
  if (!tempCtx) throw new Error('Canvas unavailable.');

  switch (orientation) {
    case 2:
      tempCtx.transform(-1, 0, 0, 1, sourceWidth, 0);
      break;
    case 3:
      tempCtx.transform(-1, 0, 0, -1, sourceWidth, sourceHeight);
      break;
    case 4:
      tempCtx.transform(1, 0, 0, -1, 0, sourceHeight);
      break;
    case 5:
      tempCtx.transform(0, 1, 1, 0, 0, 0);
      break;
    case 6:
      tempCtx.transform(0, 1, -1, 0, sourceHeight, 0);
      break;
    case 7:
      tempCtx.transform(0, -1, -1, 0, sourceHeight, sourceWidth);
      break;
    case 8:
      tempCtx.transform(0, -1, 1, 0, 0, sourceWidth);
      break;
  }
  tempCtx.drawImage(image, 0, 0, sourceWidth, sourceHeight);
  ctx.drawImage(temp, 0, 0, targetWidth, targetHeight);
}

export async function normalizeImageFileToDataUrl(
  file: File,
  maxDimension = 1600,
  output: 'jpeg' | 'png' = 'jpeg'
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png'; width: number; height: number }> {
  const sourceUrl = URL.createObjectURL(file);
  let image: CanvasImageSource | null = null;
  let width = 0;
  let height = 0;
  let exifOrientation = 1;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        exifOrientation = await readExifOrientation(file);
        const bitmapPromise = createImageBitmap(file, { imageOrientation: 'none' });
        const bitmap = await Promise.race([
          bitmapPromise,
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error(`Image decoding timed out: ${file.name}`)), 15_000)
          ),
        ]);
        image = bitmap;
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        const el = await new Promise<HTMLImageElement>((resolve, reject) => {
          const loaded = new Image();
          const timeout = window.setTimeout(
            () => reject(new Error(`Image decoding timed out: ${file.name}`)),
            15_000
          );
          loaded.onload = () => {
            window.clearTimeout(timeout);
            resolve(loaded);
          };
          loaded.onerror = () => {
            window.clearTimeout(timeout);
            reject(new Error(`Unable to load image ${file.name}. HEIC/HEIF images may need to be saved as JPG or PNG first.`));
          };
          loaded.src = sourceUrl;
        });
        image = el;
        width = el.naturalWidth || el.width;
        height = el.naturalHeight || el.height;
      }
    } else {
      const el = await new Promise<HTMLImageElement>((resolve, reject) => {
        const loaded = new Image();
        const timeout = window.setTimeout(
          () => reject(new Error(`Image decoding timed out: ${file.name}`)),
          15_000
        );
        loaded.onload = () => {
          window.clearTimeout(timeout);
          resolve(loaded);
        };
        loaded.onerror = () => {
          window.clearTimeout(timeout);
          reject(new Error(`Unable to load image ${file.name}. HEIC/HEIF images may need to be saved as JPG or PNG first.`));
        };
        loaded.src = sourceUrl;
      });
      image = el;
      width = el.naturalWidth || el.width;
      height = el.naturalHeight || el.height;
    }

    const swapDimensions = exifOrientation >= 5 && exifOrientation <= 8;
    const orientedWidth = swapDimensions ? height : width;
    const orientedHeight = swapDimensions ? width : height;
    const scale = Math.min(1, maxDimension / Math.max(orientedWidth, orientedHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(orientedWidth * scale));
    canvas.height = Math.max(1, Math.round(orientedHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    if (output === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (exifOrientation === 1 || exifOrientation > 8) {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } else {
      drawExifUpright(
        ctx,
        image,
        width,
        height,
        canvas.width,
        canvas.height,
        exifOrientation
      );
    }

    const mimeType = output === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, output === 'jpeg' ? 0.92 : undefined);
    return { dataUrl, mimeType, width: canvas.width, height: canvas.height };
  } finally {
    if (image && typeof (image as ImageBitmap).close === 'function') {
      (image as ImageBitmap).close();
    }
    URL.revokeObjectURL(sourceUrl);
  }
}

async function rasterizeImageDataUrlToJpeg(dataUrl: string): Promise<Uint8Array> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to load image.'));
      el.src = url;
    });

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    const maxSide = 4096;
    const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error('Image conversion failed'))),
        'image/jpeg',
        0.94
      );
    });
    return new Uint8Array(await jpegBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getContainedImageLayout(imageWidth: number, imageHeight: number, margin = 12) {
  const isLandscape = imageWidth > imageHeight * 1.12;
  const pageWidth = isLandscape ? 841.89 : 595.28;
  const pageHeight = isLandscape ? 595.28 : 841.89;
  const availableWidth = pageWidth - margin * 2;
  const availableHeight = pageHeight - margin * 2;
  const scale = Math.min(
    availableWidth / Math.max(imageWidth, 1),
    availableHeight / Math.max(imageHeight, 1)
  );
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  return {
    pageWidth,
    pageHeight,
    drawWidth,
    drawHeight,
    offsetX: (pageWidth - drawWidth) / 2,
    offsetY: (pageHeight - drawHeight) / 2,
  };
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
    const layout = getContainedImageLayout(img.width, img.height, 12);

    const page = doc.addPage([layout.pageWidth, layout.pageHeight]);
    page.drawRectangle({ x: 0, y: 0, width: layout.pageWidth, height: layout.pageHeight, color: rgb(1, 1, 1) });
    page.drawImage(img, {
      x: layout.offsetX,
      y: layout.offsetY,
      width: layout.drawWidth,
      height: layout.drawHeight,
    });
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
    const jpgBytes = await rasterizeImageDataUrlToJpeg(item.dataUrl);
    const img = await doc.embedJpg(jpgBytes);
    const layout = getContainedImageLayout(img.width, img.height, 12);
    const page = doc.addPage([layout.pageWidth, layout.pageHeight]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: layout.pageWidth,
      height: layout.pageHeight,
      color: rgb(1, 1, 1),
    });
    page.drawImage(img, {
      x: layout.offsetX,
      y: layout.offsetY,
      width: layout.drawWidth,
      height: layout.drawHeight,
    });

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
        const sx = layout.drawWidth / srcW;
        const sy = layout.drawHeight / srcH;
        const boxW = Math.max(12, (l.bbox.x1 - l.bbox.x0) * sx);
        const boxH = Math.max(6, (l.bbox.y1 - l.bbox.y0) * sy);
        const x = layout.offsetX + l.bbox.x0 * sx;
        const y = layout.offsetY + layout.drawHeight - l.bbox.y1 * sy;
        let size = Math.max(6, Math.min(28, boxH * 0.85));
        const rawWidth = font.widthOfTextAtSize(clean, size);
        if (rawWidth > boxW && rawWidth > 0) {
          size = Math.max(4, size * (boxW / rawWidth));
        }
        page.drawText(clean.slice(0, 220), {
          x: Math.max(0, Math.min(layout.pageWidth - 8, x)),
          y: Math.max(2, Math.min(layout.pageHeight - size, y)),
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
        const step = Math.max(9, Math.min(20, (layout.drawHeight - 24) / safeLines.length));
        safeLines.forEach((line, idx) => {
          page.drawText(line.slice(0, 200), {
            x: layout.offsetX + 12,
            y: Math.max(layout.offsetY + 6, layout.offsetY + layout.drawHeight - 20 - idx * step),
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
