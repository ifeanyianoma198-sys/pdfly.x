import { useCallback, useEffect, useRef, useState } from 'react';
import { createWorker, type Worker } from 'tesseract.js';
import {
  Camera,
  Check,
  Crop,
  Download,
  FileCheck2,
  FileSearch,
  FileText,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  MoveDown,
  MoveUp,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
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
import { createZipBlob } from '../lib/pdfConverters';
import { downloadBytes } from '../lib/pdfEngine';
import { useLanguage } from '../lib/LanguageContext';
import {
  detectQuadCorners,
  detectQuadCornersFromCanvas,
  loadHtmlImage,
  processScanPage,
  type QuadCorners,
  type ScanFilterMode,
} from '../lib/scanProcessor';
import { CornerCropModal } from './CornerCropModal';
import { ReconstructEditorModal } from './ReconstructEditorModal';
import { buildReconstructedDocumentFromAi } from '../lib/documentReconstructor';
import type { ReconstructColorMode, ReconstructedDocument } from '../types/reconstruct';
import type { PdfDocumentRecord } from '../types/pdf';

interface ScannedPage {
  id: string;
  originalUrl: string;
  processedUrl: string;
  imgWidth: number;
  imgHeight: number;
  filter: ScanFilterMode;
  corners: QuadCorners;
  rotation: number; // 0 | 90 | 180 | 270
  brightness: number; // -50..50
  contrast: number; // -50..50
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

const FILTER_OPTIONS: Array<{ id: ScanFilterMode; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'enhance', label: 'Enhanced' },
  { id: 'magic', label: 'Magic Color' },
  { id: 'bw', label: 'B&W Scan' },
  { id: 'grayscale', label: 'Grayscale' },
];

function extractOcrLinesFromResult(data: unknown, imgW: number, imgH: number): OcrLineBox[] {
  const result: OcrLineBox[] = [];
  if (!data || typeof data !== 'object') return result;

  const rawLines = (
    data as { lines?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }> }
  ).lines;
  if (Array.isArray(rawLines) && rawLines.length > 0) {
    for (const line of rawLines) {
      if (line?.text?.trim() && line.bbox) {
        result.push({ text: line.text.trim(), bbox: line.bbox, imgW, imgH });
      }
    }
    return result;
  }

  const blocks = (
    data as {
      blocks?: Array<{
        paragraphs?: Array<{
          lines?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
        }>;
      }>;
    }
  ).blocks;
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

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function ensureJpegBytes(dataUrl: string): Promise<Uint8Array> {
  if (dataUrl.startsWith('data:image/jpeg')) {
    return dataUrlToBytes(dataUrl);
  }
  const img = await loadHtmlImage(dataUrl);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return dataUrlToBytes(dataUrl);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return dataUrlToBytes(c.toDataURL('image/jpeg', 0.94));
}

export function ScanOcrView({ onSaveNewPdf, onOpenDocumentInReader, onNotify }: ScanOcrViewProps) {
  const { t } = useLanguage();
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [outputMode, setOutputMode] = useState<OutputMode>('searchable-scan');
  const [autoOcr, setAutoOcr] = useState(true);
  const [useAiHandwriting, setUseAiHandwriting] = useState(true);
  const [ocrProgress, setOcrProgress] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [adjustOpenId, setAdjustOpenId] = useState<string | null>(null);
  const [croppingPageId, setCroppingPageId] = useState<string | null>(null);
  const [reconstructingId, setReconstructingId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<{
    originalUrl: string;
    doc: ReconstructedDocument;
  } | null>(null);

  const [liveQuad, setLiveQuad] = useState<QuadCorners | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const ocrQueueBusyRef = useRef(false);
  const takePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLiveQuad(null);
    setCameraActive(false);
  };

  // Real-time document edge detection overlay while live camera viewfinder is open
  useEffect(() => {
    if (!cameraActive) {
      setLiveQuad(null);
      return;
    }
    const probe = document.createElement('canvas');
    const pctx = probe.getContext('2d');
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !pctx || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      const pw = 240;
      const ph = Math.max(90, Math.round((video.videoHeight / video.videoWidth) * pw));
      if (probe.width !== pw || probe.height !== ph) {
        probe.width = pw;
        probe.height = ph;
      }
      pctx.drawImage(video, 0, 0, pw, ph);
      const { corners, confident } = detectQuadCornersFromCanvas(probe);
      setLiveQuad(confident ? corners : null);
    }, 320);
    return () => window.clearInterval(timer);
  }, [cameraActive]);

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
      if (useAiHandwriting) {
        try {
          setOcrProgress('AI carefully reading handwriting & exact text...');
          // Use straightened, shadow-removed enhanced image so faint pencil/pen strokes in shadows read sharply
          const aiCrop = await processScanPage(
            page.originalUrl,
            page.corners,
            page.rotation,
            'enhance',
            0,
            0,
            0.9,
            { maxOut: 1900, outputFormat: 'jpeg' }
          );
          const res = await fetch('/api/ai/assist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'transcribe',
              prompt:
                'Return ONLY the exact text visible in this image. Do NOT add titles like "Scanned Document", do NOT start with "Here is" or "This is the", and do NOT add any extra words or explanations.',
              images: [{ dataUrl: aiCrop.dataUrl, mimeType: 'image/jpeg' }],
            }),
          });
          if (res.ok) {
            const payload = (await res.json()) as { text?: string };
            const aiText = (payload.text || '').trim();
            if (aiText) {
              return { text: aiText, lines: [] };
            }
          }
        } catch {
          // Gracefully fall back to offline Tesseract OCR below
        }
      }

      setOcrProgress('Reading text with offline OCR...');
      const worker = await getWorker();
      const res = await worker.recognize(page.processedUrl);
      const text = (res.data.text || '').trim();
      const lines = extractOcrLinesFromResult(res.data, page.imgWidth, page.imgHeight);
      return { text, lines };
    },
    [getWorker, useAiHandwriting]
  );

  // Auto-OCR newly captured pages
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
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1920 },
        },
        audio: false,
      });
      // Request continuous autofocus/exposure when supported on Android/iOS cameras
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === 'function') {
        track
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          })
          .catch(() => {});
      }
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
          ? `${err.message} — use "Take Photo" or "Import Gallery" below instead.`
          : 'Camera access unavailable. Use "Take Photo" or "Import Gallery" below instead.'
      );
    }
  };

  const ingestImageUrl = async (
    originalUrl: string,
    defaultFilter: ScanFilterMode = 'bw'
  ): Promise<ScannedPage> => {
    const img = await loadHtmlImage(originalUrl);
    const corners = detectQuadCorners(img);
    const processed = await processScanPage(
      originalUrl,
      corners,
      0,
      defaultFilter,
      0,
      0,
      0.94,
      { maxOut: 2200, outputFormat: defaultFilter === 'bw' ? 'png' : 'jpeg' }
    );
    const newPage: ScannedPage = {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      originalUrl,
      processedUrl: processed.dataUrl,
      imgWidth: processed.width,
      imgHeight: processed.height,
      filter: defaultFilter,
      corners,
      rotation: 0,
      brightness: 0,
      contrast: 0,
      ocrText: '',
      ocrLines: [],
      ocrStatus: 'idle',
    };
    setPages((prev) => [...prev, newPage]);
    return newPage;
  };

  const reconstructPageLayout = async (page: ScannedPage) => {
    setReconstructingId(page.id);
    setOcrProgress('AI analyzing layout, tables, images & handwriting...');
    try {
      // Send clean straightened original image so logos, photos, diagrams, and faint ink are preserved accurately
      const cleanOriginal = await processScanPage(
        page.originalUrl,
        page.corners,
        page.rotation,
        'original',
        0,
        0,
        0.9,
        { maxOut: 1900, outputFormat: 'jpeg' }
      );
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'reconstruct',
          prompt:
            'Reconstruct this document preserving its exact layout, columns, tables, headings, and EVERY image/logo/diagram/chart/illustration/signature region with accurate bounding boxes (0..1000). Fix obvious spelling/grammar gently without inventing info or changing names/numbers/dates/prices.',
          images: [{ dataUrl: cleanOriginal.dataUrl, mimeType: 'image/jpeg' }],
        }),
      });
      const rawText = await res.text();
      let payload: { error?: string; type?: string; document?: Record<string, unknown> } = {};
      try {
        payload = rawText ? (JSON.parse(rawText) as typeof payload) : {};
      } catch {
        throw new Error(`AI reconstruction returned an invalid response (HTTP ${res.status}).`);
      }
      if (!res.ok || !payload.document) {
        throw new Error(payload.error || 'Could not reconstruct document layout.');
      }

      const targetMode: ReconstructColorMode =
        page.filter === 'original'
          ? 'color'
          : page.filter === 'grayscale'
            ? 'grayscale'
            : page.filter === 'enhance' || page.filter === 'magic'
              ? 'enhanced'
              : 'bw';

      const doc = await buildReconstructedDocumentFromAi(
        payload.document as Parameters<typeof buildReconstructedDocumentFromAi>[0],
        cleanOriginal.dataUrl,
        targetMode,
        'A4'
      );

      setEditorState({ originalUrl: cleanOriginal.dataUrl, doc });
      onNotify(
        'success',
        `Reconstructed ${doc.blocks.length} sections (${doc.blocks.filter((b) => b.type === 'image').length} image/logo/diagram regions preserved).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'AI reconstruction failed.');
    } finally {
      setReconstructingId(null);
      setOcrProgress('');
    }
  };

  const reprocessPage = async (id: string, patch: Partial<Pick<ScannedPage, 'filter' | 'corners' | 'rotation' | 'brightness' | 'contrast'>>) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const nextFilter = patch.filter ?? page.filter;
    const nextCorners = patch.corners ?? page.corners;
    const nextRotation = patch.rotation ?? page.rotation;
    const nextBrightness = patch.brightness ?? page.brightness;
    const nextContrast = patch.contrast ?? page.contrast;

    const processed = await processScanPage(
      page.originalUrl,
      nextCorners,
      nextRotation,
      nextFilter,
      nextBrightness,
      nextContrast,
      0.94,
      { maxOut: 2200, outputFormat: nextFilter === 'bw' ? 'png' : 'jpeg' }
    );

    const geometryChanged = patch.corners !== undefined || patch.rotation !== undefined;

    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              filter: nextFilter,
              corners: nextCorners,
              rotation: nextRotation,
              brightness: nextBrightness,
              contrast: nextContrast,
              processedUrl: processed.dataUrl,
              imgWidth: processed.width,
              imgHeight: processed.height,
              ocrStatus: geometryChanged ? 'idle' : p.ocrStatus,
            }
          : p
      )
    );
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
    const url = c.toDataURL('image/jpeg', 0.95);

    if (!convertImmediately) {
      await ingestImageUrl(url);
      onNotify('info', 'Page captured, straightened, and shadow-cleaned.');
      return;
    }

    setBusy(true);
    try {
      stopCamera();
      const page = await ingestImageUrl(url);
      setOcrProgress('Extracting text from scan...');
      const { text, lines } = await recognizePage(page);
      setPages((prev) =>
        prev.map((p) => (p.id === page.id ? { ...p, ocrText: text, ocrLines: lines, ocrStatus: 'done' } : p))
      );

      setOcrProgress('Building PDF...');
      const title = docTitle.trim() || `Scan_${new Date().toISOString().slice(0, 10)}`;
      const pdfBytes =
        outputMode === 'text-pdf' && text.trim().length > 0
          ? await ocrPagesToCleanTextPdf(title, [text])
          : await imageDataUrlsToSearchablePdf([{ dataUrl: page.processedUrl, ocrText: text, ocrLines: lines }]);

      const saved = await onSaveNewPdf(title, pdfBytes, 'scanned');
      downloadBytes(pdfBytes, `${title.replace(/[^\w\- ]/g, '_')}.pdf`);
      onNotify('success', 'Scanned PDF created, saved, and downloaded!');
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
    const images = files.filter(
      (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|heic)$/i.test(f.name)
    );
    if (!images.length) {
      onNotify('info', 'Choose JPG, PNG, or WebP images to scan.');
      return;
    }
    if (pages.length === 0 && images.length === 1) {
      const stem = images[0].name.replace(/\.[^.]+$/, '').trim();
      if (stem) setDocTitle(stem);
    }
    let added = 0;
    for (const file of images) {
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (url) {
        await ingestImageUrl(url);
        added++;
      }
    }
    if (added > 0) {
      onNotify('info', `Added ${added} page${added === 1 ? '' : 's'} with auto edge detection & shadow removal.`);
    } else {
      onNotify('error', 'Could not read the selected image file(s).');
    }
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) await ingestFiles(files);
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
          setOcrProgress(`Running OCR on page ${i + 1} of ${pages.length}...`);
          const { text, lines } = await recognizePage(p);
          const updated: ScannedPage = { ...p, ocrText: text, ocrLines: lines, ocrStatus: 'done' };
          workingPages.push(updated);
          setPages((prev) => prev.map((it) => (it.id === p.id ? updated : it)));
        } else {
          workingPages.push(p);
        }
      }

      const title = docTitle.trim() || `Scan_${new Date().toISOString().slice(0, 10)}`;
      const hasAnyText = workingPages.some((p) => p.ocrText.trim().length > 0);
      setOcrProgress(mode === 'text-pdf' ? 'Building clean text PDF...' : 'Building searchable A4 PDF...');

      let pdfBytes: Uint8Array;
      if (mode === 'text-pdf' && hasAnyText) {
        pdfBytes = await ocrPagesToCleanTextPdf(
          title,
          workingPages.map((p) => p.ocrText)
        );
      } else {
        if (mode === 'text-pdf' && !hasAnyText) {
          onNotify('info', 'No readable text found — saved as a clean enhanced A4 PDF instead.');
        }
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
      onNotify('success', 'PDF saved to your library and downloaded!');
      setOcrProgress('');
      onOpenDocumentInReader(saved);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PDF export failed.');
      setOcrProgress('');
    } finally {
      setBusy(false);
    }
  };

  const exportAsJpg = async () => {
    if (!pages.length) return;
    const stem = (docTitle.trim() || 'Scan').replace(/[^\w\- ]/g, '_');
    if (pages.length === 1) {
      const jpgBytes = await ensureJpegBytes(pages[0].processedUrl);
      downloadBytes(jpgBytes, `${stem}.jpg`, 'image/jpeg');
      onNotify('success', 'Downloaded crisp JPG scan.');
      return;
    }
    const entries = await Promise.all(
      pages.map(async (p, idx) => ({
        name: `${stem}_page_${idx + 1}.jpg`,
        bytes: await ensureJpegBytes(p.processedUrl),
      }))
    );
    const zip = await createZipBlob(entries);
    downloadBytes(zip, `${stem}_scans.zip`, 'application/zip');
    onNotify('success', `Exported ${pages.length} JPG scans as a ZIP.`);
  };

  const downloadExtractedText = () => {
    const combined = pages
      .map((p, idx) => (pages.length > 1 ? `--- Page ${idx + 1} ---\n${p.ocrText}` : p.ocrText))
      .join('\n\n')
      .trim();
    if (!combined) {
      onNotify('info', 'No extracted text yet.');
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
  const croppingPage = pages.find((p) => p.id === croppingPageId) || null;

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
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t.scanTitle}</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            {t.scanSubtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cameraActive ? (
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-xl whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {t.takePhoto}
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
          <button
            type="button"
            onClick={() => takePhotoInputRef.current?.click()}
            className="sm:hidden inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-[#DC2626]" />
            Take Photo
          </button>
          <input
            ref={takePhotoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleUploadPhotos}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-[#DC2626]" />
            Import Gallery
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleUploadPhotos}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* PDF Output Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              Perspective-corrected, shadow-removed A4 scan with an aligned searchable OCR text layer.
            </p>
          </div>
        </button>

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
              Rebuilds extracted OCR words into a crisp white typeset A4 PDF — no background photo.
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
        <div className="relative bg-black rounded-2xl overflow-hidden border border-[#252C3B] flex items-center justify-center">
          <div className="relative inline-block max-w-full">
            <video ref={videoRef} playsInline muted className="max-w-full max-h-[60vh] w-auto h-auto object-contain block" />
            {/* Live auto-detected document edge polygon aligned 1:1 to video frame */}
            {liveQuad ? (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <polygon
                  points={`${liveQuad.tl.x * 100},${liveQuad.tl.y * 100} ${liveQuad.tr.x * 100},${liveQuad.tr.y * 100} ${liveQuad.br.x * 100},${liveQuad.br.y * 100} ${liveQuad.bl.x * 100},${liveQuad.bl.y * 100}`}
                  fill="rgba(220, 38, 38, 0.12)"
                  stroke="#EF4444"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-dashed border-white/60 rounded-xl" />
            )}
          </div>
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/65 backdrop-blur-xs text-white text-[11px] font-medium whitespace-nowrap">
            {liveQuad ? 'Document locked — tap to scan' : 'Hold steady · fit page inside frame'}
          </div>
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
            <h2 className="text-base font-semibold">Scan with camera or drop photos</h2>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1 max-w-md mx-auto leading-relaxed">
              Automatically detects edges, straightens perspective, removes shadows, applies crisp B&W / Grayscale / Enhanced filters, extracts searchable OCR text, and exports as PDF or JPG.
            </p>
          </div>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer mt-1"
          >
            <Upload className="w-3.5 h-3.5" />
            Choose Gallery Images
          </button>
        </div>
      ) : (
        pages.length > 0 && (
          <div className="space-y-5">
            {/* Export Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-4">
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8] mb-1">
                    Output document name
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="File name (optional)"
                    className="w-full sm:max-w-xs px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[#5B6472] dark:text-[#94A3B8] cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={autoOcr}
                      onChange={(e) => setAutoOcr(e.target.checked)}
                      className="accent-[#DC2626]"
                    />
                    Auto OCR
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#F1F5F9] cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={useAiHandwriting}
                      onChange={(e) => setUseAiHandwriting(e.target.checked)}
                      className="accent-[#DC2626]"
                    />
                    AI Handwriting Read
                  </label>
                </div>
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
                  onClick={exportAsJpg}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 rounded-lg disabled:opacity-50"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#DC2626]" />
                  {pages.length === 1 ? 'Export JPG' : 'Export JPGs'}
                </button>
                <button
                  disabled={busy}
                  onClick={() => exportAsRealPdf(outputMode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
                  {outputMode === 'text-pdf' ? 'Export Neat B&W PDF' : 'Export Clean B&W PDF'}
                </button>
              </div>
            </div>

            {ocrProgress && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626] dark:text-[#F87171] px-1">
                <Loader2 className="w-4 h-4 animate-spin" />
                {ocrProgress}
              </div>
            )}

            {/* Scanned Page Cards */}
            <div className="space-y-4">
              {pages.map((p, idx) => {
                const showSliders = adjustOpenId === p.id;
                return (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
                  >
                    {/* Preview & Filter Controls */}
                    <div className="lg:col-span-6 bg-[#F1F3F6] dark:bg-[#191F2C] p-3.5 flex flex-col gap-3">
                      <div className="flex items-center justify-center h-64 sm:h-72">
                        <img
                          src={p.processedUrl}
                          alt={`Scanned page ${idx + 1}`}
                          className="max-h-full max-w-full object-contain shadow-md bg-white rounded"
                        />
                      </div>

                      {/* 5 Filter Modes */}
                      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#121620] rounded-lg overflow-x-auto">
                        {FILTER_OPTIONS.map((flt) => (
                          <button
                            key={flt.id}
                            onClick={() => reprocessPage(p.id, { filter: flt.id })}
                            className={`flex-1 min-w-[68px] py-1.5 px-1.5 text-[10.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                              p.filter === flt.id
                                ? 'bg-[#DC2626] text-white'
                                : 'text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433]'
                            }`}
                          >
                            {flt.label}
                          </button>
                        ))}
                      </div>

                      {/* Optional Brightness & Contrast Sliders */}
                      {showSliders && (
                        <div className="bg-white dark:bg-[#121620] rounded-lg p-3 space-y-2.5 border border-[#E4E7EC] dark:border-[#252C3B]">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium">Brightness ({p.brightness > 0 ? `+${p.brightness}` : p.brightness})</span>
                            <button
                              onClick={() => reprocessPage(p.id, { brightness: 0, contrast: 0 })}
                              className="text-[#DC2626] hover:underline"
                            >
                              Reset
                            </button>
                          </div>
                          <input
                            type="range"
                            min={-45}
                            max={45}
                            value={p.brightness}
                            onChange={(e) => reprocessPage(p.id, { brightness: Number(e.target.value) })}
                            className="w-full accent-[#DC2626]"
                          />
                          <div className="text-[11px] font-medium">
                            Contrast ({p.contrast > 0 ? `+${p.contrast}` : p.contrast})
                          </div>
                          <input
                            type="range"
                            min={-45}
                            max={45}
                            value={p.contrast}
                            onChange={(e) => reprocessPage(p.id, { contrast: Number(e.target.value) })}
                            className="w-full accent-[#DC2626]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Page Actions + Extracted OCR Text */}
                    <div className="lg:col-span-6 p-4 flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold tabular-nums">Page {idx + 1}</span>
                          {p.ocrStatus === 'scanning' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#DC2626]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Reading...
                            </span>
                          )}
                          {p.ocrStatus === 'done' && (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              {p.ocrText.trim()
                                ? `${p.ocrText.trim().split(/\s+/).length} words`
                                : 'No text found'}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-0.5">
                          <button
                            disabled={reconstructingId === p.id}
                            onClick={() => reconstructPageLayout(p)}
                            title="AI Reconstruct Layout (preserves images, tables, columns & Before/After editor)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white mr-1 disabled:opacity-60"
                          >
                            {reconstructingId === p.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <LayoutTemplate className="w-3 h-3" />
                            )}
                            AI Reconstruct
                          </button>
                          <button
                            onClick={() => setCroppingPageId(p.id)}
                            title="Crop & perspective adjust"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-[#DC2626]"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            Crop
                          </button>
                          <button
                            onClick={() => setAdjustOpenId(showSliders ? null : p.id)}
                            title="Brightness & contrast"
                            className={`p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] ${
                              showSliders ? 'text-[#DC2626] bg-red-50 dark:bg-red-950/30' : 'text-[#5B6472]'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => reprocessPage(p.id, { rotation: (p.rotation + 90) % 360 })}
                            title="Rotate 90° clockwise"
                            className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] text-[#5B6472]"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => movePage(idx, -1)}
                            disabled={idx === 0}
                            title="Move page up"
                            className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] disabled:opacity-30"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => movePage(idx, 1)}
                            disabled={idx === pages.length - 1}
                            title="Move page down"
                            className="p-1.5 rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] disabled:opacity-30"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setPages((prev) => prev.filter((it) => it.id !== p.id))}
                            title="Delete page"
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8]">
                            Extracted OCR text (editable)
                          </label>
                          <button
                            onClick={() =>
                              setPages((prev) =>
                                prev.map((it) => (it.id === p.id ? { ...it, ocrStatus: 'idle' } : it))
                              )
                            }
                            className="text-[11px] font-medium text-[#DC2626] hover:underline"
                          >
                            {useAiHandwriting ? 'Re-read with AI' : 'Re-run OCR'}
                          </button>
                        </div>
                        <textarea
                          value={p.ocrText}
                          onChange={(e) =>
                            setPages((prev) =>
                              prev.map((it) =>
                                it.id === p.id ? { ...it, ocrText: e.target.value, ocrStatus: 'done' } : it
                              )
                            )
                          }
                          placeholder={
                            p.ocrStatus === 'scanning'
                              ? 'Reading text from your scan...'
                              : 'Extracted text appears here so you can search, edit, or turn it into a clean text PDF.'
                          }
                          className="flex-1 min-h-[168px] w-full p-3 text-xs leading-relaxed bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626] resize-y"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#5B6472] dark:text-[#94A3B8]">
                {pages.length} {pages.length === 1 ? 'page' : 'pages'} ready · Exports standard A4 PDF or JPG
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

      {/* Interactive 4-Corner Perspective Cropper */}
      {croppingPage && (
        <CornerCropModal
          open={Boolean(croppingPage)}
          imageUrl={croppingPage.originalUrl}
          initialCorners={croppingPage.corners}
          onClose={() => setCroppingPageId(null)}
          onApply={async (nextCorners) => {
            const targetId = croppingPage.id;
            setCroppingPageId(null);
            await reprocessPage(targetId, { corners: nextCorners });
            onNotify('success', 'Applied perspective straightening.');
          }}
        />
      )}

      {/* AI Reconstructed Document Before/After & Manual Layout Editor */}
      <ReconstructEditorModal
        open={Boolean(editorState)}
        originalImageUrl={editorState?.originalUrl || ''}
        initialDoc={editorState?.doc || null}
        onClose={() => setEditorState(null)}
        onSaveToLibrary={async (pdfTitle, bytes) => {
          const saved = await onSaveNewPdf(pdfTitle, bytes, 'scanned');
          onOpenDocumentInReader(saved);
        }}
        onNotify={onNotify}
      />
    </div>
  );
}
