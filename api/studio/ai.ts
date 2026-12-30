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
  return c in AI_LANGUAGE_NAMES ? { code: c, name: AI_LANGUAGE_NAMES[c] } : { code: 'en', name: 'English' };
}

function buildLanguageDirective(lang: { code: string; name: string }): string {
  return `MANDATORY OUTPUT LANGUAGE: Write 100% of your entire response (every heading, label, summary, title, poster text, tip, and note) strictly in ${lang.name} (${lang.code}). NEVER switch back to English unless explicitly requested.`;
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

function parseJsonLoose<T>(raw: string, fallback: T): T {
  const cleaned = (raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  return JSON.parse(cleaned) as T;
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

async function createWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  buildParams: (model: string) => Parameters<GoogleGenAI['interactions']['create']>[0]
): Promise<{ output_text?: string }> {
  const models: Array<{ model: string; timeoutMs: number }> =
    primaryModel === 'gemini-3.5-flash-lite'
      ? [
          { model: 'gemini-3.5-flash-lite', timeoutMs: 22_000 },
          { model: 'gemini-helium', timeoutMs: 20_000 },
        ]
      : [
          { model: primaryModel, timeoutMs: 20_000 },
          { model: 'gemini-3.5-flash-lite', timeoutMs: 22_000 },
        ];

  let lastError: unknown;
  for (const entry of models) {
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
        error: 'GEMINI_API_KEY is not configured. Add it in your environment secrets to use AI Design tools.',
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

    const lang = resolveAiLanguage(body.language);
    const task = typeof body.task === 'string' ? body.task : 'generate-poster';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const width = Number(body.width) || 1080;
    const height = Number(body.height) || 1350;
    const existingText = typeof body.existingText === 'string' ? body.existingText.slice(0, 1000) : '';
    const tone = typeof body.tone === 'string' ? body.tone.slice(0, 40) : 'bold';

    if (task === 'suggest-palette') {
      const result = await createWithFallback(ai, 'gemini-3.5-flash-lite', (model) => ({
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
      const palettes = parseJsonLoose<unknown[]>(result.output_text || '[]', []);
      res.status(200).json({ palettes });
      return;
    }

    if (task === 'rewrite-copy') {
      const result = await createWithFallback(ai, 'gemini-3.5-flash-lite', (model) => ({
        model,
        input: `${buildLanguageDirective(lang)}\nRewrite this poster/design text in a "${tone}" style in ${lang.name} so it is punchy, clear, and visually impactful. Return ONLY the rewritten text without quotes or commentary.\n\nOriginal:\n${existingText || prompt}`,
        generation_config: { thinking_level: 'minimal' as const },
        store: false,
      }));
      res.status(200).json({ text: (result.output_text || '').trim().replace(/^["']|["']$/g, '') });
      return;
    }

    if (task === 'layout-tips') {
      const result = await createWithFallback(ai, 'gemini-3.5-flash-lite', (model) => ({
        model,
        input: `${buildLanguageDirective(lang)}\nGive 4 concise, actionable graphic design tips in ${lang.name} to improve this poster layout. Keep each bullet under 18 words.\n\nCanvas: ${width}x${height}\nCurrent layers summary:\n${existingText || prompt}`,
        generation_config: { thinking_level: 'minimal' as const },
        store: false,
      }));
      res.status(200).json({ text: (result.output_text || '').trim() });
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

      const result = await createWithFallback(ai, 'gemini-3.5-flash-lite', (model) => ({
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
                    targetId: { type: 'string' as const },
                    targetName: { type: 'string' as const },
                    targetRole: { type: 'string' as const },
                    orderDir: { type: 'string' as const },
                    bgType: { type: 'string' as const },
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
                    layoutStyle: { type: 'string' as const },
                    fontPair: { type: 'string' as const },
                    name: { type: 'string' as const },
                    x: { type: 'number' as const },
                    y: { type: 'number' as const },
                    width: { type: 'number' as const },
                    height: { type: 'number' as const },
                    rotation: { type: 'number' as const },
                    opacity: { type: 'number' as const },
                    scaleFont: { type: 'number' as const },
                    deltaY: { type: 'number' as const },
                    deltaX: { type: 'number' as const },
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
                    shape: { type: 'string' as const },
                    fill: { type: 'string' as const },
                    fillStart: { type: 'string' as const },
                    fillEnd: { type: 'string' as const },
                    strokeColor: { type: 'string' as const },
                    strokeWidth: { type: 'number' as const },
                    cornerRadius: { type: 'number' as const },
                    shadowEnabled: { type: 'boolean' as const },
                    shadowColor: { type: 'string' as const },
                    shadowBlur: { type: 'number' as const },
                    shadowOffsetX: { type: 'number' as const },
                    shadowOffsetY: { type: 'number' as const },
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

      const parsed = parseJsonLoose<{ summary?: string; title?: string; actions?: unknown[] }>(
        result.output_text || '{}',
        {}
      );
      res.status(200).json({
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Applied changes to your poster.',
        title: typeof parsed.title === 'string' ? parsed.title : '',
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      });
      return;
    }

    // generate-poster (default)
    const result = await createWithFallback(ai, 'gemini-3.5-flash-lite', (model) => ({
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
    const design = parseJsonLoose<Record<string, unknown>>(result.output_text || '{}', {});
    res.status(200).json({ design });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Studio AI error.';
    console.error('Studio AI error:', msg);
    if (isAuthError(error)) {
      res.status(403).json({
        error: `Invalid or unauthorized GEMINI_API_KEY. Please check your environment variables. (${msg.slice(0, 160)})`,
      });
      return;
    }
    const isTimeout = /timed out/i.test(msg);
    res.status(isTimeout ? 504 : isQuotaOrRateLimitError(error) ? 429 : 500).json({
      error: isTimeout
        ? 'The AI design service took too long to respond. Please try again.'
        : msg.slice(0, 260),
    });
  }
}
