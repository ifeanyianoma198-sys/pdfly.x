import { useEffect, useRef, useState } from 'react';
import { Check, Maximize2, RotateCcw, ScanLine, X } from 'lucide-react';
import {
  detectQuadCorners,
  fullFrameCorners,
  loadHtmlImage,
  type QuadCorners,
  type QuadPoint,
} from '../lib/scanProcessor';

interface CornerCropModalProps {
  open: boolean;
  imageUrl: string;
  initialCorners: QuadCorners;
  onClose: () => void;
  onApply: (corners: QuadCorners) => void;
}

type CornerKey = keyof QuadCorners;

export function CornerCropModal({
  open,
  imageUrl,
  initialCorners,
  onClose,
  onApply,
}: CornerCropModalProps) {
  const [corners, setCorners] = useState<QuadCorners>(initialCorners);
  const [draggingKey, setDraggingKey] = useState<CornerKey | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (open) {
      setCorners(initialCorners);
      setDraggingKey(null);
    }
  }, [open, imageUrl, initialCorners]);

  // Draw crisp 2.5x magnifying loupe around the currently dragged corner so fingers never hide the edge
  useEffect(() => {
    if (!draggingKey || !imgRef.current || !loupeCanvasRef.current) return;
    const img = imgRef.current;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || !img.naturalWidth || !img.naturalHeight) return;

    const pt = corners[draggingKey];
    const size = 104;
    const srcW = Math.max(40, img.naturalWidth * 0.14);
    const srcH = srcW;
    const sx = pt.x * img.naturalWidth - srcW / 2;
    const sy = pt.y * img.naturalHeight - srcH / 2;

    ctx.fillStyle = '#0F1115';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, sx, sy, srcW, srcH, 0, 0, size, size);

    // Crosshair target at exact corner coordinate
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 14, size / 2);
    ctx.lineTo(size / 2 + 14, size / 2);
    ctx.moveTo(size / 2, size / 2 - 14);
    ctx.lineTo(size / 2, size / 2 + 14);
    ctx.stroke();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }, [corners, draggingKey]);

  if (!open) return null;

  const updatePointFromEvent = (clientX: number, clientY: number, key: CornerKey) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    setCorners((prev) => ({ ...prev, [key]: { x, y } }));
  };

  const handleAutoDetect = async () => {
    try {
      const img = await loadHtmlImage(imageUrl);
      setCorners(detectQuadCorners(img));
    } catch {
      setCorners(fullFrameCorners());
    }
  };

  const lerp = (a: QuadPoint, b: QuadPoint, t: number): QuadPoint => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });

  const ordered: Array<{ key: CornerKey; pt: QuadPoint; label: string }> = [
    { key: 'tl', pt: corners.tl, label: 'Top-left corner' },
    { key: 'tr', pt: corners.tr, label: 'Top-right corner' },
    { key: 'br', pt: corners.br, label: 'Bottom-right corner' },
    { key: 'bl', pt: corners.bl, label: 'Bottom-left corner' },
  ];

  const polygonPoints = `${corners.tl.x * 100},${corners.tl.y * 100} ${corners.tr.x * 100},${corners.tr.y * 100} ${corners.br.x * 100},${corners.br.y * 100} ${corners.bl.x * 100},${corners.bl.y * 100}`;

  // Perspective-aware internal alignment grid lines (1/3 and 2/3)
  const gridLines: Array<[QuadPoint, QuadPoint]> = [
    [lerp(corners.tl, corners.tr, 1 / 3), lerp(corners.bl, corners.br, 1 / 3)],
    [lerp(corners.tl, corners.tr, 2 / 3), lerp(corners.bl, corners.br, 2 / 3)],
    [lerp(corners.tl, corners.bl, 1 / 3), lerp(corners.tr, corners.br, 1 / 3)],
    [lerp(corners.tl, corners.bl, 2 / 3), lerp(corners.tr, corners.br, 2 / 3)],
  ];

  const activePt = draggingKey ? corners[draggingKey] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0F1115]/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[#161920] rounded-2xl border border-[#E5E7EB] dark:border-[#262B36] shadow-2xl flex flex-col overflow-hidden animate-pdfly-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#262B36] shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-semibold">Crop & Perspective Correction</h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Drag the 4 red corners to the document edges — grid lines help align text rows straight.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close cropper"
            className="p-2 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#0F1115] p-4 sm:p-6 overflow-hidden">
          <div
            ref={containerRef}
            className="relative inline-block max-w-full max-h-[62vh] select-none touch-none"
            onPointerMove={(e) => {
              if (draggingKey) updatePointFromEvent(e.clientX, e.clientY, draggingKey);
            }}
            onPointerUp={() => setDraggingKey(null)}
            onPointerCancel={() => setDraggingKey(null)}
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Adjust document corners"
              draggable={false}
              className="block max-w-full max-h-[62vh] w-auto h-auto pointer-events-none rounded"
            />

            {/* Quad Overlay + Perspective Grid */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {gridLines.map(([a, b], idx) => (
                <line
                  key={idx}
                  x1={a.x * 100}
                  y1={a.y * 100}
                  x2={b.x * 100}
                  y2={b.y * 100}
                  stroke="rgba(255, 255, 255, 0.55)"
                  strokeWidth="0.4"
                  strokeDasharray="1.5 1.5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <polygon
                points={polygonPoints}
                fill="rgba(220, 38, 38, 0.14)"
                stroke="#DC2626"
                strokeWidth="2.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Draggable Corner Handles */}
            {ordered.map(({ key, pt, label }) => (
              <button
                key={key}
                type="button"
                aria-label={label}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                  setDraggingKey(key);
                }}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 sm:w-7 sm:h-7 rounded-full border-[3px] border-white bg-[#DC2626] shadow-lg cursor-grab active:cursor-grabbing flex items-center justify-center transition-transform ${
                  draggingKey === key ? 'scale-110 ring-4 ring-red-500/30' : 'hover:scale-110'
                }`}
              />
            ))}

            {/* Precision 2.5x Magnifier Loupe when dragging */}
            {draggingKey && activePt && (
              <div
                className={`pointer-events-none absolute top-3 z-20 rounded-full overflow-hidden border-[3px] border-white shadow-2xl bg-[#0F1115] ${
                  activePt.x < 0.5 ? 'right-3' : 'left-3'
                }`}
                style={{ width: 104, height: 104 }}
              >
                <canvas ref={loupeCanvasRef} width={104} height={104} className="block w-full h-full" />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[#E5E7EB] dark:border-[#262B36] bg-white dark:bg-[#161920] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAutoDetect}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F3F4F6] dark:bg-[#232833] rounded-lg hover:bg-gray-200 dark:hover:bg-[#2C323E]"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#DC2626]" />
              Auto Detect
            </button>
            <button
              type="button"
              onClick={() => setCorners(fullFrameCorners())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F3F4F6] dark:bg-[#232833] rounded-lg hover:bg-gray-200 dark:hover:bg-[#2C323E]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Full Frame
            </button>
            <button
              type="button"
              onClick={() => setCorners(initialCorners)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs text-[#6B7280] hover:text-[#111827] dark:hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
          <button
            type="button"
            onClick={() => onApply(corners)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg"
          >
            <Check className="w-3.5 h-3.5" />
            Apply & Straighten
          </button>
        </div>
      </div>
    </div>
  );
}
