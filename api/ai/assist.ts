import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI } from '@google/genai';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status(code: number): VercelResponse;
  json(data: unknown): void;
}

interface IncomingImage {
  data: string;
  mimeType: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const MODE_PROMPTS: Record<string, string> = {
  chat: 'Answer the user question accurately, thoroughly, and clearly. If images are attached, carefully read all handwritten or printed text, equations, diagrams, tables, or labels inside them. If a PDF is attached and relevant, ground your answer in it.',
  summarize:
    'Provide a clear, structured executive summary of the document with a concise overview and key takeaways organized by section.',
  key_points:
    'Distill this long document into crisp, scannable bulleted key points with page references where identifiable.',
  explain:
    'Explain the difficult concepts, terminology, or selected section in plain, accessible language with examples where helpful.',
  translate:
    'Translate the key content accurately and naturally into the language requested by the user while preserving headings, structure, numbers, and page references.',
  extract:
    'Extract important structured information: key dates, names/entities, figures/metrics, action items, and main conclusions.',
  study_notes:
    'Create thorough, exam-ready study notes with headings, core definitions, key formulas (if any), worked examples, and concise review summaries.',
  math:
    'Solve and explain the mathematical, physics, chemistry, or academic problem step by step. State given values, relevant formulas, clear derivations, calculations, and the final answer.',
  quiz:
    'Generate a practice quiz based strictly on the provided document or topic.',
};

const BASE_SYSTEM_INSTRUCTION = `You are PDFLY AI, an intelligent general-purpose and academic assistant built into PDFLY – Smart PDF Tools.

CAPABILITIES:
1. You answer ANY question — general knowledge, writing, coding, everyday tasks, AND deep document analysis.
2. You excel at Mathematics, Physics, Chemistry, Biology, Engineering, Economics, and other academic subjects.
3. When given images (photos of homework, whiteboards, textbooks, notes, or handwritten sheets):
   - Carefully transcribe handwritten and printed text, equations, symbols, units, and diagrams.
   - Double-check every arithmetic step, sign, unit conversion, and formula substitution before concluding.
4. For academic / problem-solving questions, present clean step-by-step solutions:
   - **Problem:** Brief restatement (include transcribed text if from an image).
   - **Formula / Concept:** Key equations or principles used.
   - **Step-by-Step Solution:** Numbered steps showing substitutions and intermediate calculations clearly.
   - **Final Answer:** Clearly bolded with proper units.
5. When PDF document text is attached AND relevant to the question:
   - Treat it as a primary source and cite page numbers like [Page 2] whenever present.
   - Distinguish PDF facts (**From Document:**) from outside context (**General Knowledge:**) when helpful.
   - If the user asks an unrelated general or academic question while a PDF happens to be selected, answer their question directly instead of refusing!
6. Format everything cleanly using Markdown headings, bullet lists, numbered steps, and bold highlights. NEVER use LaTeX delimiters or commands ($...$, $$...$$, \\frac, \\text, \\times, \\sqrt); instead always write readable plain Unicode math (for example: a = (v - v₀) / t, s = v₀t + ½at², x² + y² = r², √(x), π, Δ, θ, ×, ÷, →, 5 m/s²) so every formula renders cleanly in chat and exported PDFs.`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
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

function sanitizeImages(raw: unknown): IncomingImage[] {
  if (!Array.isArray(raw)) return [];
  const clean: IncomingImage[] = [];
  for (const item of raw.slice(0, 4)) {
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
    // Cap each encoded image to ~6MB base64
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

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {};
  }
  if (Buffer.isBuffer(req.body)) {
    const str = req.body.toString('utf8');
    return str ? (JSON.parse(str) as Record<string, unknown>) : {};
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your Vercel Project Settings > Environment Variables and redeploy.',
      });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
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
    const images = sanitizeImages(body.images);
    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];

    if (!fullDocText && !selectionText && !prompt && images.length === 0) {
      res.status(400).json({ error: 'Please type a question, attach an image, or upload a PDF.' });
      return;
    }

    // Default to gemini-3.5-flash-lite (~0.4-0.9s responses, vision-capable, generous free-tier quota)
    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const thinkingLevel =
      mode === 'quiz' || mode === 'math' || images.length > 0 ? 'low' : 'minimal';

    if (mode === 'quiz') {
      const interaction = await createWithFallback(ai, primaryModel, (model, compact) => {
        const textInput = `${documentTitle ? `Document Title: ${documentTitle}\n\n` : ''}${(compact ? compactDocText : fullDocText) || selectionText ? `Document Content:\n${(compact ? compactDocText : fullDocText) || selectionText}\n\n` : ''}User request: ${prompt || 'Create 5 multiple-choice questions testing comprehension of key facts and concepts.'}`;
        const content =
          images.length > 0
            ? [
                { type: 'text' as const, text: textInput },
                ...images.map((img) => ({
                  type: 'image' as const,
                  data: img.data,
                  mime_type: img.mimeType,
                })),
              ]
            : textInput;

        return {
          model,
          input: content,
          system_instruction:
            'Create concise, accurate multiple-choice quizzes grounded in the provided document, image, or topic. Return JSON only matching the schema. Include the source page/section in each explanation when available.',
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
      res.status(200).json({ type: 'quiz', quiz });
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
      const composedPrompt = [
        mode !== 'chat' ? `Task: ${MODE_PROMPTS[mode]}` : '',
        docContent
          ? `Attached PDF${documentTitle ? ` ("${documentTitle}")` : ''}:\n--- DOCUMENT START ---\n${docContent}\n--- DOCUMENT END ---`
          : '',
        selectionText ? `Selected Excerpt:\n"""\n${selectionText}\n"""` : '',
        historyText && !compact ? `Conversation history (maintain context for follow-ups):\n${historyText}` : '',
        images.length > 0
          ? `(${images.length} attached image${images.length === 1 ? '' : 's'} — examine carefully for handwritten or printed text, equations, diagrams, and details.)`
          : '',
        `User Question: ${prompt || (images.length > 0 ? 'Solve or explain what is shown in the attached image step by step.' : MODE_PROMPTS[mode])}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const inputPayload =
        images.length > 0
          ? [
              { type: 'text' as const, text: composedPrompt },
              ...images.map((img) => ({
                type: 'image' as const,
                data: img.data,
                mime_type: img.mimeType,
              })),
            ]
          : composedPrompt;

      return {
        model,
        input: inputPayload,
        system_instruction: BASE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: thinkingLevel },
        store: false,
      };
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'The AI assistant returned an empty response. Please try again.' });
      return;
    }

    res.status(200).json({ type: 'text', text: answer });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI request failed.';
    console.error('AI assist error:', message);
    if (isAuthError(error)) {
      res.status(403).json({
        error: `Invalid or unauthorized GEMINI_API_KEY. Please check your key in Vercel Environment Variables. (${message.slice(0, 160)})`,
      });
      return;
    }
    if (isQuotaOrRateLimitError(error)) {
      const zeroLimit = /limit:\s*0\b/i.test(message);
      res.status(429).json({
        error: zeroLimit
          ? 'Your Google Gemini API key has no available quota (limit: 0) for this model on its current plan. Try creating a fresh key in Google AI Studio or enabling billing.'
          : `Gemini API rate limit reached on your API key. Wait ~60 seconds and try again. (${message.slice(0, 180)})`,
      });
      return;
    }
    res.status(500).json({ error: `AI Assistant error: ${message.slice(0, 220)}` });
  }
}
