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

    const documentText =
      typeof body.documentText === 'string' ? body.documentText.slice(0, 180000) : '';
    const documentTitle =
      typeof body.documentTitle === 'string' ? body.documentTitle.slice(0, 200) : 'Untitled PDF';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 8000) : '';
    const mode = typeof body.mode === 'string' && body.mode in MODE_PROMPTS ? body.mode : 'chat';
    const selectionText =
      typeof body.selectionText === 'string' ? body.selectionText.trim().slice(0, 12000) : '';
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

    if (!documentText && !selectionText && !prompt) {
      res.status(400).json({ error: 'Please provide document content or a question.' });
      return;
    }

    const model = process.env.GEMINI_MODEL || 'gemini-helium';

    if (mode === 'quiz') {
      const quizInput = `Document Title: ${documentTitle}\n\nDocument Content:\n${documentText || selectionText}\n\nUser request: ${prompt || 'Create 6 multiple-choice questions testing comprehension of key facts and concepts in this document.'}`;

      const interaction = await ai.interactions.create({
        model,
        input: quizInput,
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
          `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content.slice(0, 2000)}`
      )
      .join('\n\n');

    const composedPrompt = [
      `Task directive: ${MODE_PROMPTS[mode]}`,
      `Document Title: ${documentTitle}`,
      documentText
        ? `--- DOCUMENT CONTENT START ---\n${documentText}\n--- DOCUMENT CONTENT END ---`
        : '(No document text was provided.)',
      selectionText ? `Highlighted / Selected Excerpt:\n"""\n${selectionText}\n"""` : '',
      historyText ? `Recent conversation:\n${historyText}` : '',
      `User Request: ${prompt || MODE_PROMPTS[mode]}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model,
      input: composedPrompt,
      system_instruction: BASE_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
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
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'Invalid or unauthorized GEMINI_API_KEY. Please check your environment variable in Vercel.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'AI quota limit reached. Please wait a moment or check your Gemini API billing quota.',
      });
      return;
    }
    res.status(500).json({ error: `AI Assistant error: ${message}` });
  }
}
