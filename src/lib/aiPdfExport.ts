import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import notoSansLatinUrl from '../assets/fonts/NotoSans.ttf?url';
import notoSansArabicUrl from '../assets/fonts/NotoSansArabic.ttf?url';
import notoSansJapaneseUrl from '../assets/fonts/NotoSansJP.ttf?url';
import notoSansKoreanUrl from '../assets/fonts/NotoSansKR.ttf?url';
import type { ChatMessage } from '../types/pdf';
import type { ResolvedLanguageCode } from './i18n';

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN_X = 50;
const MARGIN_TOP = 50;
const MARGIN_BOTTOM = 48;
const CONTENT_W = A4_W - MARGIN_X * 2;

const ACCENT_RED = rgb(0.76, 0.12, 0.12);
const INK_DARK = rgb(0.08, 0.09, 0.12);
const INK_BODY = rgb(0.14, 0.16, 0.21);
const INK_MUTED = rgb(0.42, 0.45, 0.52);
const SURFACE_QUESTION = rgb(0.975, 0.978, 0.985);
const SURFACE_FORMULA = rgb(0.96, 0.968, 0.98);
const SURFACE_ANSWER = rgb(0.96, 0.985, 0.965);
const BORDER_QUESTION = rgb(0.84, 0.86, 0.9);
const BORDER_FORMULA = rgb(0.82, 0.85, 0.9);
const BORDER_ANSWER = rgb(0.22, 0.55, 0.34);
const RULE_LIGHT = rgb(0.84, 0.86, 0.89);

/** Symbols rendered directly with StandardFonts.Symbol for true textbook math typography */
const SYMBOL_CHARS = new Set([
  'α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'κ', 'λ', 'μ', 'ν', 'ξ', 'π', 'ρ', 'σ', 'τ', 'φ', 'χ', 'ψ', 'ω',
  'Γ', 'Δ', 'Θ', 'Λ', 'Ξ', 'Π', 'Σ', 'Φ', 'Ψ', 'Ω',
  '√', '≈', '≠', '≤', '≥', '→', '⇒', '←', '↔', '∞', '∝', '∂', '∫', '∈', '∉', '∀', '∃', '∪', '∩', '°', '±', '×', '÷', '·', '−',
]);

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
  'ₐ': 'a', 'ₑ': 'e', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k',
  'ₙ': 'n', 'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's',
  'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
  'ⁿ': 'n', 'ⁱ': 'i',
};

/**
 * Cleans accidental LaTeX syntax ($...$, \frac, \text, \sqrt, etc.)
 * into clean human-readable Unicode math for chat and PDF export.
 */
export function formatReadableMath(input: string): string {
  let out = input || '';
  out = out.replace(/\\text\{([^}]*)\}/g, '$1');
  out = out.replace(/\\mathrm\{([^}]*)\}/g, '$1');
  out = out.replace(/\\mathbf\{([^}]*)\}/g, '$1');
  for (let i = 0; i < 3; i++) {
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
  out = out.replace(/\\lambda/g, 'λ');
  out = out.replace(/\\mu/g, 'μ');
  out = out.replace(/\\sigma/g, 'σ');
  out = out.replace(/\\rho/g, 'ρ');
  out = out.replace(/\\omega/g, 'ω');
  out = out.replace(/\\Omega/g, 'Ω');
  out = out.replace(/\\phi/g, 'φ');
  out = out.replace(/\\sum/g, 'Σ');
  out = out.replace(/\\infty/g, '∞');
  out = out.replace(/\\left|\\right/g, '');
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, '\n$1\n');
  out = out.replace(/\$([^$\n]+)\$/g, '$1');
  return out;
}

/**
 * Strips unnecessary AI introductions, conclusions, assumptions, and filler phrases.
 */
export function stripAiBoilerplate(raw: string): string {
  let text = (raw || '').trim();
  const qIdx = text.search(/^#{1,3}\s*QUESTION\b|^\*\*QUESTION\*\*/im);
  if (qIdx > 0) {
    text = text.slice(qIdx).trim();
  }
  const lines = text.split(/\r?\n/);
  const dropPatterns = [
    /^\s*(?:sure[!,.]?\s+|certainly[!,.]?\s+|of course[!,.]?\s+)?based on the (?:image|photo|picture|document|pdf|uploaded)[^.\n]*[.:]?\s*$/i,
    /^\s*(?:sure[!,.]?\s+|certainly[!,.]?\s+|okay[!,.]?\s+)?here (?:is|are) the (?:complete |full |detailed |step[- ]by[- ]step )*(?:solution|answer|breakdown|response|working)[^.\n]*[.:]?\s*$/i,
    /^\s*let'?s solve this(?: problem| question| equation)?[.:!]?\s*$/i,
    /^\s*since the (?:prompt|question|text) ends abruptly[^.\n]*[.:]?\s*$/i,
    /^\s*hope this helps[!.]?\s*$/i,
    /^\s*let me know if you (?:have|need)[^.\n]*[.:!]?\s*$/i,
  ];
  return lines
    .filter((line) => !dropPatterns.some((re) => re.test(line)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Detects placeholder directives (like "Solve only", "Solve", "Answer this")
 * so they are NEVER printed inside the PDF QUESTION box.
 */
export function isPlaceholderDirective(text?: string): boolean {
  const s = (text || '').trim().toLowerCase().replace(/[.:!?]+$/g, '');
  if (!s) return true;
  const exact = new Set([
    'solve',
    'solve only',
    'solve it',
    'solve this',
    'solve please',
    'solve the question',
    'solve the problem',
    'solve this question',
    'solve this problem',
    'answer',
    'answer only',
    'answer this',
    'question',
    'work it out',
    'work this out',
    'calculate',
    'calculate this',
    'find the answer',
    'help',
    'explain',
    'explain this',
    'math',
    'solve or explain the attached image step by step',
  ]);
  if (exact.has(s)) return true;
  if (/^solve (?:only|this|it|the (?:attached|uploaded) (?:image|question|problem|pdf))(?: step by step)?$/.test(s)) {
    return true;
  }
  return false;
}

interface GlyphRun {
  text: string;
  fontKind: 'regular' | 'bold' | 'symbol';
  script: 'normal' | 'sup' | 'sub';
}

function tokenizeMathRuns(raw: string, baseBold: boolean): GlyphRun[] {
  let clean = formatReadableMath(raw || '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/•/g, '*')
    .replace(/`/g, '');

  const runs: GlyphRun[] = [];
  const push = (text: string, fontKind: GlyphRun['fontKind'], script: GlyphRun['script']) => {
    if (!text) return;
    const prev = runs[runs.length - 1];
    if (prev && prev.fontKind === fontKind && prev.script === script) {
      prev.text += text;
    } else {
      runs.push({ text, fontKind, script });
    }
  };

  const chars = Array.from(clean);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (SUBSCRIPT_MAP[ch]) {
      push(SUBSCRIPT_MAP[ch], 'regular', 'sub');
      continue;
    }
    if (SUPERSCRIPT_MAP[ch]) {
      push(SUPERSCRIPT_MAP[ch], 'regular', 'sup');
      continue;
    }
    // Support ASCII caret powers like m^2 or x^-3 only when immediately followed by digits/sign/letter
    if (ch === '^' && i + 1 < chars.length && /[0-9\-+a-zA-Z(]/.test(chars[i + 1])) {
      let end = i + 1;
      if (chars[end] === '(') {
        const close = chars.indexOf(')', end + 1);
        if (close > end) {
          push(chars.slice(end + 1, close).join(''), 'regular', 'sup');
          i = close;
          continue;
        }
      } else {
        while (end < chars.length && /[0-9\-+n]/.test(chars[end])) end++;
        const exp = chars.slice(i + 1, end).join('');
        if (exp) {
          push(exp, 'regular', 'sup');
          i = end - 1;
          continue;
        }
      }
    }
    if (SYMBOL_CHARS.has(ch)) {
      push(ch, 'symbol', 'normal');
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 0x20) {
      push(ch, baseBold ? 'bold' : 'regular', 'normal');
    }
  }
  return runs;
}

interface FontsBundle {
  regular: PDFFont;
  bold: PDFFont;
  symbol: PDFFont;
}

function safeFontWidth(font: PDFFont, text: string, size: number): number {
  try {
    return font.widthOfTextAtSize(text, size);
  } catch {
    return text.length * size * 0.55;
  }
}

function getRunFont(fonts: FontsBundle, run: GlyphRun): PDFFont {
  if (run.fontKind === 'symbol') return fonts.symbol;
  if (run.fontKind === 'bold') return fonts.bold;
  return fonts.regular;
}

function getRunSize(size: number, run: GlyphRun): number {
  return run.script === 'normal' ? size : size * 0.7;
}

function parseBoldAndMathRuns(line: string, forceBold = false): GlyphRun[] {
  const parts = (line || '').split(/(\*\*[^*]+\*\*)/g);
  const runs: GlyphRun[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      runs.push(...tokenizeMathRuns(part.slice(2, -2), true));
    } else {
      runs.push(...tokenizeMathRuns(part.replace(/\*/g, ''), forceBold));
    }
  }
  return runs;
}

/** Splits glyph runs into word-level tokens so wrapping never breaks inside numbers or words */
function wrapRuns(runs: GlyphRun[], fonts: FontsBundle, size: number, maxWidth: number): GlyphRun[][] {
  // Flatten into atomic chunks preserving word boundaries
  const words: GlyphRun[][] = [[]];
  for (const run of runs) {
    const pieces = run.text.split(/(\s+)/).flatMap((piece) =>
      !piece || /^\s+$/.test(piece)
        ? [piece]
        : /[\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(piece)
          ? Array.from(piece).flatMap((char) => [char])
          : [piece]
    );
    for (const p of pieces) {
      if (!p) continue;
      if (/^\s+$/.test(p)) {
        if (words[words.length - 1].length > 0) words.push([{ ...run, text: ' ' }]);
        words.push([]);
      } else {
        words[words.length - 1].push({ ...run, text: p });
      }
    }
  }

  const cleanWords = words.filter((w) => w.length > 0);
  const lines: GlyphRun[][] = [[]];
  let curW = 0;

  const measureChunk = (chunk: GlyphRun[]) =>
    chunk.reduce((acc, r) => acc + safeFontWidth(getRunFont(fonts, r), r.text, getRunSize(size, r)), 0);

  for (const chunk of cleanWords) {
    const isSpace = chunk.length === 1 && /^\s+$/.test(chunk[0].text);
    const cw = measureChunk(chunk);
    if (!isSpace && curW + cw > maxWidth && lines[lines.length - 1].length > 0) {
      // Trim trailing space on previous line
      while (
        lines[lines.length - 1].length > 0 &&
        /^\s+$/.test(lines[lines.length - 1][lines[lines.length - 1].length - 1].text)
      ) {
        lines[lines.length - 1].pop();
      }
      lines.push([...chunk]);
      curW = cw;
    } else {
      if (isSpace && lines[lines.length - 1].length === 0) continue;
      lines[lines.length - 1].push(...chunk);
      curW += cw;
    }
  }

  return lines.filter((l) => l.length > 0);
}

function drawRunLine(
  page: PDFPage,
  line: GlyphRun[],
  x: number,
  y: number,
  size: number,
  fonts: FontsBundle,
  color = INK_BODY
) {
  const hasArabic = line.some((run) => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(run.text));
  if (hasArabic) {
    const lineWidth = line.reduce(
      (sum, run) => sum + safeFontWidth(getRunFont(fonts, run), run.text, getRunSize(size, run)),
      0
    );
    const rightAlignedStart = Math.max(x, A4_W - MARGIN_X - lineWidth);
    let cursorX = rightAlignedStart;
    for (const run of line) {
      const f = getRunFont(fonts, run);
      const rSize = getRunSize(size, run);
      const yOffset = run.script === 'sup' ? size * 0.34 : run.script === 'sub' ? -size * 0.18 : 0;
      page.drawText(run.text, {
        x: cursorX,
        y: y + yOffset,
        size: rSize,
        font: f,
        color,
      });
      cursorX += safeFontWidth(f, run.text, rSize);
    }
    return;
  }

  let cursorX = x;
  for (const run of line) {
    const f = getRunFont(fonts, run);
    const rSize = getRunSize(size, run);
    const yOffset = run.script === 'sup' ? size * 0.34 : run.script === 'sub' ? -size * 0.18 : 0;
    try {
      page.drawText(run.text, {
        x: cursorX,
        y: y + yOffset,
        size: rSize,
        font: f,
        color,
      });
      cursorX += safeFontWidth(f, run.text, rSize);
    } catch {
      const asciiFallback = run.text.replace(/[^\x20-\x7E]/g, ' ');
      page.drawText(asciiFallback, {
        x: cursorX,
        y: y + yOffset,
        size: rSize,
        font: fonts.regular,
        color,
      });
      cursorX += safeFontWidth(fonts.regular, asciiFallback, rSize);
    }
  }
}

interface ParsedSection {
  kind: 'question' | 'given' | 'formula' | 'solution' | 'answer' | 'body';
  heading?: string;
  lines: string[];
}

const SECTION_HEADER_MAP: Array<{ re: RegExp; kind: ParsedSection['kind']; heading: string }> = [
  { re: /^(?:#{1,3}\s+|\*\*)?(?:ORIGINAL\s+)?QUESTION(?:\s*\d+)?(?:\*\*|:)?\s*$/i, kind: 'question', heading: 'QUESTION' },
  { re: /^(?:#{1,3}\s+|\*\*)?GIVEN(?:\s+DATA|\s+VALUES)?(?:\*\*|:)?\s*$/i, kind: 'given', heading: 'GIVEN DATA' },
  { re: /^(?:#{1,3}\s+|\*\*)?FORMULAS?(?:\*\*|:)?\s*$/i, kind: 'formula', heading: 'FORMULA' },
  { re: /^(?:#{1,3}\s+|\*\*)?(?:STEP[- ]BY[- ]STEP\s+)?SOLUTIONS?(?:\*\*|:)?\s*$/i, kind: 'solution', heading: 'SOLUTION' },
  { re: /^(?:#{1,3}\s+|\*\*)?(?:FINAL\s+)?ANSWERS?(?:\*\*|:)?\s*$/i, kind: 'answer', heading: 'FINAL ANSWER' },
];

function parseStructuredSolution(answerRaw: string): {
  isStructured: boolean;
  sections: ParsedSection[];
  extractedQuestion: string | null;
} {
  const cleaned = stripAiBoilerplate(answerRaw);
  const lines = cleaned.replace(/\r\n/g, '\n').split('\n');
  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;
  let foundStructuredHeader = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const matched = SECTION_HEADER_MAP.find((s) => s.re.test(trimmed));
    if (matched) {
      foundStructuredHeader = true;
      current = { kind: matched.kind, heading: matched.heading, lines: [] };
      sections.push(current);
      continue;
    }

    // Handle inline "QUESTION: ..." or "FINAL ANSWER: ..." on the same line
    const inlineMatch = trimmed.match(
      /^(?:#{1,3}\s+|\*\*)?(QUESTION|GIVEN DATA|GIVEN|FORMULA|SOLUTION|FINAL ANSWER|ANSWER)(?:\*\*)?:\s*(.+)$/i
    );
    if (inlineMatch) {
      const label = inlineMatch[1].toUpperCase();
      const rest = inlineMatch[2].trim();
      const kind: ParsedSection['kind'] = label.startsWith('QUESTION')
        ? 'question'
        : label.startsWith('GIVEN')
          ? 'given'
          : label.startsWith('FORMULA')
            ? 'formula'
            : label.startsWith('SOLUTION')
              ? 'solution'
              : 'answer';
      const heading =
        kind === 'given' ? 'GIVEN DATA' : kind === 'answer' ? 'FINAL ANSWER' : kind.toUpperCase();
      foundStructuredHeader = true;
      current = { kind, heading, lines: rest ? [rest] : [] };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = { kind: 'body', lines: [] };
      sections.push(current);
    }
    current.lines.push(line);
  }

  const questionSec = sections.find((s) => s.kind === 'question');
  const extractedQuestion = questionSec ? questionSec.lines.join('\n').trim() || null : null;
  return {
    isStructured: foundStructuredHeader,
    sections: sections.filter((s) => s.lines.some((l) => l.trim().length > 0)),
    extractedQuestion,
  };
}

export interface AiPdfExportOptions {
  title: string;
  sourceDocTitle?: string;
  language?: ResolvedLanguageCode;
  entries: Array<{
    question?: string;
    answer: string;
    timestamp?: number;
  }>;
}

function getPdfLabels(language?: ResolvedLanguageCode) {
  switch (language) {
    case 'ar':
      return { question: 'السؤال', given: 'البيانات المعطاة', formula: 'المعادلة', solution: 'الحل', answer: 'الإجابة النهائية', page: 'صفحة' };
    case 'es':
      return { question: 'PREGUNTA', given: 'DATOS', formula: 'FÓRMULA', solution: 'SOLUCIÓN', answer: 'RESPUESTA FINAL', page: 'Página' };
    case 'pt':
      return { question: 'QUESTAO', given: 'DADOS', formula: 'FORMULA', solution: 'SOLUCAO', answer: 'RESPOSTA FINAL', page: 'Pagina' };
    case 'fr':
      return { question: 'QUESTION', given: 'DONNEES', formula: 'FORMULE', solution: 'SOLUTION', answer: 'REPONSE FINALE', page: 'Page' };
    case 'ko':
      return { question: '질문', given: '주어진 자료', formula: '공식', solution: '풀이', answer: '최종 답', page: '페이지' };
    case 'ja':
      return { question: '質問', given: '与えられた情報', formula: '式', solution: '解答', answer: '最終回答', page: 'ページ' };
    case 'id':
      return { question: 'PERTANYAAN', given: 'DATA', formula: 'RUMUS', solution: 'PENYELESAIAN', answer: 'JAWABAN AKHIR', page: 'Halaman' };
    case 'de':
      return { question: 'FRAGE', given: 'GEGEBENE DATEN', formula: 'FORMEL', solution: 'LOSUNG', answer: 'ENDANTWORT', page: 'Seite' };
    default:
      return { question: 'QUESTION', given: 'GIVEN DATA', formula: 'FORMULA', solution: 'SOLUTION', answer: 'FINAL ANSWER', page: 'Page' };
  }
}

async function loadAiPdfFont(language?: ResolvedLanguageCode): Promise<string> {
  const fontUrl =
    language === 'ar'
      ? notoSansArabicUrl
      : language === 'ja'
        ? notoSansJapaneseUrl
        : language === 'ko'
          ? notoSansKoreanUrl
          : notoSansLatinUrl;
  const face = new FontFace('NotoPdf', `url(${fontUrl})`, { weight: '400', style: 'normal' });
  await face.load();
  document.fonts.add(face);
  return 'NotoPdf';
}

function canvasWrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, '').split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }

    const cjk = /[\u3400-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(paragraph);
    if (cjk) {
      let line = '';
      for (const char of Array.from(paragraph)) {
        if (ctx.measureText(line + char).width <= maxWidth) {
          line += char;
        } else {
          if (line) lines.push(line);
          line = char;
        }
      }
      if (line) lines.push(line);
      continue;
    }

    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      if (!word) continue;
      if (ctx.measureText(line + word).width <= maxWidth) {
        line += word;
      } else {
        if (line.trim()) lines.push(line.trimEnd());
        line = word.trimStart();
      }
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines;
}

async function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('Could not render PDF page image.'))),
      'image/jpeg',
      0.92
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function generateCanvasAiAnswerPdfBytes(options: AiPdfExportOptions): Promise<Uint8Array> {
  const fontFamily = await loadAiPdfFont(options.language);
  const labels = getPdfLabels(options.language);
  const rtl = options.language === 'ar';
  const width = 1240;
  const height = 1754;
  const margin = 104;
  const contentWidth = width - margin * 2;
  const lineHeight = 38;
  const pdf = await PDFDocument.create();
  let canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize PDF page rendering.');

  const resetPage = () => {
    ctx!.fillStyle = '#FFFFFF';
    ctx!.fillRect(0, 0, width, height);
    ctx!.direction = rtl ? 'rtl' : 'ltr';
    ctx!.textAlign = rtl ? 'right' : 'left';
  };
  resetPage();
  let y = 72;

  ctx.fillStyle = '#DC2626';
  ctx.font = `700 30px ${fontFamily}, sans-serif`;
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  if (options.title.trim()) {
    ctx.fillText(options.title.trim().slice(0, 90), rtl ? width - margin : margin, y);
  }
  y += 58;

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(width - margin, y);
  ctx.stroke();
  y += 42;

  for (let index = 0; index < options.entries.length; index++) {
    const entry = options.entries[index];
    const question = entry.question?.trim();
    const answer = stripAiBoilerplate(entry.answer || '').replace(/\\n/g, '\n');

    const drawTextBlock = (text: string, size: number, color: string, bold = false) => {
      ctx!.font = `${bold ? 700 : 400} ${size}px ${fontFamily}, sans-serif`;
      ctx!.fillStyle = color;
      ctx!.direction = rtl ? 'rtl' : 'ltr';
      ctx!.textAlign = rtl ? 'right' : 'left';
      const lines = canvasWrapText(ctx!, formatReadableMath(text), contentWidth - 32);
      for (const line of lines) {
        if (y + lineHeight > height - 80) {
          throw new Error('__NEW_PAGE__');
        }
        ctx!.fillText(line, rtl ? width - margin - 16 : margin + 16, y);
        y += lineHeight;
      }
      y += 18;
    };

    const startEntry = () => {
      if (y + 150 > height - 80) throw new Error('__NEW_PAGE__');
      const activeCtx = ctx!;
      activeCtx.fillStyle = '#FFF1F2';
      activeCtx.fillRect(margin, y - 46, contentWidth, 92);
      activeCtx.fillStyle = '#DC2626';
      activeCtx.font = `700 24px ${fontFamily}, sans-serif`;
      activeCtx.textAlign = rtl ? 'right' : 'left';
      activeCtx.fillText(
        options.entries.length > 1 ? `${labels.question} ${index + 1}` : labels.question,
        rtl ? width - margin - 24 : margin + 24,
        y + 18
      );
      y += 118;
    };

    try {
      if (index > 0) y += 28;
      if (question && !isPlaceholderDirective(question)) {
        startEntry();
        drawTextBlock(question, 24, '#1F2937', true);
      }

      ctx.fillStyle = '#111827';
      ctx.font = `700 26px ${fontFamily}, sans-serif`;
      ctx.textAlign = rtl ? 'right' : 'left';
      ctx.fillText(labels.answer, rtl ? width - margin : margin, y);
      y += 54;
      drawTextBlock(answer, 23, '#1F2937');
      y += 30;
    } catch (err) {
      if (!(err instanceof Error) || err.message !== '__NEW_PAGE__') throw err;
      const jpeg = await canvasToJpeg(canvas);
      const image = await pdf.embedJpg(jpeg);
      const page = pdf.addPage([A4_W, A4_H]);
      page.drawImage(image, { x: 0, y: 0, width: A4_W, height: A4_H });

      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize PDF page rendering.');
      resetPage();
      y = 72;
      index--;
    }
  }

  const jpeg = await canvasToJpeg(canvas);
  const image = await pdf.embedJpg(jpeg);
  const page = pdf.addPage([A4_W, A4_H]);
  page.drawImage(image, { x: 0, y: 0, width: A4_W, height: A4_H });
  return pdf.save();
}

export async function generateAiAnswerPdfBytes(options: AiPdfExportOptions): Promise<Uint8Array> {
  if (typeof document !== 'undefined') {
    return generateCanvasAiAnswerPdfBytes(options);
  }

  const doc = await PDFDocument.create();
  try {
    doc.registerFontkit(fontkit);
  } catch {
    // StandardFonts below remain usable if a browser cannot initialize fontkit.
  }

  const unicodeFontUrl =
    options.language === 'ar'
      ? notoSansArabicUrl
      : options.language === 'ja'
        ? notoSansJapaneseUrl
        : options.language === 'ko'
          ? notoSansKoreanUrl
          : notoSansLatinUrl;

  let unicodeFontBytes: ArrayBuffer;
  try {
    const fontResponse = await fetch(unicodeFontUrl);
    if (!fontResponse.ok) throw new Error(`Unable to load PDF font (${fontResponse.status})`);
    unicodeFontBytes = await fontResponse.arrayBuffer();
  } catch {
    unicodeFontBytes = new ArrayBuffer(0);
  }

  let regular: PDFFont;
  let bold: PDFFont;
  if (unicodeFontBytes.byteLength) {
    try {
      regular = await doc.embedFont(new Uint8Array(unicodeFontBytes));
      bold = regular;
    } catch {
      regular = await doc.embedFont(StandardFonts.Helvetica);
      bold = await doc.embedFont(StandardFonts.HelveticaBold);
    }
  } else {
    regular = await doc.embedFont(StandardFonts.Helvetica);
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  }
  const fonts: FontsBundle = {
    regular,
    bold,
    symbol: await doc.embedFont(StandardFonts.Symbol),
  };

  if (options.title.trim()) {
    doc.setTitle(options.title.trim().slice(0, 90));
  }

  const labels = getPdfLabels(options.language);
  const pages: PDFPage[] = [];
  let page = doc.addPage([A4_W, A4_H]);
  page.setRotation(degrees(0));
  pages.push(page);
  let y = A4_H - MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN_BOTTOM) {
      page = doc.addPage([A4_W, A4_H]);
      page.setRotation(degrees(0));
      pages.push(page);
      y = A4_H - MARGIN_TOP;
    }
  };

  const drawBoxSection = (
    heading: string,
    rawLines: string[],
    opts: {
      bg: ReturnType<typeof rgb>;
      border: ReturnType<typeof rgb>;
      accentBar?: ReturnType<typeof rgb>;
      headingColor: ReturnType<typeof rgb>;
      fontSize: number;
      boldBody?: boolean;
      lineHeight: number;
    }
  ) => {
    const padX = 14;
    const padTop = 12;
    const padBottom = 11;
    const innerW = CONTENT_W - padX * 2;
    const wrappedBlocks: GlyphRun[][] = [];

    for (const rawLine of rawLines) {
      const t = rawLine.trim();
      if (!t) {
        wrappedBlocks.push([]);
        continue;
      }
      const cleanLine = t.replace(/^[-*]\s+/, '• ');
      const runs = parseBoldAndMathRuns(cleanLine, opts.boldBody);
      wrappedBlocks.push(...wrapRuns(runs, fonts, opts.fontSize, innerW));
    }

    // Trim trailing blanks
    while (wrappedBlocks.length > 0 && wrappedBlocks[wrappedBlocks.length - 1].length === 0) {
      wrappedBlocks.pop();
    }
    if (!wrappedBlocks.length) return;

    const textH = wrappedBlocks.reduce((acc, l) => acc + (l.length ? opts.lineHeight : opts.lineHeight * 0.45), 0);
    const totalH = padTop + 14 + textH + padBottom;

    // Keep short boxes intact on one page; split very tall boxes naturally across pages
    if (totalH <= A4_H - MARGIN_TOP - MARGIN_BOTTOM) {
      ensureSpace(totalH + 6);
      const boxTop = y;
      const boxBottom = boxTop - totalH;

      page.drawRectangle({
        x: MARGIN_X,
        y: boxBottom,
        width: CONTENT_W,
        height: totalH,
        color: opts.bg,
        borderColor: opts.border,
        borderWidth: 0.75,
      });
      if (opts.accentBar) {
        page.drawRectangle({
          x: MARGIN_X,
          y: boxBottom,
          width: 3.5,
          height: totalH,
          color: opts.accentBar,
        });
      }

      page.drawText(heading, {
        x: MARGIN_X + padX,
        y: boxTop - padTop - 7,
        size: 8.5,
        font: fonts.bold,
        color: opts.headingColor,
      });

      let cy = boxTop - padTop - 22;
      for (const line of wrappedBlocks) {
        if (!line.length) {
          cy -= opts.lineHeight * 0.45;
          continue;
        }
        drawRunLine(page, line, MARGIN_X + padX, cy, opts.fontSize, fonts, INK_DARK);
        cy -= opts.lineHeight;
      }
      y = boxBottom - 14;
    } else {
      ensureSpace(34);
      page.drawText(heading, {
        x: MARGIN_X,
        y,
        size: 9,
        font: fonts.bold,
        color: opts.headingColor,
      });
      y -= 6;
      page.drawLine({
        start: { x: MARGIN_X, y },
        end: { x: A4_W - MARGIN_X, y },
        thickness: 0.8,
        color: opts.accentBar || opts.border,
      });
      y -= 15;
      for (const line of wrappedBlocks) {
        if (!line.length) {
          y -= opts.lineHeight * 0.45;
          continue;
        }
        ensureSpace(opts.lineHeight);
        drawRunLine(page, line, MARGIN_X + 4, y, opts.fontSize, fonts, INK_DARK);
        y -= opts.lineHeight;
      }
      y -= 12;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(30);
    page.drawText(title, {
      x: MARGIN_X,
      y,
      size: 9.5,
      font: fonts.bold,
      color: ACCENT_RED,
    });
    y -= 5;
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: A4_W - MARGIN_X, y },
      thickness: 0.7,
      color: RULE_LIGHT,
    });
    y -= 14;
  };

  const drawFlowLines = (rawLines: string[], fontSize = 10.2, lineHeight = 15.6) => {
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        y -= 5.5;
        continue;
      }
      if (/^---+$/.test(trimmed)) {
        ensureSpace(12);
        y -= 3;
        page.drawLine({
          start: { x: MARGIN_X, y },
          end: { x: A4_W - MARGIN_X, y },
          thickness: 0.5,
          color: RULE_LIGHT,
        });
        y -= 9;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (hMatch) {
        const size = hMatch[1].length === 1 ? 12.5 : hMatch[1].length === 2 ? 11.2 : 10.4;
        y -= 4;
        ensureSpace(size + 10);
        const lines = wrapRuns(parseBoldAndMathRuns(hMatch[2], true), fonts, size, CONTENT_W);
        for (const l of lines) {
          ensureSpace(size + 6);
          drawRunLine(page, l, MARGIN_X, y, size, fonts, INK_DARK);
          y -= size * 1.4;
        }
        y -= 2;
        continue;
      }

      const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
      if (bulletMatch) {
        const lines = wrapRuns(parseBoldAndMathRuns(bulletMatch[1]), fonts, fontSize, CONTENT_W - 18);
        lines.forEach((l, li) => {
          ensureSpace(lineHeight);
          if (li === 0) {
            page.drawCircle({ x: MARGIN_X + 7, y: y + 3.2, size: 1.7, color: ACCENT_RED });
          }
          drawRunLine(page, l, MARGIN_X + 18, y, fontSize, fonts, INK_BODY);
          y -= lineHeight;
        });
        y -= 1.5;
        continue;
      }

      const numMatch = trimmed.match(/^(\d+[.)]|Step\s+\d+:?)\s+(.*)$/i);
      if (numMatch) {
        const label = numMatch[1];
        const labelW = Math.max(18, safeFontWidth(fonts.bold, `${label} `, fontSize));
        const lines = wrapRuns(parseBoldAndMathRuns(numMatch[2]), fonts, fontSize, CONTENT_W - labelW - 2);
        lines.forEach((l, li) => {
          ensureSpace(lineHeight);
          if (li === 0) {
            page.drawText(label, {
              x: MARGIN_X + 2,
              y,
              size: fontSize,
              font: fonts.bold,
              color: INK_DARK,
            });
          }
          drawRunLine(page, l, MARGIN_X + 2 + labelW, y, fontSize, fonts, INK_BODY);
          y -= lineHeight;
        });
        y -= 2;
        continue;
      }

      const lines = wrapRuns(parseBoldAndMathRuns(trimmed), fonts, fontSize, CONTENT_W);
      for (const l of lines) {
        ensureSpace(lineHeight);
        drawRunLine(page, l, MARGIN_X, y, fontSize, fonts, INK_BODY);
        y -= lineHeight;
      }
      y -= 1.5;
    }
  };

  // Render strictly Question -> Given Data -> Formula -> Solution -> Final Answer (no decorative report header/date!)
  for (let idx = 0; idx < options.entries.length; idx++) {
    const entry = options.entries[idx];
    if (idx > 0) {
      ensureSpace(26);
      y -= 6;
      page.drawLine({
        start: { x: MARGIN_X, y },
        end: { x: A4_W - MARGIN_X, y },
        thickness: 0.7,
        color: RULE_LIGHT,
      });
      y -= 18;
    }

    const parsed = parseStructuredSolution(entry.answer || '');
    const userQ = entry.question?.trim();
    const qPrefix = options.entries.length > 1 ? `${labels.question} ${idx + 1}` : labels.question;

    if (parsed.isStructured) {
      // Render QUESTION strictly FIRST from the extracted verbatim question (never placeholder user prompts!)
      const qSection = parsed.sections.find((s) => s.kind === 'question');
      if (qSection && qSection.lines.some((l) => l.trim().length > 0)) {
        drawBoxSection(qPrefix, qSection.lines, {
          bg: SURFACE_QUESTION,
          border: BORDER_QUESTION,
          accentBar: ACCENT_RED,
          headingColor: ACCENT_RED,
          fontSize: 10.6,
          boldBody: true,
          lineHeight: 15.8,
        });
      } else if (userQ && !isPlaceholderDirective(userQ)) {
        drawBoxSection(qPrefix, userQ.split(/\r?\n/), {
          bg: SURFACE_QUESTION,
          border: BORDER_QUESTION,
          accentBar: ACCENT_RED,
          headingColor: ACCENT_RED,
          fontSize: 10.6,
          boldBody: true,
          lineHeight: 15.8,
        });
      }

      for (const sec of parsed.sections) {
        if (sec.kind === 'question') continue;
        if (sec.kind === 'given') {
          drawSectionHeading(labels.given);
          drawFlowLines(sec.lines, 10.1, 15.2);
          y -= 9;
        } else if (sec.kind === 'formula') {
          drawBoxSection(labels.formula, sec.lines, {
            bg: SURFACE_FORMULA,
            border: BORDER_FORMULA,
            headingColor: INK_MUTED,
            fontSize: 10.5,
            boldBody: true,
            lineHeight: 15.8,
          });
        } else if (sec.kind === 'solution') {
          drawSectionHeading(labels.solution);
          drawFlowLines(sec.lines, 10.2, 15.8);
          y -= 10;
        } else if (sec.kind === 'answer') {
          drawBoxSection(labels.answer, sec.lines, {
            bg: SURFACE_ANSWER,
            border: BORDER_ANSWER,
            accentBar: BORDER_ANSWER,
            headingColor: BORDER_ANSWER,
            fontSize: 11,
            boldBody: true,
            lineHeight: 16.5,
          });
        } else {
          drawFlowLines(sec.lines, 10.2, 15.6);
          y -= 6;
        }
      }
    } else {
      // Non-structured answer: omit placeholder directives like "Solve only" completely
      if (userQ && !isPlaceholderDirective(userQ)) {
        drawBoxSection(qPrefix, userQ.split(/\r?\n/), {
          bg: SURFACE_QUESTION,
          border: BORDER_QUESTION,
          accentBar: ACCENT_RED,
          headingColor: ACCENT_RED,
          fontSize: 10.6,
          boldBody: true,
          lineHeight: 15.8,
        });
      }
      const cleanedBody = stripAiBoilerplate(entry.answer || '');
      drawFlowLines(cleanedBody.replace(/\r\n/g, '\n').split('\n'), 10.2, 15.8);
    }
  }

  // Only show subtle page numbers when the document spans more than 1 page (no dates, no report labels)
  if (pages.length > 1) {
    pages.forEach((p, i) => {
      const label = `${labels.page} ${i + 1} / ${pages.length}`;
      const w = safeFontWidth(fonts.regular, label, 8);
      p.drawText(label, {
        x: A4_W - MARGIN_X - w,
        y: 24,
        size: 8,
        font: fonts.regular,
        color: INK_MUTED,
      });
    });
  }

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
