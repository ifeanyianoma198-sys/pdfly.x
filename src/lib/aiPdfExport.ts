import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import type { ChatMessage } from '../types/pdf';

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN_X = 48;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 50;
const CONTENT_W = A4_W - MARGIN_X * 2;

const PDF_RED = rgb(0.86, 0.15, 0.15);
const INK_DARK = rgb(0.08, 0.1, 0.15);
const INK_BODY = rgb(0.14, 0.17, 0.23);
const INK_MUTED = rgb(0.42, 0.46, 0.54);
const SURFACE_SOFT = rgb(0.96, 0.97, 0.98);
const SURFACE_RED_SOFT = rgb(0.99, 0.95, 0.95);
const BORDER_LIGHT = rgb(0.86, 0.88, 0.91);

const MATH_REPLACEMENTS: Array<[RegExp, string]> = [
  [/−/g, '-'],
  [/–/g, '-'],
  [/—/g, '-'],
  [/[“”]/g, '"'],
  [/[‘’]/g, "'"],
  [/…/g, '...'],
  [/•/g, '*'],
  [/×/g, 'x'],
  [/·/g, '*'],
  [/÷/g, '/'],
  [/±/g, '+/-'],
  [/≈/g, '~='],
  [/≠/g, '!='],
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/→/g, '->'],
  [/⇒/g, '=>'],
  [/←/g, '<-'],
  [/↔/g, '<->'],
  [/√/g, 'sqrt'],
  [/∞/g, 'infinity'],
  [/π/g, 'pi'],
  [/θ/g, 'theta'],
  [/α/g, 'alpha'],
  [/β/g, 'beta'],
  [/γ/g, 'gamma'],
  [/δ/g, 'delta'],
  [/Δ/g, 'Delta'],
  [/Σ/g, 'Sum'],
  [/σ/g, 'sigma'],
  [/μ/g, 'mu'],
  [/λ/g, 'lambda'],
  [/Ω/g, 'ohm'],
  [/ω/g, 'omega'],
  [/φ/g, 'phi'],
  [/ρ/g, 'rho'],
  [/°/g, ' deg'],
  [/²/g, '^2'],
  [/³/g, '^3'],
  [/⁴/g, '^4'],
  [/₀/g, '_0'],
  [/₁/g, '_1'],
  [/₂/g, '_2'],
  [/₃/g, '_3'],
  [/₄/g, '_4'],
  [/₅/g, '_5'],
  [/₆/g, '_6'],
  [/₇/g, '_7'],
  [/₈/g, '_8'],
  [/₉/g, '_9'],
];

/**
 * Cleans accidental LaTeX syntax ($...$, \frac, \text, \sqrt, etc.)
 * into clean, human-readable Unicode math for chat and PDF export.
 */
export function formatReadableMath(input: string): string {
  let out = input || '';
  out = out.replace(/\\text\{([^}]*)\}/g, '$1');
  out = out.replace(/\\mathrm\{([^}]*)\}/g, '$1');
  out = out.replace(/\\mathbf\{([^}]*)\}/g, '$1');
  // Convert \frac{a}{b} (single-level nesting safe pass twice)
  for (let i = 0; i < 2; i++) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  }
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  out = out.replace(/\\times/g, '×');
  out = out.replace(/\\cdot/g, '·');
  out = out.replace(/\\div/g, '÷');
  out = out.replace(/\\pm/g, '±');
  out = out.replace(/\\approx/g, '≈');
  out = out.replace(/\\neq/g, '≠');
  out = out.replace(/\\leq/g, '≤');
  out = out.replace(/\\geq/g, '≥');
  out = out.replace(/\\rightarrow|\\to/g, '→');
  out = out.replace(/\\Rightarrow/g, '⇒');
  out = out.replace(/\\pi/g, 'π');
  out = out.replace(/\\theta/g, 'θ');
  out = out.replace(/\\alpha/g, 'α');
  out = out.replace(/\\beta/g, 'β');
  out = out.replace(/\\gamma/g, 'γ');
  out = out.replace(/\\Delta/g, 'Δ');
  out = out.replace(/\\delta/g, 'δ');
  out = out.replace(/\\sum/g, 'Σ');
  out = out.replace(/\\infty/g, '∞');
  out = out.replace(/\\left|\\right/g, '');
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, '\n```\n$1\n```\n');
  out = out.replace(/\$([^$\n]+)\$/g, '$1');
  return out;
}

/**
 * Safely converts Markdown/math Unicode text into WinAnsi-encodable text
 * so pdf-lib never throws encoding errors on scientific formulas.
 */
function sanitizePdfText(input: string): string {
  let out = formatReadableMath(input || '');
  for (const [pattern, replacement] of MATH_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  // Remove non-WinAnsi characters safely while preserving printable ASCII + Latin-1
  out = out.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  return out;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizePdfText(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Break ultra-long unbroken tokens safely
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (font.widthOfTextAtSize(next, size) <= maxWidth) {
            chunk = next;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface TextSegment {
  text: string;
  bold: boolean;
}

function parseInlineBold(line: string): TextSegment[] {
  const stripped = line.replace(/`([^`]+)`/g, '$1');
  const parts = stripped.split(/(\*\*[^*]+\*\*)/g);
  const segments: TextSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      segments.push({ text: sanitizePdfText(part.slice(2, -2)), bold: true });
    } else {
      segments.push({ text: sanitizePdfText(part.replace(/\*/g, '')), bold: false });
    }
  }
  return segments;
}

function drawRichParagraph(
  ctx: {
    page: PDFPage;
    y: number;
    ensureSpace: (needed: number) => void;
    regular: PDFFont;
    bold: PDFFont;
  },
  rawLine: string,
  size: number,
  x: number,
  maxWidth: number,
  lineHeight: number,
  color = INK_BODY
) {
  const segments = parseInlineBold(rawLine);
  const tokens: Array<{ word: string; bold: boolean }> = [];
  for (const seg of segments) {
    const words = seg.text.split(/(\s+)/);
    for (const w of words) {
      if (!w) continue;
      tokens.push({ word: w, bold: seg.bold });
    }
  }

  let lines: Array<Array<{ word: string; bold: boolean }>> = [[]];
  let lineW = 0;

  for (const tok of tokens) {
    const f = tok.bold ? ctx.bold : ctx.regular;
    const isSpace = /^\s+$/.test(tok.word);
    const w = f.widthOfTextAtSize(tok.word, size);
    if (!isSpace && lineW + w > maxWidth && lines[lines.length - 1].length > 0) {
      lines.push([tok]);
      lineW = w;
    } else {
      if (isSpace && lines[lines.length - 1].length === 0) continue;
      lines[lines.length - 1].push(tok);
      lineW += w;
    }
  }

  for (const lineTokens of lines) {
    if (!lineTokens.length) continue;
    ctx.ensureSpace(lineHeight);
    let cursorX = x;
    for (const tok of lineTokens) {
      const f = tok.bold ? ctx.bold : ctx.regular;
      ctx.page.drawText(tok.word, { x: cursorX, y: ctx.y, size, font: f, color });
      cursorX += f.widthOfTextAtSize(tok.word, size);
    }
    ctx.y -= lineHeight;
  }
}

export interface AiPdfExportOptions {
  title: string;
  sourceDocTitle?: string;
  entries: Array<{
    question?: string;
    answer: string;
    timestamp?: number;
  }>;
}

export async function generateAiAnswerPdfBytes(options: AiPdfExportOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const safeTitle = sanitizePdfText(options.title.trim() || 'PDFLY AI Solution').slice(0, 90);
  const dateLabel = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const pages: PDFPage[] = [];
  let page = doc.addPage([A4_W, A4_H]);
  pages.push(page);
  let y = A4_H - MARGIN_TOP;

  const drawContinuationHeader = (p: PDFPage) => {
    p.drawText('PDFLY AI', { x: MARGIN_X, y: A4_H - 30, size: 8, font: bold, color: PDF_RED });
    p.drawText(safeTitle.slice(0, 70), {
      x: MARGIN_X + 46,
      y: A4_H - 30,
      size: 8,
      font: regular,
      color: INK_MUTED,
    });
    p.drawLine({
      start: { x: MARGIN_X, y: A4_H - 36 },
      end: { x: A4_W - MARGIN_X, y: A4_H - 36 },
      thickness: 0.5,
      color: BORDER_LIGHT,
    });
  };

  const ctx = {
    get page() {
      return page;
    },
    get y() {
      return y;
    },
    set y(val: number) {
      y = val;
    },
    ensureSpace(needed: number) {
      if (y - needed < MARGIN_BOTTOM) {
        page = doc.addPage([A4_W, A4_H]);
        pages.push(page);
        drawContinuationHeader(page);
        y = A4_H - MARGIN_TOP - 8;
      }
    },
    regular,
    bold,
  };

  // Cover Header Band
  page.drawRectangle({
    x: MARGIN_X,
    y: y - 4,
    width: 4,
    height: 44,
    color: PDF_RED,
  });
  page.drawText('PDFLY AI  |  STUDY & SOLUTION REPORT', {
    x: MARGIN_X + 14,
    y: y + 28,
    size: 8,
    font: bold,
    color: PDF_RED,
  });
  const titleLines = wrapText(safeTitle, bold, 17, CONTENT_W - 18).slice(0, 2);
  let titleY = y + 8;
  for (const tl of titleLines) {
    page.drawText(tl, { x: MARGIN_X + 14, y: titleY, size: 17, font: bold, color: INK_DARK });
    titleY -= 20;
  }
  y = Math.min(y - 18, titleY - 2);

  const metaParts = [`Generated ${dateLabel}`];
  if (options.sourceDocTitle) {
    metaParts.push(`Source PDF: ${sanitizePdfText(options.sourceDocTitle).slice(0, 60)}`);
  }
  page.drawText(metaParts.join('   *   '), {
    x: MARGIN_X,
    y,
    size: 8.5,
    font: regular,
    color: INK_MUTED,
  });
  y -= 10;
  page.drawLine({
    start: { x: MARGIN_X, y },
    end: { x: A4_W - MARGIN_X, y },
    thickness: 0.75,
    color: BORDER_LIGHT,
  });
  y -= 20;

  // Render each Q&A entry cleanly
  for (let idx = 0; idx < options.entries.length; idx++) {
    const entry = options.entries[idx];

    if (idx > 0) {
      ctx.ensureSpace(26);
      y -= 6;
      page.drawLine({
        start: { x: MARGIN_X, y },
        end: { x: A4_W - MARGIN_X, y },
        thickness: 0.5,
        color: BORDER_LIGHT,
      });
      y -= 18;
    }

    // Question Callout Card
    if (entry.question?.trim()) {
      const qLabel = options.entries.length > 1 ? `QUESTION ${idx + 1}` : 'QUESTION';
      const qLines = wrapText(entry.question.trim(), bold, 10.5, CONTENT_W - 28);
      const boxH = qLines.length * 15 + 26;
      ctx.ensureSpace(boxH + 12);

      page.drawRectangle({
        x: MARGIN_X,
        y: y - boxH + 10,
        width: CONTENT_W,
        height: boxH,
        color: SURFACE_RED_SOFT,
        borderColor: rgb(0.95, 0.78, 0.78),
        borderWidth: 0.75,
      });
      page.drawText(qLabel, {
        x: MARGIN_X + 12,
        y: y - 4,
        size: 7.5,
        font: bold,
        color: PDF_RED,
      });
      let qy = y - 20;
      for (const ql of qLines) {
        page.drawText(ql, { x: MARGIN_X + 12, y: qy, size: 10.5, font: bold, color: INK_DARK });
        qy -= 15;
      }
      y -= boxH + 12;
    }

    // Answer Markdown Renderer
    const answerLines = (entry.answer || '').replace(/\r\n/g, '\n').split('\n');
    let inCodeBlock = false;
    let codeBuffer: string[] = [];

    const flushCodeBlock = () => {
      if (!codeBuffer.length) return;
      const wrapped: string[] = [];
      for (const cl of codeBuffer) {
        const sub = wrapText(cl, mono, 9, CONTENT_W - 24);
        wrapped.push(...(sub.length ? sub : ['']));
      }
      const boxH = Math.max(24, wrapped.length * 13 + 16);
      ctx.ensureSpace(boxH + 8);
      page.drawRectangle({
        x: MARGIN_X,
        y: y - boxH + 10,
        width: CONTENT_W,
        height: boxH,
        color: SURFACE_SOFT,
        borderColor: BORDER_LIGHT,
        borderWidth: 0.6,
      });
      let cy = y - 5;
      for (const wl of wrapped) {
        if (wl) page.drawText(wl, { x: MARGIN_X + 12, y: cy, size: 9, font: mono, color: INK_DARK });
        cy -= 13;
      }
      y -= boxH + 10;
      codeBuffer = [];
    };

    for (const rawLine of answerLines) {
      const trimmed = rawLine.trim();

      if (trimmed.startsWith('```')) {
        if (inCodeBlock) {
          flushCodeBlock();
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeBuffer = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeBuffer.push(rawLine);
        continue;
      }

      if (!trimmed) {
        y -= 6;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        ctx.ensureSpace(14);
        y -= 4;
        page.drawLine({
          start: { x: MARGIN_X, y },
          end: { x: A4_W - MARGIN_X, y },
          thickness: 0.4,
          color: BORDER_LIGHT,
        });
        y -= 10;
        continue;
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const size = level === 1 ? 14 : level === 2 ? 12 : 10.8;
        y -= level === 1 ? 6 : 4;
        ctx.ensureSpace(size + 12);
        const hLines = wrapText(hMatch[2].replace(/\*\*/g, ''), bold, size, CONTENT_W);
        for (const hl of hLines) {
          ctx.ensureSpace(size + 6);
          page.drawText(hl, {
            x: MARGIN_X,
            y,
            size,
            font: bold,
            color: level === 1 ? PDF_RED : INK_DARK,
          });
          y -= size * 1.4;
        }
        y -= 2;
        continue;
      }

      // Display formula line (e.g. standalone $$ ... $$)
      if ((trimmed.startsWith('$$') && trimmed.endsWith('$$')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        const formula = trimmed.replace(/^\$\$|\$\$$/g, '').trim();
        if (formula.length > 2) {
          codeBuffer.push(formula);
          flushCodeBlock();
          continue;
        }
      }

      // Bullet list item
      const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
      if (bulletMatch) {
        ctx.ensureSpace(15);
        page.drawCircle({ x: MARGIN_X + 6, y: y + 3.2, size: 1.8, color: PDF_RED });
        drawRichParagraph(ctx, bulletMatch[1], 10, MARGIN_X + 16, CONTENT_W - 16, 14.8, INK_BODY);
        y -= 2;
        continue;
      }

      // Numbered step / list item
      const numMatch = trimmed.match(/^(\d+[.)])\s+(.*)$/);
      if (numMatch) {
        ctx.ensureSpace(15);
        const numLabel = sanitizePdfText(numMatch[1]);
        page.drawText(numLabel, { x: MARGIN_X + 2, y, size: 10, font: bold, color: PDF_RED });
        drawRichParagraph(ctx, numMatch[2], 10, MARGIN_X + 20, CONTENT_W - 20, 14.8, INK_BODY);
        y -= 2;
        continue;
      }

      // Regular rich paragraph
      drawRichParagraph(ctx, trimmed, 10, MARGIN_X, CONTENT_W, 14.8, INK_BODY);
      y -= 2;
    }

    if (inCodeBlock) flushCodeBlock();
  }

  // Stamp crisp Page X of Y footers across every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const footerText = `Page ${idx + 1} of ${totalPages}`;
    const fw = regular.widthOfTextAtSize(footerText, 8);
    p.drawLine({
      start: { x: MARGIN_X, y: 36 },
      end: { x: A4_W - MARGIN_X, y: 36 },
      thickness: 0.4,
      color: BORDER_LIGHT,
    });
    p.drawText('Created with PDFLY AI', {
      x: MARGIN_X,
      y: 23,
      size: 7.5,
      font: regular,
      color: INK_MUTED,
    });
    p.drawText(footerText, {
      x: A4_W - MARGIN_X - fw,
      y: 23,
      size: 8,
      font: regular,
      color: INK_MUTED,
    });
  });

  return doc.save();
}

export function buildEntriesFromMessages(
  messages: ChatMessage[]
): Array<{ question?: string; answer: string; timestamp?: number }> {
  const entries: Array<{ question?: string; answer: string; timestamp?: number }> = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === 'assistant') {
      const prev = messages[i - 1];
      entries.push({
        question: prev?.role === 'user' ? prev.content : undefined,
        answer: m.content,
        timestamp: m.createdAt,
      });
    }
  }
  return entries;
}
