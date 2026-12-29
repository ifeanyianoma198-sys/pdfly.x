import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Eraser,
  ImagePlus,
  Loader2,
  RotateCw,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { imageDataUrlsToSearchablePdf } from '../lib/pdfTools';
import { downloadBytes } from '../lib/pdfEngine';

interface QuickImageToolsModalProps {
  open: boolean;
  mode: 'edit' | 'remove-bg';
  onClose: () => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this image file.'));
    img.src = url;
  });
}

function removeBackgroundByEdgeFlood(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tolerance: number
) {
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  // Sample average border background color from the four corners
  const samplePoints = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [Math.floor(w / 2), h - 1],
  ];
  let sr = 0,
    sg = 0,
    sb = 0;
  for (const [sx, sy] of samplePoints) {
    const idx = (sy * w + sx) * 4;
    sr += d[idx];
    sg += d[idx + 1];
    sb += d[idx + 2];
  }
  sr /= samplePoints.length;
  sg /= samplePoints.length;
  sb /= samplePoints.length;

  const visited = new Uint8Array(w * h);
  const stack: number[] = [];

  const colorDist = (idx: number) => {
    const dr = d[idx] - sr;
    const dg = d[idx + 1] - sg;
    const db = d[idx + 2] - sb;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  // Seed flood-fill from perimeter edges
  for (let x = 0; x < w; x++) {
    stack.push(x, (h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    stack.push(y * w, y * w + (w - 1));
  }

  const maxDist = tolerance * 2.45;
  const featherStart = maxDist * 0.72;

  while (stack.length > 0) {
    const pos = stack.pop()!;
    if (visited[pos]) continue;
    visited[pos] = 1;

    const px = pos % w;
    const py = Math.floor(pos / w);
    const idx = pos * 4;
    const dist = colorDist(idx);

    if (dist <= maxDist) {
      if (dist <= featherStart) {
        d[idx + 3] = 0;
      } else {
        const ratio = (dist - featherStart) / Math.max(1, maxDist - featherStart);
        d[idx + 3] = Math.round(d[idx + 3] * Math.min(1, ratio));
      }
      if (px > 0 && !visited[pos - 1]) stack.push(pos - 1);
      if (px < w - 1 && !visited[pos + 1]) stack.push(pos + 1);
      if (py > 0 && !visited[pos - w]) stack.push(pos - w);
      if (py < h - 1 && !visited[pos + w]) stack.push(pos + w);
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

export function QuickImageToolsModal({
  open,
  mode,
  onClose,
  onSaveNewPdf,
  onNotify,
}: QuickImageToolsModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [fileName, setFileName] = useState('image');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [filterMode, setFilterMode] = useState<'color' | 'grayscale' | 'bw'>('color');
  const [caption, setCaption] = useState('');
  const [tolerance, setTolerance] = useState(28);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setSourceUrl('');
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setRotation(0);
      setFilterMode('color');
      setCaption('');
      setTolerance(28);
    }
  }, [open, mode]);

  useEffect(() => {
    if (!open || !sourceUrl || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImg(sourceUrl);
        if (cancelled || !canvasRef.current) return;
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const baseW = Math.max(1, Math.round(img.width * scale));
        const baseH = Math.max(1, Math.round(img.height * scale));
        const swapped = rotation === 90 || rotation === 270;
        const cw = swapped ? baseH : baseW;
        const ch = swapped ? baseW : baseH;
        const canvas = canvasRef.current;
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, cw, ch);
        ctx.save();
        if (mode === 'edit') {
          const gray = filterMode === 'grayscale' ? 'grayscale(100%)' : '';
          ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) ${gray}`.trim();
        }
        ctx.translate(cw / 2, ch / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
        ctx.restore();

        if (mode === 'edit' && filterMode === 'bw') {
          const id = ctx.getImageData(0, 0, cw, ch);
          const d = id.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
            const v = lum > 180 ? 255 : lum < 120 ? 0 : Math.round(((lum - 120) / 60) * 255);
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
          }
          ctx.putImageData(id, 0, 0);
        }

        if (mode === 'remove-bg') {
          removeBackgroundByEdgeFlood(ctx, cw, ch, tolerance);
        }

        if (mode === 'edit' && caption.trim()) {
          const fontSize = Math.max(20, Math.round(cw * 0.045));
          ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          const barH = fontSize * 1.65;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
          ctx.fillRect(0, ch - barH, cw, barH);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(caption.trim(), cw / 2, ch - fontSize * 0.34, cw - 32);
        }
      } catch (err) {
        if (!cancelled) onNotify('error', err instanceof Error ? err.message : 'Failed to process image.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, sourceUrl, mode, brightness, contrast, saturation, rotation, filterMode, caption, tolerance, onNotify]);

  if (!open) return null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setFileName(f.name.replace(/\.[^.]+$/, '') || 'image');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSourceUrl(reader.result);
    };
    reader.readAsDataURL(f);
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const bin = atob(dataUrl.split(',')[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    downloadBytes(bytes, `${fileName}_${mode === 'remove-bg' ? 'nobg' : 'edited'}.png`, 'image/png');
    onNotify('success', 'Downloaded PNG image.');
  };

  const handleSavePdf = async () => {
    if (!canvasRef.current) return;
    setSaving(true);
    try {
      const c = canvasRef.current;
      // Flatten transparency onto crisp white paper when exporting to PDF
      const flat = document.createElement('canvas');
      flat.width = c.width;
      flat.height = c.height;
      const fctx = flat.getContext('2d');
      if (fctx) {
        fctx.fillStyle = '#FFFFFF';
        fctx.fillRect(0, 0, flat.width, flat.height);
        fctx.drawImage(c, 0, 0);
      }
      const url = flat.toDataURL('image/png');
      const pdfBytes = await imageDataUrlsToSearchablePdf([{ dataUrl: url, ocrText: '' }]);
      await onSaveNewPdf(`${fileName} ${mode === 'remove-bg' ? 'Cutout' : 'Edited'}`, pdfBytes, 'created');
      onNotify('success', 'Saved image as PDF in your Library.');
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save PDF.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-[#141821] border border-[#E5E7EB] dark:border-[#262B36] shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-5 h-14 border-b border-[#E5E7EB] dark:border-[#262B36] shrink-0">
          <div className="flex items-center gap-2.5">
            {mode === 'remove-bg' ? (
              <Eraser className="w-4 h-4 text-emerald-600" />
            ) : (
              <SlidersHorizontal className="w-4 h-4 text-amber-600" />
            )}
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F9FAFB]">
              {mode === 'remove-bg' ? 'Remove Background' : 'Edit Image'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] dark:hover:bg-[#1F2533] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Preview Canvas */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center min-h-[260px] rounded-xl border border-dashed border-[#D1D5DB] dark:border-[#30384A] p-3 bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#ffffff_0%_50%)] dark:bg-[repeating-conic-gradient(#1b202b_0%_25%,#121620_0%_50%)] bg-[length:20px_20px]">
            {sourceUrl ? (
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[50vh] rounded-lg shadow-md object-contain"
              />
            ) : (
              <label className="relative flex flex-col items-center gap-3 p-6 text-center text-sm text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#DC2626] transition-colors cursor-pointer">
                <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 text-[#DC2626] flex items-center justify-center">
                  <ImagePlus className="w-7 h-7" />
                </div>
                <div>
                  <div className="font-semibold text-[#111827] dark:text-white">Upload a photo or graphic</div>
                  <div className="text-xs mt-0.5">PNG, JPG, or WebP · processed privately on your device</div>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePick}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>
            )}
          </div>

          {/* Controls */}
          <div className="lg:col-span-2 space-y-4">
            <label className="relative w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2E3646] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2432] text-sm font-medium flex items-center justify-center gap-2 cursor-pointer overflow-hidden">
              <ImagePlus className="w-4 h-4 text-[#DC2626]" />
              {sourceUrl ? 'Choose different image' : 'Choose image'}
              <input
                type="file"
                accept="image/*"
                onChange={handleFilePick}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>

            {mode === 'remove-bg' ? (
              <div className="space-y-2 p-4 rounded-xl bg-[#F9FAFB] dark:bg-[#191E29] border border-[#E5E7EB] dark:border-[#262B36]">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>Background tolerance</span>
                  <span className="font-mono tabular-nums">{tolerance}%</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={68}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-full accent-[#DC2626]"
                />
                <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                  Works best on portraits, signatures, products, and logos on plain backgrounds.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5 p-4 rounded-xl bg-[#F9FAFB] dark:bg-[#191E29] border border-[#E5E7EB] dark:border-[#262B36]">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['color', 'grayscale', 'bw'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFilterMode(m)}
                      className={`h-8 text-xs font-medium rounded-lg border transition-colors ${
                        filterMode === m
                          ? 'bg-[#DC2626] border-[#DC2626] text-white'
                          : 'bg-white dark:bg-[#121620] border-[#E5E7EB] dark:border-[#2C3445]'
                      }`}
                    >
                      {m === 'color' ? 'Color' : m === 'grayscale' ? 'Grayscale' : 'Pure B&W'}
                    </button>
                  ))}
                </div>
                <label className="block space-y-1">
                  <span className="flex justify-between text-xs">
                    <span>Brightness</span>
                    <span className="font-mono tabular-nums">{brightness}%</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={180}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-[#DC2626]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="flex justify-between text-xs">
                    <span>Contrast</span>
                    <span className="font-mono tabular-nums">{contrast}%</span>
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={220}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-[#DC2626]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="flex justify-between text-xs">
                    <span>Saturation</span>
                    <span className="font-mono tabular-nums">{saturation}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-[#DC2626]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="w-full h-9 rounded-lg border border-[#E5E7EB] dark:border-[#2C3445] bg-white dark:bg-[#121620] text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate 90°
                </button>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Optional caption text overlay..."
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121620] border border-[#E5E7EB] dark:border-[#2C3445] text-xs"
                />
              </div>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={!sourceUrl}
                onClick={handleDownloadPng}
                className="w-full h-11 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <Download className="w-4 h-4" />
                Download PNG
              </button>
              <button
                type="button"
                disabled={!sourceUrl || saving}
                onClick={handleSavePdf}
                className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save as PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
