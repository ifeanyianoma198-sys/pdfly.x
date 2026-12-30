import { PDFDocument, StandardFonts, rgb, type PDFFont } from '@cantoo/pdf-lib';
import { loadHtmlImage } from './scanProcessor';
import { formatReadableMath } from './aiPdfExport';
import {
  PAPER_SIZES_PT,
  type ReconstructBlockType,
  type ReconstructColorMode,
  type ReconstructFontFamily,
  type ReconstructedBlock,
  type ReconstructedDocument,
} from '../types/reconstruct';

interface RawAiBlock {
  type?: string;
  xmin?: number;
  ymin?: number;
  xmax?: number;
  ymax?: number;
  text?: string;
  align?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  tableRows?: string[][];
  imageLabel?: string;
  needsReview?: boolean;
  reviewNote?: string;
}

interface RawAiDocument {
  title?: string;
  correctionSummary?: string;
  blocks?: RawAiBlock[];
}

const VALID_TYPES = new Set<ReconstructBlockType>([
  'heading',
  'subheading',
  'paragraph',
  'list',
  'table',
  'image',
  'divider',
  'footer',
]);

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function safePdfText(input: string): string {
  let out = formatReadableMath(input || '');
  out = out
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/±/g, '+/-')
    .replace(/≈/g, '~=')
    .replace(/≠/g, '!=')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→|⇒/g, '->')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/Δ/g, 'Delta')
    .replace(/θ/g, 'theta')
    .replace(/α/g, 'alpha')
    .replace(/β/g, 'beta')
    .replace(/γ/g, 'gamma')
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁰/g, '^0')
    .replace(/¹/g, '^1')
    .replace(/₀/g, '_0')
    .replace(/₁/g, '_1')
    .replace(/₂/g, '_2')
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, '');
  return out;
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safeMax = Math.max(24, maxWidth);
  const out: string[] = [];
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, size) <= safeMax) {
        line = candidate;
      } else {
        if (line) out.push(line);
        if (font.widthOfTextAtSize(w, size) > safeMax) {
          let chunk = '';
          for (const ch of w) {
            if (font.widthOfTextAtSize(chunk + ch, size) <= safeMax) chunk += ch;
            else {
              if (chunk) out.push(chunk);
              chunk = ch;
            }
          }
          line = chunk;
        } else {
          line = w;
        }
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function cropRegionFromImage(
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number
): { dataUrl: string; aspectRatio: number } {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const padX = Math.min(0.012, width * 0.04);
  const padY = Math.min(0.012, height * 0.04);
  const sx = Math.max(0, Math.floor((x - padX) * iw));
  const sy = Math.max(0, Math.floor((y - padY) * ih));
  const ex = Math.min(iw, Math.ceil((x + width + padX) * iw));
  const ey = Math.min(ih, Math.ceil((y + height + padY) * ih));
  const sw = Math.max(8, ex - sx);
  const sh = Math.max(8, ey - sy);

  const maxSide = 900;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const cw = Math.max(8, Math.round(sw * scale));
  const ch = Math.max(8, Math.round(sh * scale));

  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
  }
  return {
    dataUrl: c.toDataURL('image/png'),
    aspectRatio: sw / Math.max(sh, 1),
  };
}

/**
 * Converts a preserved logo/photo/diagram/chart crop to match the document color mode
 * while retaining full photographic & diagram details (never deletes images in B&W mode!).
 */
export async function filterVisualCrop(
  originalCropUrl: string,
  colorMode: ReconstructColorMode
): Promise<string> {
  if (colorMode === 'color') return originalCropUrl;

  const img = await loadHtmlImage(originalCropUrl);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return originalCropUrl;

  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (colorMode === 'enhanced') {
      r = clamp((r - 128) * 1.16 + 136);
      g = clamp((g - 128) * 1.16 + 136);
      b = clamp((b - 128) * 1.16 + 136);
    } else if (colorMode === 'grayscale') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const v = clamp((lum - 128) * 1.1 + 132);
      r = v;
      g = v;
      b = v;
    } else if (colorMode === 'bw') {
      // Rich high-contrast photographic grayscale with bright paper floor so diagrams/photos retain ALL detail
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let v = (lum - 128) * 1.32 + 138;
      if (v > 228) v = 255;
      else if (v < 24) v = 0;
      v = clamp(v);
      r = v;
      g = v;
      b = v;
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

export async function applyColorModeToDocument(
  doc: ReconstructedDocument,
  colorMode: ReconstructColorMode
): Promise<ReconstructedDocument> {
  const nextBlocks = await Promise.all(
    doc.blocks.map(async (blk) => {
      if (blk.type !== 'image' || !blk.originalCropUrl) return blk;
      const displayCropUrl = await filterVisualCrop(blk.originalCropUrl, colorMode);
      return { ...blk, displayCropUrl };
    })
  );
  return { ...doc, colorMode, blocks: nextBlocks };
}

/**
 * Light collision guard: gently shifts a text block away from overlapping an image block
 * without destroying multi-column side-by-side layout.
 */
function nudgeTextAwayFromImages(blocks: ReconstructedBlock[]): ReconstructedBlock[] {
  const images = blocks.filter((b) => b.type === 'image');
  return blocks.map((b) => {
    if (b.type === 'image' || b.type === 'divider') return b;
    let { x, y, width, height } = b;
    for (const im of images) {
      const overlapX = Math.min(x + width, im.x + im.width) - Math.max(x, im.x);
      const overlapY = Math.min(y + height, im.y + im.height) - Math.max(y, im.y);
      if (overlapX > 0.02 && overlapY > 0.015) {
        // Side-by-side case: narrow text block cleanly beside the image
        if (x < im.x && im.x - x > 0.16) {
          width = Math.max(0.14, im.x - x - 0.015);
        } else if (x >= im.x && x < im.x + im.width && im.x + im.width < 0.84) {
          const shift = im.x + im.width + 0.015 - x;
          x = Math.min(0.92, x + shift);
          width = Math.max(0.14, Math.min(width, 0.96 - x));
        } else if (y < im.y) {
          height = Math.max(0.03, im.y - y - 0.01);
        } else {
          y = Math.min(0.94, im.y + im.height + 0.012);
        }
      }
    }
    return { ...b, x, y, width, height };
  });
}

export async function buildReconstructedDocumentFromAi(
  raw: RawAiDocument,
  straightenedOriginalUrl: string,
  colorMode: ReconstructColorMode = 'bw',
  paperSize: ReconstructedDocument['paperSize'] = 'A4'
): Promise<ReconstructedDocument> {
  const img = await loadHtmlImage(straightenedOriginalUrl);
  const pageAspect = img.naturalHeight / Math.max(img.naturalWidth, 1);

  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const blocks: ReconstructedBlock[] = [];

  for (let i = 0; i < rawBlocks.length; i++) {
    const rb = rawBlocks[i];
    const type: ReconstructBlockType = VALID_TYPES.has(rb.type as ReconstructBlockType)
      ? (rb.type as ReconstructBlockType)
      : 'paragraph';

    const xmin = clamp01((rb.xmin ?? 40) / 1000);
    const ymin = clamp01((rb.ymin ?? 40) / 1000);
    const xmax = clamp01((rb.xmax ?? 960) / 1000);
    const ymax = clamp01((rb.ymax ?? ymin * 1000 + 80) / 1000);

    const x = Math.min(xmin, 0.95);
    const y = Math.min(ymin, 0.96);
    const width = Math.max(0.05, Math.min(1 - x, xmax - xmin));
    const height = Math.max(type === 'divider' ? 0.008 : 0.025, Math.min(1 - y, ymax - ymin));

    const align =
      rb.align === 'center' || rb.align === 'right' ? rb.align : 'left';
    const defaultSize =
      type === 'heading' ? 19 : type === 'subheading' ? 13 : type === 'footer' ? 8.5 : type === 'table' ? 9 : 10.5;
    const fontSize =
      typeof rb.fontSize === 'number' && Number.isFinite(rb.fontSize)
        ? Math.max(7, Math.min(34, rb.fontSize))
        : defaultSize;

    const block: ReconstructedBlock = {
      id: `blk_${Date.now()}_${i}`,
      type,
      x,
      y,
      width,
      height,
      text: (rb.text || '').trim(),
      align,
      fontSize,
      bold: Boolean(rb.bold ?? (type === 'heading' || type === 'subheading')),
      italic: Boolean(rb.italic),
      fontFamily: 'sans',
      tableRows: Array.isArray(rb.tableRows)
        ? rb.tableRows.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []))
        : undefined,
      imageLabel: rb.imageLabel ? String(rb.imageLabel).slice(0, 60) : undefined,
      needsReview: Boolean(rb.needsReview || (rb.text || '').includes('[?')),
      reviewNote: rb.reviewNote ? String(rb.reviewNote).slice(0, 140) : undefined,
    };

    if (type === 'image') {
      const cropped = cropRegionFromImage(img, x, y, width, height);
      block.originalCropUrl = cropped.dataUrl;
      block.displayCropUrl = await filterVisualCrop(cropped.dataUrl, colorMode);
      block.aspectRatio = cropped.aspectRatio;
    }

    blocks.push(block);
  }

  const ordered = nudgeTextAwayFromImages(blocks).sort((a, b) =>
    Math.abs(a.y - b.y) < 0.025 ? a.x - b.x : a.y - b.y
  );

  return {
    title: (raw.title || 'Reconstructed Document').trim().slice(0, 90),
    paperSize,
    margin: 0.04,
    colorMode,
    fontFamily: 'sans',
    pageAspect,
    correctionSummary:
      raw.correctionSummary || 'Preserved layout, visual elements, tables, and cleaned text.',
    blocks: ordered,
  };
}

function getCssFontFamily(fam: ReconstructFontFamily): string {
  if (fam === 'serif') return 'Georgia, "Times New Roman", serif';
  if (fam === 'mono') return '"Courier New", Courier, monospace';
  return 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
}

function dataUrlToUint8(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Generates a clean, layout-faithful vector PDF (with zero PDFLY branding!)
 * embedding preserved images/logos/diagrams/tables at their exact positions.
 */
export async function exportReconstructedPdf(
  docData: ReconstructedDocument,
  options?: { searchableText?: boolean }
): Promise<Uint8Array> {
  const paper = PAPER_SIZES_PT[docData.paperSize] || PAPER_SIZES_PT.A4;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([paper.width, paper.height]);

  const fonts = {
    sans: {
      regular: await pdf.embedFont(StandardFonts.Helvetica),
      bold: await pdf.embedFont(StandardFonts.HelveticaBold),
      italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
      boldItalic: await pdf.embedFont(StandardFonts.HelveticaBoldOblique),
    },
    serif: {
      regular: await pdf.embedFont(StandardFonts.TimesRoman),
      bold: await pdf.embedFont(StandardFonts.TimesRomanBold),
      italic: await pdf.embedFont(StandardFonts.TimesRomanItalic),
      boldItalic: await pdf.embedFont(StandardFonts.TimesRomanBoldItalic),
    },
    mono: {
      regular: await pdf.embedFont(StandardFonts.Courier),
      bold: await pdf.embedFont(StandardFonts.CourierBold),
      italic: await pdf.embedFont(StandardFonts.CourierOblique),
      boldItalic: await pdf.embedFont(StandardFonts.CourierBoldOblique),
    },
  };

  const marginPt = Math.max(0.01, Math.min(0.14, docData.margin)) * paper.width;
  const innerW = paper.width - marginPt * 2;
  const innerH = paper.height - marginPt * 2;
  const scaleFromA4 = paper.width / PAPER_SIZES_PT.A4.width;

  const isGrayTheme = docData.colorMode === 'bw' || docData.colorMode === 'grayscale';
  const inkPrimary = docData.colorMode === 'bw' ? rgb(0, 0, 0) : rgb(0.05, 0.05, 0.06);
  const inkBody = docData.colorMode === 'bw' ? rgb(0, 0, 0) : rgb(0.09, 0.1, 0.12);
  const inkMuted = docData.colorMode === 'bw' ? rgb(0.18, 0.18, 0.18) : rgb(0.35, 0.37, 0.41);
  const ruleCol = isGrayTheme ? rgb(0.15, 0.15, 0.15) : rgb(0.75, 0.77, 0.8);
  const tableHeaderFill = isGrayTheme ? rgb(0.92, 0.92, 0.92) : rgb(0.95, 0.96, 0.98);
  const tableBorderCol = isGrayTheme ? rgb(0.28, 0.28, 0.28) : rgb(0.78, 0.8, 0.84);

  // Subtle pure-white page background
  page.drawRectangle({ x: 0, y: 0, width: paper.width, height: paper.height, color: rgb(1, 1, 1) });

  // Draw images first so text stays sharply legible if placed close
  for (const blk of docData.blocks) {
    if (blk.type !== 'image' || !blk.displayCropUrl) continue;
    try {
      const bytes = dataUrlToUint8(blk.displayCropUrl);
      const isPng = blk.displayCropUrl.startsWith('data:image/png');
      const embedded = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);

      const boxX = marginPt + blk.x * innerW;
      const boxW = Math.max(12, blk.width * innerW);
      const boxH = Math.max(12, blk.height * innerH);
      const boxTopY = paper.height - marginPt - blk.y * innerH;

      // Preserve exact original image aspect ratio inside its box
      const imgAspect = embedded.width / Math.max(embedded.height, 1);
      let drawW = boxW;
      let drawH = boxW / imgAspect;
      if (drawH > boxH) {
        drawH = boxH;
        drawW = boxH * imgAspect;
      }
      const offsetX = boxX + (boxW - drawW) / 2;
      const drawY = boxTopY - boxH + (boxH - drawH) / 2;

      page.drawImage(embedded, { x: offsetX, y: drawY, width: drawW, height: drawH });
    } catch {
      // Skip corrupt crop silently
    }
  }

  for (const blk of docData.blocks) {
    if (blk.type === 'image') continue;

    const fam = fonts[blk.fontFamily || docData.fontFamily || 'sans'];
    const font =
      blk.bold && blk.italic
        ? fam.boldItalic
        : blk.bold
          ? fam.bold
          : blk.italic
            ? fam.italic
            : fam.regular;

    const bx = marginPt + blk.x * innerW;
    const bw = Math.max(24, blk.width * innerW);
    const bh = Math.max(10, blk.height * innerH);
    const topY = paper.height - marginPt - blk.y * innerH;

    if (blk.type === 'divider') {
      const midY = topY - bh / 2;
      page.drawLine({
        start: { x: bx, y: midY },
        end: { x: bx + bw, y: midY },
        thickness: 0.9,
        color: ruleCol,
      });
      continue;
    }

    if (blk.type === 'table' && blk.tableRows && blk.tableRows.length > 0) {
      const rows = blk.tableRows;
      const colCount = Math.max(1, ...rows.map((r) => r.length));
      const colW = bw / colCount;
      const fontSize = Math.max(6.5, Math.min(11, blk.fontSize * scaleFromA4));
      const lineH = fontSize * 1.28;
      let cursorY = topY;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        const cellWrapped = Array.from({ length: colCount }, (_, cIdx) => {
          const cellTxt = safePdfText(row[cIdx] ?? '').replace(/\[\?([^\]]*)\?\]/g, '$1');
          return wrapLines(cellTxt, rIdx === 0 ? fam.bold : fam.regular, fontSize, colW - 8);
        });
        const maxLines = Math.max(1, ...cellWrapped.map((l) => l.length));
        const rowH = Math.max(16, maxLines * lineH + 8);

        if (cursorY - rowH < 14) break;

        if (rIdx === 0) {
          page.drawRectangle({
            x: bx,
            y: cursorY - rowH,
            width: bw,
            height: rowH,
            color: tableHeaderFill,
          });
        }

        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const cx = bx + cIdx * colW;
          page.drawRectangle({
            x: cx,
            y: cursorY - rowH,
            width: colW,
            height: rowH,
            borderColor: tableBorderCol,
            borderWidth: 0.5,
          });
          const f = rIdx === 0 ? fam.bold : fam.regular;
          let ly = cursorY - fontSize - 4;
          for (const line of cellWrapped[cIdx]) {
            page.drawText(line, { x: cx + 4, y: ly, size: fontSize, font: f, color: inkPrimary });
            ly -= lineH;
          }
        }
        cursorY -= rowH;
      }
      continue;
    }

    // Text blocks: heading, subheading, paragraph, list, footer
    const rawClean = safePdfText(blk.text || '').replace(/\[\?([^\]]*)\?\]/g, '$1').trim();
    if (!rawClean) continue;

    let size = Math.max(6.5, blk.fontSize * scaleFromA4);
    let lines = wrapLines(rawClean, font, size, bw);
    const maxAllowedLines = Math.max(1, Math.floor((bh + 18) / (size * 1.24)));

    // Gently shrink font only when a block would overflow its layout slot vertically
    while (lines.length > maxAllowedLines && size > 6.8) {
      size -= 0.5;
      lines = wrapLines(rawClean, font, size, bw);
    }

    const lineH = size * (blk.type === 'heading' ? 1.2 : 1.32);
    const color = blk.type === 'heading' || blk.type === 'subheading' ? inkPrimary : blk.type === 'footer' ? inkMuted : inkBody;

    let ty = topY - size;
    for (const line of lines) {
      if (ty < 12) break;
      if (line) {
        const tw = font.widthOfTextAtSize(line, size);
        const tx =
          blk.align === 'center'
            ? bx + (bw - tw) / 2
            : blk.align === 'right'
              ? bx + bw - tw
              : bx;
        page.drawText(line, { x: Math.max(marginPt / 2, tx), y: ty, size, font, color });
      }
      ty -= lineH;
    }
  }

  // Optional invisible OCR metadata marker when searchableText is explicitly enabled
  if (options?.searchableText) {
    pdf.setTitle(docData.title || 'Scanned Document');
    pdf.setKeywords(
      docData.blocks
        .filter((b) => b.text)
        .map((b) => b.text.slice(0, 60))
        .slice(0, 20)
    );
  }

  return pdf.save();
}

/**
 * Renders the reconstructed document cleanly to a high-resolution JPG or PNG image
 * preserving exact typography, tables, dividers, and embedded filtered images.
 */
export async function exportReconstructedImage(
  docData: ReconstructedDocument,
  format: 'jpeg' | 'png' = 'png',
  scale = 2
): Promise<Uint8Array> {
  const paper = PAPER_SIZES_PT[docData.paperSize] || PAPER_SIZES_PT.A4;
  const cw = Math.round(paper.width * scale);
  const ch = Math.round(paper.height * scale);

  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);

  const marginPx = Math.max(0.01, Math.min(0.14, docData.margin)) * cw;
  const innerW = cw - marginPx * 2;
  const innerH = ch - marginPx * 2;
  const ptToPx = scale * (paper.width / PAPER_SIZES_PT.A4.width);

  const isGrayTheme = docData.colorMode === 'bw' || docData.colorMode === 'grayscale';

  // Draw images first
  for (const blk of docData.blocks) {
    if (blk.type !== 'image' || !blk.displayCropUrl) continue;
    try {
      const im = await loadHtmlImage(blk.displayCropUrl);
      const bx = marginPx + blk.x * innerW;
      const by = marginPx + blk.y * innerH;
      const bw = Math.max(8, blk.width * innerW);
      const bh = Math.max(8, blk.height * innerH);
      const asp = im.naturalWidth / Math.max(im.naturalHeight, 1);
      let dw = bw;
      let dh = bw / asp;
      if (dh > bh) {
        dh = bh;
        dw = bh * asp;
      }
      ctx.drawImage(im, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
    } catch {
      // skip
    }
  }

  for (const blk of docData.blocks) {
    if (blk.type === 'image') continue;
    const bx = marginPx + blk.x * innerW;
    const by = marginPx + blk.y * innerH;
    const bw = Math.max(20, blk.width * innerW);
    const bh = Math.max(8, blk.height * innerH);

    if (blk.type === 'divider') {
      ctx.strokeStyle = isGrayTheme ? '#404040' : '#cbd5e1';
      ctx.lineWidth = Math.max(1, scale * 0.9);
      ctx.beginPath();
      ctx.moveTo(bx, by + bh / 2);
      ctx.lineTo(bx + bw, by + bh / 2);
      ctx.stroke();
      continue;
    }

    const cssFam = getCssFontFamily(blk.fontFamily || docData.fontFamily || 'sans');

    if (blk.type === 'table' && blk.tableRows && blk.tableRows.length > 0) {
      const rows = blk.tableRows;
      const colCount = Math.max(1, ...rows.map((r) => r.length));
      const colW = bw / colCount;
      const fontPx = Math.max(10, Math.min(18, blk.fontSize * ptToPx));
      const lineH = fontPx * 1.28;
      let cy = by;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        ctx.font = `${rIdx === 0 ? 'bold ' : ''}${fontPx}px ${cssFam}`;
        const cellLines = Array.from({ length: colCount }, (_, cIdx) => {
          const txt = String(rows[rIdx][cIdx] ?? '').replace(/\[\?([^\]]*)\?\]/g, '$1');
          return wrapCanvasLines(ctx, txt, colW - 12);
        });
        const maxL = Math.max(1, ...cellLines.map((l) => l.length));
        const rh = Math.max(fontPx + 14, maxL * lineH + 12);

        if (rIdx === 0) {
          ctx.fillStyle = isGrayTheme ? '#ececec' : '#f1f5f9';
          ctx.fillRect(bx, cy, bw, rh);
        }
        ctx.strokeStyle = isGrayTheme ? '#333333' : '#cbd5e1';
        ctx.lineWidth = 1;
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const cx = bx + cIdx * colW;
          ctx.strokeRect(cx, cy, colW, rh);
          ctx.fillStyle = isGrayTheme ? '#000000' : '#111827';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          cellLines[cIdx].forEach((ln, li) => {
            ctx.fillText(ln, cx + 6, cy + 6 + li * lineH);
          });
        }
        cy += rh;
      }
      continue;
    }

    const txt = (blk.text || '').replace(/\[\?([^\]]*)\?\]/g, '$1').trim();
    if (!txt) continue;

    let fontPx = Math.max(9, blk.fontSize * ptToPx);
    const weight = blk.bold ? 'bold ' : '';
    const style = blk.italic ? 'italic ' : '';
    ctx.font = `${style}${weight}${fontPx}px ${cssFam}`;
    let lines = wrapCanvasLines(ctx, txt, bw);
    const maxL = Math.max(1, Math.floor((bh + 24) / (fontPx * 1.24)));
    while (lines.length > maxL && fontPx > 9) {
      fontPx -= 1;
      ctx.font = `${style}${weight}${fontPx}px ${cssFam}`;
      lines = wrapCanvasLines(ctx, txt, bw);
    }

    const lineH = fontPx * (blk.type === 'heading' ? 1.2 : 1.32);
    ctx.fillStyle =
      blk.type === 'footer'
        ? isGrayTheme
          ? '#27272a'
          : '#52525b'
        : isGrayTheme
          ? '#000000'
          : '#111111';
    ctx.textBaseline = 'top';
    ctx.textAlign = blk.align;
    const tx = blk.align === 'center' ? bx + bw / 2 : blk.align === 'right' ? bx + bw : bx;

    lines.forEach((ln, li) => {
      if (by + li * lineH + fontPx < ch - 10) {
        ctx.fillText(ln, tx, by + li * lineH);
      }
    });
  }

  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const dataUrl = c.toDataURL(mime, format === 'jpeg' ? 0.94 : undefined);
  return dataUrlToUint8(dataUrl);
}

function wrapCanvasLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const safeMax = Math.max(20, maxW);
  const out: string[] = [];
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = para.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (const w of words) {
      const cand = line ? `${line} ${w}` : w;
      if (ctx.measureText(cand).width <= safeMax) {
        line = cand;
      } else {
        if (line) out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}
