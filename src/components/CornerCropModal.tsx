import { useRef, useState } from 'react';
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

  const ordered: Array<{ key: CornerKey; pt: QuadPoint; label: string }> = [
    { key: 'tl', pt: corners.tl, label: 'Top-left corner' },
    { key: 'tr', pt: corners.tr, label: 'Top-right corner' },
    { key: 'br', pt: corners.br, label: 'Bottom-right corner' },
    { key: 'bl', pt: corners.bl, label: 'Bottom-left corner' },
  ];

  const polygonPoints = `${corners.tl.x * 100},${corners.tl.y * 100} ${corners.tr.x * 100},${corners.tr.y * 100} ${corners.br.x * 100},${corners.br.y * 100} ${corners.bl.x * 100},${corners.bl.y * 100}`;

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
              Drag the 4 red corners to the document edges to straighten automatically.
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

        <div className="flex-1 min-h-0 flex items-center justify-center bg-[#0F1115] p-4 sm:p-6 overflow-hidden">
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
              src={imageUrl}
              alt="Adjust document corners"
              draggable={false}
              className="block max-w-full max-h-[62vh] w-auto h-auto pointer-events-none rounded"
            />

            {/* Quad Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <polygon
                points={polygonPoints}
                fill="rgba(220, 38, 38, 0.14)"
                stroke="#DC2626"
                strokeWidth="0.6"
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
                  draggingKey === key ? 'scale-125' : 'hover:scale-110'
                }`}
              />
            ))}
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
