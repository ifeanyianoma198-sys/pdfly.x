import { useCallback, useEffect, useRef, useState } from 'react';
import { createWorker, type Worker } from 'tesseract.js';
import {
  Camera,
  Check,
  Crop,
  Download,
  FileSearch,
  FileText,
  Image as ImageIcon,
  Loader2,
  MoveDown,
  MoveUp,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  imageDataUrlsToSearchablePdf,
  ocrPagesToCleanTextPdf,
  type OcrLineBox,
} from '../lib/pdfTools';
import { downloadBytes } from '../lib/pdfEngine';
import type { PdfDocumentRecord } from '../types/pdf';

interface ScannedPage {
  id: string;
  originalUrl: string;
  processedUrl: string;
  imgWidth: number;
  imgHeight: number;
  filter: 'original' | 'enhance' | 'bw';
  bounds: { left: number; top: number; right: number; bottom: number }; // 0..1 normalized
  ocrText: string;
  ocrLines: OcrLineBox[];
  ocrStatus: 'idle' | 'scanning' | 'done' | 'error';
}

interface ScanOcrViewProps {
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'scanned') => Promise<PdfDocumentRecord>;
  onOpenDocumentInReader: (doc: PdfDocumentRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type OutputMode = 'text-pdf' | 'searchable-scan';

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
  if (!ctx) return { left: 0.03, top: 0.03, right: 0.97, bottom: 0.97 };
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  const lum = new Float32Array(sampleW * sampleH);
  let sum = 0;
  for (let i = 0; i < sampleW * sampleH; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    lum[i] = g;
    sum += g;
  }
  const mean = sum / lum.length;
  const threshold = Math.max(105, mean * 1.04);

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
  while (top < sampleH * 0.28 && rowBright[top] < 0.22) top++;
  let bottom = sampleH - 1;
  while (bottom > sampleH * 0.72 && rowBright[bottom] < 0.22) bottom--;
  let left = 0;
  while (left < sampleW * 0.28 && colBright[left] < 0.22) left++;
  let right = sampleW - 1;
  while (right > sampleW * 0.72 && colBright[right] < 0.22) right--;

  const pad = 0.015;
  const l = Math.max(0, left / sampleW - pad);
  const t = Math.max(0, top / sampleH - pad);
  const r = Math.min(1, right / sampleW + pad);
  const b = Math.min(1, bottom / sampleH + pad);
  if (r - l < 0.35 || b - t < 0.35) {
    return { left: 0.02, top: 0.02, right: 0.98, bottom: 0.98 };
  }
  return { left: l, top: t, right: r, bottom: b };
}

async function applyCropAndFilter(
  dataUrl: string,
  bounds: { left: number; top: number; right: number; bottom: number },
  filter: 'original' | 'enhance' | 'bw'
): Promise<{ dataUrl: string; width: number; height: number }> {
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
  if (!ctx) return { dataUrl, width: img.naturalWidth, height: img.naturalHeight };
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);

  if (filter !== 'original') {
    const imageData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (filter === 'bw') {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // Clean document scan binarization: pushes light paper to pure white
        const v = lum > 158 ? 255 : lum < 96 ? 12 : Math.round(((lum - 96) / 62) * 243 + 12);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      } else {
        // Crisp color scan boost: brightens paper background while keeping ink sharp
        d[i] = Math.min(255, Math.max(0, (d[i] - 128) * 1.24 + 146));
        d[i + 1] = Math.min(255, Math.max(0, (d[i + 1] - 128) * 1.24 + 146));
        d[i + 2] = Math.min(255, Math.max(0, (d[i + 2] - 128) * 1.24 + 146));
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  return { dataUrl: c.toDataURL('image/jpeg', 0.88), width: c.width, height: c.height };
}

function extractOcrLinesFromResult(
  data: unknown,
  imgW: number,
  imgH: number
): OcrLineBox[] {
  const result: OcrLineBox[] = [];
  if (!data || typeof data !== 'object') return result;

  const rawLines = (data as { lines?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }> }).lines;
  if (Array.isArray(rawLines) && rawLines.length > 0) {
    for (const line of rawLines) {
      if (line?.text?.trim() && line.bbox) {
        result.push({ text: line.text.trim(), bbox: line.bbox, imgW, imgH });
      }
    }
    return result;
  }

  // Fallback for Tesseract v7 nested blocks -> paragraphs -> lines
  const blocks = (data as {
    blocks?: Array<{
      paragraphs?: Array<{
        lines?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
      }>;
    }>;
  }).blocks;
  if (Array.isArray(blocks)) {
    for (const block of blocks) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          if (line?.text?.trim() && line.bbox) {
            result.push({ text: line.text.trim(), bbox: line.bbox, imgW, imgH });
          }
        }
      }
    }
  }
  return result;
}

export function ScanOcrView({ onSaveNewPdf, onOpenDocumentInReader, onNotify }: ScanOcrViewProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [docTitle, setDocTitle] = useState('Scanned Document');
  const [outputMode, setOutputMode] = useState<OutputMode>('text-pdf');
  const [autoOcr, setAutoOcr] = useState(true);
  const [ocrProgress, setOcrProgress] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const ocrQueueBusyRef = useRef(false);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (workerRef.current) {
        workerRef.current.terminate().catch(() => {});
        workerRef.current = null;
      }
    };
  }, []);

  const getWorker = useCallback(async () => {
    if (!workerRef.current) {
      setOcrProgress('Loading OCR text engine...');
      workerRef.current = await createWorker('eng');
    }
    return workerRef.current;
  }, []);

  const recognizePage = useCallback(
    async (page: ScannedPage): Promise<{ text: string; lines: OcrLineBox[] }> => {
      const worker = await getWorker();
      const res = await worker.recognize(page.processedUrl);
      const text = (res.data.text || '').trim();
      const lines = extractOcrLinesFromResult(res.data, page.imgWidth, page.imgHeight);
      return { text, lines };
    },
    [getWorker]
  );

  // Automatically extract real text for newly scanned pages when Auto-OCR is on
  useEffect(() => {
    if (!autoOcr || ocrQueueBusyRef.current) return;
    const nextPage = pages.find((p) => p.ocrStatus === 'idle');
    if (!nextPage) return;

    ocrQueueBusyRef.current = true;
    setPages((prev) =>
      prev.map((p) => (p.id === nextPage.id ? { ...p, ocrStatus: 'scanning' } : p))
    );
    setOcrProgress('Reading text from scanned page...');

    recognizePage(nextPage)
      .then(({ text, lines }) => {
        setPages((prev) =>
          prev.map((p) =>
            p.id === nextPage.id ? { ...p, ocrText: text, ocrLines: lines, ocrStatus: 'done' } : p
          )
        );
      })
      .catch(() => {
        setPages((prev) =>
          prev.map((p) => (p.id === nextPage.id ? { ...p, ocrStatus: 'error' } : p))
        );
      })
      .finally(() => {
        ocrQueueBusyRef.current = false;
        setOcrProgress('');
      });
  }, [autoOcr, pages, recognizePage]);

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
        err instanceof Error
          ? `${err.message} — use "Take Photo" or "Upload Image" below instead.`
          : 'Camera access unavailable. Use "Take Photo" or "Upload Image" below instead.'
      );
    }
  };

  const ingestImageUrl = async (originalUrl: string, defaultFilter: 'enhance' | 'bw' = 'enhance'): Promise<ScannedPage> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode captured image.'));
      el.src = originalUrl;
    });
    const bounds = detectDocumentBounds(img);
    const processed = await applyCropAndFilter(originalUrl, bounds, defaultFilter);
    const newPage: ScannedPage = {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      originalUrl,
      processedUrl: processed.dataUrl,
      imgWidth: processed.width,
      imgHeight: processed.height,
      filter: defaultFilter,
      bounds,
      ocrText: '',
      ocrLines: [],
      ocrStatus: 'idle',
    };
    setPages((prev) => [...prev, newPage]);
    return newPage;
  };

  const captureFrame = async (convertImmediately = false) => {
    const video = videoRef.current;
    if (!video) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 1280;
    c.height = video.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.92);

    if (!convertImmediately) {
      await ingestImageUrl(url);
      onNotify('info', 'Page captured — reading text automatically.');
      return;
    }

    // One-tap: Capture → Extract Real Text → Build Real PDF → Save & Open!
    setBusy(true);
    try {
      stopCamera();
      const page = await ingestImageUrl(url);
      setOcrProgress('Extracting text from scan...');
      const { text, lines } = await recognizePage(page);
      setPages((prev) =>
        prev.map((p) => (p.id === page.id ? { ...p, ocrText: text, ocrLines: lines, ocrStatus: 'done' } : p))
      );

      setOcrProgress('Creating real PDF document...');
      const title = docTitle.trim() || `Scan_${new Date().toISOString().slice(0, 10)}`;
      const pdfBytes =
        outputMode === 'text-pdf' && text.trim().length > 0
          ? await ocrPagesToCleanTextPdf(title, [text])
          : await imageDataUrlsToSearchablePdf([{ dataUrl: page.processedUrl, ocrText: text, ocrLines: lines }]);

      const saved = await onSaveNewPdf(title, pdfBytes, 'scanned');
      downloadBytes(pdfBytes, `${title.replace(/[^\w\- ]/g, '_')}.pdf`);
      onNotify(
        'success',
        outputMode === 'text-pdf' && text.trim().length > 0
          ? 'Converted scan to a clean text PDF!'
          : 'Created searchable A4 PDF from your scan!'
      );
      setOcrProgress('');
      onOpenDocumentInReader(saved);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Scan conversion failed.');
      setOcrProgress('');
    } finally {
      setBusy(false);
    }
  };

  const ingestFiles = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|heic)$/i.test(f.name));
    if (!images.length) {
      onNotify('info', 'Drop or choose image files (JPG, PNG, WebP) to scan into a PDF.');
      return;
    }
    if (pages.length === 0 && images.length === 1) {
      const stem = images[0].name.replace(/\.[^.]+$/, '').trim();
      if (stem) setDocTitle(stem);
    }
    for (const file of images) {
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      if (url) await ingestImageUrl(url);
    }
    onNotify('info', `Added ${images.length} page${images.length === 1 ? '' : 's'} for scanning.`);
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) await ingestFiles(files);
  };

  const updatePageFilter = async (id: string, filter: ScannedPage['filter']) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const processed = await applyCropAndFilter(page.originalUrl, page.bounds, filter);
    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              filter,
              processedUrl: processed.dataUrl,
              imgWidth: processed.width,
              imgHeight: processed.height,
            }
          : p
      )
    );
  };

  const resetBounds = async (id: string) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const full = { left: 0, top: 0, right: 1, bottom: 1 };
    const processed = await applyCropAndFilter(page.originalUrl, full, page.filter);
    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              bounds: full,
              processedUrl: processed.dataUrl,
              imgWidth: processed.width,
              imgHeight: processed.height,
            }
          : p
      )
    );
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

  const exportAsRealPdf = async (mode: OutputMode) => {
    if (!pages.length) return;
    setBusy(true);
    try {
      const workingPages: ScannedPage[] = [];
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        if (p.ocrStatus !== 'done' || (!p.ocrText && mode === 'text-pdf')) {
          setOcrProgress(`Extracting text from page ${i + 1} of ${pages.length}...`);
          const { text, lines } = await recognizePage(p);
          const updated: ScannedPage = { ...p, ocrText: text, ocrLines: lines, ocrStatus: 'done' };
          workingPages.push(updated);
          setPages((prev) => prev.map((it) => (it.id === p.id ? updated : it)));
        } else {
          workingPages.push(p);
        }
      }

      const title = docTitle.trim() || 'Scanned Document';
      const hasAnyText = workingPages.some((p) => p.ocrText.trim().length > 0);

      setOcrProgress(
        mode === 'text-pdf' ? 'Building clean text PDF...' : 'Building searchable A4 PDF...'
      );

      let pdfBytes: Uint8Array;
      let usedMode = mode;

      if (mode === 'text-pdf') {
        if (!hasAnyText) {
          usedMode = 'searchable-scan';
          onNotify(
            'info',
            'No readable text detected (it may be a drawing or photo), so it was saved as a clean A4 PDF.'
          );
          pdfBytes = await imageDataUrlsToSearchablePdf(
            workingPages.map((p) => ({
              dataUrl: p.processedUrl,
              ocrText: p.ocrText,
              ocrLines: p.ocrLines,
            }))
          );
        } else {
          pdfBytes = await ocrPagesToCleanTextPdf(
            title,
            workingPages.map((p) => p.ocrText)
          );
        }
      } else {
        pdfBytes = await imageDataUrlsToSearchablePdf(
          workingPages.map((p) => ({
            dataUrl: p.processedUrl,
            ocrText: p.ocrText,
            ocrLines: p.ocrLines,
          }))
        );
      }

      const saved = await onSaveNewPdf(title, pdfBytes, 'scanned');
      downloadBytes(pdfBytes, `${title.replace(/[^\w\- ]/g, '_')}.pdf`);
      onNotify(
        'success',
        usedMode === 'text-pdf'
          ? 'Clean text PDF created with real selectable text!'
          : 'Searchable A4 PDF saved to your library and downloaded!'
      );
      setOcrProgress('');
      onOpenDocumentInReader(saved);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PDF conversion failed.');
      setOcrProgress('');
    } finally {
      setBusy(false);
    }
  };

  const downloadExtractedText = () => {
    const combined = pages
      .map((p, idx) => (pages.length > 1 ? `--- Page ${idx + 1} ---\n${p.ocrText}` : p.ocrText))
      .join('\n\n')
      .trim();
    if (!combined) {
      onNotify('info', 'No extracted text yet to download.');
      return;
    }
    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle.trim() || 'Scanned_Text').replace(/[^\w\- ]/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalExtractedChars = pages.reduce((acc, p) => acc + p.ocrText.trim().length, 0);

  return (
    <div
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-pdfly-in"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        setDragging(false);
      }}
      onDrop={async (e) => {
        const files = Array.from(e.dataTransfer.files || []);
        if (files.some((f) => f.type.startsWith('image/'))) {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
          await ingestFiles(files);
        }
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Scan to PDF</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            Scan anything and turn it into a real PDF — either clean selectable text or a searchable A4 scan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cameraActive ? (
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-xl whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Open Camera
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#111827] text-white rounded-xl whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              Stop Camera
            </button>
          )}
          <label className="sm:hidden inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl cursor-pointer whitespace-nowrap">
            <Camera className="w-4 h-4 text-[#DC2626]" />
            Take Photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleUploadPhotos}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 rounded-xl cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4 text-[#DC2626]" />
            Upload Images
            <input type="file" accept="image/*" multiple onChange={handleUploadPhotos} className="hidden" />
          </label>
        </div>
      </div>

      {/* Output Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={() => setOutputMode('text-pdf')}
          className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
            outputMode === 'text-pdf'
              ? 'bg-red-50/70 dark:bg-red-950/30 border-[#DC2626] ring-1 ring-[#DC2626]/20'
              : 'bg-white dark:bg-[#121620] border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/40'
          }`}
        >
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${outputMode === 'text-pdf' ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] dark:bg-[#1E2433] text-[#DC2626]'}`}>
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              Clean Text PDF
              {outputMode === 'text-pdf' && <Check className="w-3.5 h-3.5 text-[#DC2626]" />}
            </div>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-0.5 leading-snug">
              Extracts the words and rebuilds a crisp white PDF with real selectable text — not just a photo.
            </p>
          </div>
        </button>

        <button
          onClick={() => setOutputMode('searchable-scan')}
          className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
            outputMode === 'searchable-scan'
              ? 'bg-red-50/70 dark:bg-red-950/30 border-[#DC2626] ring-1 ring-[#DC2626]/20'
              : 'bg-white dark:bg-[#121620] border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/40'
          }`}
        >
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${outputMode === 'searchable-scan' ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] dark:bg-[#1E2433] text-[#DC2626]'}`}>
            <ImageIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              Searchable Scan PDF
              {outputMode === 'searchable-scan' && <Check className="w-3.5 h-3.5 text-[#DC2626]" />}
            </div>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-0.5 leading-snug">
              Keeps the cropped, enhanced scan on an A4 page with an aligned searchable text layer (best for receipts & signatures).
            </p>
          </div>
        </button>
      </div>

      {cameraError && (
        <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-4 py-3">
          {cameraError}
        </div>
      )}

      {/* Live Camera Viewfinder */}
      {cameraActive && (
        <div className="relative bg-black rounded-2xl overflow-hidden border border-[#252C3B]">
          <video ref={videoRef} playsInline muted className="w-full max-h-[60vh] object-cover block" />
          <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-white/70 rounded-xl" />
          <div className="absolute bottom-4 inset-x-0 flex flex-wrap items-center justify-center gap-2.5 px-4">
            <button
              disabled={busy}
              onClick={() => captureFrame(false)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-white text-[#111827] rounded-full shadow-lg active:scale-95 transition-transform disabled:opacity-50"
            >
              <Camera className="w-4 h-4" />
              Add Page
            </button>
            <button
              disabled={busy}
              onClick={() => captureFrame(true)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-full shadow-lg active:scale-95 transition-transform disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              Instant Scan to PDF
            </button>
          </div>
        </div>
      )}

      {/* Empty State / Dropzone */}
      {pages.length === 0 && !cameraActive ? (
        <div
          className={`bg-white dark:bg-[#121620] border-2 border-dashed rounded-2xl p-12 text-center space-y-3 transition-colors ${
            dragging ? 'border-[#DC2626] bg-red-50/40 dark:bg-red-950/20' : 'border-[#D1D5DB] dark:border-[#334155]'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 text-[#DC2626] flex items-center justify-center mx-auto">
            <FileSearch className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Point your camera or drop any photo</h2>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1 max-w-md mx-auto leading-relaxed">
              Receipts, textbook pages, notes, contracts, or whiteboards — PDFLY reads the text automatically and turns your scan into a real PDF document you can edit, search, copy, and share.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer mt-1">
            <Upload className="w-3.5 h-3.5" />
            Choose Photos to Convert
            <input type="file" accept="image/*" multiple onChange={handleUploadPhotos} className="hidden" />
          </label>
        </div>
      ) : (
        pages.length > 0 && (
          <div className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-4">
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8] mb-1">
                    Output PDF name
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full sm:max-w-xs px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#5B6472] dark:text-[#94A3B8] cursor-pointer pb-2 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoOcr}
                    onChange={(e) => setAutoOcr(e.target.checked)}
                    className="accent-[#DC2626]"
                  />
                  Auto-read text (OCR)
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {totalExtractedChars > 0 && (
                  <button
                    disabled={busy}
                    onClick={downloadExtractedText}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F1F3F6] dark:bg-[#191F2C] rounded-lg disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .TXT
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => exportAsRealPdf(outputMode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {outputMode === 'text-pdf' ? 'Convert to Clean Text PDF' : 'Save Searchable A4 PDF'}
                </button>
              </div>
            </div>

            {ocrProgress && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626] dark:text-[#F87171] px-1">
                <Loader2 className="w-4 h-4 animate-spin" />
                {ocrProgress}
              </div>
            )}

            <div className="space-y-4">
              {pages.map((p, idx) => (
                <div
                  key={p.id}
                  className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
                >
                  {/* Scanned preview */}
                  <div className="lg:col-span-5 bg-[#F1F3F6] dark:bg-[#191F2C] p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-center h-60">
                      <img
                        src={p.processedUrl}
                        alt={`Scanned page ${idx + 1}`}
                        className="max-h-full max-w-full object-contain shadow-xs bg-white rounded"
                      />
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-white/80 dark:bg-[#121620] rounded-lg">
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
                              ? 'bg-[#DC2626] text-white'
                              : 'text-[#5B6472] dark:text-[#94A3B8]'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Extracted real text editor */}
                  <div className="lg:col-span-7 p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums">Page {idx + 1}</span>
                        {p.ocrStatus === 'scanning' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#DC2626]">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Reading text...
                          </span>
                        )}
                        {p.ocrStatus === 'done' && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            {p.ocrText.trim() ? `${p.ocrText.trim().split(/\s+/).length} words extracted` : 'No text found'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setPages((prev) =>
                              prev.map((it) => (it.id === p.id ? { ...it, ocrStatus: 'idle' } : it))
                            );
                          }}
                          title="Re-read text (OCR)"
                          className="px-2 py-1 text-[11px] font-medium rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-[#DC2626]"
                        >
                          Re-scan
                        </button>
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

                    <div className="flex-1 flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8]">
                        Extracted PDF text (you can edit before converting)
                      </label>
                      <textarea
                        value={p.ocrText}
                        onChange={(e) =>
                          setPages((prev) =>
                            prev.map((it) => (it.id === p.id ? { ...it, ocrText: e.target.value, ocrStatus: 'done' } : it))
                          )
                        }
                        placeholder={
                          p.ocrStatus === 'scanning'
                            ? 'Reading text from your scan...'
                            : 'Extracted text will appear here. You can edit or type anything before building your PDF.'
                        }
                        className="flex-1 min-h-[168px] w-full p-3 text-xs leading-relaxed bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626] resize-y"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#5B6472] dark:text-[#94A3B8]">
                {pages.length} {pages.length === 1 ? 'page' : 'pages'} ready · Outputs standard A4 PDF
              </span>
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
