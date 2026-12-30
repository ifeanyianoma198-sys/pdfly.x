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
        error: 'GEMINI_API_KEY is not configured. Add it in your environment secrets to generate AI images.',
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

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
    const kind = body.kind === 'subject' ? 'subject' : 'background';
    if (!prompt) {
      res.status(400).json({ error: 'Please enter a description of the image or background.' });
      return;
    }

    const styledPrompt =
      kind === 'subject'
        ? `High-resolution editorial graphic design photo/illustration, clean centered composition, crisp lighting, NO text, NO words, NO watermarks: ${prompt}`
        : `High-resolution atmospheric graphic design poster background with clean negative space for typography overlay, cohesive lighting, NO text, NO letters, NO watermarks: ${prompt}`;

    const interaction = await new Promise<{ output_image?: { data?: string; mime_type?: string } }>(
      (resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('AI image generation timed out after 45s.')), 45_000);
        ai.interactions
          .create({
            model: 'gemini-3.1-flash-lite-image',
            input: styledPrompt,
            store: false,
            stream: false,
          })
          .then(
            (r) => {
              clearTimeout(timer);
              resolve(r as { output_image?: { data?: string; mime_type?: string } });
            },
            (e) => {
              clearTimeout(timer);
              reject(e);
            }
          );
      }
    );
    const outImg = interaction.output_image;
    if (!outImg?.data) {
      res.status(502).json({ error: 'No image was generated. Please try a different prompt.' });
      return;
    }
    const mimeType = outImg.mime_type || 'image/png';
    res.status(200).json({ dataUrl: `data:${mimeType};base64,${outImg.data}`, mimeType });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'AI image generation failed.';
    console.error('Studio AI image error:', msg);
    const isQuota = isQuotaOrRateLimitError(error);
    const isForbidden = /403|permission|billing|api.?key/i.test(msg);
    const isTimeout = /timed out/i.test(msg);
    res.status(isTimeout ? 504 : isQuota ? 429 : isForbidden ? 403 : 500).json({
      error: isTimeout
        ? 'AI image generation took too long. Please try again with a shorter prompt.'
        : isQuota
          ? 'AI image quota reached or billing required for image generation. Try again shortly or verify your Gemini API key tier.'
          : isForbidden
            ? 'AI image generation requires a billing-enabled Gemini API key in your environment settings.'
            : msg.slice(0, 260),
    });
  }
}
