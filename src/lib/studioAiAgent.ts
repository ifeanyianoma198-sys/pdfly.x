import {
  makeId,
  STUDIO_DEFAULT_FILTERS,
  STUDIO_FONTS,
  STUDIO_GRADIENT_PRESETS,
  type StudioLayer,
  type StudioMaskShape,
  type StudioPage,
  type StudioProject,
  type StudioShapeKind,
} from '../types/studio';
import { renderPageToCanvas } from './studioRenderer';

export interface StudioAiAction {
  type:
    | 'replace_poster'
    | 'set_background'
    | 'add_text'
    | 'add_shape'
    | 'update_layer'
    | 'remove_layer'
    | 'reorder_layer'
    | 'generate_ai_background'
    | 'add_ai_image';
  targetId?: string;
  targetName?: string;
  targetRole?: string;
  orderDir?: 'front' | 'back' | 'forward' | 'backward';
  bgType?: 'solid' | 'gradient' | 'transparent';
  bgColor?: string;
  bgStart?: string;
  bgEnd?: string;
  bgAngle?: number;
  imageBlur?: number;
  imageOpacity?: number;
  accent?: string;
  textColor?: string;
  mutedColor?: string;
  isDark?: boolean;
  kicker?: string;
  headline?: string;
  body?: string;
  cta?: string;
  footer?: string;
  layoutStyle?: 'bold-left' | 'centered-luxury' | 'split-editorial' | 'framed-classic' | 'modern-event';
  fontPair?: 'bricolage' | 'playfair' | 'impact' | 'jakarta' | 'mono';
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  scaleFont?: number;
  deltaX?: number;
  deltaY?: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  textBgColor?: string;
  textBgRadius?: number;
  outlineColor?: string;
  outlineWidth?: number;
  curve?: number;
  shape?: StudioShapeKind;
  fill?: string;
  fillStart?: string;
  fillEnd?: string;
  strokeColor?: string;
  strokeWidth?: number;
  cornerRadius?: number;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  imagePrompt?: string;
  mask?: StudioMaskShape;
  borderColor?: string;
  borderWidth?: number;
}

export interface StudioAiTurnResult {
  summary: string;
  nextPage: StudioPage;
  nextTitle: string;
  appliedCount: number;
  previewDataUrl: string;
  imageWarnings: string[];
  generatedImageUsed: boolean;
}

const VALID_SHAPES: StudioShapeKind[] = [
  'rect',
  'rounded-rect',
  'circle',
  'triangle',
  'star',
  'pentagon',
  'hexagon',
  'diamond',
  'heart',
  'arrow-right',
  'line',
  'frame',
  'badge',
];

const VALID_MASKS: StudioMaskShape[] = ['none', 'rounded', 'circle', 'diamond', 'hexagon', 'arch'];

function hexToLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0.5;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function pickContrastText(bgHex: string): string {
  return hexToLuminance(bgHex) > 0.56 ? '#0F172A' : '#FFFFFF';
}

function resolveFontPair(pair?: string): { heading: string; body: string } {
  switch (pair) {
    case 'playfair':
      return {
        heading: '"Playfair Display", Georgia, serif',
        body: '"Plus Jakarta Sans", system-ui, sans-serif',
      };
    case 'impact':
      return {
        heading: 'Impact, "Arial Black", sans-serif',
        body: '"Plus Jakarta Sans", system-ui, sans-serif',
      };
    case 'mono':
      return {
        heading: '"JetBrains Mono", ui-monospace, monospace',
        body: '"Plus Jakarta Sans", system-ui, sans-serif',
      };
    case 'jakarta':
      return {
        heading: '"Plus Jakarta Sans", system-ui, sans-serif',
        body: '"Plus Jakarta Sans", system-ui, sans-serif',
      };
    case 'bricolage':
    default:
      return {
        heading: '"Bricolage Grotesque", system-ui, sans-serif',
        body: '"Plus Jakarta Sans", system-ui, sans-serif',
      };
  }
}

function resolveShape(s?: string): StudioShapeKind {
  if (s && VALID_SHAPES.includes(s as StudioShapeKind)) return s as StudioShapeKind;
  return 'rounded-rect';
}

function resolveMask(m?: string): StudioMaskShape {
  if (m && VALID_MASKS.includes(m as StudioMaskShape)) return m as StudioMaskShape;
  return 'rounded';
}

function resolveFontFamily(f?: string): string {
  if (!f) return '"Plus Jakarta Sans", system-ui, sans-serif';
  const exact = STUDIO_FONTS.find(
    (sf) => sf.family.toLowerCase() === f.toLowerCase() || sf.label.toLowerCase() === f.toLowerCase()
  );
  if (exact) return exact.family;
  return f;
}

function buildComposedPosterPage(pageId: string, width: number, height: number, a: StudioAiAction): StudioPage {
  const W = width;
  const H = height;
  const bgStart = a.bgStart || a.bgColor || '#0B0F1A';
  const bgEnd = a.bgEnd || (a.isDark === false ? '#E2E8F0' : '#1E293B');
  const isDark = typeof a.isDark === 'boolean' ? a.isDark : hexToLuminance(bgStart) < 0.45;
  const accent = a.accent || (isDark ? '#F59E0B' : '#DC2626');
  const textColor = a.textColor || (isDark ? '#FFFFFF' : '#0F172A');
  const mutedColor = a.mutedColor || (isDark ? '#CBD5E1' : '#475569');
  const layout = a.layoutStyle || 'bold-left';
  const fonts = resolveFontPair(a.fontPair);
  const kickerText = (a.kicker || 'SPECIAL EDITION').toUpperCase();
  const headlineText = a.headline || 'MAKE IT\nUNFORGETTABLE';
  const bodyText = a.body || '';
  const ctaText = (a.cta || 'LEARN MORE').toUpperCase();
  const footerText = a.footer || '';
  const ctaTextColor = pickContrastText(accent);

  const layers: StudioLayer[] = [];

  if (layout === 'centered-luxury' || layout === 'framed-classic') {
    layers.push(
      {
        id: makeId('shp'),
        name: 'Outer Frame',
        type: 'shape',
        x: Math.round(W * 0.055),
        y: Math.round(H * 0.045),
        width: Math.round(W * 0.89),
        height: Math.round(H * 0.91),
        rotation: 0,
        opacity: 0.72,
        visible: true,
        locked: false,
        shape: 'frame',
        fill: 'transparent',
        strokeColor: accent,
        strokeWidth: Math.max(4, Math.round(W * 0.0055)),
        cornerRadius: layout === 'framed-classic' ? 18 : 6,
      },
      {
        id: makeId('shp'),
        name: 'Glow Orb',
        type: 'shape',
        x: Math.round(W * 0.2),
        y: Math.round(H * 0.18),
        width: Math.round(W * 0.6),
        height: Math.round(W * 0.6),
        rotation: 0,
        opacity: isDark ? 0.16 : 0.09,
        visible: true,
        locked: false,
        shape: 'circle',
        fill: accent,
        shadow: { enabled: true, color: accent, blur: 60, offsetX: 0, offsetY: 0 },
      },
      {
        id: makeId('shp'),
        name: 'Top Diamond Accent',
        type: 'shape',
        x: Math.round(W * 0.5 - 16),
        y: Math.round(H * 0.12),
        width: 32,
        height: 32,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'diamond',
        fill: accent,
      },
      {
        id: makeId('txt'),
        name: 'Kicker',
        type: 'text',
        x: Math.round(W * 0.1),
        y: Math.round(H * 0.18),
        width: Math.round(W * 0.8),
        height: Math.round(H * 0.05),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: kickerText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.028)),
          fontWeight: 800,
          italic: false,
          underline: false,
          color: accent,
          align: 'center',
          letterSpacing: 5,
          lineHeight: 1.2,
          uppercase: true,
        },
      },
      {
        id: makeId('txt'),
        name: 'Headline',
        type: 'text',
        x: Math.round(W * 0.09),
        y: Math.round(H * 0.26),
        width: Math.round(W * 0.82),
        height: Math.round(H * 0.28),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: headlineText,
        shadow: isDark ? { enabled: true, color: accent, blur: 28, offsetX: 0, offsetY: 0 } : undefined,
        textStyle: {
          fontFamily: layout === 'centered-luxury' ? '"Playfair Display", Georgia, serif' : fonts.heading,
          fontSize: Math.max(44, Math.round(Math.min(W, H) * 0.095)),
          fontWeight: 800,
          italic: false,
          underline: false,
          color: textColor,
          align: 'center',
          letterSpacing: 0,
          lineHeight: 1.04,
        },
      },
      {
        id: makeId('shp'),
        name: 'Center Divider',
        type: 'shape',
        x: Math.round(W * 0.36),
        y: Math.round(H * 0.56),
        width: Math.round(W * 0.28),
        height: Math.max(4, Math.round(H * 0.004)),
        rotation: 0,
        opacity: 0.9,
        visible: true,
        locked: false,
        shape: 'rounded-rect',
        fill: accent,
        cornerRadius: 4,
      },
      {
        id: makeId('txt'),
        name: 'Body Details',
        type: 'text',
        x: Math.round(W * 0.12),
        y: Math.round(H * 0.6),
        width: Math.round(W * 0.76),
        height: Math.round(H * 0.14),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: bodyText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.03)),
          fontWeight: 500,
          italic: false,
          underline: false,
          color: mutedColor,
          align: 'center',
          letterSpacing: 0,
          lineHeight: 1.48,
        },
      },
      {
        id: makeId('shp'),
        name: 'CTA Button',
        type: 'shape',
        x: Math.round(W * 0.26),
        y: Math.round(H * 0.77),
        width: Math.round(W * 0.48),
        height: Math.round(H * 0.068),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rounded-rect',
        fill: accent,
        cornerRadius: 46,
        shadow: { enabled: true, color: accent, blur: 22, offsetX: 0, offsetY: 8 },
      },
      {
        id: makeId('txt'),
        name: 'CTA Label',
        type: 'text',
        x: Math.round(W * 0.26),
        y: Math.round(H * 0.77),
        width: Math.round(W * 0.48),
        height: Math.round(H * 0.068),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: ctaText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.027)),
          fontWeight: 800,
          italic: false,
          underline: false,
          color: ctaTextColor,
          align: 'center',
          letterSpacing: 2,
          lineHeight: 1,
          uppercase: true,
        },
      }
    );
    if (footerText) {
      layers.push({
        id: makeId('txt'),
        name: 'Footer Details',
        type: 'text',
        x: Math.round(W * 0.1),
        y: Math.round(H * 0.875),
        width: Math.round(W * 0.8),
        height: Math.round(H * 0.055),
        rotation: 0,
        opacity: 0.92,
        visible: true,
        locked: false,
        text: footerText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(16, Math.round(W * 0.023)),
          fontWeight: 600,
          italic: false,
          underline: false,
          color: mutedColor,
          align: 'center',
          letterSpacing: 1,
          lineHeight: 1.3,
        },
      });
    }
  } else {
    // bold-left / split-editorial / modern-event
    if (layout === 'split-editorial') {
      layers.push({
        id: makeId('shp'),
        name: 'Top Header Band',
        type: 'shape',
        x: 0,
        y: 0,
        width: W,
        height: Math.round(H * 0.095),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rect',
        fill: accent,
      });
    } else {
      layers.push(
        {
          id: makeId('shp'),
          name: 'Ambient Accent Circle',
          type: 'shape',
          x: Math.round(W * 0.54),
          y: Math.round(-W * 0.14),
          width: Math.round(W * 0.68),
          height: Math.round(W * 0.68),
          rotation: 0,
          opacity: isDark ? 0.24 : 0.14,
          visible: true,
          locked: false,
          shape: 'circle',
          fill: accent,
        },
        {
          id: makeId('shp'),
          name: 'Corner Accent Ring',
          type: 'shape',
          x: Math.round(-W * 0.12),
          y: Math.round(H * 0.72),
          width: Math.round(W * 0.42),
          height: Math.round(W * 0.42),
          rotation: 0,
          opacity: isDark ? 0.2 : 0.12,
          visible: true,
          locked: false,
          shape: 'circle',
          fill: 'transparent',
          strokeColor: accent,
          strokeWidth: Math.max(8, Math.round(W * 0.012)),
        }
      );
    }

    layers.push(
      {
        id: makeId('shp'),
        name: 'Accent Bar',
        type: 'shape',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.135),
        width: Math.round(W * 0.1),
        height: Math.max(8, Math.round(H * 0.008)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rounded-rect',
        fill: layout === 'split-editorial' ? ctaTextColor : accent,
        cornerRadius: 6,
      },
      {
        id: makeId('txt'),
        name: 'Kicker',
        type: 'text',
        x: Math.round(W * 0.08),
        y: Math.round(layout === 'split-editorial' ? H * 0.025 : H * 0.165),
        width: Math.round(W * 0.84),
        height: Math.round(H * 0.05),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: kickerText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.028)),
          fontWeight: 800,
          italic: false,
          underline: false,
          color: layout === 'split-editorial' ? ctaTextColor : accent,
          align: 'left',
          letterSpacing: 4,
          lineHeight: 1.2,
          uppercase: true,
        },
      },
      {
        id: makeId('txt'),
        name: 'Headline',
        type: 'text',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.235),
        width: Math.round(W * 0.84),
        height: Math.round(H * 0.3),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: headlineText,
        shadow: layout === 'modern-event' && isDark
          ? { enabled: true, color: accent, blur: 28, offsetX: 0, offsetY: 0 }
          : undefined,
        textStyle: {
          fontFamily: fonts.heading,
          fontSize: Math.max(48, Math.round(Math.min(W, H) * 0.105)),
          fontWeight: 900,
          italic: false,
          underline: false,
          color: textColor,
          align: 'left',
          letterSpacing: -1,
          lineHeight: 0.98,
        },
      },
      {
        id: makeId('txt'),
        name: 'Body Details',
        type: 'text',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.56),
        width: Math.round(W * 0.8),
        height: Math.round(H * 0.15),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: bodyText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.031)),
          fontWeight: 500,
          italic: false,
          underline: false,
          color: mutedColor,
          align: 'left',
          letterSpacing: 0,
          lineHeight: 1.45,
        },
      },
      {
        id: makeId('shp'),
        name: 'CTA Button',
        type: 'shape',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.76),
        width: Math.round(W * 0.44),
        height: Math.round(H * 0.068),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rounded-rect',
        fill: accent,
        cornerRadius: 48,
        shadow: { enabled: true, color: accent, blur: 20, offsetX: 0, offsetY: 6 },
      },
      {
        id: makeId('txt'),
        name: 'CTA Label',
        type: 'text',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.76),
        width: Math.round(W * 0.44),
        height: Math.round(H * 0.068),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: ctaText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(18, Math.round(W * 0.026)),
          fontWeight: 800,
          italic: false,
          underline: false,
          color: ctaTextColor,
          align: 'center',
          letterSpacing: 2,
          lineHeight: 1,
          uppercase: true,
        },
      },
      {
        id: makeId('shp'),
        name: 'Bottom Bar',
        type: 'shape',
        x: 0,
        y: H - Math.max(12, Math.round(H * 0.012)),
        width: W,
        height: Math.max(12, Math.round(H * 0.012)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        shape: 'rect',
        fill: accent,
      }
    );
    if (footerText) {
      layers.push({
        id: makeId('txt'),
        name: 'Footer Details',
        type: 'text',
        x: Math.round(W * 0.08),
        y: Math.round(H * 0.87),
        width: Math.round(W * 0.84),
        height: Math.round(H * 0.06),
        rotation: 0,
        opacity: 0.9,
        visible: true,
        locked: false,
        text: footerText,
        textStyle: {
          fontFamily: fonts.body,
          fontSize: Math.max(16, Math.round(W * 0.023)),
          fontWeight: 600,
          italic: false,
          underline: false,
          color: mutedColor,
          align: 'left',
          letterSpacing: 0.5,
          lineHeight: 1.35,
        },
      });
    }
  }

  return {
    id: pageId,
    name: a.name || headlineText.replace(/\n/g, ' ').slice(0, 32),
    background: {
      type: 'gradient',
      color: bgStart,
      gradient: { start: bgStart, end: bgEnd, angle: typeof a.bgAngle === 'number' ? a.bgAngle : 148 },
    },
    layers,
  };
}

function matchLayers(layers: StudioLayer[], action: StudioAiAction): StudioLayer[] {
  if (action.targetId) {
    const exact = layers.filter((l) => l.id === action.targetId);
    if (exact.length) return exact;
  }
  const role = (action.targetRole || '').toLowerCase();
  if (role === 'all_text') return layers.filter((l) => l.type === 'text');
  if (role === 'all_shapes') return layers.filter((l) => l.type === 'shape');
  if (role === 'all_images') return layers.filter((l) => l.type === 'image');
  if (role === 'headline' || role === 'title') {
    const hit = layers.filter((l) => l.type === 'text' && /head|title|main|hero/i.test(l.name));
    if (hit.length) return hit;
    const biggest = [...layers.filter((l) => l.type === 'text')].sort(
      (a, b) => (b.textStyle?.fontSize || 0) - (a.textStyle?.fontSize || 0)
    )[0];
    return biggest ? [biggest] : [];
  }
  if (role) {
    const hit = layers.filter((l) => l.name.toLowerCase().includes(role));
    if (hit.length) return hit;
  }
  if (action.targetName) {
    const q = action.targetName.toLowerCase();
    const hit = layers.filter((l) => l.name.toLowerCase().includes(q) || (l.text || '').toLowerCase().includes(q));
    if (hit.length) return hit;
  }
  return [];
}

async function generateAiImageDataUrl(prompt: string, kind: 'background' | 'subject'): Promise<string> {
  const resp = await fetch('/api/studio/ai-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, kind }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.dataUrl) {
    throw new Error(data?.error || 'Could not generate AI image.');
  }
  return String(data.dataUrl);
}

export async function executeStudioAiActions(
  width: number,
  height: number,
  currentPage: StudioPage,
  actions: StudioAiAction[],
  onStatus?: (msg: string) => void
): Promise<{
  nextPage: StudioPage;
  appliedCount: number;
  imageWarnings: string[];
  generatedImageUsed: boolean;
}> {
  let page: StudioPage = structuredClone(currentPage);
  let appliedCount = 0;
  const imageWarnings: string[] = [];
  let generatedImageUsed = false;

  for (const action of actions) {
    switch (action.type) {
      case 'replace_poster': {
        onStatus?.('Designing complete poster layout...');
        page = buildComposedPosterPage(page.id, width, height, action);
        appliedCount++;
        break;
      }

      case 'set_background': {
        const bgType = action.bgType || (action.bgStart && action.bgEnd ? 'gradient' : 'solid');
        if (bgType === 'gradient') {
          page.background = {
            ...page.background,
            type: 'gradient',
            color: action.bgStart || action.bgColor || page.background.color,
            gradient: {
              start: action.bgStart || action.bgColor || '#0B0F1A',
              end: action.bgEnd || '#1E293B',
              angle: typeof action.bgAngle === 'number' ? action.bgAngle : 145,
            },
          };
        } else if (bgType === 'transparent') {
          page.background = { type: 'transparent', color: '#FFFFFF' };
        } else {
          page.background = {
            ...page.background,
            type: 'solid',
            color: action.bgColor || action.bgStart || '#0B0F1A',
          };
        }
        if (typeof action.imageBlur === 'number') page.background.imageBlur = action.imageBlur;
        if (typeof action.imageOpacity === 'number') page.background.imageOpacity = action.imageOpacity;
        appliedCount++;
        break;
      }

      case 'add_text': {
        const isDarkBg = page.background.type !== 'transparent' && hexToLuminance(page.background.color || '#0F172A') < 0.45;
        const newLayer: StudioLayer = {
          id: makeId('txt'),
          name: action.name || (action.text || 'Text').slice(0, 20),
          type: 'text',
          x: Math.round(typeof action.x === 'number' ? action.x : width * 0.1),
          y: Math.round(typeof action.y === 'number' ? action.y : height * 0.42),
          width: Math.round(typeof action.width === 'number' ? action.width : width * 0.8),
          height: Math.round(typeof action.height === 'number' ? action.height : Math.max(64, (action.fontSize || 42) * 1.8)),
          rotation: action.rotation || 0,
          opacity: typeof action.opacity === 'number' ? action.opacity : 1,
          visible: true,
          locked: false,
          text: action.text || 'New Text',
          shadow: action.shadowEnabled
            ? {
                enabled: true,
                color: action.shadowColor || '#F59E0B',
                blur: action.shadowBlur ?? 24,
                offsetX: action.shadowOffsetX ?? 0,
                offsetY: action.shadowOffsetY ?? 0,
              }
            : undefined,
          textStyle: {
            fontFamily: resolveFontFamily(action.fontFamily),
            fontSize: Math.max(14, Math.min(240, action.fontSize || Math.round(width * 0.055))),
            fontWeight: action.fontWeight || 700,
            italic: Boolean(action.italic),
            underline: Boolean(action.underline),
            uppercase: Boolean(action.uppercase),
            color: action.color || (isDarkBg ? '#FFFFFF' : '#0F172A'),
            align: action.align || 'center',
            letterSpacing: action.letterSpacing ?? 0,
            lineHeight: action.lineHeight ?? 1.2,
            bgColor: action.textBgColor,
            bgPadding: action.textBgColor ? 14 : undefined,
            bgRadius: action.textBgRadius ?? 12,
            outlineColor: action.outlineColor,
            outlineWidth: action.outlineWidth,
            curve: action.curve,
          },
        };
        page.layers = [...page.layers, newLayer];
        appliedCount++;
        break;
      }

      case 'add_shape': {
        const newShape: StudioLayer = {
          id: makeId('shp'),
          name: action.name || `Shape (${action.shape || 'rect'})`,
          type: 'shape',
          x: Math.round(typeof action.x === 'number' ? action.x : width * 0.25),
          y: Math.round(typeof action.y === 'number' ? action.y : height * 0.35),
          width: Math.round(typeof action.width === 'number' ? action.width : width * 0.35),
          height: Math.round(typeof action.height === 'number' ? action.height : width * 0.35),
          rotation: action.rotation || 0,
          opacity: typeof action.opacity === 'number' ? action.opacity : 1,
          visible: true,
          locked: false,
          shape: resolveShape(action.shape),
          fill: action.fill || '#DC2626',
          fillGradient:
            action.fillStart && action.fillEnd
              ? { start: action.fillStart, end: action.fillEnd, angle: action.bgAngle ?? 135 }
              : null,
          strokeColor: action.strokeColor,
          strokeWidth: action.strokeWidth,
          cornerRadius: action.cornerRadius,
          shadow: action.shadowEnabled
            ? {
                enabled: true,
                color: action.shadowColor || action.fill || '#F59E0B',
                blur: action.shadowBlur ?? 28,
                offsetX: action.shadowOffsetX ?? 0,
                offsetY: action.shadowOffsetY ?? 0,
              }
            : undefined,
        };
        page.layers = [...page.layers, newShape];
        appliedCount++;
        break;
      }

      case 'update_layer': {
        const targets = matchLayers(page.layers, action);
        if (!targets.length) break;
        const targetIds = new Set(targets.map((t) => t.id));
        page.layers = page.layers.map((l) => {
          if (!targetIds.has(l.id)) return l;
          const next: StudioLayer = { ...l };
          if (typeof action.x === 'number') next.x = Math.round(action.x);
          if (typeof action.y === 'number') next.y = Math.round(action.y);
          if (typeof action.deltaX === 'number') next.x = Math.round(next.x + action.deltaX);
          if (typeof action.deltaY === 'number') next.y = Math.round(next.y + action.deltaY);
          if (typeof action.width === 'number') next.width = Math.max(24, Math.round(action.width));
          if (typeof action.height === 'number') next.height = Math.max(16, Math.round(action.height));
          if (typeof action.rotation === 'number') next.rotation = action.rotation;
          if (typeof action.opacity === 'number') next.opacity = Math.max(0.05, Math.min(1, action.opacity));
          if (typeof action.shadowEnabled === 'boolean') {
            next.shadow = {
              enabled: action.shadowEnabled,
              color: action.shadowColor || l.shadow?.color || '#F59E0B',
              blur: action.shadowBlur ?? l.shadow?.blur ?? 28,
              offsetX: action.shadowOffsetX ?? 0,
              offsetY: action.shadowOffsetY ?? 0,
            };
          }
          if (next.type === 'text' && next.textStyle) {
            if (typeof action.text === 'string') next.text = action.text;
            const ts = { ...next.textStyle };
            if (action.fontFamily) ts.fontFamily = resolveFontFamily(action.fontFamily);
            if (typeof action.fontSize === 'number') ts.fontSize = Math.max(12, Math.min(260, action.fontSize));
            if (typeof action.scaleFont === 'number' && action.scaleFont > 0.2 && action.scaleFont < 4) {
              ts.fontSize = Math.max(12, Math.min(260, Math.round(ts.fontSize * action.scaleFont)));
              next.height = Math.max(next.height, Math.round(next.height * Math.min(1.5, action.scaleFont)));
            }
            if (typeof action.fontWeight === 'number') ts.fontWeight = action.fontWeight;
            if (typeof action.italic === 'boolean') ts.italic = action.italic;
            if (typeof action.underline === 'boolean') ts.underline = action.underline;
            if (typeof action.uppercase === 'boolean') ts.uppercase = action.uppercase;
            if (action.color) ts.color = action.color;
            if (action.align) ts.align = action.align;
            if (typeof action.letterSpacing === 'number') ts.letterSpacing = action.letterSpacing;
            if (typeof action.lineHeight === 'number') ts.lineHeight = action.lineHeight;
            if (typeof action.textBgColor === 'string') ts.bgColor = action.textBgColor;
            if (typeof action.textBgRadius === 'number') ts.bgRadius = action.textBgRadius;
            if (action.outlineColor) ts.outlineColor = action.outlineColor;
            if (typeof action.outlineWidth === 'number') ts.outlineWidth = action.outlineWidth;
            if (typeof action.curve === 'number') ts.curve = action.curve;
            next.textStyle = ts;
          }
          if (next.type === 'shape') {
            if (action.shape) next.shape = resolveShape(action.shape);
            if (action.fill) {
              next.fill = action.fill;
              next.fillGradient = null;
            }
            if (action.fillStart && action.fillEnd) {
              next.fillGradient = { start: action.fillStart, end: action.fillEnd, angle: action.bgAngle ?? 135 };
            }
            if (action.strokeColor) next.strokeColor = action.strokeColor;
            if (typeof action.strokeWidth === 'number') next.strokeWidth = action.strokeWidth;
            if (typeof action.cornerRadius === 'number') next.cornerRadius = action.cornerRadius;
          }
          if (next.type === 'image') {
            if (action.mask) next.mask = resolveMask(action.mask);
            if (action.borderColor) next.borderColor = action.borderColor;
            if (typeof action.borderWidth === 'number') next.borderWidth = action.borderWidth;
          }
          return next;
        });
        appliedCount++;
        break;
      }

      case 'remove_layer': {
        const targets = matchLayers(page.layers, action);
        if (!targets.length) break;
        const removeIds = new Set(targets.map((t) => t.id));
        page.layers = page.layers.filter((l) => !removeIds.has(l.id));
        appliedCount++;
        break;
      }

      case 'reorder_layer': {
        const targets = matchLayers(page.layers, action);
        if (!targets.length) break;
        const dir = action.orderDir || 'front';
        for (const tgt of targets) {
          const idx = page.layers.findIndex((l) => l.id === tgt.id);
          if (idx < 0) continue;
          const [item] = page.layers.splice(idx, 1);
          if (dir === 'front') page.layers.push(item);
          else if (dir === 'back') page.layers.unshift(item);
          else if (dir === 'forward') page.layers.splice(Math.min(page.layers.length, idx + 1), 0, item);
          else page.layers.splice(Math.max(0, idx - 1), 0, item);
        }
        appliedCount++;
        break;
      }

      case 'generate_ai_background': {
        const p = action.imagePrompt || action.text || '';
        if (!p) break;
        try {
          onStatus?.('Generating custom AI background image...');
          const dataUrl = await generateAiImageDataUrl(p, 'background');
          page.background = {
            ...page.background,
            type: 'image',
            imageUrl: dataUrl,
            imageOpacity: typeof action.imageOpacity === 'number' ? action.imageOpacity : 0.85,
            imageBlur: typeof action.imageBlur === 'number' ? action.imageBlur : 0,
          };
          generatedImageUsed = true;
          appliedCount++;
        } catch (err) {
          imageWarnings.push(err instanceof Error ? err.message : 'Background image generation failed.');
        }
        break;
      }

      case 'add_ai_image': {
        const p = action.imagePrompt || action.text || '';
        if (!p) break;
        try {
          onStatus?.(`Creating illustration: "${p.slice(0, 36)}..."`);
          const dataUrl = await generateAiImageDataUrl(p, 'subject');
          const imgW = Math.round(typeof action.width === 'number' ? action.width : width * 0.56);
          const imgH = Math.round(typeof action.height === 'number' ? action.height : width * 0.56);
          const imgLayer: StudioLayer = {
            id: makeId('img'),
            name: action.name || p.slice(0, 22),
            type: 'image',
            x: Math.round(typeof action.x === 'number' ? action.x : (width - imgW) / 2),
            y: Math.round(typeof action.y === 'number' ? action.y : height * 0.36),
            width: imgW,
            height: imgH,
            rotation: action.rotation || 0,
            opacity: typeof action.opacity === 'number' ? action.opacity : 1,
            visible: true,
            locked: false,
            src: dataUrl,
            mask: resolveMask(action.mask),
            filters: { ...STUDIO_DEFAULT_FILTERS },
            borderColor: action.borderColor || '#FFFFFF',
            borderWidth: typeof action.borderWidth === 'number' ? action.borderWidth : 0,
            shadow: action.shadowEnabled
              ? {
                  enabled: true,
                  color: action.shadowColor || 'rgba(0,0,0,0.45)',
                  blur: action.shadowBlur ?? 32,
                  offsetX: action.shadowOffsetX ?? 0,
                  offsetY: action.shadowOffsetY ?? 10,
                }
              : { enabled: true, color: 'rgba(0,0,0,0.4)', blur: 28, offsetX: 0, offsetY: 12 },
          };
          // Put image behind foreground text if replacing, or on top of shapes if adding fresh
          page.layers = [...page.layers, imgLayer];
          generatedImageUsed = true;
          appliedCount++;
        } catch (err) {
          imageWarnings.push(err instanceof Error ? err.message : 'AI image generation failed.');
        }
        break;
      }
    }
  }

  return { nextPage: page, appliedCount, imageWarnings, generatedImageUsed };
}

export async function renderPosterPreviewDataUrl(
  page: StudioPage,
  width: number,
  height: number,
  maxSidePx = 1080
): Promise<string> {
  const scale = Math.min(2, maxSidePx / Math.max(width, height, 1));
  const canvas = await renderPageToCanvas(page, width, height, Math.max(0.45, scale));
  return canvas.toDataURL('image/png');
}

function summarizeCanvas(page: StudioPage, width: number, height: number) {
  return {
    width,
    height,
    background: {
      type: page.background.type,
      color: page.background.color,
      gradient: page.background.gradient,
      hasImage: Boolean(page.background.imageUrl),
    },
    layers: page.layers.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      x: l.x,
      y: l.y,
      width: l.width,
      height: l.height,
      rotation: l.rotation,
      opacity: l.opacity,
      ...(l.type === 'text' && l.textStyle
        ? {
            text: (l.text || '').slice(0, 120),
            fontSize: l.textStyle.fontSize,
            color: l.textStyle.color,
            fontFamily: l.textStyle.fontFamily,
            align: l.textStyle.align,
          }
        : {}),
      ...(l.type === 'shape' ? { shape: l.shape, fill: l.fill, strokeColor: l.strokeColor } : {}),
      ...(l.type === 'image' ? { mask: l.mask } : {}),
      shadowEnabled: Boolean(l.shadow?.enabled),
    })),
  };
}

export async function runStudioAiAgent(opts: {
  prompt: string;
  project: StudioProject;
  activePage: StudioPage;
  mode?: 'create' | 'edit' | 'auto';
  language?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  onStatus?: (msg: string) => void;
}): Promise<StudioAiTurnResult> {
  const { prompt, project, activePage, mode = 'auto', language = 'en', history = [], onStatus } = opts;

  onStatus?.('Planning your design...');
  const resources = [
    `Fonts: ${STUDIO_FONTS.map((f) => f.label).join(', ')}`,
    `Shapes: ${VALID_SHAPES.join(', ')}`,
    `Image masks: ${VALID_MASKS.join(', ')}`,
    `Gradients: ${STUDIO_GRADIENT_PRESETS.map((g) => `${g.name}(${g.gradient.start}->${g.gradient.end})`).join(', ')}`,
  ].join('\n');

  const resp = await fetch('/api/studio/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task: 'design-agent',
      mode,
      language,
      prompt,
      width: project.width,
      height: project.height,
      currentCanvas: summarizeCanvas(activePage, project.width, project.height),
      availableResources: resources,
      history: history.slice(-6),
    }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `AI Design request failed (HTTP ${resp.status}).`);
  }

  const actions = Array.isArray(data.actions) ? (data.actions as StudioAiAction[]) : [];
  if (!actions.length) {
    throw new Error('The AI designer did not return any canvas changes. Try describing the poster or edit more specifically.');
  }

  const exec = await executeStudioAiActions(project.width, project.height, activePage, actions, onStatus);
  if (exec.appliedCount === 0 && exec.imageWarnings.length > 0) {
    throw new Error(exec.imageWarnings[0]);
  }

  onStatus?.('Rendering live poster preview...');
  const previewDataUrl = await renderPosterPreviewDataUrl(exec.nextPage, project.width, project.height, 960);

  return {
    summary: typeof data.summary === 'string' && data.summary.trim()
      ? data.summary.trim()
      : 'Updated your poster design directly on the canvas.',
    nextPage: exec.nextPage,
    nextTitle: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : project.title,
    appliedCount: exec.appliedCount,
    previewDataUrl,
    imageWarnings: exec.imageWarnings,
    generatedImageUsed: exec.generatedImageUsed,
  };
}

export function detectPosterRequestIntent(prompt: string, hasExistingPosterInChat: boolean): 'create' | 'edit' | null {
  const q = prompt.trim().toLowerCase();
  if (!q || q.length < 4) return null;

  // Don't hijack explicit PDF/document/math/quiz questions
  if (/\b(pdf|quiz|translate|summarize|solve|equation|homework|math|physics|chemistry|calculate)\b/i.test(q) && !/\b(poster|flyer|banner|invitation|thumbnail|certificate|menu|card)\b/i.test(q)) {
    return null;
  }

  const createPatterns =
    /\b(make|create|design|generate|build|draw)\b.{0,40}\b(poster|flyer|banner|invitation|invite|card|thumbnail|brochure|certificate|menu|church program|event flyer|birthday flyer|wedding card|instagram post)\b/i;
  if (createPatterns.test(q)) return 'create';

  if (/\b(poster|flyer|banner|youtube thumbnail)\b/i.test(q) && /\b(for|about|with|event|birthday|wedding|football|concert|church|university|school|party|sale|promo|business|real estate)\b/i.test(q)) {
    return 'create';
  }

  if (hasExistingPosterInChat) {
    const editPatterns =
      /\b(make (the )?(background|title|headline|text|font|colors?|poster)|change (the )?(background|color|font|title|design|layout)|add (a )?(picture|photo|image|glow|glowing|border|shape|star|badge|text)|bigger|smaller|black and gold|more professional|regenerate|redesign|move (the )?(title|headline|text|button))\b/i;
    if (editPatterns.test(q)) return 'edit';
  }

  return null;
}
