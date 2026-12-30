import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface IncomingImage {
  data: string;
  mimeType: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getErrorStatus(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const s = (error as { status?: unknown }).status;
    if (typeof s === 'number') return s;
  }
  return undefined;
}

function isQuotaOrRateLimitError(error: unknown): boolean {
  if (getErrorStatus(error) === 429) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('RATE LIMIT') || msg.includes('QUOTA');
}

function isModelUnavailableError(error: unknown): boolean {
  if (getErrorStatus(error) === 404) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('MODEL_NOT_FOUND') || msg.includes('NOT FOUND') || msg.includes('UNSUPPORTED MODEL');
}

function isAuthError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('UNAUTHENTICATED');
}

function sanitizeImages(raw: unknown, maxCount = 4): IncomingImage[] {
  if (!Array.isArray(raw)) return [];
  const clean: IncomingImage[] = [];
  for (const item of raw.slice(0, maxCount)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { data?: unknown; mimeType?: unknown; dataUrl?: unknown };
    let data = typeof obj.data === 'string' ? obj.data : '';
    let mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.toLowerCase() : '';
    if (!data && typeof obj.dataUrl === 'string') {
      const m = obj.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        mimeType = m[1].toLowerCase();
        data = m[2];
      }
    }
    if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
    if (!data || !ALLOWED_IMAGE_MIMES.has(mimeType)) continue;
    if (data.length > 8_000_000) continue;
    clean.push({ data, mimeType });
  }
  return clean;
}

async function createWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  buildParams: (model: string, compact: boolean) => Parameters<GoogleGenAI['interactions']['create']>[0]
): Promise<{ output_text?: string }> {
  const attempts: Array<{ model: string; compact: boolean }> = [
    { model: primaryModel, compact: false },
  ];
  if (primaryModel !== 'gemini-3.5-flash-lite') {
    attempts.push({ model: 'gemini-3.5-flash-lite', compact: false });
  }
  attempts.push({ model: 'gemini-3.5-flash-lite', compact: true });

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const result = await ai.interactions.create({
        ...buildParams(attempt.model, attempt.compact),
        stream: false,
      } as Parameters<GoogleGenAI['interactions']['create']>[0]);
      return result as { output_text?: string };
    } catch (err) {
      lastError = err;
      if (isAuthError(err)) throw err;
      if (isQuotaOrRateLimitError(err) || isModelUnavailableError(err)) {
        console.warn(`Gemini attempt failed (${attempt.model}, compact=${attempt.compact}):`, err instanceof Error ? err.message : err);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function createStudioWithFallback(
  ai: GoogleGenAI,
  buildParams: (model: string) => Parameters<GoogleGenAI['interactions']['create']>[0]
): Promise<{ output_text?: string }> {
  const attempts: Array<{ model: string; timeoutMs: number }> = [
    { model: 'gemini-3.5-flash-lite', timeoutMs: 22_000 },
    { model: 'gemini-helium', timeoutMs: 20_000 },
  ];
  let lastError: unknown;
  for (const entry of attempts) {
    try {
      const result = await withTimeout(
        ai.interactions.create({
          ...buildParams(entry.model),
          stream: false,
        } as Parameters<GoogleGenAI['interactions']['create']>[0]),
        entry.timeoutMs,
        `Studio AI (${entry.model})`
      );
      return result as { output_text?: string };
    } catch (err) {
      lastError = err;
      if (isAuthError(err)) throw err;
      const isTimeout = err instanceof Error && /timed out/i.test(err.message);
      if (isTimeout || isQuotaOrRateLimitError(err) || isModelUnavailableError(err)) {
        console.warn(`Studio AI attempt failed (${entry.model}):`, err instanceof Error ? err.message : err);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const AI_LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  ar: 'Arabic',
  es: 'Spanish',
  pt: 'Portuguese',
  fr: 'French',
  ko: 'Korean',
  ja: 'Japanese',
  id: 'Indonesian',
  de: 'German',
};

function resolveAiLanguage(raw: unknown): { code: string; name: string } {
  const c = typeof raw === 'string' ? raw.trim().toLowerCase().split('-')[0] : 'en';
  if (c in AI_LANGUAGE_NAMES) {
    return { code: c, name: AI_LANGUAGE_NAMES[c] };
  }
  return { code: 'en', name: 'English' };
}

function buildLanguageDirective(lang: { code: string; name: string }, isTranslateMode = false): string {
  if (isTranslateMode) {
    return `LANGUAGE RULE: If the user specifies a target language, translate into that target language. Otherwise translate into ${lang.name} (${lang.code}). Write any brief labels or headings in ${lang.name}.`;
  }
  return `MANDATORY OUTPUT LANGUAGE: You MUST write 100% of your entire response (every heading, label, explanation, summary, bullet, quiz question/option/explanation, poster text, and note) strictly in ${lang.name} (${lang.code}). NEVER switch back to English unless the user explicitly asks you to translate into English.`;
}

function localizedApiError(langCode: string, key: 'missing_key' | 'empty_prompt' | 'empty_response' | 'quota' | 'auth'): string {
  const table: Record<string, Record<typeof key, string>> = {
    ar: {
      missing_key: 'مفتاح GEMINI_API_KEY غير مُعدّ في متغيرات البيئة.',
      empty_prompt: 'يرجى كتابة سؤال أو إرفاق صورة أو رفع ملف PDF أولاً.',
      empty_response: 'أعاد المساعد الذكي استجابة فارغة. يرجى المحاولة مرة أخرى.',
      quota: 'تم الوصول إلى حد الاستخدام في Gemini API. انتظر قليلاً ثم أعد المحاولة.',
      auth: 'خطأ في صلاحيات مفتاح GEMINI_API_KEY.',
    },
    es: {
      missing_key: 'GEMINI_API_KEY no está configurada en las variables de entorno.',
      empty_prompt: 'Escribe una pregunta, adjunta una imagen o sube un PDF primero.',
      empty_response: 'El asistente IA devolvió una respuesta vacía. Inténtalo de nuevo.',
      quota: 'Se alcanzó el límite de Gemini API. Espera un momento e inténtalo de nuevo.',
      auth: 'Error de permisos en la clave GEMINI_API_KEY.',
    },
    fr: {
      missing_key: 'GEMINI_API_KEY n’est pas configurée dans les variables d’environnement.',
      empty_prompt: 'Veuillez écrire une question, joindre une image ou importer un PDF.',
      empty_response: 'L’assistant IA a renvoyé une réponse vide. Veuillez réessayer.',
      quota: 'Limite de l’API Gemini atteinte. Patientez un instant et réessayez.',
      auth: 'Erreur d’autorisation pour GEMINI_API_KEY.',
    },
    pt: {
      missing_key: 'GEMINI_API_KEY não está configurada nas variáveis de ambiente.',
      empty_prompt: 'Digite uma pergunta, anexe uma imagem ou envie um PDF primeiro.',
      empty_response: 'O assistente IA retornou uma resposta vazia. Tente novamente.',
      quota: 'Limite da API Gemini atingido. Aguarde e tente novamente.',
      auth: 'Erro de permissão na chave GEMINI_API_KEY.',
    },
    de: {
      missing_key: 'GEMINI_API_KEY ist nicht in den Umgebungsvariablen konfiguriert.',
      empty_prompt: 'Bitte gib eine Frage ein, füge ein Bild an oder lade ein PDF hoch.',
      empty_response: 'Der KI-Assistent hat eine leere Antwort geliefert. Bitte erneut versuchen.',
      quota: 'Gemini-API-Limit erreicht. Bitte kurz warten und erneut versuchen.',
      auth: 'Berechtigungsfehler bei GEMINI_API_KEY.',
    },
    ko: {
      missing_key: '환경 변수에 GEMINI_API_KEY가 설정되어 있지 않습니다.',
      empty_prompt: '질문을 입력하거나 이미지/PDF를 먼저 첨부해 주세요.',
      empty_response: 'AI 응답이 비어 있습니다. 다시 시도해 주세요.',
      quota: 'Gemini API 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
      auth: 'GEMINI_API_KEY 권한 오류가 발생했습니다.',
    },
    ja: {
      missing_key: 'GEMINI_API_KEY が環境変数に設定されていません。',
      empty_prompt: '質問を入力するか、画像またはPDFを添付してください。',
      empty_response: 'AIから空の応答が返されました。もう一度お試しください。',
      quota: 'Gemini API の利用上限に達しました。しばらくしてから再試行してください。',
      auth: 'GEMINI_API_KEY の権限エラーです。',
    },
    id: {
      missing_key: 'GEMINI_API_KEY belum dikonfigurasi di variabel lingkungan.',
      empty_prompt: 'Tulis pertanyaan, lampirkan gambar, atau unggah PDF terlebih dahulu.',
      empty_response: 'Asisten AI mengembalikan respons kosong. Silakan coba lagi.',
      quota: 'Batas Gemini API tercapai. Tunggu sebentar lalu coba lagi.',
      auth: 'Terjadi kesalahan izin pada GEMINI_API_KEY.',
    },
    en: {
      missing_key: 'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your environment variables.',
      empty_prompt: 'Please type a question, attach an image, or upload a PDF.',
      empty_response: 'The AI assistant returned an empty response. Please try again.',
      quota: 'Gemini API rate limit reached. Wait ~60 seconds and try again.',
      auth: 'API key permission error. Please check GEMINI_API_KEY.',
    },
  };
  return (table[langCode] || table.en)[key];
}

const MODE_PROMPTS: Record<string, string> = {
  chat: 'Answer the user question thoroughly, clearly, and accurately like an expert tutor. Explain concepts in plain language with helpful examples. DO NOT use GIVEN DATA / FORMULA / FINAL ANSWER headings for conceptual, general, writing, or non-calculation questions. Only use step-by-step GIVEN DATA and FORMULA sections if the user is explicitly asking to solve a quantitative math/physics/chemistry/engineering calculation problem.',
  summarize:
    'Provide a comprehensive, well-structured summary of the document: start with a clear overview, then break down every main section and key takeaway with page references where identifiable.',
  key_points:
    'Distill this document into clear, informative bulleted key points grouped logically by topic, with brief explanations and page references where identifiable.',
  explain:
    'Explain every concept, section, term, or problem in depth using simple, easy-to-follow language. Start with a clear overview, break down each idea step by step, include concrete examples or analogies, and end with a concise Key Takeaways recap.',
  translate:
    'Translate the content accurately and naturally into the language requested by the user while preserving headings, structure, numbers, formulas, and page references.',
  extract:
    'Extract important structured information clearly: key dates, names/entities, figures/metrics, formulas, action items, and main conclusions, with brief context for each.',
  study_notes:
    'Create thorough, exam-ready study notes with structured headings, clear explanations, core definitions, key formulas (only if relevant to the subject), worked examples, and a quick review summary.',
  math: `STRICT QUESTION AND SOLUTION MODE (use ONLY for solving a calculation/quantitative question). Translate these 5 section headings into the mandatory output language while keeping the exact order:

## QUESTION
Extract and transcribe the COMPLETE original question verbatim from the user's text, uploaded image, or PDF (preserving exact wording, numbers, symbols, units, and all sub-questions). NEVER replace it with a placeholder. If part of the question is unreadable, note it briefly instead of guessing.

## GIVEN DATA
List ONLY the relevant values and conditions explicitly stated in the question, with units.

## FORMULA
State ONLY the formula(s) required to solve the question.

## SOLUTION
Provide the actual calculations step by step:
- Show the formula before substitution.
- Substitute the exact given values with units.
- Show intermediate calculations clearly without skipping important steps.
- Explain important steps briefly.
- Answer every part/sub-question.
- If information is missing or insufficient, state clearly what is missing instead of fabricating values.

## FINAL ANSWER
State the exact final answer clearly with its proper unit.`,
  quiz:
    'Generate a practice quiz based strictly on the provided document, image, or topic, with clear teaching explanations for each correct answer.',
  transcribe:
    'Transcribe the EXACT content shown in the image verbatim and neatly. Preserve original wording, spelling, punctuation, capitalization, headings, numbering, bullet lists, tables, and formulas.',
  reconstruct:
    'Analyze the document layout, preserve every image/logo/diagram/table position, decipher handwriting carefully, fix obvious spelling/grammar/punctuation errors without changing names/numbers/dates/prices, and output structured positioned blocks as JSON.',
};

const BASE_SYSTEM_INSTRUCTION = `You are a precise, accurate tutor and document assistant.

CORE RULES:
1. Answer general knowledge, academic questions, AND document questions directly and accurately.
2. STRICTLY CONDITIONAL SOLVING FORMAT:
   - ONLY use the structured headings (QUESTION / GIVEN DATA / FORMULA / SOLUTION / FINAL ANSWER, translated into the active output language) when the user is ACTUALLY asking you to **solve a mathematical, physics, chemistry, accounting, or numerical calculation problem** (typed, from an image, or from a PDF) OR when Task explicitly selects math solving mode.
   - For ALL other questions (chat, definitions, explanations, essays, summaries, comparisons, coding, advice, general knowledge, greetings, document Q&A, study notes), NEVER output "GIVEN DATA" or "FORMULA" headings! Answer naturally in clean, well-organized paragraphs, bullet lists, or helpful topic headings.
3. STRICTLY FORBIDDEN filler phrases — NEVER add unrequested greetings, fake problem statements, or fluff like "Based on the image provided...", "Let's solve this problem.", or "Hope this helps!".
4. When PDF document text or rendered PDF page images are attached AND relevant:
   - Read all printed or handwritten text, equations, tables, labels, and diagrams directly from the attached page images/text.
   - NEVER claim a page has no selectable text or tell the user to run OCR when its page image is attached.
   - If the user asks an unrelated general/academic question while a PDF is selected, answer their question directly.
5. Format cleanly with Markdown headings, bullet lists, numbered steps, and bold highlights. NEVER use LaTeX delimiters or commands ($...$, $$...$$, \\frac, \\text, \\times, \\sqrt); always write crisp plain Unicode math (e.g. a = (v - v₀) / t, s = v₀t + ½at², x² + y² = r², √(x), π, Δ, θ, ×, ÷, →, 5 m/s²).`;

function stripAiBoilerplate(raw: string, isMathMode: boolean): string {
  let text = (raw || '').trim();
  if (isMathMode) {
    const qIdx = text.search(/^#{1,3}\s*(?:QUESTION|السؤال|PREGUNTA|PERGUNTA|FRAGE|질문|質問|PERTANYAAN)\b/im);
    if (qIdx > 0) {
      text = text.slice(qIdx).trim();
    }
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
  const filtered = lines.filter((line) => !dropPatterns.some((re) => re.test(line)));
  return filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/ai/assist', async (req, res) => {
    try {
      const body = req.body ?? {};
      const lang = resolveAiLanguage(body.language);
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: localizedApiError(lang.code, 'missing_key'),
        });
        return;
      }

      const fullDocText =
        typeof body.documentText === 'string' ? body.documentText.slice(0, 60000) : '';
      const compactDocText = fullDocText.slice(0, 22000);
      const documentTitle =
        typeof body.documentTitle === 'string' ? body.documentTitle.slice(0, 200) : '';
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 10000) : '';
      const mode = typeof body.mode === 'string' && body.mode in MODE_PROMPTS ? body.mode : 'chat';
      const selectionText =
        typeof body.selectionText === 'string' ? body.selectionText.trim().slice(0, 10000) : '';
      const images = sanitizeImages(body.images, 4);
      const pdfPageImages = sanitizeImages(body.pdfPageImages, 6);
      const allImages = [...pdfPageImages, ...images];
      const history = Array.isArray(body.history) ? body.history.slice(-10) : [];

      if (!fullDocText && !selectionText && !prompt && allImages.length === 0) {
        res.status(400).json({ error: localizedApiError(lang.code, 'empty_prompt') });
        return;
      }

      const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
      const thinkingLevel =
        mode === 'math' ||
        mode === 'explain' ||
        mode === 'study_notes' ||
        mode === 'quiz' ||
        mode === 'transcribe' ||
        mode === 'reconstruct' ||
        allImages.length > 0
          ? 'medium'
          : 'low';

      if (mode === 'reconstruct') {
        const interaction = await createWithFallback(ai, primaryModel, (model) => {
          const promptText =
            prompt ||
            'Analyze this document photo completely. Return every heading, paragraph, list, table, footer, divider, and EVERY visual element (photo, logo, diagram, chart, illustration, signature, stamp) with accurate normalized bounding boxes (0 to 1000).';
          const inputPayload =
            allImages.length > 0
              ? [
                  { type: 'text' as const, text: promptText },
                  ...allImages.map((img) => ({
                    type: 'image' as const,
                    data: img.data,
                    mime_type: img.mimeType,
                  })),
                ]
              : promptText;

          return {
            model,
            input: inputPayload,
            system_instruction: `You are an expert AI document layout reconstruction engine.
Your job is to inspect a document image and reconstruct it as a clean, professional, layout-faithful structured JSON document.

CRITICAL LAYOUT RULES:
1. Preserve the ORIGINAL spatial layout faithfully using a 0..1000 normalized coordinate system where (0,0) is top-left and (1000,1000) is bottom-right.
2. Keep columns, side-by-side blocks, centered titles, right-aligned dates/totals/signatures, and header logo positions EXACTLY where they appear relative to each other. DO NOT collapse multi-column layouts into one left-aligned column!
3. Detect and include EVERY visual element as a block with type="image":
   - Photographs, company logos, diagrams, charts, graphs, maps, drawings, decorative illustrations, handwritten signatures, official stamps/seals.
   - Give each type="image" block a tight, accurate bounding box (xmin, ymin, xmax, ymax) so the client can crop and keep the actual visual inside the reconstructed document!
   - NEVER omit images, logos, charts, or diagrams!
4. Detect real tables as type="table" and populate tableRows (2D array of strings, row 0 = header if present). Keep exact numbers, currencies, totals, and column alignment!
5. Classify text accurately:
   - Main document title -> type="heading" (fontSize 18-24, bold=true)
   - Section titles -> type="subheading" (fontSize 12.5-15, bold=true)
   - Bullet or numbered lists -> type="list" (separate items with newlines, keep "- " or "1. ")
   - Horizontal rules/lines -> type="divider"
   - Bottom page footnotes/contact bars -> type="footer" (fontSize 8-9)
   - Everything else -> type="paragraph" (fontSize 9.5-11.5)
6. Handwriting & OCR Correction:
   - Decipher messy, cursive, or unclear handwriting carefully using letter shapes and sentence context.
   - Gently fix obvious spelling, grammar, and missing punctuation so poorly written notes become clean, professional text.
   - NEVER invent missing information! NEVER silently change names, numbers, dates, phone numbers, emails, addresses, prices, totals, or formulas!
   - If ANY word, name, number, or date cannot be read with confidence, keep your best guess wrapped like [?word?] (or [?]) and set needsReview=true with a brief reviewNote explaining what to double-check.
7. For math/science formulas, write clean plain Unicode math (x², √(x), π, ×, ÷, =, →, ½) — NEVER LaTeX ($...$, \\frac).
8. Ensure text blocks DO NOT overlap image blocks or each other. Return JSON matching the schema ONLY.`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  correctionSummary: { type: 'string' },
                  blocks: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        type: {
                          type: 'string',
                          enum: ['heading', 'subheading', 'paragraph', 'list', 'table', 'image', 'divider', 'footer'],
                        },
                        xmin: { type: 'number' },
                        ymin: { type: 'number' },
                        xmax: { type: 'number' },
                        ymax: { type: 'number' },
                        text: { type: 'string' },
                        align: { type: 'string', enum: ['left', 'center', 'right'] },
                        fontSize: { type: 'number' },
                        bold: { type: 'boolean' },
                        italic: { type: 'boolean' },
                        tableRows: {
                          type: 'array',
                          items: {
                            type: 'array',
                            items: { type: 'string' },
                          },
                        },
                        imageLabel: { type: 'string' },
                        needsReview: { type: 'boolean' },
                        reviewNote: { type: 'string' },
                      },
                      required: ['type', 'xmin', 'ymin', 'xmax', 'ymax', 'text'],
                    },
                  },
                },
                required: ['title', 'blocks'],
              },
            },
            generation_config: { thinking_level: 'medium' },
            store: false,
          };
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        let reconstructed: unknown;
        try {
          reconstructed = JSON.parse(rawJson);
        } catch {
          const start = rawJson.indexOf('{');
          const end = rawJson.lastIndexOf('}');
          if (start >= 0 && end > start) {
            reconstructed = JSON.parse(rawJson.slice(start, end + 1));
          } else {
            res.status(502).json({ error: 'Could not parse reconstructed document layout. Please retry.' });
            return;
          }
        }
        res.json({ type: 'reconstruct', document: reconstructed });
        return;
      }

      if (mode === 'transcribe') {
        const interaction = await createWithFallback(ai, primaryModel, (model) => {
          const promptText =
            prompt ||
            'Transcribe the exact content of this scanned document or handwritten page verbatim and neatly.';
          const inputPayload =
            allImages.length > 0
              ? [
                  { type: 'text' as const, text: promptText },
                  ...allImages.map((img) => ({
                    type: 'image' as const,
                    data: img.data,
                    mime_type: img.mimeType,
                  })),
                ]
              : promptText;
          return {
            model,
            input: inputPayload,
            system_instruction: `You are a precision verbatim OCR and handwriting transcription engine.
RULES:
1. Transcribe the EXACT words, numbers, symbols, punctuation, headings, bullet points, tables, and equations visible in the image(s).
2. Even when handwriting is messy, rushed, cursive, faint, or partially unclear, use visual letter shapes and surrounding sentence context to carefully decipher the EXACT intended text.
3. Preserve line breaks, paragraph structure, numbering, and layout cleanly and neatly.
4. For equations or math/science symbols, write clean plain Unicode math (e.g. x², √(x), π, ×, ÷, =, →, ½) — NEVER use LaTeX ($...$, \\frac, \\text).
5. DO NOT summarize, explain, paraphrase, answer questions written on the page, or add ANY extra words before or after.
6. NEVER write phrases like "Here is the text", "This is the transcribed document", "Scanned document", "Transcription:", or markdown code fences.
7. DO NOT invent or add text that is not on the page. If a word is genuinely unreadable even with context, write [?].
Start immediately with the very first word visible on the page and end with the very last word.`,
            generation_config: { thinking_level: 'medium' },
            store: false,
          };
        });

        const transcribed = (interaction.output_text ?? '')
          .trim()
          .replace(/^```[\w-]*\s*\n?/, '')
          .replace(/\n?```$/, '')
          .replace(/^(?:sure[!,.]?\s+|okay[!,.]?\s+|certainly[!,.]?\s+)?(?:here\s+is|this\s+is|below\s+is)\s+(?:the\s+)?(?:neat\s+|exact\s+|verbatim\s+|transcribed\s+|scanned\s+)*(?:text|transcription|content|document|page)[^\n:]*:\s*\n+/i, '')
          .trim();
        res.json({ type: 'text', text: transcribed });
        return;
      }

      if (mode === 'quiz') {
        const interaction = await createWithFallback(ai, primaryModel, (model, compact) => {
          const activeImages = compact ? allImages.slice(0, 4) : allImages;
          const textInput = `${documentTitle ? `Document Title: ${documentTitle}\n\n` : ''}${(compact ? compactDocText : fullDocText) || selectionText ? `Document Content:\n${(compact ? compactDocText : fullDocText) || selectionText}\n\n` : ''}${pdfPageImages.length > 0 ? `(${pdfPageImages.length} scanned PDF page image${pdfPageImages.length === 1 ? '' : 's'} attached — read all visible text and details from the page image(s).)\n\n` : ''}User request: ${prompt || 'Create 5 multiple-choice questions testing comprehension of key facts and concepts.'}`;
          const content =
            activeImages.length > 0
              ? [
                  { type: 'text' as const, text: textInput },
                  ...activeImages.map((img) => ({
                    type: 'image' as const,
                    data: img.data,
                    mime_type: img.mimeType,
                  })),
                ]
              : textInput;

          return {
            model,
            input: content,
            system_instruction: `${buildLanguageDirective(lang)}\nCreate concise, accurate multiple-choice quizzes grounded in the provided document, image, or topic. Write title, questions, options, and explanations in ${lang.name}. Return JSON only matching the schema. Include the source page/section in each explanation when available.`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  questions: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        question: { type: 'string' },
                        options: { type: 'array', items: { type: 'string' } },
                        correctIndex: { type: 'integer' },
                        explanation: { type: 'string' },
                        sourcePage: { type: 'string' },
                      },
                      required: ['question', 'options', 'correctIndex', 'explanation'],
                    },
                  },
                },
                required: ['title', 'questions'],
              },
            },
            generation_config: { thinking_level: 'low' },
            store: false,
          };
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        const quiz = JSON.parse(rawJson);
        res.json({ type: 'quiz', quiz });
        return;
      }

      const historyText = history
        .filter(
          (h: unknown): h is { role: 'user' | 'assistant'; content: string } =>
            Boolean(
              h &&
                typeof h === 'object' &&
                'content' in h &&
                typeof (h as { content: unknown }).content === 'string' &&
                'role' in h &&
                ((h as { role: unknown }).role === 'user' || (h as { role: unknown }).role === 'assistant')
            )
        )
        .map(
          (h: { role: 'user' | 'assistant'; content: string }) =>
            `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content.slice(0, 1800)}`
        )
        .join('\n\n');

      const interaction = await createWithFallback(ai, primaryModel, (model, compact) => {
        const docContent = compact ? compactDocText : fullDocText;
        const activePdfImages = compact ? pdfPageImages.slice(0, 4) : pdfPageImages;
        const activeUserImages = images;
        const activeAllImages = [...activePdfImages, ...activeUserImages];

        const composedPrompt = [
          mode !== 'chat' ? `Task: ${MODE_PROMPTS[mode]}` : '',
          docContent
            ? `Attached PDF${documentTitle ? ` ("${documentTitle}")` : ''}:\n--- DOCUMENT START ---\n${docContent}\n--- DOCUMENT END ---`
            : '',
          activePdfImages.length > 0
            ? `(${activePdfImages.length} scanned PDF page image${activePdfImages.length === 1 ? '' : 's'} attached FIRST in order — read all printed/handwritten text, equations, tables, and diagrams directly from them and treat them as the actual document content.)`
            : '',
          selectionText ? `Selected Excerpt:\n"""\n${selectionText}\n"""` : '',
          historyText && !compact ? `Conversation history (maintain context for follow-ups):\n${historyText}` : '',
          activeUserImages.length > 0
            ? `(${activeUserImages.length} user-attached photo${activeUserImages.length === 1 ? '' : 's'} attached${activePdfImages.length > 0 ? ' AFTER the PDF page images' : ''} — examine carefully for handwritten or printed text, equations, diagrams, and details.)`
            : '',
          `User Question: ${prompt || (activeAllImages.length > 0 ? 'Read and explain what is shown in the attached document/image carefully.' : MODE_PROMPTS[mode])}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const inputPayload =
          activeAllImages.length > 0
            ? [
                { type: 'text' as const, text: composedPrompt },
                ...activeAllImages.map((img) => ({
                  type: 'image' as const,
                  data: img.data,
                  mime_type: img.mimeType,
                })),
              ]
            : composedPrompt;

        return {
          model,
          input: inputPayload,
          system_instruction: `${buildLanguageDirective(lang, mode === 'translate')}\n\n${BASE_SYSTEM_INSTRUCTION}`,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
        };
      });

      const rawAnswer = interaction.output_text?.trim();
      if (!rawAnswer) {
        res.status(502).json({ error: localizedApiError(lang.code, 'empty_response') });
        return;
      }
      const answer = stripAiBoilerplate(rawAnswer, mode === 'math');

      res.json({ type: 'text', text: answer });
    } catch (error) {
      const lang = resolveAiLanguage(req.body?.language);
      const message = error instanceof Error ? error.message : 'AI request failed.';
      console.error('AI assist error:', message);
      if (isAuthError(error)) {
        res.status(403).json({
          error: `${localizedApiError(lang.code, 'auth')} (${message.slice(0, 140)})`,
        });
        return;
      }
      if (isQuotaOrRateLimitError(error)) {
        const zeroLimit = /limit:\s*0\b/i.test(message);
        res.status(429).json({
          error: zeroLimit
            ? `${localizedApiError(lang.code, 'quota')} (limit: 0)`
            : localizedApiError(lang.code, 'quota'),
        });
        return;
      }
      res.status(500).json({ error: `${message.slice(0, 220)}` });
    }
  });

  // PDFLY Studio — Gemini AI Design Assistant (poster layouts, palettes, copywriting, layout feedback)
  app.post('/api/studio/ai', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in your environment secrets to use AI Design tools.',
        });
        return;
      }

      const body = req.body ?? {};
      const lang = resolveAiLanguage(body.language);
      const task = typeof body.task === 'string' ? body.task : 'generate-poster';
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
      const width = Number(body.width) || 1080;
      const height = Number(body.height) || 1350;
      const existingText = typeof body.existingText === 'string' ? body.existingText.slice(0, 1000) : '';
      const tone = typeof body.tone === 'string' ? body.tone.slice(0, 40) : 'bold';

      if (task === 'suggest-palette') {
        const result = await createStudioWithFallback(ai, (model) => ({
          model,
          input: `${buildLanguageDirective(lang)}\nSuggest 4 cohesive, modern color palettes for this design: "${prompt || 'modern creative poster'}". Return valid JSON array of 4 objects with keys: name (in ${lang.name}), bgStart, bgEnd, accent, text, muted (all 6-digit hex strings).`,
          response_format: {
            type: 'text' as const,
            mime_type: 'application/json' as const,
            schema: {
              type: 'array' as const,
              items: {
                type: 'object' as const,
                properties: {
                  name: { type: 'string' as const },
                  bgStart: { type: 'string' as const },
                  bgEnd: { type: 'string' as const },
                  accent: { type: 'string' as const },
                  text: { type: 'string' as const },
                  muted: { type: 'string' as const },
                },
                required: ['name', 'bgStart', 'bgEnd', 'accent', 'text', 'muted'],
              },
            },
          },
          generation_config: { thinking_level: 'minimal' as const },
          store: false,
        }));
        const palettes = JSON.parse(result.output_text || '[]');
        res.json({ palettes });
        return;
      }

      if (task === 'rewrite-copy') {
        const result = await createStudioWithFallback(ai, (model) => ({
          model,
          input: `${buildLanguageDirective(lang)}\nRewrite this poster/design text in a "${tone}" style in ${lang.name} so it is punchy, clear, and visually impactful. Return ONLY the rewritten text without quotes or commentary.\n\nOriginal:\n${existingText || prompt}`,
          generation_config: { thinking_level: 'minimal' as const },
          store: false,
        }));
        res.json({ text: (result.output_text || '').trim().replace(/^["']|["']$/g, '') });
        return;
      }

      if (task === 'layout-tips') {
        const result = await createStudioWithFallback(ai, (model) => ({
          model,
          input: `${buildLanguageDirective(lang)}\nGive 4 concise, actionable graphic design tips in ${lang.name} to improve this poster layout. Keep each bullet under 18 words.\n\nCanvas: ${width}x${height}\nCurrent layers summary:\n${existingText || prompt}`,
          generation_config: { thinking_level: 'minimal' as const },
          store: false,
        }));
        res.json({ text: (result.output_text || '').trim() });
        return;
      }

      if (task === 'design-agent') {
        const currentCanvas = body.currentCanvas && typeof body.currentCanvas === 'object' ? body.currentCanvas : null;
        const availableResources = typeof body.availableResources === 'string' ? body.availableResources.slice(0, 2000) : '';
        const mode = body.mode === 'edit' ? 'edit' : body.mode === 'create' ? 'create' : 'auto';
        const recentHistory = Array.isArray(body.history)
          ? body.history
              .slice(-6)
              .map((h: { role?: string; content?: string }) => `${h.role === 'user' ? 'User' : 'Designer'}: ${String(h.content || '').slice(0, 260)}`)
              .join('\n')
          : '';

        const systemPrompt = `${buildLanguageDirective(lang)}
You are PDFLY Studio's senior graphic designer and autonomous design engine.
CRITICAL RULES:
- Write ALL user-facing text — including "summary", "title", and every poster text field (kicker, headline, body, cta, footer, added text layers) — strictly in ${lang.name} (${lang.code}) unless the user explicitly asks for another language inside the poster.
- Keep "imagePrompt" in concise English for best image generation quality (with NO text inside the image).
- You DO NOT give tutorials, tips, or tell the user how to edit.
- You EXECUTE real design actions directly on the Poster Editor canvas so the user immediately sees the finished or updated poster.
- Always use the editor's exact resources: fonts, shapes (rect, rounded-rect, circle, triangle, star, pentagon, hexagon, diamond, heart, arrow-right, line, frame, badge), gradients, drop shadows/glow, text outlines, pill backgrounds, curved text, image masks (none, rounded, circle, diamond, hexagon, arch), borders, and AI-generated images.
- Canvas dimensions: ${width}x${height} px. Keep all main text inside safe margins (7%–93% X, 6%–94% Y). Never clip headlines off-screen.
- For NEW posters (or when the user asks to completely redesign/create a poster), emit a "replace_poster" action with a rich, layered, magazine-quality composition PLUS optionally a "generate_ai_background" or "add_ai_image" action when imagery makes the poster dramatically better.
- For EDIT requests on an existing poster, DO NOT wipe the poster unnecessarily — emit targeted "set_background", "update_layer", "add_text", "add_shape", "remove_layer", "reorder_layer", "generate_ai_background", or "add_ai_image" actions!
- When the user asks for a glowing effect, set shadowEnabled=true with a bright matching hex shadowColor and shadowBlur between 24 and 48 (and shadowOffsetX=0, shadowOffsetY=0).
- When the user asks to add a picture/photo/illustration of something, emit an "add_ai_image" action with a detailed descriptive imagePrompt (no text inside the image) and sensible x, y, width, height, mask!
- Return strictly JSON matching the schema. Always keep "summary" to 1 short sentence in ${lang.name} describing the actual changes applied (never instructions).`;

        const userPrompt = [
          `Mode: ${mode}`,
          `User request: ${prompt || 'Design a modern professional event poster'}`,
          recentHistory ? `Recent conversation:\n${recentHistory}` : '',
          currentCanvas ? `Current canvas state (JSON):\n${JSON.stringify(currentCanvas).slice(0, 7000)}` : 'Current canvas: empty',
          availableResources ? `Available editor resources:\n${availableResources}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const result = await createStudioWithFallback(ai, (model) => ({
          model,
          system_instruction: systemPrompt,
          input: userPrompt,
          response_format: {
            type: 'text' as const,
            mime_type: 'application/json' as const,
            schema: {
              type: 'object' as const,
              properties: {
                summary: { type: 'string' as const },
                title: { type: 'string' as const },
                actions: {
                  type: 'array' as const,
                  items: {
                    type: 'object' as const,
                    properties: {
                      type: {
                        type: 'string' as const,
                        enum: [
                          'replace_poster',
                          'set_background',
                          'add_text',
                          'add_shape',
                          'update_layer',
                          'remove_layer',
                          'reorder_layer',
                          'generate_ai_background',
                          'add_ai_image',
                        ],
                      },
                      // Targeting for update/remove/reorder
                      targetId: { type: 'string' as const },
                      targetName: { type: 'string' as const },
                      targetRole: { type: 'string' as const }, // e.g. 'headline', 'kicker', 'body', 'cta', 'footer', 'all_text', 'all_shapes'
                      orderDir: { type: 'string' as const }, // 'front' | 'back' | 'forward' | 'backward'
                      // Background / palette / replace_poster fields
                      bgType: { type: 'string' as const }, // 'solid' | 'gradient' | 'transparent'
                      bgColor: { type: 'string' as const },
                      bgStart: { type: 'string' as const },
                      bgEnd: { type: 'string' as const },
                      bgAngle: { type: 'number' as const },
                      imageBlur: { type: 'number' as const },
                      imageOpacity: { type: 'number' as const },
                      accent: { type: 'string' as const },
                      textColor: { type: 'string' as const },
                      mutedColor: { type: 'string' as const },
                      isDark: { type: 'boolean' as const },
                      kicker: { type: 'string' as const },
                      headline: { type: 'string' as const },
                      body: { type: 'string' as const },
                      cta: { type: 'string' as const },
                      footer: { type: 'string' as const },
                      layoutStyle: { type: 'string' as const }, // 'bold-left' | 'centered-luxury' | 'split-editorial' | 'framed-classic' | 'modern-event'
                      fontPair: { type: 'string' as const }, // 'bricolage' | 'playfair' | 'impact' | 'jakarta' | 'mono'
                      // Shared geometry & style
                      name: { type: 'string' as const },
                      x: { type: 'number' as const },
                      y: { type: 'number' as const },
                      width: { type: 'number' as const },
                      height: { type: 'number' as const },
                      rotation: { type: 'number' as const },
                      opacity: { type: 'number' as const },
                      // Relative adjustments for update_layer
                      scaleFont: { type: 'number' as const }, // e.g. 1.25 for 25% bigger
                      deltaY: { type: 'number' as const },
                      deltaX: { type: 'number' as const },
                      // Text properties
                      text: { type: 'string' as const },
                      fontFamily: { type: 'string' as const },
                      fontSize: { type: 'number' as const },
                      fontWeight: { type: 'number' as const },
                      italic: { type: 'boolean' as const },
                      underline: { type: 'boolean' as const },
                      uppercase: { type: 'boolean' as const },
                      color: { type: 'string' as const },
                      align: { type: 'string' as const },
                      letterSpacing: { type: 'number' as const },
                      lineHeight: { type: 'number' as const },
                      textBgColor: { type: 'string' as const },
                      textBgRadius: { type: 'number' as const },
                      outlineColor: { type: 'string' as const },
                      outlineWidth: { type: 'number' as const },
                      curve: { type: 'number' as const },
                      // Shape properties
                      shape: { type: 'string' as const },
                      fill: { type: 'string' as const },
                      fillStart: { type: 'string' as const },
                      fillEnd: { type: 'string' as const },
                      strokeColor: { type: 'string' as const },
                      strokeWidth: { type: 'number' as const },
                      cornerRadius: { type: 'number' as const },
                      // Shadow / Glow
                      shadowEnabled: { type: 'boolean' as const },
                      shadowColor: { type: 'string' as const },
                      shadowBlur: { type: 'number' as const },
                      shadowOffsetX: { type: 'number' as const },
                      shadowOffsetY: { type: 'number' as const },
                      // Image generation
                      imagePrompt: { type: 'string' as const },
                      mask: { type: 'string' as const },
                      borderColor: { type: 'string' as const },
                      borderWidth: { type: 'number' as const },
                    },
                    required: ['type'],
                  },
                },
              },
              required: ['summary', 'actions'],
            },
          },
          generation_config: { thinking_level: 'minimal' as const },
          store: false,
        }));

        const raw = (result.output_text || '{}').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const parsed = JSON.parse(raw || '{}');
        res.json({
          summary: typeof parsed.summary === 'string' ? parsed.summary : 'Applied changes to your poster.',
          title: typeof parsed.title === 'string' ? parsed.title : '',
          actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        });
        return;
      }

      // generate-poster (default): returns complete editable poster structure as JSON
      const result = await createStudioWithFallback(ai, (model) => ({
        model,
        input: `${buildLanguageDirective(lang)}
Design a professional, eye-catching editable poster for: "${prompt || 'Creative Event Poster'}".
Canvas size: ${width}x${height} px.
Return JSON with:
- title (short project title in ${lang.name})
- bgStart, bgEnd (hex gradient colors)
- accent (hex highlight color)
- textColor (high-contrast hex for headline)
- mutedColor (readable hex for body)
- isDark (boolean)
- kicker (short uppercase 2-4 words in ${lang.name})
- headline (punchy 2-5 words in ${lang.name}, may contain \\n)
- body (1-2 clear sentences in ${lang.name} with event/offer details)
- cta (short button label 2-3 words in ${lang.name})
- footer (date, venue, or contact line in ${lang.name})`,
        response_format: {
          type: 'text' as const,
          mime_type: 'application/json' as const,
          schema: {
            type: 'object' as const,
            properties: {
              title: { type: 'string' as const },
              bgStart: { type: 'string' as const },
              bgEnd: { type: 'string' as const },
              accent: { type: 'string' as const },
              textColor: { type: 'string' as const },
              mutedColor: { type: 'string' as const },
              isDark: { type: 'boolean' as const },
              kicker: { type: 'string' as const },
              headline: { type: 'string' as const },
              body: { type: 'string' as const },
              cta: { type: 'string' as const },
              footer: { type: 'string' as const },
            },
            required: ['title', 'bgStart', 'bgEnd', 'accent', 'textColor', 'mutedColor', 'isDark', 'kicker', 'headline', 'body', 'cta', 'footer'],
          },
        },
        generation_config: { thinking_level: 'minimal' as const },
        store: false,
      }));
      const rawDesign = (result.output_text || '{}').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      const design = JSON.parse(rawDesign || '{}');
      res.json({ design });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Studio AI error.';
      console.error('Studio AI error:', msg);
      const isTimeout = /timed out/i.test(msg);
      res.status(isTimeout ? 504 : isQuotaOrRateLimitError(error) ? 429 : 500).json({
        error: isTimeout
          ? 'The AI design service took too long to respond. Please try again.'
          : msg.slice(0, 260),
      });
    }
  });

  // PDFLY Studio — Gemini AI Background / Subject Illustration Generator
  app.post('/api/studio/ai-image', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in your environment secrets to generate AI images.',
        });
        return;
      }
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';
      const kind = req.body?.kind === 'subject' ? 'subject' : 'background';
      if (!prompt) {
        res.status(400).json({ error: 'Please enter a description of the image or background.' });
        return;
      }
      const styledPrompt =
        kind === 'subject'
          ? `High-resolution editorial graphic design photo/illustration, clean centered composition, crisp lighting, NO text, NO words, NO watermarks: ${prompt}`
          : `High-resolution atmospheric graphic design poster background with clean negative space for typography overlay, cohesive lighting, NO text, NO letters, NO watermarks: ${prompt}`;

      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.1-flash-lite-image',
          input: styledPrompt,
          store: false,
        }),
        45_000,
        'AI image generation'
      );
      const outImg = interaction.output_image;
      if (!outImg?.data) {
        res.status(502).json({ error: 'No image was generated. Please try a different prompt.' });
        return;
      }
      const mimeType = outImg.mime_type || 'image/png';
      res.json({ dataUrl: `data:${mimeType};base64,${outImg.data}`, mimeType });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI image generation failed.';
      console.error('Studio AI image error:', msg);
      const isQuota = isQuotaOrRateLimitError(error);
      const isForbidden = /403|permission|billing|api.?key/i.test(msg);
      const isTimeout = /timed out/i.test(msg);
      res
        .status(isTimeout ? 504 : isQuota ? 429 : isForbidden ? 403 : 500)
        .json({
          error: isTimeout
            ? 'AI image generation took too long. Please try again with a shorter prompt.'
            : isQuota
              ? 'AI image quota reached or billing required for image generation. Try again shortly or verify your Gemini API key tier.'
              : isForbidden
                ? 'AI image generation requires a billing-enabled Gemini API key in Settings > Secrets.'
                : msg.slice(0, 260),
        });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDFLY server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PDFLY server:', err);
  process.exit(1);
});
