import { useEffect, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import {
  Camera,
  Check,
  Crop,
  Download,
  FileSearch,
  Loader2,
  MoveDown,
  MoveUp,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { imageDataUrlsToSearchablePdf } from '../lib/pdfTools';
import { downloadBytes } from '../lib/pdfEngine';
import type { PdfDocumentRecord } from '../types/pdf';

interface ScannedPage {
  id: string;
  originalUrl: string;
  processedUrl: string;
  filter: 'original' | 'enhance' | 'bw';
  bounds: { left: number; top: number; right: number; bottom: number }; // 0..1 normalized
  ocrText: string;
}

interface ScanOcrViewProps {
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'scanned') => Promise<PdfDocumentRecord>;
  onOpenDocumentInReader: (doc: PdfDocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

/**
 * Lightweight luminance-gradient bounding box detector that locates the
 * primary paper/document rectangle against a darker background.
 */
function detectDocumentBounds(img: HTMLImageElement): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const sampleW = 160;
  const scale = sampleW / Math.max(img.naturalWidth, 1);
  const sampleH = Math.max(40, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = sampleW;
  c.height = sampleH;
  const ctx = c.getContext('2d');
  if (!ctx) return { left: 0.05, top: 0.05, right: 0.95, bottom: 0.95 };
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  // Compute grayscale & simple edge density per row/col
  const lum = new Float32Array(sampleW * sampleH);
  let sum = 0;
  for (let i = 0; i < sampleW * sampleH; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    lum[i] = g;
    sum += g;
  }
  const mean = sum / lum.length;
  const threshold = Math.max(105, mean * 1.05);

  const rowBright = new Float32Array(sampleH);
  const colBright = new Float32Array(sampleW);
  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      if (lum[y * sampleW + x] > threshold) {
        rowBright[y] += 1 / sampleW;
        colBright[x] += 1 / sampleH;
      }
    }
  }

  let top = 0;
  while (top < sampleH * 0.3 && rowBright[top] < 0.22) top++;
  let bottom = sampleH - 1;
  while (bottom > sampleH * 0.7 && rowBright[bottom] < 0.22) bottom--;
  let left = 0;
  while (left < sampleW * 0.3 && colBright[left] < 0.22) left++;
  let right = sampleW - 1;
  while (right > sampleW * 0.7 && colBright[right] < 0.22) right--;

  // Clamp gently if the frame is already tightly cropped
  const pad = 0.015;
  const l = Math.max(0, left / sampleW - pad);
  const t = Math.max(0, top / sampleH - pad);
  const r = Math.min(1, right / sampleW + pad);
  const b = Math.min(1, bottom / sampleH + pad);
  if (r - l < 0.35 || b - t < 0.35) {
    return { left: 0.04, top: 0.04, right: 0.96, bottom: 0.96 };
  }
  return { left: l, top: t, right: r, bottom: b };
}

async function applyCropAndFilter(
  dataUrl: string,
  bounds: { left: number; top: number; right: number; bottom: number },
  filter: 'original' | 'enhance' | 'bw'
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load scan image.'));
    el.src = dataUrl;
  });

  const sx = Math.floor(bounds.left * img.naturalWidth);
  const sy = Math.floor(bounds.top * img.naturalHeight);
  const sw = Math.max(20, Math.floor((bounds.right - bounds.left) * img.naturalWidth));
  const sh = Math.max(20, Math.floor((bounds.bottom - bounds.top) * img.naturalHeight));

  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(sw * scale));
  c.height = Math.max(1, Math.floor(sh * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);

  if (filter !== 'original') {
    const imageData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (filter === 'bw') {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = lum > 152 ? 255 : lum < 92 ? 16 : Math.round((lum - 92) * 3.9);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      } else {
        // Crisp color scan boost (gentle contrast + brightness)
        d[i] = Math.min(255, Math.max(0, (d[i] - 128) * 1.18 + 140));
        d[i + 1] = Math.min(255, Math.max(0, (d[i + 1] - 128) * 1.18 + 140));
        d[i + 2] = Math.min(255, Math.max(0, (d[i + 2] - 128) * 1.18 + 140));
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  return c.toDataURL('image/jpeg', 0.88);
}

export function ScanOcrView({ onSaveNewPdf, onOpenDocumentInReader, onNotify }: ScanOcrViewProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [docTitle, setDocTitle] = useState('Scanned Document');
  const [ocrProgress, setOcrProgress] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Camera access denied. You can still upload photos below.'
      );
    }
  };

  const ingestImageUrl = async (originalUrl: string) => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode captured photo.'));
      el.src = originalUrl;
    });
    const bounds = detectDocumentBounds(img);
    const processedUrl = await applyCropAndFilter(originalUrl, bounds, 'enhance');
    setPages((prev) => [
      ...prev,
      {
        id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        originalUrl,
        processedUrl,
        filter: 'enhance',
        bounds,
        ocrText: '',
      },
    ]);
    onNotify('info', 'Page captured with automatic document edge detection.');
  };

  const captureFrame = async () => {
    const video = videoRef.current;
    if (!video) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 1280;
    c.height = video.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.92);
    await ingestImageUrl(url);
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      if (url) await ingestImageUrl(url);
    }
    e.target.value = '';
  };

  const updatePageFilter = async (id: string, filter: ScannedPage['filter']) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const processedUrl = await applyCropAndFilter(page.originalUrl, page.bounds, filter);
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, filter, processedUrl } : p)));
  };

  const resetBounds = async (id: string) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const full = { left: 0, top: 0, right: 1, bottom: 1 };
    const processedUrl = await applyCropAndFilter(page.originalUrl, full, page.filter);
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, bounds: full, processedUrl } : p)));
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    setPages((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const runOcrAndExport = async (withOcr: boolean) => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const processedPages: Array<{ dataUrl: string; ocrText: string }> = [];
      if (withOcr) {
        setOcrProgress('Loading OCR language model...');
        const worker = await createWorker('eng');
        try {
          for (let i = 0; i < pages.length; i++) {
            setOcrProgress(`Running OCR on page ${i + 1} of ${pages.length}...`);
            const res = await worker.recognize(pages[i].processedUrl);
            const txt = res.data.text || '';
            processedPages.push({ dataUrl: pages[i].processedUrl, ocrText: txt });
            setPages((prev) =>
              prev.map((p, idx) => (idx === i ? { ...p, ocrText: txt } : p))
            );
          }
        } finally {
          await worker.terminate();
        }
      } else {
        for (const p of pages) {
          processedPages.push({ dataUrl: p.processedUrl, ocrText: p.ocrText });
        }
      }

      setOcrProgress('Building searchable PDF...');
      const pdfBytes = await imageDataUrlsToSearchablePdf(processedPages);
      const title = docTitle.trim() || 'Scanned Document';
      const saved = await onSaveNewPdf(title, pdfBytes, 'scanned');
      downloadBytes(pdfBytes, `${title.replace(/[^\w\- ]/g, '_')}.pdf`);
      onNotify(
        'success',
        withOcr
          ? 'Searchable OCR PDF saved to your library and downloaded.'
          : 'Scanned PDF saved and downloaded.'
      );
      setOcrProgress('');
      onOpenDocumentInReader(saved);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'OCR processing failed.');
      setOcrProgress('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-pdfly-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Scan & OCR</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            Capture paper documents with automatic edge detection and convert scans into searchable PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!cameraActive ? (
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Open Camera
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-red-600 text-white rounded-lg whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              Stop Camera
            </button>
          )}
          <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4" />
            Upload Photo
            <input type="file" accept="image/*" multiple onChange={handleUploadPhotos} className="hidden" />
          </label>
        </div>
      </div>

      {cameraError && (
        <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-4 py-3">
          {cameraError}
        </div>
      )}

      {/* Live Camera Viewfinder */}
      {cameraActive && (
        <div className="relative bg-black rounded-xl overflow-hidden border border-[#252C3B]">
          <video ref={videoRef} playsInline muted className="w-full max-h-[60vh] object-cover block" />
          {/* Subtle document alignment guide */}
          <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-white/60 rounded-lg" />
          <div className="absolute bottom-4 inset-x-0 flex justify-center">
            <button
              onClick={captureFrame}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-white text-[#111827] rounded-full shadow-lg active:scale-95 transition-transform"
            >
              <Camera className="w-4 h-4" />
              Capture Page
            </button>
          </div>
        </div>
      )}

      {/* Scan Queue & Export Controls */}
      {pages.length === 0 && !cameraActive ? (
        <div className="bg-white dark:bg-[#121620] border border-dashed border-[#CBD5E1] dark:border-[#334155] rounded-xl p-12 text-center space-y-3">
          <FileSearch className="w-9 h-9 text-[#DC2626] dark:text-[#EF4444] mx-auto" />
          <div>
            <h2 className="text-base font-semibold">No scanned pages yet</h2>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1 max-w-md mx-auto">
              Use your device camera or upload photos of receipts, textbooks, or contracts. PDFLY automatically detects edges, enhances legibility, and embeds searchable OCR text.
            </p>
          </div>
        </div>
      ) : (
        pages.length > 0 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-4">
              <div className="flex-1">
                <label className="block text-[11px] text-[#5B6472] dark:text-[#94A3B8] mb-1">Output PDF name</label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full sm:max-w-xs px-3 py-1.5 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => runOcrAndExport(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#F1F3F6] dark:bg-[#191F2C] rounded-lg disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save PDF
                </button>
                <button
                  disabled={busy}
                  onClick={() => runOcrAndExport(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Run OCR & Create Searchable PDF
                </button>
              </div>
            </div>

            {ocrProgress && (
              <div className="flex items-center gap-2 text-xs text-[#DC2626] dark:text-[#F87171] px-1">
                <Loader2 className="w-4 h-4 animate-spin" />
                {ocrProgress}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pages.map((p, idx) => (
                <div
                  key={p.id}
                  className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="bg-[#F1F3F6] dark:bg-[#191F2C] p-3 flex items-center justify-center h-64">
                    <img
                      src={p.processedUrl}
                      alt={`Scanned page ${idx + 1}`}
                      className="max-h-full max-w-full object-contain shadow-xs bg-white rounded"
                    />
                  </div>
                  <div className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tabular-nums">Page {idx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => resetBounds(p.id)}
                          title="Reset crop to full frame"
                          className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] text-[#5B6472]"
                        >
                          <Crop className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => movePage(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] disabled:opacity-30"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => movePage(idx, 1)}
                          disabled={idx === pages.length - 1}
                          className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] disabled:opacity-30"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setPages((prev) => prev.filter((it) => it.id !== p.id))}
                          className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] dark:bg-[#191F2C] rounded-lg">
                      {(
                        [
                          { id: 'original', label: 'Original' },
                          { id: 'enhance', label: 'Color Enhance' },
                          { id: 'bw', label: 'B&W Crisp' },
                        ] as const
                      ).map((flt) => (
                        <button
                          key={flt.id}
                          onClick={() => updatePageFilter(p.id, flt.id)}
                          className={`flex-1 py-1 text-[11px] font-medium rounded-md transition-colors ${
                            p.filter === flt.id
                              ? 'bg-white dark:bg-[#121620] text-[#111827] dark:text-[#F1F5F9] shadow-xs'
                              : 'text-[#5B6472] dark:text-[#94A3B8]'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>

                    {p.ocrText && (
                      <div className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] bg-[#F8F9FB] dark:bg-[#0F1115] rounded-lg p-2.5 max-h-24 overflow-y-auto whitespace-pre-wrap">
                        {p.ocrText}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setPages([])}
                className="inline-flex items-center gap-1.5 text-xs text-[#5B6472] hover:text-red-600"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear all scanned pages
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
