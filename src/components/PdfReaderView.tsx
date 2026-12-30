import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Highlighter,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer2,
  PenTool,
  Printer,
  Save,
  Search,
  Share2,
  Signature,
  Brain,
  Square,
  Circle,
  Sun,
  Type,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  PanelLeft,
  ShieldOff,
  Lock,
  RotateCw,
} from 'lucide-react';
import type { PdfAnnotationItem, PdfDocumentRecord } from '../types/pdf';
import {
  destroyPdfDoc,
  loadPdfJsDoc,
  renderPageToCanvas,
  searchInsidePdf,
  downloadBytes,
  shareOrDownloadFile,
  printPdfBytes,
  type PdfSearchMatch,
} from '../lib/pdfEngine';
import { applyAnnotationsToPdf, normalizeImageFileToDataUrl, rotatePdfPages } from '../lib/pdfTools';
import { buildReconstructedDocumentFromAi } from '../lib/documentReconstructor';
import type { ReconstructedDocument } from '../types/reconstruct';
import { SignatureModal } from './SignatureModal';
import { ReconstructEditorModal } from './ReconstructEditorModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

type EditorTool =
  | 'select'
  | 'text'
  | 'highlight'
  | 'underline'
  | 'rect'
  | 'circle'
  | 'draw'
  | 'redact';

interface PdfReaderViewProps {
  documentRecord: PdfDocumentRecord;
  pdfBytes: Uint8Array;
  onBack: () => void;
  onUpdateMeta: (updated: Partial<PdfDocumentRecord>) => void;
  onSaveBytes: (newBytes: Uint8Array, pageCount?: number) => Promise<void>;
  onSaveNewPdf?: (title: string, bytes: Uint8Array, source: 'scanned') => Promise<PdfDocumentRecord | void>;
  onAskAi: (selection?: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  darkReading: boolean;
  activeTool: EditorTool;
  activeColor: string;
  textSize: number;
  annotations: PdfAnnotationItem[];
  onAddAnnotation: (ann: PdfAnnotationItem) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotationItem>) => void;
  onRemoveAnnotation: (id: string) => void;
  onVisible?: (page: number) => void;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  darkReading,
  activeTool,
  activeColor,
  textSize,
  annotations,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  onVisible,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 612 * scale, height: 792 * scale });
  const [rendering, setRendering] = useState(true);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurr, setDragCurr] = useState<{ x: number; y: number } | null>(null);
  const [freePoints, setFreePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [inlineTextPos, setInlineTextPos] = useState<{ x: number; y: number } | null>(null);
  const [inlineTextVal, setInlineTextVal] = useState('');
  const [movingAnn, setMovingAnn] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Track visible page for reading progress auto-save
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || !onVisible) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.45)) {
          onVisible(pageNumber);
        }
      },
      { threshold: [0.45] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageNumber, onVisible]);

  // Render canvas + selectable text layer
  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    const canvas = canvasRef.current;
    if (!canvas) return;

    (async () => {
      try {
        const dims = await renderPageToCanvas(pdfDoc, pageNumber, canvas, scale);
        if (cancelled) return;
        setSize(dims);

        const tlDiv = textLayerRef.current;
        if (tlDiv) {
          tlDiv.innerHTML = '';
          const page = await pdfDoc.getPage(pageNumber);
          const vp = page.getViewport({ scale });
          const textContent = await page.getTextContent();
          if (cancelled) return;
          const items = textContent.items;
          for (const it of items) {
            if (!('str' in it)) continue;
            const ti = it as {
              str: string;
              transform: number[];
              width: number;
              height: number;
            };
            if (!ti.str) continue;
            const tx = pdfjsLib.Util.transform(vp.transform, ti.transform);
            const span = document.createElement('span');
            span.textContent = ti.str;
            const fontHeight = Math.hypot(tx[2], tx[3]);
            span.style.position = 'absolute';
            span.style.left = `${tx[4]}px`;
            span.style.top = `${tx[5] - fontHeight}px`;
            span.style.fontSize = `${Math.max(fontHeight, 6)}px`;
            span.style.fontFamily = 'sans-serif';
            span.style.color = 'transparent';
            span.style.whiteSpace = 'pre';
            span.style.transformOrigin = '0 0';
            span.style.cursor = 'text';
            span.style.lineHeight = '1';
            tlDiv.appendChild(span);
          }
        }
      } catch (err) {
        if (!cancelled) console.error('Render page error', pageNumber, err);
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, scale]);

  const normPos = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(rect.height, 1))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'select') return;
    e.preventDefault();
    const pos = normPos(e);
    if (activeTool === 'text') {
      setInlineTextPos(pos);
      setInlineTextVal('');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (activeTool === 'draw') {
      setFreePoints([pos]);
    } else {
      setDragStart(pos);
      setDragCurr(pos);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movingAnn) {
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const dx = (e.clientX - movingAnn.startX) / rect.width;
        const dy = (e.clientY - movingAnn.startY) / rect.height;
        onUpdateAnnotation(movingAnn.id, {
          x: Math.max(0, Math.min(0.95, movingAnn.origX + dx)),
          y: Math.max(0, Math.min(0.95, movingAnn.origY + dy)),
        });
      }
      return;
    }
    if (activeTool === 'select') return;
    if (activeTool === 'draw' && freePoints.length > 0) {
      setFreePoints((prev) => [...prev, normPos(e)]);
      return;
    }
    if (dragStart) {
      setDragCurr(normPos(e));
    }
  };

  const handlePointerUp = () => {
    if (movingAnn) {
      setMovingAnn(null);
      return;
    }
    if (activeTool === 'draw' && freePoints.length > 1) {
      onAddAnnotation({
        id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        page: pageNumber,
        type: 'draw',
        x: 0,
        y: 0,
        points: freePoints,
        color: activeColor,
        strokeWidth: 2.5,
      });
      setFreePoints([]);
      return;
    }
    if (dragStart && dragCurr) {
      const x = Math.min(dragStart.x, dragCurr.x);
      const y = Math.min(dragStart.y, dragCurr.y);
      const width = Math.max(0.015, Math.abs(dragCurr.x - dragStart.x));
      const height = Math.max(0.01, Math.abs(dragCurr.y - dragStart.y));

      if (width > 0.01 || height > 0.01) {
        onAddAnnotation({
          id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          page: pageNumber,
          type: activeTool as PdfAnnotationItem['type'],
          x,
          y,
          width,
          height: activeTool === 'underline' ? 0.008 : height,
          color: activeTool === 'highlight' ? '#FACC15' : activeTool === 'redact' ? '#000000' : activeColor,
          opacity: activeTool === 'highlight' ? 0.36 : 1,
          strokeWidth: activeTool === 'underline' ? 2.5 : 2,
        });
      }
      setDragStart(null);
      setDragCurr(null);
    }
  };

  const commitInlineText = () => {
    if (inlineTextPos && inlineTextVal.trim()) {
      onAddAnnotation({
        id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        page: pageNumber,
        type: 'text',
        x: inlineTextPos.x,
        y: inlineTextPos.y,
        text: inlineTextVal.trim(),
        fontSize: textSize,
        color: activeColor,
      });
    }
    setInlineTextPos(null);
    setInlineTextVal('');
  };

  const pageAnns = annotations.filter((a) => a.page === pageNumber);

  return (
    <div
      ref={wrapperRef}
      id={`pdf-page-${pageNumber}`}
      className="relative bg-white pdf-sheet-shadow rounded-[2px] mx-auto select-text"
      style={{ width: `${Math.floor(size.width)}px`, minHeight: `${Math.floor(size.height)}px` }}
    >
      <canvas
        ref={canvasRef}
        className={`block ${darkReading ? 'pdf-dark-reading' : ''}`}
      />
      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-slate-900/60">
          <Loader2 className="w-5 h-5 animate-spin text-[#DC2626]" />
        </div>
      )}

      {/* Selectable / copyable text layer active when in select mode */}
      <div
        ref={textLayerRef}
        className={`absolute inset-0 overflow-hidden ${activeTool === 'select' ? 'pointer-events-auto' : 'pointer-events-none'}`}
      />

      {/* Interactive Annotation Overlay */}
      <div
        className={`absolute inset-0 ${activeTool !== 'select' || movingAnn ? 'pointer-events-auto cursor-crosshair touch-none' : 'pointer-events-none'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* Existing annotations */}
        {pageAnns.map((ann) => {
          if (ann.type === 'draw' && ann.points && ann.points.length > 1) {
            const d = ann.points
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 100} ${p.y * 100}`)
              .join(' ');
            return (
              <svg
                key={ann.id}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <path
                  d={d}
                  fill="none"
                  stroke={ann.color || '#DC2626'}
                  strokeWidth={0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            );
          }

          if (ann.type === 'text') {
            return (
              <div
                key={ann.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  setMovingAnn({ id: ann.id, startX: e.clientX, startY: e.clientY, origX: ann.x, origY: ann.y });
                }}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  color: ann.color || '#111827',
                  fontSize: `${(ann.fontSize || 14) * scale}px`,
                }}
                className="group absolute pointer-events-auto whitespace-pre-wrap leading-tight font-sans px-1 py-0.5 rounded ring-1 ring-red-400/50 sm:ring-transparent sm:hover:ring-red-400 cursor-move touch-none select-none"
                title="Drag to move"
              >
                {ann.text}
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAnnotation(ann.id);
                  }}
                  className="flex sm:hidden sm:group-hover:flex -top-3 -right-3 absolute w-5 h-5 items-center justify-center rounded-full bg-red-600 text-white shadow"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          }

          if (ann.type === 'image' || ann.type === 'signature') {
            return (
              <div
                key={ann.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  setMovingAnn({ id: ann.id, startX: e.clientX, startY: e.clientY, origX: ann.x, origY: ann.y });
                }}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  width: `${(ann.width || 0.25) * 100}%`,
                  height: `${(ann.height || 0.1) * 100}%`,
                }}
                className="group absolute pointer-events-auto ring-1 ring-dashed ring-red-400/60 sm:ring-transparent sm:hover:ring-red-500 cursor-move touch-none select-none"
                title="Drag to position"
              >
                <img
                  src={ann.imageDataUrl}
                  alt={ann.type}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none"
                />
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAnnotation(ann.id);
                  }}
                  className="flex sm:hidden sm:group-hover:flex -top-2.5 -right-2.5 absolute w-5 h-5 items-center justify-center rounded-full bg-red-600 text-white shadow"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={ann.id}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${(ann.width || 0.1) * 100}%`,
                height: `${(ann.height || 0.03) * 100}%`,
                backgroundColor:
                  ann.type === 'highlight'
                    ? ann.color || '#FACC15'
                    : ann.type === 'redact'
                      ? '#000000'
                      : 'transparent',
                opacity: ann.type === 'highlight' ? 0.36 : 1,
                border:
                  ann.type === 'rect' || ann.type === 'circle'
                    ? `2px solid ${ann.color || '#DC2626'}`
                    : 'none',
                borderBottom:
                  ann.type === 'underline' ? `2.5px solid ${ann.color || '#DC2626'}` : undefined,
                borderRadius: ann.type === 'circle' ? '9999px' : '2px',
              }}
              className="group absolute pointer-events-auto"
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveAnnotation(ann.id);
                }}
                className="hidden group-hover:flex -top-2.5 -right-2.5 absolute w-5 h-5 items-center justify-center rounded-full bg-red-600 text-white"
                title="Remove"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {/* Active drag preview */}
        {dragStart && dragCurr && (
          <div
            style={{
              left: `${Math.min(dragStart.x, dragCurr.x) * 100}%`,
              top: `${Math.min(dragStart.y, dragCurr.y) * 100}%`,
              width: `${Math.abs(dragCurr.x - dragStart.x) * 100}%`,
              height: `${activeTool === 'underline' ? 0.8 : Math.abs(dragCurr.y - dragStart.y) * 100}%`,
              backgroundColor:
                activeTool === 'highlight'
                  ? 'rgba(250,204,21,0.38)'
                  : activeTool === 'redact'
                    ? 'rgba(0,0,0,0.88)'
                    : 'transparent',
              border:
                activeTool === 'rect' || activeTool === 'circle'
                  ? `2px dashed ${activeColor}`
                  : undefined,
              borderBottom: activeTool === 'underline' ? `2.5px solid ${activeColor}` : undefined,
              borderRadius: activeTool === 'circle' ? '9999px' : '2px',
            }}
            className="absolute pointer-events-none"
          />
        )}

        {/* Active freehand preview */}
        {freePoints.length > 1 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <path
              d={freePoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 100} ${p.y * 100}`).join(' ')}
              fill="none"
              stroke={activeColor}
              strokeWidth={0.45}
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Inline text placement box */}
        {inlineTextPos && (
          <div
            style={{ left: `${inlineTextPos.x * 100}%`, top: `${inlineTextPos.y * 100}%` }}
            className="absolute z-20 flex items-center gap-1 bg-white dark:bg-[#121620] border border-[#DC2626] rounded-md shadow-md p-1"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              type="text"
              value={inlineTextVal}
              onChange={(e) => setInlineTextVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitInlineText();
                if (e.key === 'Escape') setInlineTextPos(null);
              }}
              placeholder="Type text..."
              className="text-xs px-2 py-1 w-44 bg-transparent text-[#111827] dark:text-[#F1F5F9] focus:outline-none"
            />
            <button
              onClick={commitInlineText}
              className="px-2 py-1 text-xs font-medium bg-[#DC2626] text-white rounded"
            >
              Add
            </button>
          </div>
        )}
      </div>

      <span className="sr-only">Page {pageNumber}</span>
    </div>
  );
}

export function PdfReaderView({
  documentRecord,
  pdfBytes,
  onBack,
  onUpdateMeta,
  onSaveBytes,
  onSaveNewPdf,
  onAskAi,
  onNotify,
}: PdfReaderViewProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentBytes, setCurrentBytes] = useState<Uint8Array>(pdfBytes);
  const [pageCount, setPageCount] = useState(documentRecord.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(Math.max(1, documentRecord.lastPage || 1));
  const [scale, setScale] = useState(() => (window.innerWidth < 640 ? 0.65 : 1.15));
  const [darkReading, setDarkReading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(() => window.innerWidth >= 1024);
  const [sidebarTab, setSidebarTab] = useState<'thumbs' | 'bookmarks' | 'search'>('thumbs');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PdfSearchMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [activeColor, setActiveColor] = useState('#DC2626');
  const [textSize, setTextSize] = useState(14);
  const [annotations, setAnnotations] = useState<PdfAnnotationItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [reconstructing, setReconstructing] = useState(false);
  const [reconstructEditorState, setReconstructEditorState] = useState<{
    originalUrl: string;
    doc: ReconstructedDocument;
  } | null>(null);
  const [sigOpen, setSigOpen] = useState(false);
  const [passwordNeeded, setPasswordNeeded] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loadError, setLoadError] = useState('');
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCurrentBytes(pdfBytes);
  }, [pdfBytes]);

  const loadDoc = useCallback(async (bytes: Uint8Array, password?: string) => {
    setLoadError('');
    setPasswordNeeded(false);
    try {
      const doc = await loadPdfJsDoc(bytes, password);
      setPdfDoc((prev) => {
        destroyPdfDoc(prev);
        return doc;
      });
      setPageCount(doc.numPages);
      setThumbs({});

      // Automatically fit the first page cleanly to the available screen width
      try {
        const firstPage = await doc.getPage(1);
        const vp1 = firstPage.getViewport({ scale: 1 });
        const sidebarOffset = window.innerWidth >= 1024 ? 240 : 0;
        const availW = Math.max(260, window.innerWidth - sidebarOffset - (window.innerWidth < 640 ? 28 : 80));
        const fit = Math.max(0.42, Math.min(1.35, Number((availW / Math.max(vp1.width, 1)).toFixed(2))));
        setScale(fit);
      } catch {
        // leave default scale
      }

      // Jump to saved reading progress after render
      const savedPage = Math.min(Math.max(1, documentRecord.lastPage || 1), doc.numPages);
      setCurrentPage(savedPage);
      if (savedPage > 1) {
        setTimeout(() => {
          document.getElementById(`pdf-page-${savedPage}`)?.scrollIntoView({ behavior: 'auto' });
        }, 250);
      }

      // Lazy-render thumbnails in small batches for mobile smoothness
      const limitThumbs = Math.min(doc.numPages, 40);
      for (let i = 1; i <= limitThumbs; i++) {
        try {
          const p = await doc.getPage(i);
          const baseVp = p.getViewport({ scale: 1 });
          const s = 140 / Math.max(baseVp.width, 1);
          const vp = p.getViewport({ scale: s });
          const c = document.createElement('canvas');
          c.width = Math.floor(vp.width);
          c.height = Math.floor(vp.height);
          const ctx = c.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          await p.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
          const url = c.toDataURL('image/jpeg', 0.6);
          setThumbs((prev) => ({ ...prev, [i]: url }));
        } catch {
          break;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('password')) {
        setPasswordNeeded(true);
      } else {
        setLoadError(msg || 'Failed to open PDF document.');
      }
    }
  }, [documentRecord.lastPage]);

  useEffect(() => {
    loadDoc(currentBytes);
    return () => {
      setPdfDoc((prev) => {
        destroyPdfDoc(prev);
        return null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBytes]);

  // Auto-save reading progress debounced
  const handleVisiblePage = useCallback(
    (pageNum: number) => {
      setCurrentPage(pageNum);
      if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
      progressTimerRef.current = window.setTimeout(() => {
        onUpdateMeta({ lastPage: pageNum, lastOpenedAt: Date.now() });
      }, 900);
    },
    [onUpdateMeta]
  );

  const jumpToPage = (p: number) => {
    const clamped = Math.max(1, Math.min(pageCount, p));
    setCurrentPage(clamped);
    document.getElementById(`pdf-page-${clamped}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onUpdateMeta({ lastPage: clamped, lastOpenedAt: Date.now() });
  };

  const toggleBookmark = () => {
    const existing = documentRecord.bookmarks || [];
    const next = existing.includes(currentPage)
      ? existing.filter((p) => p !== currentPage)
      : [...existing, currentPage].sort((a, b) => a - b);
    onUpdateMeta({ bookmarks: next });
    onNotify(
      'info',
      existing.includes(currentPage) ? `Removed bookmark on page ${currentPage}` : `Bookmarked page ${currentPage}`
    );
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDoc || !searchQuery.trim()) return;
    setSearching(true);
    try {
      const matches = await searchInsidePdf(pdfDoc, searchQuery);
      setSearchResults(matches);
      if (matches.length > 0) jumpToPage(matches[0].page);
    } finally {
      setSearching(false);
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      onNotify('info', 'Fullscreen is not supported in this browser view.');
    }
  };

  const handleSaveAnnotatedPdf = async (downloadToo = false) => {
    if (!annotations.length) {
      if (downloadToo) downloadBytes(currentBytes, documentRecord.fileName);
      return;
    }
    setSaving(true);
    try {
      const hadRedaction = annotations.some((a) => a.type === 'redact');
      const nextBytes = await applyAnnotationsToPdf(currentBytes, annotations, true);
      await onSaveBytes(nextBytes, pageCount);
      setCurrentBytes(nextBytes);
      setAnnotations([]);
      onNotify(
        'success',
        hadRedaction
          ? 'Redactions permanently flattened and saved.'
          : 'All edits and annotations saved to PDF.'
      );
      if (downloadToo) downloadBytes(nextBytes, documentRecord.fileName);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save edits.');
    } finally {
      setSaving(false);
    }
  };

  const ensureSavedBytes = async (): Promise<Uint8Array> => {
    if (!annotations.length) return currentBytes;
    setSaving(true);
    try {
      const nextBytes = await applyAnnotationsToPdf(currentBytes, annotations, true);
      await onSaveBytes(nextBytes, pageCount);
      setCurrentBytes(nextBytes);
      setAnnotations([]);
      return nextBytes;
    } finally {
      setSaving(false);
    }
  };

  const handleFitWidth = async () => {
    if (!pdfDoc) return;
    try {
      const p = await pdfDoc.getPage(currentPage);
      const vp1 = p.getViewport({ scale: 1 });
      const sidebarOffset = showSidebar && window.innerWidth >= 1024 ? 240 : 0;
      const availW = Math.max(260, window.innerWidth - sidebarOffset - (window.innerWidth < 640 ? 28 : 80));
      setScale(Math.max(0.42, Math.min(2.0, Number((availW / Math.max(vp1.width, 1)).toFixed(2)))));
    } catch {
      // ignore
    }
  };

  const handleImageInsert = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const normalized = await normalizeImageFileToDataUrl(file, 4096, 'png');
      setAnnotations((prev) => [
        ...prev,
        {
          id: `img_${Date.now()}`,
          page: currentPage,
          type: 'image',
          x: 0.25,
          y: 0.25,
          width: 0.36,
          height: 0.22,
          imageDataUrl: normalized.dataUrl,
        },
      ]);
      setActiveTool('select');
      onNotify('info', `Image added to page ${currentPage}. Drag to position, then tap Save.`);
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Could not read image.');
    }
  };

  const handleSignatureConfirm = (dataUrl: string) => {
    setAnnotations((prev) => [
      ...prev,
      {
        id: `sig_${Date.now()}`,
        page: currentPage,
        type: 'signature',
        x: 0.52,
        y: 0.7,
        width: 0.32,
        height: 0.11,
        imageDataUrl: dataUrl,
      },
    ]);
    setActiveTool('select');
    onNotify('info', `Signature placed on page ${currentPage}. Drag it onto the line, then tap Save.`);
  };

  const handleReconstructCurrentPage = async () => {
    if (!pdfDoc || reconstructing) return;
    setReconstructing(true);
    onNotify('info', `Reading and reconstructing page ${currentPage} in clear black & white...`);
    try {
      const page = await pdfDoc.getPage(currentPage);
      const vp1 = page.getViewport({ scale: 1 });
      const maxSide = Math.max(vp1.width, vp1.height, 1);
      const targetScale = Math.min(2.4, Math.max(1.2, 1800 / maxSide));
      const vp = page.getViewport({ scale: targetScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not prepare page image for reconstruction.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const pageDataUrl = canvas.toDataURL('image/jpeg', 0.9);

      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'reconstruct',
          prompt:
            'Reconstruct this document page preserving its exact layout, columns, tables, headings, handwriting, and EVERY image/logo/diagram/chart/illustration/signature region with accurate bounding boxes (0..1000). Make unclear handwriting and faint words clean, bold, legible, and accurately transcribed without inventing info or changing names, numbers, dates, or prices.',
          images: [{ dataUrl: pageDataUrl, mimeType: 'image/jpeg' }],
        }),
      });
      const rawText = await res.text();
      let payload: { error?: string; document?: Record<string, unknown> } = {};
      try {
        payload = rawText ? (JSON.parse(rawText) as typeof payload) : {};
      } catch {
        throw new Error(`AI reconstruction returned an invalid response (HTTP ${res.status}).`);
      }
      if (!res.ok || !payload.document) {
        throw new Error(payload.error || 'Could not reconstruct this PDF page.');
      }

      const doc = await buildReconstructedDocumentFromAi(
        payload.document as Parameters<typeof buildReconstructedDocumentFromAi>[0],
        pageDataUrl,
        'bw',
        'A4'
      );
      setReconstructEditorState({ originalUrl: pageDataUrl, doc });
      onNotify(
        'success',
        `Page ${currentPage} reconstructed in clean Black & White (${doc.blocks.length} sections).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'AI reconstruction failed.');
    } finally {
      setReconstructing(false);
    }
  };

  const isBookmarked = (documentRecord.bookmarks || []).includes(currentPage);

  const handleRotateCurrentPage = async () => {
    if (!pdfDoc || saving) return;
    try {
      setSaving(true);
      const rotated = await rotatePdfPages(currentBytes, 180, [currentPage - 1]);
      setCurrentBytes(rotated);
      await onSaveBytes(rotated, pageCount);
      await loadDoc(rotated);
      onNotify('success', `Rotated page ${currentPage} by 180° and saved it.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not rotate the PDF page.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-40 flex flex-col bg-[#F1F3F6] dark:bg-[#0F1115] text-[#111827] dark:text-[#F1F5F9]"
    >
      {/* Top Reader Toolbar */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-4 h-14 bg-white dark:bg-[#121620] border-b border-[#E4E7EC] dark:border-[#252C3B] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onBack}
            aria-label="Back"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowSidebar((v) => !v)}
            aria-label="Toggle sidebar"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate">{documentRecord.title}</h1>
            <p className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] tabular-nums hidden sm:block">
              Page {currentPage} of {pageCount}
              {annotations.length > 0 ? ` · ${annotations.length} unsaved edit${annotations.length === 1 ? '' : 's'}` : ''}
            </p>
          </div>
        </div>

        {/* Center Page Nav & Zoom (Desktop/Tablet) */}
        <div className="hidden md:flex items-center gap-1.5 bg-[#F1F3F6] dark:bg-[#191F2C] px-1.5 py-1 rounded-lg">
          <button
            onClick={() => jumpToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-[#121620] disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="number"
            min={1}
            max={pageCount}
            value={currentPage}
            onChange={(e) => jumpToPage(Number(e.target.value) || 1)}
            className="w-11 text-center text-xs font-mono tabular-nums bg-white dark:bg-[#121620] rounded py-1 border border-[#E4E7EC] dark:border-[#252C3B]"
          />
          <span className="text-xs text-[#5B6472] dark:text-[#94A3B8] font-mono tabular-nums pr-1">
            / {pageCount}
          </span>
          <div className="w-px h-4 bg-[#E4E7EC] dark:bg-[#252C3B] mx-1" />
          <button
            onClick={handleRotateCurrentPage}
            disabled={!pdfDoc || saving}
            title="Rotate current page 180°"
            aria-label="Rotate current page 180 degrees"
            className="w-7 h-7 flex items-center justify-center rounded text-[#DC2626] hover:bg-white dark:hover:bg-[#121620] disabled:opacity-35"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setScale((s) => Math.max(0.45, Number((s - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-[#121620]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono tabular-nums w-11 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => Math.min(2.6, Number((s + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="w-7 h-7 flex items-center justify-center rounded hover:bg-white dark:hover:bg-[#121620]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleFitWidth}
            title="Fit page width"
            className="px-2 h-7 text-[11px] font-medium rounded hover:bg-white dark:hover:bg-[#121620] text-[#5B6472] dark:text-[#94A3B8]"
          >
            Fit
          </button>
        </div>

        {/* Right Reader Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={toggleBookmark}
            title="Bookmark page"
            aria-label="Bookmark page"
            className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] ${
              isBookmarked ? 'text-[#DC2626] dark:text-[#EF4444]' : 'text-[#5B6472] dark:text-[#94A3B8]'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={() => setDarkReading((d) => !d)}
            title="Toggle dark reading mode"
            aria-label="Toggle dark reading mode"
            className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] ${
              darkReading ? 'text-[#DC2626] dark:text-[#EF4444]' : 'text-[#5B6472] dark:text-[#94A3B8]'
            }`}
          >
            {darkReading ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={handleReconstructCurrentPage}
            disabled={!pdfDoc || reconstructing}
            title="Read & reconstruct this page clearly in Black & White"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium bg-[#111827] dark:bg-white hover:bg-black dark:hover:bg-neutral-200 text-white dark:text-[#111827] rounded-lg whitespace-nowrap disabled:opacity-55"
          >
            {reconstructing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LayoutTemplate className="w-3.5 h-3.5" />
            )}
            {reconstructing ? 'Cleaning...' : 'Reconstruct'}
          </button>
          <button
            onClick={() => {
              const sel = window.getSelection()?.toString() || '';
              onAskAi(sel);
            }}
            title="Ask AI Assistant"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium bg-[#F1F3F6] dark:bg-[#191F2C] hover:bg-red-50 dark:hover:bg-red-950/40 text-[#DC2626] dark:text-[#F87171] rounded-lg whitespace-nowrap"
          >
            <Brain className="w-3.5 h-3.5" />
            AI
          </button>
          <button
            onClick={async () => {
              try {
                const bytes = await ensureSavedBytes();
                printPdfBytes(bytes);
              } catch (err) {
                onNotify('error', err instanceof Error ? err.message : 'Failed to prepare PDF for printing.');
              }
            }}
            title="Print PDF"
            aria-label="Print PDF"
            className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            onClick={async () => {
              try {
                const bytes = await ensureSavedBytes();
                const res = await shareOrDownloadFile(bytes, documentRecord.fileName);
                onNotify('success', res === 'shared' ? 'Shared PDF.' : 'Downloaded PDF.');
              } catch (err) {
                onNotify('error', err instanceof Error ? err.message : 'Share failed.');
              }
            }}
            title="Share PDF"
            aria-label="Share PDF"
            className="flex min-w-[38px] min-h-[38px] items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            onClick={toggleFullscreen}
            title="Fullscreen"
            aria-label="Toggle fullscreen"
            className="hidden sm:flex min-w-[38px] min-h-[38px] items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {annotations.length > 0 ? (
            <button
              onClick={() => handleSaveAnnotatedPdf(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg whitespace-nowrap disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save
            </button>
          ) : (
            <button
              onClick={async () => {
                try {
                  const bytes = await ensureSavedBytes();
                  downloadBytes(bytes, documentRecord.fileName);
                } catch (err) {
                  onNotify('error', err instanceof Error ? err.message : 'Download failed.');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}
        </div>
      </header>

      {/* Clear Unsaved Edits Banner for first-time users */}
      {annotations.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 shrink-0">
          <span>
            {annotations.length} unsaved edit{annotations.length === 1 ? '' : 's'} — tap <strong>Save</strong> to embed them permanently into this PDF.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAnnotations([])}
              className="px-2.5 py-1 rounded bg-white/80 dark:bg-[#191F2C] border border-amber-300 dark:border-amber-700 font-medium"
            >
              Discard
            </button>
            <button
              disabled={saving}
              onClick={() => handleSaveAnnotatedPdf(false)}
              className="px-3 py-1 rounded bg-[#DC2626] text-white font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Now'}
            </button>
          </div>
        </div>
      )}

      {/* Secondary Edit / Annotate / Sign / Redact Toolbar */}
      <div className="flex items-center justify-between gap-3 px-3 sm:px-4 h-11 bg-white dark:bg-[#121620] border-b border-[#E4E7EC] dark:border-[#252C3B] overflow-x-auto shrink-0">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'select', label: 'Select', icon: MousePointer2 },
              { id: 'text', label: 'Text', icon: Type },
              { id: 'highlight', label: 'Highlight', icon: Highlighter },
              { id: 'underline', label: 'Underline', icon: Underline },
              { id: 'draw', label: 'Draw', icon: PenTool },
              { id: 'rect', label: 'Box', icon: Square },
              { id: 'circle', label: 'Circle', icon: Circle },
              { id: 'redact', label: 'Redact', icon: ShieldOff },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTool(t.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  activeTool === t.id
                    ? 'bg-[#DC2626] text-white'
                    : 'text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
          <div className="w-px h-5 bg-[#E4E7EC] dark:bg-[#252C3B] mx-1 shrink-0" />
          <button
            type="button"
            onClick={handleRotateCurrentPage}
            disabled={!pdfDoc || saving}
            title="Rotate current page 180°"
            aria-label="Rotate current page 180 degrees"
            className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-md whitespace-nowrap shrink-0 text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
            Rotate 180°
          </button>
          <div className="w-px h-5 bg-[#E4E7EC] dark:bg-[#252C3B] mx-1 shrink-0" />
          <label className="relative inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-md text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] whitespace-nowrap shrink-0 cursor-pointer overflow-hidden">
            <ImagePlus className="w-3.5 h-3.5" />
            Image
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageInsert}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>
          <button
            onClick={() => setSigOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-md text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] whitespace-nowrap shrink-0"
          >
            <Signature className="w-3.5 h-3.5" />
            Sign
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTool === 'text' && (
            <select
              value={textSize}
              onChange={(e) => setTextSize(Number(e.target.value))}
              className="text-xs bg-[#F1F3F6] dark:bg-[#191F2C] rounded px-1.5 py-1 tabular-nums"
            >
              <option value={10}>10pt</option>
              <option value={12}>12pt</option>
              <option value={14}>14pt</option>
              <option value={18}>18pt</option>
              <option value={24}>24pt</option>
            </select>
          )}
          <div className="flex items-center gap-1">
            {['#DC2626', '#111827', '#2563EB', '#059669'].map((col) => (
              <button
                key={col}
                onClick={() => setActiveColor(col)}
                className={`w-5 h-5 rounded-full border-2 ${
                  activeColor === col ? 'border-[#DC2626] ring-1 ring-[#DC2626]/40 scale-110' : 'border-white dark:border-[#121620]'
                }`}
                style={{ backgroundColor: col }}
                aria-label={`Color ${col}`}
              />
            ))}
          </div>
          {annotations.length > 0 && (
            <>
              <button
                onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                title="Undo last edit"
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setAnnotations([])}
                title="Discard unsaved edits"
                className="w-7 h-7 flex items-center justify-center rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Reading progress hairline */}
      <div className="h-[2px] w-full bg-[#EAECEF] dark:bg-[#1A202D] shrink-0">
        <div
          className="h-full bg-[#DC2626] dark:bg-[#EF4444] transition-all duration-200"
          style={{ width: `${pageCount > 0 ? Math.min(100, (currentPage / pageCount) * 100) : 0}%` }}
        />
      </div>

      {/* Main Content Body */}
      <div className="flex flex-1 min-h-0 relative">
        {/* Sidebar: Thumbnails / Bookmarks / Search */}
        {showSidebar && (
          <aside className="w-60 bg-white dark:bg-[#121620] border-r border-[#E4E7EC] dark:border-[#252C3B] flex flex-col shrink-0 z-20 absolute lg:relative inset-y-0 left-0 shadow-lg lg:shadow-none">
            <div className="flex items-center gap-1 p-2 border-b border-[#E4E7EC] dark:border-[#252C3B]">
              {(
                [
                  { id: 'thumbs', label: 'Pages' },
                  { id: 'bookmarks', label: 'Saved' },
                  { id: 'search', label: 'Search' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => setSidebarTab(st.id)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    sidebarTab === st.id
                      ? 'bg-[#F1F3F6] dark:bg-[#191F2C] text-[#111827] dark:text-[#F1F5F9]'
                      : 'text-[#5B6472] dark:text-[#94A3B8]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
              <button
                onClick={() => setShowSidebar(false)}
                aria-label="Close sidebar"
                className="lg:hidden p-1.5 rounded-md text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {sidebarTab === 'thumbs' &&
                Array.from({ length: pageCount }, (_, i) => i + 1).map((num) => (
                  <button
                    key={num}
                    onClick={() => {
                      jumpToPage(num);
                      if (window.innerWidth < 1024) setShowSidebar(false);
                    }}
                    className={`w-full flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
                      currentPage === num
                        ? 'border-[#DC2626] bg-red-50/50 dark:bg-red-950/30'
                        : 'border-transparent hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]'
                    }`}
                  >
                    {thumbs[num] ? (
                      <img
                        src={thumbs[num]}
                        alt={`Page ${num}`}
                        className="w-28 rounded border border-[#E4E7EC] dark:border-[#252C3B] bg-white"
                      />
                    ) : (
                      <div className="w-28 h-36 rounded border border-[#E4E7EC] dark:border-[#252C3B] bg-[#F8F9FB] dark:bg-[#0F1115] flex items-center justify-center text-xs text-[#94A3B8] tabular-nums">
                        {num}
                      </div>
                    )}
                    <span className="text-[11px] font-mono tabular-nums text-[#5B6472] dark:text-[#94A3B8]">
                      Page {num}
                    </span>
                  </button>
                ))}

              {sidebarTab === 'bookmarks' && (
                <div className="space-y-1.5">
                  {(documentRecord.bookmarks || []).length === 0 ? (
                    <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] p-2 text-center">
                      No bookmarks yet. Tap the bookmark icon in the toolbar to save pages.
                    </p>
                  ) : (
                    (documentRecord.bookmarks || []).map((p) => (
                      <button
                        key={p}
                        onClick={() => jumpToPage(p)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
                      >
                        <span className="flex items-center gap-2">
                          <Bookmark className="w-3.5 h-3.5 text-[#DC2626]" fill="currentColor" />
                          Page {p}
                        </span>
                        <span className="text-[#94A3B8]">Jump</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {sidebarTab === 'search' && (
                <div className="space-y-3">
                  <form onSubmit={runSearch} className="relative">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Find in PDF..."
                      className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626]"
                    />
                  </form>
                  {searching && (
                    <div className="flex items-center gap-2 text-xs text-[#5B6472] px-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Searching pages...
                    </div>
                  )}
                  {!searching && searchResults.length === 0 && searchQuery && (
                    <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] px-1">No matches found.</p>
                  )}
                  <div className="space-y-1.5">
                    {searchResults.map((m) => (
                      <button
                        key={m.page}
                        onClick={() => jumpToPage(m.page)}
                        className="w-full text-left p-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0F1115] hover:border-[#DC2626]/50 border border-[#E4E7EC] dark:border-[#252C3B] space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] font-medium">
                          <span>Page {m.page}</span>
                          <span className="font-mono text-[#DC2626] dark:text-[#EF4444] tabular-nums">
                            {m.count} match{m.count === 1 ? '' : 'es'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] line-clamp-3">
                          {m.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Scrollable PDF Viewport */}
        <main className="flex-1 overflow-auto p-5 sm:p-8 space-y-7 pdf-desk-bg">
          {passwordNeeded ? (
            <div className="max-w-sm mx-auto mt-16 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-6 space-y-4 text-center">
              <Lock className="w-7 h-7 text-[#DC2626] mx-auto" />
              <div>
                <h2 className="text-base font-semibold">Password Required</h2>
                <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1">
                  Enter the password to view this protected PDF.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadDoc(currentBytes, passwordInput);
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Document password"
                  className="w-full px-3 py-2 text-sm bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg"
                >
                  Unlock & Open
                </button>
              </form>
            </div>
          ) : loadError ? (
            <div className="max-w-md mx-auto mt-16 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-6 text-center space-y-2">
              <h2 className="text-base font-semibold">Unable to open PDF</h2>
              <p className="text-xs text-red-600 dark:text-red-400">{loadError}</p>
            </div>
          ) : !pdfDoc ? (
            <div className="flex flex-col items-center justify-center h-64 gap-3 text-sm text-[#5B6472]">
              <Loader2 className="w-6 h-6 animate-spin text-[#DC2626]" />
              Rendering document...
            </div>
          ) : (
            Array.from({ length: pageCount }, (_, i) => i + 1).map((num) => (
              <PdfPageCanvas
                key={num}
                pdfDoc={pdfDoc}
                pageNumber={num}
                scale={scale}
                darkReading={darkReading}
                activeTool={activeTool}
                activeColor={activeColor}
                textSize={textSize}
                annotations={annotations}
                onAddAnnotation={(ann) => {
                  setAnnotations((prev) => [...prev, ann]);
                  if (ann.type === 'text') setActiveTool('select');
                }}
                onUpdateAnnotation={(id, patch) =>
                  setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
                }
                onRemoveAnnotation={(id) => setAnnotations((prev) => prev.filter((a) => a.id !== id))}
                onVisible={handleVisiblePage}
              />
            ))
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Reader Bar */}
      <div className="flex md:hidden items-center justify-between px-4 h-12 bg-white dark:bg-[#121620] border-t border-[#E4E7EC] dark:border-[#252C3B] pb-safe shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => jumpToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="w-9 h-9 flex items-center justify-center rounded-lg disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums">
            {currentPage} / {pageCount}
          </span>
          <button
            onClick={() => jumpToPage(currentPage + 1)}
            disabled={currentPage >= pageCount}
            className="w-9 h-9 flex items-center justify-center rounded-lg disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleRotateCurrentPage}
            disabled={!pdfDoc || saving}
            aria-label="Rotate current page 180 degrees"
            title="Rotate page 180°"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#DC2626] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
          </button>
          <button
            onClick={handleReconstructCurrentPage}
            disabled={!pdfDoc || reconstructing}
            aria-label="Reconstruct page clearly"
            title="Reconstruct page in clean B&W"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#111827] dark:text-white disabled:opacity-50"
          >
            {reconstructing ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" />
            ) : (
              <LayoutTemplate className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => {
              const sel = window.getSelection()?.toString() || '';
              onAskAi(sel);
            }}
            aria-label="Ask AI"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#DC2626]"
          >
            <Brain className="w-4 h-4" />
          </button>
          <button
            onClick={handleFitWidth}
            className="px-2 h-8 text-[11px] font-medium rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
          >
            Fit
          </button>
          <button
            onClick={() => setScale((s) => Math.max(0.42, Number((s - 0.12).toFixed(2))))}
            className="w-8 h-8 flex items-center justify-center rounded-lg"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums">{Math.round(scale * 100)}%</span>
          <button
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.12).toFixed(2))))}
            className="w-8 h-8 flex items-center justify-center rounded-lg"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      <SignatureModal
        open={sigOpen}
        onClose={() => setSigOpen(false)}
        onConfirm={handleSignatureConfirm}
      />

      <ReconstructEditorModal
        open={Boolean(reconstructEditorState)}
        originalImageUrl={reconstructEditorState?.originalUrl || ''}
        initialDoc={reconstructEditorState?.doc || null}
        onClose={() => setReconstructEditorState(null)}
        onSaveToLibrary={async (pdfTitle, bytes) => {
          if (onSaveNewPdf) {
            await onSaveNewPdf(pdfTitle, bytes, 'scanned');
            onNotify('success', `Saved reconstructed PDF "${pdfTitle}" to your Library.`);
          } else {
            await onSaveBytes(bytes, 1);
            setCurrentBytes(bytes);
            onNotify('success', 'Saved reconstructed PDF.');
          }
        }}
        onNotify={onNotify}
      />
    </div>
  );
}
