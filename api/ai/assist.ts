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

const MODE_PROMPTS: Record<string, string> = {
  chat: 'Answer the user question accurately based on the provided PDF document text.',
  summarize:
    'Provide a clear, structured executive summary of the document with a concise overview and key takeaways organized by section.',
  key_points:
    'Distill this long document into crisp, scannable bulleted key points with page references where identifiable.',
  explain:
    'Explain the difficult concepts, terminology, or selected section in plain, accessible language with examples where helpful.',
  extract:
    'Extract important structured information from the document: key dates, names/entities, figures/metrics, action items, and main conclusions.',
  study_notes:
    'Create thorough, exam-ready study notes with headings, core definitions, formulas (if any), and concise review summaries.',
  math:
    'Identify and explain the mathematical equations, variables, derivations, and intuition step by step in clear markdown.',
  quiz:
    'Generate a practice quiz based strictly on the document content.',
};

const BASE_SYSTEM_INSTRUCTION = `You are PDFLY AI, an expert document analysis assistant inside PDFLY – Smart PDF Tools.

CRITICAL GROUNDING RULES:
1. Treat the supplied PDF document text as your primary source of truth.
2. Always clearly distinguish information coming directly from the uploaded document vs. outside general knowledge:
   - Use **From Document:** when citing facts, figures, definitions, quotes, or page references present in the supplied PDF text.
   - Use **General Knowledge:** (only when helpful for clarification, analogies, or math background) to clearly label anything NOT explicitly stated in the document.
3. If the user asks something the document does not contain, state clearly that the document does not specify it before optionally offering clearly labeled general knowledge context.
4. Cite page numbers (e.g., [Page 2]) whenever page markers appear in the document text.
5. Never invent quotes, statistics, or citations.
6. Format responses cleanly with Markdown headings, lists, and bold highlights for effortless reading on desktop and mobile.`;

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
  const status = getErrorStatus(error);
  if (status === 429) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('RATE LIMIT') || msg.includes('QUOTA');
}

function isModelUnavailableError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 404) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('MODEL_NOT_FOUND') || msg.includes('NOT FOUND') || msg.includes('UNSUPPORTED MODEL');
}

function isAuthError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) return true;
  const msg = error instanceof Error ? error.message.toUpperCase() : '';
  return msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('UNAUTHENTICATED');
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
    attempts.push({ model: 'gemini-3.5-flash-lite', compact: true });
  } else {
    attempts.push({ model: 'gemini-3.5-flash-lite', compact: true });
  }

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
      typeof body.documentText === 'string' ? body.documentText.slice(0, 80000) : '';
    const compactDocText = fullDocText.slice(0, 28000);
    const documentTitle =
      typeof body.documentTitle === 'string' ? body.documentTitle.slice(0, 200) : 'Untitled PDF';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 8000) : '';
    const mode = typeof body.mode === 'string' && body.mode in MODE_PROMPTS ? body.mode : 'chat';
    const selectionText =
      typeof body.selectionText === 'string' ? body.selectionText.trim().slice(0, 10000) : '';
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

    if (!fullDocText && !selectionText && !prompt) {
      res.status(400).json({ error: 'Please provide document content or a question.' });
      return;
    }

    const primaryModel = process.env.GEMINI_MODEL || 'gemini-helium';

    if (mode === 'quiz') {
      const interaction = await createWithFallback(ai, primaryModel, (model, compact) => ({
        model,
        input: `Document Title: ${documentTitle}\n\nDocument Content:\n${(compact ? compactDocText : fullDocText) || selectionText}\n\nUser request: ${prompt || 'Create 6 multiple-choice questions testing comprehension of key facts and concepts in this document.'}`,
        system_instruction:
          'You are a careful educator creating quizzes grounded strictly in the provided PDF document. Return JSON only matching the requested schema. Every explanation must note the source page/section from the document if available.',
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
      }));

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
          `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content.slice(0, 1600)}`
      )
      .join('\n\n');

    const interaction = await createWithFallback(ai, primaryModel, (model, compact) => {
      const docContent = compact ? compactDocText : fullDocText;
      const composedPrompt = [
        `Task directive: ${MODE_PROMPTS[mode]}`,
        `Document Title: ${documentTitle}`,
        docContent
          ? `--- DOCUMENT CONTENT START ---\n${docContent}\n--- DOCUMENT CONTENT END ---`
          : '(No document text was provided.)',
        selectionText ? `Highlighted / Selected Excerpt:\n"""\n${selectionText}\n"""` : '',
        historyText && !compact ? `Recent conversation:\n${historyText}` : '',
        `User Request: ${prompt || MODE_PROMPTS[mode]}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      return {
        model,
        input: composedPrompt,
        system_instruction: BASE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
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
          ? 'Your Google Gemini API key has no available quota (limit: 0) for this model on its current plan. Try creating a fresh key in Google AI Studio or enabling billing, or set GEMINI_MODEL=gemini-3.5-flash-lite in Vercel.'
          : `Gemini API rate limit reached on your API key. Wait ~60 seconds and try again. (${message.slice(0, 180)})`,
      });
      return;
    }
    res.status(500).json({ error: `AI Assistant error: ${message.slice(0, 220)}` });
  }
}
