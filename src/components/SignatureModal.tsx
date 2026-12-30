import { useEffect, useRef, useState } from 'react';
import { X, Eraser, Check, Upload } from 'lucide-react';
import { normalizeImageFileToDataUrl } from '../lib/pdfTools';

interface SignatureModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (dataUrl: string) => void;
}

export function SignatureModal({ open, onClose, onConfirm }: SignatureModalProps) {
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedName, setTypedName] = useState('');
  const [inkColor, setInkColor] = useState('#0F172A');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    if (!open || tab !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }, [open, tab]);

  if (!open) return null;

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleApplyDraw = () => {
    if (!canvasRef.current || !hasStroke) return;
    onConfirm(canvasRef.current.toDataURL('image/png'));
    onClose();
  };

  const handleApplyType = () => {
    if (!typedName.trim()) return;
    const c = document.createElement('canvas');
    c.width = 520;
    c.height = 160;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 58px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), 24, 84);
    onConfirm(c.toDataURL('image/png'));
    onClose();
  };

  const uploadRef = useRef<HTMLInputElement | null>(null);

  const loadSignatureFile = async (file: File) => {
    if (!file.type.startsWith('image/') && !/\.(png|jpg|jpeg|webp|gif)$/i.test(file.name)) return;
    try {
      const normalized = await normalizeImageFileToDataUrl(file, 1600, 'png');
      onConfirm(normalized.dataUrl);
      onClose();
    } catch (error) {
      console.error('Could not load signature image:', error);
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    loadSignatureFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-t-2xl sm:rounded-xl p-5 space-y-4 animate-pdfly-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">Add Signature</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] dark:bg-[#191F2C] rounded-lg">
          {(['draw', 'type', 'upload'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                tab === t
                  ? 'bg-white dark:bg-[#121620] text-[#111827] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#5B6472] dark:text-[#94A3B8]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab !== 'upload' && (
          <div className="flex items-center gap-3 text-xs text-[#5B6472] dark:text-[#94A3B8]">
            <span>Ink color</span>
            {['#0F172A', '#DC2626', '#065F46', '#991B1B'].map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setInkColor(col)}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  inkColor === col ? 'border-[#DC2626] scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: col }}
                aria-label={`Ink color ${col}`}
              />
            ))}
          </div>
        )}

        {tab === 'draw' && (
          <div className="space-y-3">
            <div className="relative bg-white border border-dashed border-[#CBD5E1] rounded-lg overflow-hidden touch-none">
              <canvas
                ref={canvasRef}
                width={520}
                height={180}
                className="w-full h-44 cursor-crosshair block"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
              />
              {!hasStroke && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                  Draw your signature here
                </div>
              )}
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                disabled={!hasStroke}
                onClick={handleApplyDraw}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                Place Signature
              </button>
            </div>
          </div>
        )}

        {tab === 'type' && (
          <div className="space-y-3">
            <input
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Type your full name"
              className="w-full px-3 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
            />
            <div className="h-28 bg-white border border-dashed border-[#CBD5E1] rounded-lg flex items-center justify-center px-4 overflow-hidden">
              <span
                className="text-4xl italic truncate"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: inkColor }}
              >
                {typedName || 'Your Signature'}
              </span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!typedName.trim()}
                onClick={handleApplyType}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                Place Signature
              </button>
            </div>
          </div>
        )}

        {tab === 'upload' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files?.[0];
              if (file) loadSignatureFile(file);
            }}
            className="flex flex-col items-center justify-center h-40 border border-dashed border-[#CBD5E1] dark:border-[#334155] rounded-lg hover:bg-[#F8F9FB] dark:hover:bg-[#191F2C] transition-colors"
          >
            <label className="relative w-full h-full flex flex-col items-center justify-center cursor-pointer overflow-hidden">
              <Upload className="w-6 h-6 text-[#DC2626] mb-2" />
              <span className="text-sm font-medium">Upload signature image</span>
              <span className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1">PNG or JPG recommended</span>
              <input
                ref={uploadRef}
                type="file"
                accept="image/*"
                onChange={handleUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
