import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Italic,
  Loader2,
  RotateCcw,
  Trash2,
  Underline,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  STUDIO_COLOR_SWATCHES,
  STUDIO_DEFAULT_FILTERS,
  STUDIO_FONTS,
  STUDIO_GRADIENT_PRESETS,
  type StudioLayer,
  type StudioMaskShape,
} from '../types/studio';
import { removeBackgroundDataUrl } from '../lib/studioRenderer';

interface StudioPropertiesPanelProps {
  layer: StudioLayer;
  canvasW: number;
  canvasH: number;
  customFonts: Array<{ name: string; dataUrl: string }>;
  onUploadCustomFont: (file: File) => void;
  onUpdate: (patch: Partial<StudioLayer>, recordHistory?: boolean) => void;
  onReplaceImage: (file: File) => void;
  onAiRewriteText: (tone: string) => Promise<void>;
  onDelete: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  focusSection?: string | null;
  focusToken?: number;
}

const FILTER_PRESETS = [
  { label: 'Normal', f: { brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0, sepia: 0 } },
  { label: 'Vivid', f: { brightness: 108, contrast: 118, saturation: 140, blur: 0, grayscale: 0, sepia: 0 } },
  { label: 'B&W', f: { brightness: 105, contrast: 122, saturation: 0, blur: 0, grayscale: 100, sepia: 0 } },
  { label: 'Vintage', f: { brightness: 102, contrast: 96, saturation: 80, blur: 0, grayscale: 0, sepia: 45 } },
  { label: 'Soft', f: { brightness: 108, contrast: 92, saturation: 95, blur: 1, grayscale: 0, sepia: 8 } },
  { label: 'Drama', f: { brightness: 92, contrast: 138, saturation: 90, blur: 0, grayscale: 0, sepia: 0 } },
];

const MASK_OPTIONS: Array<{ id: StudioMaskShape; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'rounded', label: 'Round' },
  { id: 'circle', label: 'Circle' },
  { id: 'arch', label: 'Arch' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hexagon', label: 'Hex' },
];

export function StudioPropertiesPanel({
  layer,
  canvasW,
  canvasH,
  customFonts,
  onUploadCustomFont,
  onUpdate,
  onReplaceImage,
  onAiRewriteText,
  onDelete,
  onNotify,
  focusSection,
  focusToken,
}: StudioPropertiesPanelProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [removingBg, setRemovingBg] = useState(false);
  const [bgTol, setBgTol] = useState(40);
  const [rewriting, setRewriting] = useState(false);
  const [nudgeStep, setNudgeStep] = useState<2 | 10>(10);

  useEffect(() => {
    if (!focusSection || !rootRef.current) return;
    const el = rootRef.current.querySelector(`[data-studio-section="${focusSection}"]`) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection, focusToken]);

  const handleRemoveBg = async () => {
    if (!layer.src) return;
    setRemovingBg(true);
    try {
      const resultUrl = await removeBackgroundDataUrl(layer.src, bgTol);
      onUpdate({ src: resultUrl }, true);
      onNotify('success', 'Background removed.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not remove background.');
    } finally {
      setRemovingBg(false);
    }
  };

  const handleRewrite = async (tone: string) => {
    setRewriting(true);
    try {
      await onAiRewriteText(tone);
    } finally {
      setRewriting(false);
    }
  };

  const shadow = layer.shadow || {
    enabled: false,
    color: 'rgba(0,0,0,0.45)',
    blur: 18,
    offsetX: 0,
    offsetY: 8,
  };

  return (
    <div ref={rootRef} className="space-y-4 text-xs text-gray-200 pb-6">
      {/* Common Transform, Nudge & Opacity */}
      <div data-studio-section="position" className="space-y-2.5 p-3 rounded-2xl bg-white/[0.03] border border-white/8">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Position &amp; Nudge
          </div>
          <button
            type="button"
            onClick={() => setNudgeStep((s) => (s === 10 ? 2 : 10))}
            className="px-2 h-6 rounded-full bg-white/10 hover:bg-white/15 text-[10px] font-mono text-gray-200"
          >
            Step: {nudgeStep}px
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 py-1">
          <div className="grid grid-cols-3 gap-1 shrink-0">
            <div />
            <button
              type="button"
              onClick={() => onUpdate({ y: Math.round(layer.y - nudgeStep) }, true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95"
              title="Move up"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => onUpdate({ x: Math.round(layer.x - nudgeStep) }, true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95"
              title="Move left"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate(
                  {
                    x: Math.round((canvasW - layer.width) / 2),
                    y: Math.round((canvasH - layer.height) / 2),
                  },
                  true
                )
              }
              className="w-9 h-9 rounded-xl bg-[#DC2626]/25 hover:bg-[#DC2626]/40 text-red-200 text-[10px] font-bold flex items-center justify-center active:scale-95"
              title="Center on canvas"
            >
              Ctr
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ x: Math.round(layer.x + nudgeStep) }, true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95"
              title="Move right"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => onUpdate({ y: Math.round(layer.y + nudgeStep) }, true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center active:scale-95"
              title="Move down"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <div />
          </div>
          <div className="flex-1 space-y-1.5 text-[11px]">
            <div className="flex justify-between px-2 py-1 rounded-lg bg-[#0B0E14] border border-white/10">
              <span className="text-gray-400">X / Y</span>
              <span className="font-mono text-white">{Math.round(layer.x)}, {Math.round(layer.y)}</span>
            </div>
            <div className="flex justify-between px-2 py-1 rounded-lg bg-[#0B0E14] border border-white/10">
              <span className="text-gray-400">W × H</span>
              <span className="font-mono text-white">{Math.round(layer.width)}×{Math.round(layer.height)}</span>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ rotation: 0 }, true)}
              className="w-full h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[10px] font-medium flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset angle ({Math.round(layer.rotation || 0)}°)
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] text-gray-400">X Position</span>
            <input
              type="number"
              value={Math.round(layer.x)}
              onChange={(e) => onUpdate({ x: Number(e.target.value) || 0 }, false)}
              className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-gray-400">Y Position</span>
            <input
              type="number"
              value={Math.round(layer.y)}
              onChange={(e) => onUpdate({ y: Number(e.target.value) || 0 }, false)}
              className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-gray-400">Width</span>
            <input
              type="number"
              min={20}
              value={Math.round(layer.width)}
              onChange={(e) => onUpdate({ width: Math.max(20, Number(e.target.value) || 20) }, false)}
              className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-gray-400">Height</span>
            <input
              type="number"
              min={10}
              value={Math.round(layer.height)}
              onChange={(e) => onUpdate({ height: Math.max(10, Number(e.target.value) || 10) }, false)}
              className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onUpdate({ x: Math.round((canvasW - layer.width) / 2) }, true)}
            className="h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium"
          >
            Center X
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ y: Math.round((canvasH - layer.height) / 2) }, true)}
            className="h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium"
          >
            Center Y
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(
                {
                  x: Math.round((canvasW - layer.width) / 2),
                  y: Math.round((canvasH - layer.height) / 2),
                },
                true
              )
            }
            className="h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium"
          >
            Center
          </button>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-gray-400">Opacity</span>
            <span className="font-mono">{Math.round((layer.opacity ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            value={Math.round((layer.opacity ?? 1) * 100)}
            onChange={(e) => onUpdate({ opacity: Number(e.target.value) / 100 }, false)}
            className="w-full accent-[#DC2626]"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-gray-400">Rotation</span>
            <span className="font-mono">{Math.round(layer.rotation || 0)}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            value={Math.round(layer.rotation || 0)}
            onChange={(e) => onUpdate({ rotation: Number(e.target.value) }, false)}
            className="w-full accent-[#DC2626]"
          />
        </label>
      </div>

      {/* TEXT PROPERTIES */}
      {layer.type === 'text' && layer.textStyle && (
        <div data-studio-section="font" className="space-y-3 pt-3 border-t border-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Text Style
          </div>

          <textarea
            rows={2}
            value={layer.text || ''}
            onChange={(e) => onUpdate({ text: e.target.value }, false)}
            placeholder="Enter text..."
            className="w-full px-2.5 py-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white text-sm resize-none focus:outline-none focus:border-[#DC2626]"
          />

          {/* AI Rewrite pills */}
          <div className="flex flex-wrap gap-1.5">
            {['Bold', 'Short', 'Catchy', 'Formal'].map((tone) => (
              <button
                key={tone}
                type="button"
                disabled={rewriting}
                onClick={() => handleRewrite(tone.toLowerCase())}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-200 text-[11px] font-medium disabled:opacity-50"
              >
                {rewriting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                {tone}
              </button>
            ))}
          </div>

          {/* Font family + Custom Font upload */}
          <div className="space-y-1.5">
            <select
              value={layer.textStyle.fontFamily}
              onChange={(e) =>
                onUpdate({ textStyle: { ...layer.textStyle!, fontFamily: e.target.value } }, true)
              }
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0E14] border border-white/12 text-white text-xs"
            >
              {STUDIO_FONTS.map((f) => (
                <option key={f.label} value={f.family}>
                  {f.label}
                </option>
              ))}
              {customFonts.map((cf) => (
                <option key={cf.name} value={`"${cf.name}", sans-serif`}>
                  {cf.name} (Custom)
                </option>
              ))}
            </select>
            <label className="relative w-full h-8 rounded-lg border border-dashed border-white/20 hover:border-[#DC2626] flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer overflow-hidden">
              <Upload className="w-3 h-3 text-[#EF4444]" />
              Upload custom font (.ttf / .otf / .woff)
              <input
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (f) onUploadCustomFont(f);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Font size & Weight */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Size (px)</span>
              <input
                type="number"
                min={10}
                max={320}
                value={Math.round(layer.textStyle.fontSize)}
                onChange={(e) =>
                  onUpdate(
                    { textStyle: { ...layer.textStyle!, fontSize: Math.max(10, Number(e.target.value) || 24) } },
                    false
                  )
                }
                className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Weight</span>
              <select
                value={layer.textStyle.fontWeight}
                onChange={(e) =>
                  onUpdate({ textStyle: { ...layer.textStyle!, fontWeight: Number(e.target.value) } }, true)
                }
                className="w-full h-8 px-2 rounded-lg bg-[#0B0E14] border border-white/12 text-white"
              >
                <option value={400}>Regular</option>
                <option value={500}>Medium</option>
                <option value={600}>SemiBold</option>
                <option value={700}>Bold</option>
                <option value={800}>ExtraBold</option>
                <option value={900}>Black</option>
              </select>
            </label>
          </div>

          {/* Format & Align Row */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdate(
                  { textStyle: { ...layer.textStyle!, fontWeight: layer.textStyle!.fontWeight >= 700 ? 400 : 800 } },
                  true
                )
              }
              className={`flex-1 h-8 rounded-lg flex items-center justify-center ${
                layer.textStyle.fontWeight >= 700 ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ textStyle: { ...layer.textStyle!, italic: !layer.textStyle!.italic } }, true)}
              className={`flex-1 h-8 rounded-lg flex items-center justify-center ${
                layer.textStyle.italic ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate({ textStyle: { ...layer.textStyle!, underline: !layer.textStyle!.underline } }, true)
              }
              className={`flex-1 h-8 rounded-lg flex items-center justify-center ${
                layer.textStyle.underline ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate({ textStyle: { ...layer.textStyle!, uppercase: !layer.textStyle!.uppercase } }, true)
              }
              className={`flex-1 h-8 rounded-lg text-[11px] font-bold ${
                layer.textStyle.uppercase ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
              title="Uppercase"
            >
              AA
            </button>
          </div>

          <div className="flex items-center gap-1">
            {(['left', 'center', 'right'] as const).map((al) => {
              const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
              return (
                <button
                  key={al}
                  type="button"
                  onClick={() => onUpdate({ textStyle: { ...layer.textStyle!, align: al } }, true)}
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center ${
                    layer.textStyle!.align === al ? 'bg-white text-black' : 'bg-white/8 hover:bg-white/15'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          {/* Text Color */}
          <div data-studio-section="color" className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Text Color</span>
              <input
                type="color"
                value={layer.textStyle.color}
                onChange={(e) => onUpdate({ textStyle: { ...layer.textStyle!, color: e.target.value } }, false)}
                className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STUDIO_COLOR_SWATCHES.slice(0, 12).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdate({ textStyle: { ...layer.textStyle!, color: c } }, true)}
                  className={`w-5 h-5 rounded-full border ${
                    layer.textStyle!.color.toLowerCase() === c.toLowerCase() ? 'border-white scale-110' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* Spacing & Curve */}
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-gray-400">Letter spacing</span>
              <span className="font-mono">{layer.textStyle.letterSpacing || 0}px</span>
            </div>
            <input
              type="range"
              min={-4}
              max={24}
              value={layer.textStyle.letterSpacing || 0}
              onChange={(e) =>
                onUpdate({ textStyle: { ...layer.textStyle!, letterSpacing: Number(e.target.value) } }, false)
              }
              className="w-full accent-[#DC2626]"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-gray-400">Line height</span>
              <span className="font-mono">{(layer.textStyle.lineHeight || 1.2).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={80}
              max={240}
              value={Math.round((layer.textStyle.lineHeight || 1.2) * 100)}
              onChange={(e) =>
                onUpdate({ textStyle: { ...layer.textStyle!, lineHeight: Number(e.target.value) / 100 } }, false)
              }
              className="w-full accent-[#DC2626]"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-gray-400">Curved arc</span>
              <span className="font-mono">{layer.textStyle.curve || 0}</span>
            </div>
            <input
              type="range"
              min={-90}
              max={90}
              value={layer.textStyle.curve || 0}
              onChange={(e) => onUpdate({ textStyle: { ...layer.textStyle!, curve: Number(e.target.value) } }, false)}
              className="w-full accent-[#DC2626]"
            />
          </label>

          {/* Outline & Pill Background */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Outline ({layer.textStyle.outlineWidth || 0}px)</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={layer.textStyle.outlineColor || '#000000'}
                  onChange={(e) =>
                    onUpdate({ textStyle: { ...layer.textStyle!, outlineColor: e.target.value } }, false)
                  }
                  className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={layer.textStyle.outlineWidth || 0}
                  onChange={(e) =>
                    onUpdate({ textStyle: { ...layer.textStyle!, outlineWidth: Number(e.target.value) } }, false)
                  }
                  className="flex-1 min-w-0 accent-[#DC2626]"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Text box bg</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={layer.textStyle.bgColor && layer.textStyle.bgColor !== 'transparent' ? layer.textStyle.bgColor : '#DC2626'}
                  onChange={(e) =>
                    onUpdate(
                      { textStyle: { ...layer.textStyle!, bgColor: e.target.value, bgPadding: layer.textStyle!.bgPadding || 12, bgRadius: layer.textStyle!.bgRadius ?? 12 } },
                      false
                    )
                  }
                  className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
                />
                <button
                  type="button"
                  onClick={() => onUpdate({ textStyle: { ...layer.textStyle!, bgColor: 'transparent' } }, true)}
                  className="flex-1 h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[10px]"
                >
                  Clear
                </button>
              </div>
            </label>
          </div>
        </div>
      )}

      {/* IMAGE PROPERTIES */}
      {layer.type === 'image' && (
        <div data-studio-section="bg" className="space-y-3 pt-3 border-t border-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Image Editor
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="relative h-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center gap-1.5 text-[11px] font-semibold cursor-pointer overflow-hidden">
              <ImagePlus className="w-3.5 h-3.5 text-[#EF4444]" />
              Replace
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (f) onReplaceImage(f);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <button
              type="button"
              disabled={removingBg}
              onClick={handleRemoveBg}
              className="h-9 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 flex items-center justify-center gap-1.5 text-[11px] font-semibold disabled:opacity-50"
            >
              {removingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eraser className="w-3.5 h-3.5" />}
              Remove BG
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-[10px] text-gray-400">
              <span>BG removal tolerance</span>
              <span className="font-mono">{bgTol}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              value={bgTol}
              onChange={(e) => setBgTol(Number(e.target.value))}
              className="w-full accent-[#DC2626]"
            />
          </label>

          {/* Fit & Crop Controls */}
          <div className="space-y-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-gray-300">Fit &amp; Crop</span>
              <button
                type="button"
                onClick={() => onUpdate({ cropZoom: 1, cropX: 0, cropY: 0 }, true)}
                className="text-[10px] text-red-300 hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset Crop
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'contain', label: 'Contain' },
                  { id: 'cover', label: 'Cover' },
                  { id: 'fill', label: 'Fill' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ fit: m.id }, true)}
                  className={`h-8 rounded-lg text-[11px] font-semibold ${
                    (layer.fit || 'cover') === m.id
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white/8 hover:bg-white/15 text-gray-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const nw = layer.naturalWidth || layer.width;
                const nh = layer.naturalHeight || layer.height;
                const scale = Math.min(canvasW / Math.max(1, nw), canvasH / Math.max(1, nh));
                const w = Math.max(40, Math.round(nw * scale));
                const h = Math.max(40, Math.round(nh * scale));
                onUpdate(
                  {
                    width: w,
                    height: h,
                    x: Math.round((canvasW - w) / 2),
                    y: Math.round((canvasH - h) / 2),
                    fit: 'contain',
                    cropZoom: 1,
                    cropX: 0,
                    cropY: 0,
                  },
                  true
                );
              }}
              className="w-full h-8 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-gray-100"
            >
              Fit Image to Canvas (Keep Ratio)
            </button>
            <label className="block space-y-1">
              <div className="flex justify-between text-[10px] text-gray-400">
                <span>Crop zoom</span>
                <span className="font-mono">{Math.round((layer.cropZoom ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={300}
                step={2}
                value={Math.round((layer.cropZoom ?? 1) * 100)}
                onChange={(e) => onUpdate({ cropZoom: Number(e.target.value) / 100 }, false)}
                className="w-full accent-[#DC2626]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>Pan X</span>
                  <span className="font-mono">{Math.round(layer.cropX ?? 0)}%</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(layer.cropX ?? 0)}
                  onChange={(e) => onUpdate({ cropX: Number(e.target.value) }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>Pan Y</span>
                  <span className="font-mono">{Math.round(layer.cropY ?? 0)}%</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(layer.cropY ?? 0)}
                  onChange={(e) => onUpdate({ cropY: Number(e.target.value) }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
            </div>
          </div>

          {/* Flip */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdate({ flipX: !layer.flipX }, true)}
              className={`h-8 rounded-lg flex items-center justify-center gap-1.5 ${
                layer.flipX ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" /> Flip H
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ flipY: !layer.flipY }, true)}
              className={`h-8 rounded-lg flex items-center justify-center gap-1.5 ${
                layer.flipY ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" /> Flip V
            </button>
          </div>

          {/* Masks */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-gray-400">Mask Shape</span>
            <div className="grid grid-cols-3 gap-1.5">
              {MASK_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ mask: m.id }, true)}
                  className={`h-8 rounded-lg text-[11px] font-medium ${
                    (layer.mask || 'none') === m.id ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Filters */}
          <div data-studio-section="filters" className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Filter Presets</span>
              <button
                type="button"
                onClick={() => onUpdate({ filters: { ...STUDIO_DEFAULT_FILTERS } }, true)}
                className="text-[10px] text-red-300 hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {FILTER_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onUpdate({ filters: { ...p.f } }, true)}
                  className="h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fine Sliders */}
          {(['brightness', 'contrast', 'saturation', 'blur', 'grayscale', 'sepia'] as const).map((k) => {
            const filters = layer.filters || STUDIO_DEFAULT_FILTERS;
            const max = k === 'blur' ? 20 : k === 'grayscale' || k === 'sepia' ? 100 : 200;
            return (
              <label key={k} className="block space-y-1">
                <div className="flex justify-between text-[11px] capitalize">
                  <span className="text-gray-400">{k}</span>
                  <span className="font-mono">
                    {filters[k]}
                    {k === 'blur' ? 'px' : '%'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={max}
                  value={filters[k]}
                  onChange={(e) =>
                    onUpdate({ filters: { ...filters, [k]: Number(e.target.value) } }, false)
                  }
                  className="w-full accent-[#DC2626]"
                />
              </label>
            );
          })}

          {/* Border */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Border ({layer.borderWidth || 0}px)</span>
              <input
                type="range"
                min={0}
                max={24}
                value={layer.borderWidth || 0}
                onChange={(e) => onUpdate({ borderWidth: Number(e.target.value) }, false)}
                className="w-full accent-[#DC2626]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Border Color</span>
              <input
                type="color"
                value={layer.borderColor || '#FFFFFF'}
                onChange={(e) => onUpdate({ borderColor: e.target.value }, false)}
                className="w-full h-7 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* SHAPE PROPERTIES */}
      {layer.type === 'shape' && (
        <div className="space-y-3 pt-3 border-t border-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Shape Style
          </div>

          <div data-studio-section="color" className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-gray-400">Fill Color</span>
              <input
                type="color"
                value={layer.fill && layer.fill !== 'transparent' ? layer.fill : '#DC2626'}
                onChange={(e) => onUpdate({ fill: e.target.value, fillGradient: null }, false)}
                className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STUDIO_COLOR_SWATCHES.slice(0, 12).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdate({ fill: c, fillGradient: null }, true)}
                  className="w-5 h-5 rounded-full border border-white/20"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] text-gray-400">Gradient Fill</span>
            <div className="grid grid-cols-5 gap-1.5">
              {STUDIO_GRADIENT_PRESETS.slice(0, 5).map((g) => (
                <button
                  key={g.name}
                  type="button"
                  title={g.name}
                  onClick={() => onUpdate({ fillGradient: g.gradient }, true)}
                  className="h-6 rounded-md border border-white/20"
                  style={{ background: `linear-gradient(${g.gradient.angle}deg, ${g.gradient.start}, ${g.gradient.end})` }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Outline ({layer.strokeWidth || 0}px)</span>
              <input
                type="range"
                min={0}
                max={24}
                value={layer.strokeWidth || 0}
                onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) }, false)}
                className="w-full accent-[#DC2626]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-gray-400">Outline Color</span>
              <input
                type="color"
                value={layer.strokeColor && layer.strokeColor !== 'transparent' ? layer.strokeColor : '#FFFFFF'}
                onChange={(e) => onUpdate({ strokeColor: e.target.value }, false)}
                className="w-full h-7 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          {(layer.shape === 'rect' || layer.shape === 'rounded-rect' || layer.shape === 'frame') && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-gray-400">Corner radius</span>
                <span className="font-mono">{layer.cornerRadius || 0}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={160}
                value={layer.cornerRadius || 0}
                onChange={(e) => onUpdate({ cornerRadius: Number(e.target.value) }, false)}
                className="w-full accent-[#DC2626]"
              />
            </label>
          )}
        </div>
      )}

      {/* Drop Shadow (Shared across Text / Image / Shape) */}
      <div className="space-y-2 pt-3 border-t border-white/10">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Drop Shadow</span>
          <input
            type="checkbox"
            checked={shadow.enabled}
            onChange={(e) => onUpdate({ shadow: { ...shadow, enabled: e.target.checked } }, true)}
            className="w-4 h-4 accent-[#DC2626]"
          />
        </label>
        {shadow.enabled && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={shadow.color.startsWith('#') ? shadow.color : '#000000'}
                onChange={(e) => onUpdate({ shadow: { ...shadow, color: e.target.value } }, false)}
                className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <input
                type="range"
                min={0}
                max={60}
                value={shadow.blur}
                onChange={(e) => onUpdate({ shadow: { ...shadow, blur: Number(e.target.value) } }, false)}
                className="flex-1 accent-[#DC2626]"
              />
              <span className="font-mono text-[10px] w-8 text-right">{shadow.blur}px</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>Offset X</span>
                  <span className="font-mono">{shadow.offsetX}px</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={shadow.offsetX}
                  onChange={(e) => onUpdate({ shadow: { ...shadow, offsetX: Number(e.target.value) } }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>Offset Y</span>
                  <span className="font-mono">{shadow.offsetY}px</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={shadow.offsetY}
                  onChange={(e) => onUpdate({ shadow: { ...shadow, offsetY: Number(e.target.value) } }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onDelete}
        className="w-full h-9 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-300 font-semibold flex items-center justify-center gap-1.5"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {layer.type === 'image' ? 'Remove Image' : 'Delete Layer'}
      </button>
    </div>
  );
}
