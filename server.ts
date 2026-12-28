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

const MODE_PROMPTS: Record<string, string> = {
  chat: 'Answer the user question accurately based on the provided PDF document text.',
  summarize:
    'Provide a clear, structured executive summary of the document with a concise overview and key takeaways organized by section.',
  key_points:
    'Distill this long document into crisp, scannable bulleted key points with page references where identifiable.',
  explain:
    'Explain the difficult concepts, terminology, or selected section in plain, accessible language with examples where helpful.',
  translate:
    'Translate the key content of the document accurately and naturally into the language requested by the user while preserving headings, structure, numbers, and page references.',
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/ai/assist', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your environment variables (Settings > Secrets in AI Studio, or Project Settings > Environment Variables in Vercel).',
        });
        return;
      }

      const body = req.body ?? {};
      const fullDocText =
        typeof body.documentText === 'string' ? body.documentText.slice(0, 60000) : '';
      const compactDocText = fullDocText.slice(0, 22000);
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

      // Default to gemini-3.5-flash-lite (~0.4s responses vs ~60s on gemini-helium)
      const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
      const thinkingLevel = mode === 'quiz' || mode === 'math' ? 'low' : 'minimal';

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
          generation_config: { thinking_level: thinkingLevel },
          store: false,
        };
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'The AI assistant returned an empty response. Please try again.' });
        return;
      }

      res.json({ type: 'text', text: answer });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI request failed.';
      console.error('AI assist error:', message);
      if (isAuthError(error)) {
        res.status(403).json({
          error: `API key permission error. Please check GEMINI_API_KEY. (${message.slice(0, 160)})`,
        });
        return;
      }
      if (isQuotaOrRateLimitError(error)) {
        const zeroLimit = /limit:\s*0\b/i.test(message);
        res.status(429).json({
          error: zeroLimit
            ? 'Your Google Gemini API key has no available quota (limit: 0) for this model on its current plan. Try a fresh key in Google AI Studio, enable billing, or set GEMINI_MODEL=gemini-3.5-flash-lite.'
            : `Gemini API rate limit reached. Wait ~60 seconds and try again. (${message.slice(0, 180)})`,
        });
        return;
      }
      res.status(500).json({ error: `AI Assistant error: ${message.slice(0, 220)}` });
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
