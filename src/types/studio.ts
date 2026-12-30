export type StudioLayerType = 'text' | 'image' | 'shape';

export type StudioShapeKind =
  | 'rect'
  | 'rounded-rect'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'pentagon'
  | 'hexagon'
  | 'diamond'
  | 'heart'
  | 'arrow-right'
  | 'line'
  | 'frame'
  | 'badge';

export type StudioMaskShape =
  | 'none'
  | 'rounded'
  | 'circle'
  | 'diamond'
  | 'hexagon'
  | 'arch';

export interface StudioGradient {
  start: string;
  end: string;
  angle: number; // degrees
}

export interface StudioBackground {
  type: 'solid' | 'gradient' | 'image' | 'transparent';
  color: string;
  gradient?: StudioGradient;
  imageUrl?: string;
  imageOpacity?: number;
  imageBlur?: number;
}

export interface StudioShadow {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export interface StudioImageFilters {
  brightness: number; // 0..200 (default 100)
  contrast: number; // 0..200 (default 100)
  saturation: number; // 0..200 (default 100)
  blur: number; // 0..24 px (default 0)
  grayscale: number; // 0..100
  sepia: number; // 0..100
}

export interface StudioTextStyle {
  fontFamily: string;
  fontSize: number; // in canvas px
  fontWeight: number; // 400..900
  italic: boolean;
  underline: boolean;
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number; // px
  lineHeight: number; // multiplier e.g. 1.2
  outlineColor?: string;
  outlineWidth?: number;
  bgColor?: string;
  bgPadding?: number;
  bgRadius?: number;
  curve?: number; // -100..100 arc intensity
  uppercase?: boolean;
}

export interface StudioLayer {
  id: string;
  name: string;
  type: StudioLayerType;
  /** Position and size in canvas design coordinates */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
  groupId?: string | null;
  shadow?: StudioShadow;

  // Text properties
  text?: string;
  textStyle?: StudioTextStyle;

  // Image properties
  src?: string;
  fit?: 'contain' | 'cover' | 'fill';
  cropZoom?: number; // 1..3 (default 1)
  cropX?: number; // -100..100 (% shift)
  cropY?: number; // -100..100 (% shift)
  naturalWidth?: number;
  naturalHeight?: number;
  flipX?: boolean;
  flipY?: boolean;
  mask?: StudioMaskShape;
  filters?: StudioImageFilters;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;

  // Shape properties
  shape?: StudioShapeKind;
  fill?: string;
  fillGradient?: StudioGradient | null;
  strokeColor?: string;
  strokeWidth?: number;
  cornerRadius?: number;
}

export interface StudioPage {
  id: string;
  name: string;
  background: StudioBackground;
  layers: StudioLayer[];
}

export interface StudioProject {
  id: string;
  title: string;
  width: number;
  height: number;
  unit?: 'px' | 'mm';
  pages: StudioPage[];
  activePageId: string;
  customFonts?: Array<{ name: string; dataUrl: string }>;
  createdAt: number;
  updatedAt: number;
}

export interface StudioCanvasPreset {
  id: string;
  label: string;
  category: 'print' | 'social' | 'video' | 'card';
  width: number;
  height: number;
  hint: string;
}

export const STUDIO_CANVAS_PRESETS: StudioCanvasPreset[] = [
  { id: 'poster-4x5', label: 'Poster / Flyer', category: 'print', width: 1080, height: 1350, hint: '4:5 · 1080×1350' },
  { id: 'ig-square', label: 'Instagram Post', category: 'social', width: 1080, height: 1080, hint: '1:1 · 1080×1080' },
  { id: 'ig-story', label: 'Story / Reel', category: 'social', width: 1080, height: 1920, hint: '9:16 · 1080×1920' },
  { id: 'yt-thumb', label: 'YouTube Thumbnail', category: 'video', width: 1280, height: 720, hint: '16:9 · 1280×720' },
  { id: 'a4-portrait', label: 'A4 Portrait', category: 'print', width: 1240, height: 1754, hint: 'Print · 210×297 mm' },
  { id: 'a4-landscape', label: 'A4 Landscape', category: 'print', width: 1754, height: 1240, hint: 'Certificate / Brochure' },
  { id: 'a5-portrait', label: 'A5 Flyer', category: 'print', width: 874, height: 1240, hint: 'Print · 148×210 mm' },
  { id: 'a3-poster', label: 'A3 Large Poster', category: 'print', width: 1754, height: 2480, hint: 'Print · 297×420 mm' },
  { id: 'biz-card', label: 'Business Card', category: 'card', width: 1050, height: 600, hint: '3.5×2 in' },
  { id: 'fb-cover', label: 'Banner / Cover', category: 'social', width: 1640, height: 624, hint: 'Wide Header' },
];

export const STUDIO_FONTS = [
  { label: 'Plus Jakarta Sans', family: '"Plus Jakarta Sans", system-ui, sans-serif' },
  { label: 'Bricolage Grotesque', family: '"Bricolage Grotesque", system-ui, sans-serif' },
  { label: 'Playfair Display', family: '"Playfair Display", Georgia, serif' },
  { label: 'Georgia Serif', family: 'Georgia, "Times New Roman", serif' },
  { label: 'Impact Display', family: 'Impact, "Arial Black", sans-serif' },
  { label: 'Arial Black', family: '"Arial Black", Gadget, sans-serif' },
  { label: 'Trebuchet', family: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'JetBrains Mono', family: '"JetBrains Mono", ui-monospace, monospace' },
  { label: 'Cursive Script', family: '"Brush Script MT", "Segoe Script", cursive' },
];

export const STUDIO_DEFAULT_FILTERS: StudioImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
  sepia: 0,
};

export const STUDIO_COLOR_SWATCHES = [
  '#FFFFFF', '#0F172A', '#111827', '#DC2626', '#EF4444', '#F97316',
  '#F59E0B', '#EAB308', '#22C55E', '#10B981', '#06B6D4', '#3B82F6',
  '#6366F1', '#8B5CF6', '#EC4899', '#F43F5E', '#64748B', '#F8FAFC',
];

export const STUDIO_GRADIENT_PRESETS: Array<{ name: string; gradient: StudioGradient }> = [
  { name: 'Crimson Dusk', gradient: { start: '#DC2626', end: '#1E1B4B', angle: 135 } },
  { name: 'Sunset Flame', gradient: { start: '#F97316', end: '#DB2777', angle: 135 } },
  { name: 'Oceanic', gradient: { start: '#0EA5E9', end: '#1E3A8A', angle: 145 } },
  { name: 'Emerald Glow', gradient: { start: '#10B981', end: '#064E3B', angle: 135 } },
  { name: 'Royal Velvet', gradient: { start: '#7C3AED', end: '#0F172A', angle: 145 } },
  { name: 'Golden Hour', gradient: { start: '#FDE68A', end: '#F59E0B', angle: 135 } },
  { name: 'Warm Cream', gradient: { start: '#FFF7ED', end: '#FEE2E2', angle: 160 } },
  { name: 'Midnight', gradient: { start: '#0B1120', end: '#1F2937', angle: 180 } },
  { name: 'Neon Mint', gradient: { start: '#2DD4BF', end: '#3B82F6', angle: 135 } },
  { name: 'Rose Blush', gradient: { start: '#FDF2F8', end: '#FBCFE8', angle: 135 } },
];

export function makeId(prefix = 'layer'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
