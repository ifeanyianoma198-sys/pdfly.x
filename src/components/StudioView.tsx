import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Lock,
  Magnet,
  Maximize2,
  Monitor,
  MoreHorizontal,
  Palette,
  PanelRight,
  Plus,
  Redo2,
  RefreshCw,
  Ruler,
  ScanText,
  Send,
  Share2,
  Shapes,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  makeId,
  STUDIO_CANVAS_PRESETS,
  STUDIO_COLOR_SWATCHES,
  STUDIO_GRADIENT_PRESETS,
  type StudioLayer,
  type StudioPage,
  type StudioProject,
  type StudioShapeKind,
} from '../types/studio';
import {
  deleteStudioProject,
  listStudioProjects,
  saveStudioProject,
} from '../lib/studioStorage';
import {
  createBlankStudioProject,
  createDefaultImageLayer,
  createDefaultShapeLayer,
  createDefaultTextLayer,
  createProjectFromCatalogTemplate,
  createProjectFromFeatured,
  getAllCatalogTemplates,
  STUDIO_FEATURED_TEMPLATES,
} from '../lib/studioTemplates';
import {
  exportProjectToPdfBytes,
  importImageToStudioProject,
  importPdfToStudioProject,
  renderPageToCanvas,
} from '../lib/studioRenderer';
import {
  renderPosterPreviewDataUrl,
  runStudioAiAgent,
} from '../lib/studioAiAgent';
import { useLanguage } from '../lib/LanguageContext';
import { getUiPatch } from '../lib/i18nUiPatch';
import { StudioCanvasStage } from './StudioCanvasStage';
import { normalizeImageFileToDataUrl } from '../lib/pdfTools';
import { StudioPropertiesPanel } from './StudioPropertiesPanel';

type DrawerTab =
  | 'templates'
  | 'text'
  | 'elements'
  | 'media'
  | 'background'
  | 'layers'
  | 'ai'
  | 'projects'
  | 'style';

const SHAPE_OPTIONS: Array<{ id: StudioShapeKind; label: string }> = [
  { id: 'rect', label: 'Square' },
  { id: 'rounded-rect', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'star', label: 'Star' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'heart', label: 'Heart' },
  { id: 'arrow-right', label: 'Arrow' },
  { id: 'line', label: 'Line' },
  { id: 'frame', label: 'Frame' },
  { id: 'badge', label: 'Badge' },
];

const EXPORT_SIZES = [
  { id: 'original', label: 'Original Size', widthPt: 0, heightPt: 0 },
  { id: 'a4-p', label: 'A4 Portrait (Print)', widthPt: 595, heightPt: 842 },
  { id: 'a4-l', label: 'A4 Landscape', widthPt: 842, heightPt: 595 },
  { id: 'a5-p', label: 'A5 Flyer (Print)', widthPt: 420, heightPt: 595 },
  { id: 'a3-p', label: 'A3 Poster (Print)', widthPt: 842, heightPt: 1191 },
];

interface StudioViewProps {
  initialProject: StudioProject;
  isAuthenticated?: boolean;
  onRequireAuth?: () => void;
  onBack: () => void;
  onProjectChange?: (projectId: string) => void;
  onProjectSaved?: (project: StudioProject) => void;
  onSaveToLibrary: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onSendPosterToChat?: (payload: {
    title: string;
    dataUrl: string;
    mimeType: string;
    projectId: string;
    summary: string;
  }) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface StudioAiChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  previewDataUrl?: string;
  isError?: boolean;
  warning?: string;
}

function ScrollDownPanel({
  children,
  className = '',
  scrollKey,
  rotated90 = false,
  onPullDownClose,
}: {
  children: React.ReactNode;
  className?: string;
  scrollKey?: string;
  rotated90?: boolean;
  onPullDownClose?: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const dragRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startScrollTop: number;
    moved: boolean;
    pullingClose: boolean;
    pullDist: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startScrollTop: 0,
    moved: false,
    pullingClose: false,
    pullDist: 0,
  });
  const suppressClickRef = useRef(false);
  const [pullOffset, setPullOffset] = useState(0);

  const checkScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setHasMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 18);
  }, []);

  useEffect(() => {
    checkScroll();
    const el = ref.current;
    if (!el) return;
    const id = window.setTimeout(checkScroll, 120);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkScroll) : null;
    ro?.observe(el);
    return () => {
      window.clearTimeout(id);
      ro?.disconnect();
    };
  }, [checkScroll, scrollKey, children]);

  const scrollDownMore = () => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ top: Math.max(180, el.clientHeight * 0.65), behavior: 'smooth' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('input, textarea, select, [role="slider"], [data-no-drag]')
    ) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScrollTop: el.scrollTop,
      moved: false,
      pullingClose: false,
      pullDist: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const el = ref.current;
    if (!d.active || !el) return;
    const dsx = e.clientX - d.startClientX;
    const dsy = e.clientY - d.startClientY;
    // Local vertical drag delta (accounts for CSS 90deg clockwise rotation)
    const localDy = rotated90 ? -dsx : dsy;
    if (Math.abs(localDy) > 6) {
      d.moved = true;
    }
    if (!d.moved) return;

    // Pulling down when already at the very top slides the panel/sheet down to close
    if (onPullDownClose && d.startScrollTop <= 2 && localDy > 0) {
      d.pullingClose = true;
      d.pullDist = localDy;
      setPullOffset(Math.min(180, localDy));
      return;
    }

    // Smooth touch/mouse drag scrolling anywhere on the panel (especially vital in rotated90 mode)
    el.scrollTop = d.startScrollTop - localDy;
  };

  const handlePointerEnd = () => {
    const d = dragRef.current;
    if (!d.active) return;
    const shouldClose = d.pullingClose && d.pullDist > 78;
    if (d.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    d.active = false;
    d.moved = false;
    d.pullingClose = false;
    d.pullDist = 0;
    setPullOffset(0);
    if (shouldClose && onPullDownClose) {
      onPullDownClose();
    }
  };

  return (
    <div
      className="relative flex-1 min-h-0 flex flex-col"
      style={{
        transform: pullOffset > 0 ? `translate3d(0, ${pullOffset * 0.65}px, 0)` : undefined,
        transition: pullOffset > 0 ? 'none' : 'transform 200ms cubic-bezier(0.22,1,0.36,1)',
      }}
    >
      <div
        ref={ref}
        onScroll={checkScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={`flex-1 overflow-y-auto overscroll-contain touch-none select-none cursor-grab active:cursor-grabbing ${className}`}
      >
        {children}
      </div>
      {hasMoreBelow && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#151A24] via-[#151A24]/85 to-transparent flex items-end justify-center pb-2 z-10">
          <button
            type="button"
            onClick={scrollDownMore}
            className="pointer-events-auto inline-flex items-center gap-1 px-3 h-7 rounded-full bg-[#1F2737]/95 hover:bg-[#293349] border border-white/15 text-[10px] font-semibold text-gray-200 shadow-lg backdrop-blur-md active:scale-95"
          >
            <ChevronDown className="w-3.5 h-3.5 text-[#F87171] pdfly-scroll-bounce" />
            Scroll down
          </button>
        </div>
      )}
    </div>
  );
}

export function StudioView({
  initialProject,
  isAuthenticated = true,
  onRequireAuth,
  onBack,
  onProjectChange,
  onProjectSaved,
  onSaveToLibrary,
  onSendPosterToChat,
  onNotify,
}: StudioViewProps) {
  const { ext, resolvedLanguage } = useLanguage();
  const ui = getUiPatch(resolvedLanguage);
  const [project, setProject] = useState<StudioProject>(initialProject);
  const [historyPast, setHistoryPast] = useState<StudioProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.45);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // Poster-editor-only view state: ALWAYS desktop PC layout on PC; auto-rotates to landscape PC View on mobile even if auto-rotation is locked
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const isMobileViewport = Math.min(viewport.w, viewport.h) < 768 || viewport.w < 1024;
  const isPortraitViewport = viewport.w < viewport.h;
  const [mobilePosterMode, setMobilePosterMode] = useState<'pc' | 'mobile'>('pc');
  const pcHorizontal = !isMobileViewport || mobilePosterMode === 'pc';
  // Force CSS 90deg clockwise landscape rotation on portrait phones even when OS auto-rotation is locked
  const forceLandscapeRotate = isMobileViewport && mobilePosterMode === 'pc' && isPortraitViewport;

  const [showDesktopProps, setShowDesktopProps] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [canvasDragOver, setCanvasDragOver] = useState(false);

  // Track screen size / orientation changes and request native landscape lock on mobile PWAs when supported
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setFitRequestToken((n) => n + 1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !isMobileViewport) return;
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (mobilePosterMode === 'pc') {
      orientation?.lock?.('landscape').catch(() => {});
    } else {
      orientation?.unlock?.();
    }
    const timer = window.setTimeout(() => setFitRequestToken((n) => n + 1), 80);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isMobileViewport, mobilePosterMode]);

  useEffect(() => {
    return () => {
      const orientation = (typeof window !== 'undefined' ? window.screen?.orientation : undefined) as
        | (ScreenOrientation & { unlock?: () => void })
        | undefined;
      orientation?.unlock?.();
    };
  }, []);

  // Tool Panels & Toggles (closed on narrow phones so the canvas fills width horizontally beside the left rail)
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return null;
    return 'templates';
  });
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetClosing, setMobileSheetClosing] = useState(false);
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isSheetDragging, setIsSheetDragging] = useState(false);
  const sheetDragStartRef = useRef<{
    y: number;
    lastY: number;
    lastTime: number;
    vy: number;
    active: boolean;
  }>({ y: 0, lastY: 0, lastTime: 0, vy: 0, active: false });
  const railDragRef = useRef<{ active: boolean; startX: number; startY: number; startScroll: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    startScroll: 0,
    moved: false,
  });
  const [styleFocusSection, setStyleFocusSection] = useState<string | null>(null);
  const [styleFocusToken, setStyleFocusToken] = useState(0);
  const [fitRequestToken, setFitRequestToken] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const [showRulers, setShowRulers] = useState(false);
  const [smartSnap, setSmartSnap] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<string>('All');
  const [savedProjects, setSavedProjects] = useState<StudioProject[]>([]);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);

  // Export state
  const [exportFormat, setExportFormat] = useState<'pdf' | 'pdf-print' | 'png' | 'jpg'>('png');
  const [exportScale, setExportScale] = useState<1 | 2 | 3>(2);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exportSizeId, setExportSizeId] = useState('original');

  // AI Designer Agent state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiStatusText, setAiStatusText] = useState('');
  const [aiLastPrompt, setAiLastPrompt] = useState('');
  const [aiChat, setAiChat] = useState<StudioAiChatEntry[]>([]);
  const [sendingToChat, setSendingToChat] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [aiPalettes, setAiPalettes] = useState<
    Array<{ name: string; bgStart: string; bgEnd: string; accent: string; text: string; muted: string }>
  >([]);
  const [aiTips, setAiTips] = useState('');
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [clipboardLayer, setClipboardLayer] = useState<StudioLayer | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const catalogTemplates = useMemo(() => getAllCatalogTemplates(), []);

  const activePage: StudioPage =
    project.pages.find((p) => p.id === project.activePageId) || project.pages[0];
  const selectedLayer = activePage.layers.find((l) => l.id === selectedId) || null;

  // Load saved custom fonts into document.fonts
  useEffect(() => {
    if (!project.customFonts?.length) return;
    for (const cf of project.customFonts) {
      const ff = new FontFace(cf.name, `url(${cf.dataUrl})`);
      ff.load()
        .then((loaded) => {
          document.fonts.add(loaded);
        })
        .catch(() => {});
    }
  }, [project.customFonts]);

  // Autosave debounced to IndexedDB (and optional cloud sync callback)
  const cloudSyncTimerRef = useRef<number | null>(null);
  useEffect(() => {
    setSaveStatus('saving');
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveStudioProject(project)
        .then(() => setSaveStatus('saved'))
        .catch(() => setSaveStatus('saved'));
      onProjectChange?.(project.id);
    }, 450);

    if (onProjectSaved) {
      if (cloudSyncTimerRef.current !== null) window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = window.setTimeout(() => {
        onProjectSaved(project);
      }, 1500);
    }

    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      if (cloudSyncTimerRef.current !== null) window.clearTimeout(cloudSyncTimerRef.current);
    };
  }, [onProjectChange, onProjectSaved, project]);

  // Load saved projects when Projects tab opens
  const refreshSavedProjects = useCallback(async () => {
    try {
      const list = await listStudioProjects();
      setSavedProjects(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (drawerTab === 'projects') refreshSavedProjects();
  }, [drawerTab, refreshSavedProjects]);

  const commitChange = useCallback(
    (updater: (prev: StudioProject) => StudioProject, recordHistory = true) => {
      setProject((prev) => {
        if (recordHistory) {
          setHistoryPast((p) => [...p.slice(-29), prev]);
          setHistoryFuture([]);
        }
        return { ...updater(prev), updatedAt: Date.now() };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (!past.length) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [project, ...f.slice(0, 29)]);
      setProject(previous);
      return past.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (!future.length) return future;
      const next = future[0];
      setHistoryPast((p) => [...p.slice(-29), project]);
      setProject(next);
      return future.slice(1);
    });
  }, [project]);

  // Desktop Keyboard Shortcuts (Undo, Redo, Delete, Copy/Paste, Duplicate, Nudge, Zoom, Layer Order, Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setSelectedId(null);
        return;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        e.preventDefault();
        setZoom((z) => Number(Math.min(2.5, z + 0.1).toFixed(2)));
        return;
      }
      if (mod && key === '-') {
        e.preventDefault();
        setZoom((z) => Number(Math.max(0.15, z - 0.1).toFixed(2)));
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        setFitRequestToken((n) => n + 1);
        return;
      }
      if (mod && key === 'd' && selectedLayer) {
        e.preventDefault();
        const copy: StudioLayer = {
          ...structuredClone(selectedLayer),
          id: makeId('lyr'),
          name: `${selectedLayer.name} copy`,
          x: selectedLayer.x + 28,
          y: selectedLayer.y + 28,
        };
        commitChange((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === prev.activePageId ? { ...p, layers: [...p.layers, copy] } : p
          ),
        }));
        setSelectedId(copy.id);
        return;
      }
      if (mod && e.key === ']' && selectedId) {
        e.preventDefault();
        commitChange((prev) => ({
          ...prev,
          pages: prev.pages.map((p) => {
            if (p.id !== prev.activePageId) return p;
            const arr = [...p.layers];
            const idx = arr.findIndex((l) => l.id === selectedId);
            if (idx < 0 || idx === arr.length - 1) return p;
            const [item] = arr.splice(idx, 1);
            arr.splice(idx + 1, 0, item);
            return { ...p, layers: arr };
          }),
        }));
        return;
      }
      if (mod && e.key === '[' && selectedId) {
        e.preventDefault();
        commitChange((prev) => ({
          ...prev,
          pages: prev.pages.map((p) => {
            if (p.id !== prev.activePageId) return p;
            const arr = [...p.layers];
            const idx = arr.findIndex((l) => l.id === selectedId);
            if (idx <= 0) return p;
            const [item] = arr.splice(idx, 1);
            arr.splice(idx - 1, 0, item);
            return { ...p, layers: arr };
          }),
        }));
        return;
      }
      if (mod && key === 'c' && selectedLayer) {
        setClipboardLayer(structuredClone(selectedLayer));
        onNotify('info', 'Layer copied.');
        return;
      }
      if (mod && key === 'v' && clipboardLayer) {
        const clone: StudioLayer = {
          ...structuredClone(clipboardLayer),
          id: makeId('lyr'),
          x: clipboardLayer.x + 28,
          y: clipboardLayer.y + 28,
          name: `${clipboardLayer.name} copy`,
        };
        commitChange((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === prev.activePageId ? { ...p, layers: [...p.layers, clone] } : p
          ),
        }));
        setSelectedId(clone.id);
        return;
      }
      if (
        selectedLayer &&
        !selectedLayer.locked &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commitChange(
          (prev) => ({
            ...prev,
            pages: prev.pages.map((p) =>
              p.id === prev.activePageId
                ? {
                    ...p,
                    layers: p.layers.map((l) =>
                      l.id === selectedLayer.id ? { ...l, x: l.x + dx, y: l.y + dy } : l
                    ),
                  }
                : p
            ),
          }),
          false
        );
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        commitChange((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === prev.activePageId
              ? { ...p, layers: p.layers.filter((l) => l.id !== selectedId) }
              : p
          ),
        }));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clipboardLayer, commitChange, handleRedo, handleUndo, onNotify, selectedId, selectedLayer]);

  const updateLayer = useCallback(
    (id: string, patch: Partial<StudioLayer>, recordHistory = false) => {
      if (Object.keys(patch).length === 0 && recordHistory) {
        setHistoryPast((p) => [...p.slice(-29), project]);
        setHistoryFuture([]);
        return;
      }
      commitChange(
        (prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === prev.activePageId
              ? { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }
              : p
          ),
        }),
        recordHistory
      );
    },
    [commitChange, project]
  );

  const addLayer = (layer: StudioLayer) => {
    commitChange((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === prev.activePageId ? { ...p, layers: [...p.layers, layer] } : p
      ),
    }));
    setSelectedId(layer.id);
  };

  const duplicateLayer = (id: string) => {
    const src = activePage.layers.find((l) => l.id === id);
    if (!src) return;
    const copy: StudioLayer = {
      ...structuredClone(src),
      id: makeId('lyr'),
      name: `${src.name} copy`,
      x: src.x + 28,
      y: src.y + 28,
    };
    addLayer(copy);
  };

  const deleteLayer = (id: string) => {
    commitChange((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === prev.activePageId ? { ...p, layers: p.layers.filter((l) => l.id !== id) } : p
      ),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const moveLayerOrder = (id: string, dir: 'forward' | 'backward' | 'front' | 'back') => {
    commitChange((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => {
        if (p.id !== prev.activePageId) return p;
        const arr = [...p.layers];
        const i = arr.findIndex((l) => l.id === id);
        if (i < 0) return p;
        const [item] = arr.splice(i, 1);
        if (dir === 'front') arr.push(item);
        else if (dir === 'back') arr.unshift(item);
        else if (dir === 'forward') arr.splice(Math.min(arr.length, i + 1), 0, item);
        else arr.splice(Math.max(0, i - 1), 0, item);
        return { ...p, layers: arr };
      }),
    }));
  };

  const updateBackground = (patch: Partial<StudioPage['background']>, recordHistory = true) => {
    commitChange(
      (prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === prev.activePageId ? { ...p, background: { ...p.background, ...patch } } : p
        ),
      }),
      recordHistory
    );
  };

  const addPage = () => {
    const newPage: StudioPage = {
      id: makeId('page'),
      name: `Page ${project.pages.length + 1}`,
      background: { type: 'solid', color: '#FFFFFF' },
      layers: [],
    };
    commitChange((prev) => ({
      ...prev,
      pages: [...prev.pages, newPage],
      activePageId: newPage.id,
    }));
    setSelectedId(null);
  };

  const duplicatePage = (pageId: string) => {
    const src = project.pages.find((p) => p.id === pageId);
    if (!src) return;
    const copy: StudioPage = {
      ...structuredClone(src),
      id: makeId('page'),
      name: `${src.name} copy`,
      layers: src.layers.map((l) => ({ ...l, id: makeId('lyr') })),
    };
    const idx = project.pages.findIndex((p) => p.id === pageId);
    commitChange((prev) => {
      const pages = [...prev.pages];
      pages.splice(idx + 1, 0, copy);
      return { ...prev, pages, activePageId: copy.id };
    });
  };

  const deletePage = (pageId: string) => {
    if (project.pages.length <= 1) {
      onNotify('info', 'A design must have at least one page.');
      return;
    }
    commitChange((prev) => {
      const pages = prev.pages.filter((p) => p.id !== pageId);
      const nextActive = prev.activePageId === pageId ? pages[0].id : prev.activePageId;
      return { ...prev, pages, activePageId: nextActive };
    });
    setSelectedId(null);
  };

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => (typeof r.result === 'string' ? resolve(r.result) : reject(new Error('Read failed')));
      r.onerror = () => reject(new Error('Could not read file.'));
      r.readAsDataURL(file);
    });

  const normalizeStudioImageFile = async (file: File) => {
    const normalized = await normalizeImageFileToDataUrl(file, 4096, 'png');
    return normalized.dataUrl;
  };

  const measureImage = (src: string) =>
    new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || img.width || 0, height: img.naturalHeight || img.height || 0 });
      img.onerror = () => resolve({ width: 0, height: 0 });
      img.src = src;
    });

  const handleUploadImageLayer = async (file: File) => {
    try {
      const src = await normalizeStudioImageFile(file);
      const dims = await measureImage(src);
      addLayer(
        createDefaultImageLayer(
          src,
          project.width,
          project.height,
          file.name.replace(/\.[^.]+$/, ''),
          dims.width || undefined,
          dims.height || undefined
        )
      );
      onNotify('success', 'Image added as editable layer.');
    } catch {
      onNotify('error', 'Could not load that image.');
    }
  };

  const handleReplaceImage = async (file: File) => {
    if (!selectedId) return;
    try {
      const src = await normalizeStudioImageFile(file);
      const dims = await measureImage(src);
      const current = activePage.layers.find((l) => l.id === selectedId);
      const patch: Partial<StudioLayer> = {
        src,
        naturalWidth: dims.width || undefined,
        naturalHeight: dims.height || undefined,
        cropZoom: 1,
        cropX: 0,
        cropY: 0,
        fit: current?.fit || 'contain',
      };
      if (current && dims.width > 0 && dims.height > 0) {
        const boxMaxW = Math.min(project.width * 0.85, Math.max(current.width, project.width * 0.52));
        const boxMaxH = Math.min(project.height * 0.85, Math.max(current.height, project.height * 0.45));
        const s = Math.min(boxMaxW / dims.width, boxMaxH / dims.height);
        const nw = Math.max(60, Math.round(dims.width * s));
        const nh = Math.max(60, Math.round(dims.height * s));
        patch.width = nw;
        patch.height = nh;
        patch.x = Math.round(current.x + (current.width - nw) / 2);
        patch.y = Math.round(current.y + (current.height - nh) / 2);
      }
      updateLayer(selectedId, patch, true);
      onNotify('success', 'Image replaced.');
    } catch {
      onNotify('error', 'Could not replace image.');
    }
  };

  const handleUploadBgImage = async (file: File) => {
    try {
      const src = await normalizeStudioImageFile(file);
      updateBackground({ type: 'image', imageUrl: src, imageOpacity: 1, imageBlur: 0 });
      onNotify('success', 'Background image updated.');
    } catch {
      onNotify('error', 'Could not load background image.');
    }
  };

  const handleUploadCustomFont = async (file: File) => {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const name = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^\w\- ]/g, '').trim() || 'CustomFont';
      const ff = new FontFace(name, `url(${dataUrl})`);
      const loaded = await ff.load();
      document.fonts.add(loaded);
      commitChange((prev) => ({
        ...prev,
        customFonts: [...(prev.customFonts || []), { name, dataUrl }],
      }));
      if (selectedLayer?.type === 'text' && selectedLayer.textStyle) {
        updateLayer(selectedLayer.id, { textStyle: { ...selectedLayer.textStyle, fontFamily: `"${name}", sans-serif` } }, true);
      }
      onNotify('success', `Font "${name}" added!`);
    } catch {
      onNotify('error', 'Could not load that font file.');
    }
  };

  const handleImportExistingPosterOrPdf = async (file: File) => {
    setImporting(true);
    try {
      const next =
        file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
          ? await importPdfToStudioProject(file)
          : await importImageToStudioProject(file);
      setProject(next);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedId(null);
      onNotify(
        'success',
        /\.pdf$/i.test(file.name)
          ? 'PDF imported with editable text layers.'
          : 'Poster imported and photos are automatically oriented upright.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to import file.');
    } finally {
      setImporting(false);
    }
  };

  const handleOcrCurrentPoster = async () => {
    const bgUrl = activePage.background.imageUrl;
    if (!bgUrl) {
      onNotify('info', 'Import a flattened poster image as the background first.');
      return;
    }
    setOcrBusy(true);
    try {
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(bgUrl, 'eng');
      const lines = (result.data as { lines?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }> }).lines || [];
      const img = new Image();
      img.src = bgUrl;
      await new Promise((res) => {
        img.onload = res;
        img.onerror = res;
      });
      const sx = project.width / Math.max(1, img.width || project.width);
      const sy = project.height / Math.max(1, img.height || project.height);
      const newLayers: StudioLayer[] = [];
      for (const ln of lines.slice(0, 30)) {
        const clean = ln.text.trim();
        if (!clean || clean.length < 2) continue;
        const x = Math.max(0, Math.round(ln.bbox.x0 * sx));
        const y = Math.max(0, Math.round(ln.bbox.y0 * sy));
        const w = Math.max(80, Math.round((ln.bbox.x1 - ln.bbox.x0) * sx) + 20);
        const h = Math.max(28, Math.round((ln.bbox.y1 - ln.bbox.y0) * sy) + 8);
        newLayers.push({
          id: makeId('txt'),
          name: clean.slice(0, 22),
          type: 'text',
          x,
          y,
          width: Math.min(project.width - x, w),
          height: h,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: clean,
          textStyle: {
            fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
            fontSize: Math.max(14, Math.min(96, Math.round(h * 0.72))),
            fontWeight: 700,
            italic: false,
            underline: false,
            color: '#111827',
            align: 'left',
            letterSpacing: 0,
            lineHeight: 1.15,
            bgColor: 'rgba(255,255,255,0.88)',
            bgPadding: 4,
            bgRadius: 4,
          },
        });
      }
      if (!newLayers.length) {
        onNotify('info', 'No readable text detected in this image.');
        return;
      }
      commitChange((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === prev.activePageId ? { ...p, layers: [...p.layers, ...newLayers] } : p
        ),
      }));
      onNotify('success', `Extracted ${newLayers.length} editable text layers.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'OCR extraction failed.');
    } finally {
      setOcrBusy(false);
    }
  };

  // Real AI Graphic Designer Agent (generates & edits live poster layers directly + renders preview image)
  const runAiDesignTurn = async (promptOverride?: string, mode: 'create' | 'edit' | 'auto' = 'auto') => {
    if (!isAuthenticated) {
      onNotify('info', ext.studioAuthBanner);
      onRequireAuth?.();
      return;
    }
    const q = (promptOverride ?? aiPrompt).trim();
    if (!q) {
      onNotify('info', ext.studioPromptPlaceholder);
      return;
    }
    setAiLastPrompt(q);
    if (!promptOverride) setAiPrompt('');
    setAiBusy(mode === 'create' ? 'poster' : 'edit');
    setAiStatusText(ext.aiPlanningDesign);
    const userEntry: StudioAiChatEntry = { id: makeId('u'), role: 'user', text: q };
    setAiChat((prev) => [...prev, userEntry]);

    try {
      const result = await runStudioAiAgent({
        prompt: q,
        project,
        activePage,
        mode,
        history: aiChat.slice(-6).map((m) => ({ role: m.role, content: m.text })),
        language: resolvedLanguage,
        onStatus: (msg) => setAiStatusText(msg),
      });

      commitChange((prev) => ({
        ...prev,
        title: result.nextTitle || prev.title,
        pages: prev.pages.map((p) => (p.id === prev.activePageId ? result.nextPage : p)),
      }));
      setSelectedId(null);

      const warningText = result.imageWarnings.length ? result.imageWarnings[0] : undefined;
      setAiChat((prev) => [
        ...prev,
        {
          id: makeId('a'),
          role: 'assistant',
          text: result.summary,
          previewDataUrl: result.previewDataUrl,
          warning: warningText,
        },
      ]);
      onNotify(
        warningText ? 'info' : 'success',
        warningText ? `${result.summary} (Image note: ${warningText})` : result.summary
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI poster generation failed.';
      setAiChat((prev) => [
        ...prev,
        { id: makeId('e'), role: 'assistant', text: msg, isError: true },
      ]);
      onNotify('error', msg);
    } finally {
      setAiBusy(null);
      setAiStatusText('');
    }
  };

  const handleSendCurrentPosterToChat = async (customSummary?: string) => {
    if (!onSendPosterToChat) {
      onNotify('info', 'Chat sharing is not available here.');
      return;
    }
    setSendingToChat(true);
    try {
      const savedProj = { ...project, updatedAt: Date.now() };
      await saveStudioProject(savedProj);
      const dataUrl = await renderPosterPreviewDataUrl(activePage, project.width, project.height, 1280);
      await onSendPosterToChat({
        title: project.title || 'PDFLY Poster',
        dataUrl,
        mimeType: 'image/png',
        projectId: savedProj.id,
        summary: customSummary || `Shared poster design: **${project.title || 'PDFLY Poster'}**`,
      });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not send poster to chat.');
    } finally {
      setSendingToChat(false);
    }
  };

  const runAiPalettes = async () => {
    setAiBusy('palette');
    try {
      const resp = await fetch('/api/studio/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'suggest-palette',
          prompt: aiPrompt || project.title,
          language: resolvedLanguage,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `${ext.aiErrorGeneric} (HTTP ${resp.status})`);
      setAiPalettes(data.palettes || []);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : ext.aiErrorGeneric);
    } finally {
      setAiBusy(null);
    }
  };

  const runAiImage = async () => {
    if (!isAuthenticated) {
      onNotify('info', ext.studioAuthBanner);
      onRequireAuth?.();
      return;
    }
    if (!aiPrompt.trim()) {
      onNotify('info', ext.studioPromptPlaceholder);
      return;
    }
    setAiBusy('image');
    try {
      const resp = await fetch('/api/studio/ai-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `${ext.aiErrorGeneric} (HTTP ${resp.status})`);
      updateBackground({ type: 'image', imageUrl: data.dataUrl, imageOpacity: 1, imageBlur: 0 });
      onNotify('success', ext.aiPosterUpdated);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : ext.aiErrorGeneric);
    } finally {
      setAiBusy(null);
    }
  };

  const runAiLayoutTips = async () => {
    setAiBusy('tips');
    try {
      const summary = activePage.layers
        .map((l) => `${l.type} "${l.name}" (${Math.round(l.width)}x${Math.round(l.height)})`)
        .join(', ');
      const resp = await fetch('/api/studio/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'layout-tips',
          width: project.width,
          height: project.height,
          existingText: summary || 'Empty canvas',
          language: resolvedLanguage,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `${ext.aiErrorGeneric} (HTTP ${resp.status})`);
      setAiTips(data.text || '');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : ext.aiErrorGeneric);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiRewriteSelectedText = async (tone: string) => {
    if (!selectedLayer || selectedLayer.type !== 'text' || !selectedLayer.text) return;
    const resp = await fetch('/api/studio/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'rewrite-copy',
        existingText: selectedLayer.text,
        tone,
        language: resolvedLanguage,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      onNotify('error', data.error || `${ext.aiErrorGeneric} (HTTP ${resp.status})`);
      return;
    }
    if (data.text) {
      updateLayer(selectedLayer.id, { text: data.text }, true);
      onNotify('success', ext.done);
    }
  };

  const handleExport = async (target: 'download' | 'library' | 'share') => {
    setExporting(true);
    try {
      const safeName = project.title.replace(/[^\w\- ]/g, '_').trim() || 'design';
      if (exportFormat === 'pdf' || exportFormat === 'pdf-print') {
        const sizePreset = EXPORT_SIZES.find((s) => s.id === exportSizeId);
        const bytes = await exportProjectToPdfBytes(
          project,
          exportFormat === 'pdf-print' ? 3 : exportScale,
          sizePreset && sizePreset.widthPt > 0
            ? { widthPt: sizePreset.widthPt, heightPt: sizePreset.heightPt }
            : undefined
        );
        if (target === 'library') {
          await onSaveToLibrary(project.title, bytes, 'created');
          onNotify('success', 'Saved to your PDFLY library!');
          setExportOpen(false);
          return;
        }
        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
        if (target === 'share' && navigator.share) {
          const file = new File([blob], `${safeName}.pdf`, { type: 'application/pdf' });
          await navigator.share({ title: project.title, files: [file] });
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${safeName}.pdf`;
          a.click();
          URL.revokeObjectURL(url);
        }
        onNotify('success', 'Exported PDF.');
      } else {
        const canvas = await renderPageToCanvas(activePage, project.width, project.height, exportScale, {
          transparentBg: exportFormat === 'png' && exportTransparent,
        });
        const mime = exportFormat === 'png' ? 'image/png' : 'image/jpeg';
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), mime, 0.94)
        );
        if (target === 'library') {
          const bytes = await exportProjectToPdfBytes(project, 2);
          await onSaveToLibrary(project.title, bytes, 'created');
          onNotify('success', 'Saved to your PDFLY library!');
          setExportOpen(false);
          return;
        }
        if (target === 'share' && navigator.share) {
          const file = new File([blob], `${safeName}.${exportFormat}`, { type: mime });
          await navigator.share({ title: project.title, files: [file] });
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${safeName}.${exportFormat}`;
          a.click();
          URL.revokeObjectURL(url);
        }
        onNotify('success', `Exported ${exportFormat.toUpperCase()}.`);
      }
      setExportOpen(false);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        onNotify('error', err instanceof Error ? err.message : 'Export failed.');
      }
    } finally {
      setExporting(false);
    }
  };

  const fitZoom = useCallback(
    (availW: number, availH: number) => {
      if (!availW || !availH) return;
      const pad = window.innerWidth < 768 ? 56 : 112;
      const z = Math.min((availW - pad) / project.width, (availH - pad) / project.height, 1);
      setZoom(Number(Math.max(0.15, z).toFixed(3)));
    },
    [project.height, project.width]
  );

  const closeMobileSheet = useCallback(() => {
    if (!mobileSheetOpen || mobileSheetClosing) return;
    setMobileSheetClosing(true);
    setSheetDragY(0);
    window.setTimeout(() => {
      setMobileSheetOpen(false);
      setMobileSheetClosing(false);
      setMobileSheetExpanded(false);
    }, 210);
  }, [mobileSheetClosing, mobileSheetOpen]);

  const openStyleSection = (section?: string) => {
    setDrawerTab('style');
    if (!pcHorizontal && window.innerWidth < 1024) {
      setMobileSheetClosing(false);
      setSheetDragY(0);
      setMobileSheetOpen(true);
    }
    if (section) {
      setStyleFocusSection(section);
      setStyleFocusToken((n) => n + 1);
    }
  };

  const openTab = (tab: DrawerTab) => {
    if (!pcHorizontal && window.innerWidth < 1024) {
      setDrawerTab(tab);
      setMobileSheetClosing(false);
      setSheetDragY(0);
      setMobileSheetOpen(true);
    } else {
      setMobileSheetOpen(false);
      setDrawerTab((prev) => (prev === tab ? null : tab));
    }
  };

  const handleSheetHandleDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const now = performance.now();
    setIsSheetDragging(true);
    sheetDragStartRef.current = { y: e.clientY, lastY: e.clientY, lastTime: now, vy: 0, active: true };
  };

  const handleSheetHandleMove = (e: React.PointerEvent) => {
    const s = sheetDragStartRef.current;
    if (!s.active) return;
    const now = performance.now();
    const dt = Math.max(8, now - s.lastTime);
    const instVy = (e.clientY - s.lastY) / dt; // px/ms (+ down, - up)
    s.vy = s.vy * 0.4 + instVy * 0.6;
    s.lastY = e.clientY;
    s.lastTime = now;
    const dy = e.clientY - s.y;
    // Allow smooth pull down, gentle rubber-bandresistance when pulling up past expanded
    const clamped = dy < 0 ? (mobileSheetExpanded ? Math.max(-28, dy * 0.25) : Math.max(-240, dy)) : dy;
    setSheetDragY(clamped);
  };

  const handleSheetHandleUp = () => {
    const s = sheetDragStartRef.current;
    if (!s.active) return;
    s.active = false;
    setIsSheetDragging(false);
    const dy = sheetDragY;
    const vy = s.vy;
    setSheetDragY(0);

    // Velocity-aware TikTok-style snap physics
    if (vy > 0.45 && (!mobileSheetExpanded || dy > 60)) {
      closeMobileSheet();
    } else if (vy > 0.45 && mobileSheetExpanded) {
      setMobileSheetExpanded(false);
    } else if (vy < -0.45) {
      setMobileSheetExpanded(true);
    } else if (dy > 95) {
      if (mobileSheetExpanded && dy < 200) {
        setMobileSheetExpanded(false);
      } else {
        closeMobileSheet();
      }
    } else if (dy < -65) {
      setMobileSheetExpanded(true);
    }
  };

  const RAIL_ITEMS: Array<{ id: DrawerTab; label: string; icon: typeof LayoutTemplate }> = [
    { id: 'templates', label: ext.studioTemplates, icon: LayoutTemplate },
    { id: 'text', label: ext.studioText, icon: Type },
    { id: 'elements', label: ext.studioElements, icon: Shapes },
    { id: 'media', label: ui.media, icon: ImageIcon },
    { id: 'background', label: ext.studioBackground, icon: Palette },
    { id: 'layers', label: ext.studioLayers, icon: Layers },
    { id: 'ai', label: ext.studioAiDesignTitle, icon: Wand2 },
    { id: 'projects', label: ui.projects, icon: FolderOpen },
  ];

  const featuredCategories = ['All', ...Array.from(new Set(STUDIO_FEATURED_TEMPLATES.map((t) => t.category)))];
  const filteredFeatured =
    templateFilter === 'All'
      ? STUDIO_FEATURED_TEMPLATES
      : STUDIO_FEATURED_TEMPLATES.filter((t) => t.category === templateFilter);

  const renderDrawerBody = () => {
    if (drawerTab === 'style' && selectedLayer) {
      return (
        <StudioPropertiesPanel
          layer={selectedLayer}
          canvasW={project.width}
          canvasH={project.height}
          customFonts={project.customFonts || []}
          onUploadCustomFont={handleUploadCustomFont}
          onUpdate={(patch, rec) => updateLayer(selectedLayer.id, patch, rec)}
          onReplaceImage={handleReplaceImage}
          onAiRewriteText={handleAiRewriteSelectedText}
          onDelete={() => deleteLayer(selectedLayer.id)}
          onNotify={onNotify}
          focusSection={styleFocusSection}
          focusToken={styleFocusToken}
        />
      );
    }

    if (drawerTab === 'templates') {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              const blank = createBlankStudioProject('Untitled Design', project.width, project.height);
              setProject(blank);
              setSelectedId(null);
            }}
            className="w-full h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-2"
          >
            <FilePlus2 className="w-4 h-4" />
            {ui.newBlankDesign}
          </button>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {featuredCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTemplateFilter(cat)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  templateFilter === cat ? 'bg-white text-black' : 'bg-white/8 text-gray-300 hover:bg-white/15'
                }`}
              >
                {cat === 'All' ? ui.allFilter : cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {filteredFeatured.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setProject(createProjectFromFeatured(tpl));
                  setSelectedId(null);
                  setMobileSheetOpen(false);
                }}
                className="group text-left space-y-1"
              >
                <div
                  className="aspect-[3/4] rounded-xl p-2.5 flex flex-col justify-between border border-white/10 group-hover:border-[#DC2626] transition-colors overflow-hidden"
                  style={{ background: `linear-gradient(150deg, ${tpl.bgStart}, ${tpl.bgEnd})` }}
                >
                  <span
                    className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded w-fit text-white"
                    style={{ backgroundColor: tpl.accent }}
                  >
                    {tpl.category}
                  </span>
                  <div className={`text-[11px] font-extrabold leading-tight ${tpl.isDark ? 'text-white' : 'text-gray-900'}`}>
                    {tpl.name}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {templateFilter === 'All' && (
            <>
              <div className="pt-2 border-t border-white/10 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                {ui.moreTemplates} ({catalogTemplates.length})
              </div>
              <div className="grid grid-cols-2 gap-2">
                {catalogTemplates.slice(0, 24).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setProject(createProjectFromCatalogTemplate(tpl));
                      setSelectedId(null);
                      setMobileSheetOpen(false);
                    }}
                    className="rounded-xl p-2 text-left border border-white/10 hover:border-[#DC2626] transition-colors"
                    style={{
                      background: `linear-gradient(145deg, ${tpl.style.bgStart}, ${tpl.style.bgEnd})`,
                    }}
                  >
                    <div className={`text-[10px] font-bold leading-snug ${tpl.style.isDark ? 'text-white' : 'text-gray-900'}`}>
                      {tpl.name}
                    </div>
                    <div className="text-[9px] uppercase tracking-wider mt-1" style={{ color: tpl.style.accent }}>
                      {tpl.category}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      );
    }

    if (drawerTab === 'text') {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              addLayer(createDefaultTextLayer('heading', project.width, project.height));
              setMobileSheetOpen(false);
            }}
            className="w-full h-14 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-left px-4 flex flex-col justify-center"
          >
            <span className="text-lg font-extrabold leading-none">{ui.addHeading}</span>
            <span className="text-[10px] text-gray-400 mt-1">{ui.addHeadingSub}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addLayer(createDefaultTextLayer('subheading', project.width, project.height));
              setMobileSheetOpen(false);
            }}
            className="w-full h-12 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-left px-4 flex items-center text-sm font-bold"
          >
            {ui.addSubheading}
          </button>
          <button
            type="button"
            onClick={() => {
              addLayer(createDefaultTextLayer('body', project.width, project.height));
              setMobileSheetOpen(false);
            }}
            className="w-full h-11 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-left px-4 flex items-center text-xs font-medium"
          >
            {ui.addBodyText}
          </button>
          <button
            type="button"
            onClick={() => {
              addLayer(createDefaultTextLayer('badge', project.width, project.height));
              setMobileSheetOpen(false);
            }}
            className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs uppercase tracking-wider"
          >
            {ui.addBadgePill}
          </button>

          <label className="relative w-full h-10 rounded-xl border border-dashed border-white/25 hover:border-[#DC2626] flex items-center justify-center gap-2 text-xs font-medium cursor-pointer overflow-hidden">
            <Upload className="w-3.5 h-3.5 text-[#EF4444]" />
            {ui.uploadCustomFont}
            <input
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (f) handleUploadCustomFont(f);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>
        </div>
      );
    }

    if (drawerTab === 'elements') {
      return (
        <div className="space-y-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            {ui.shapesElements}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SHAPE_OPTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  addLayer(createDefaultShapeLayer(s.id, project.width, project.height, '#DC2626'));
                  setMobileSheetOpen(false);
                }}
                className="h-16 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 flex flex-col items-center justify-center gap-1.5 text-[10px] font-medium"
              >
                <div
                  className={`w-6 h-6 bg-[#EF4444] ${
                    s.id === 'circle'
                      ? 'rounded-full'
                      : s.id === 'rounded-rect'
                        ? 'rounded-md'
                        : s.id === 'frame'
                          ? 'bg-transparent border-2 border-[#EF4444]'
                          : s.id === 'line'
                            ? 'h-1 w-7 rounded'
                            : s.id === 'diamond'
                              ? 'rotate-45 w-5 h-5'
                              : ''
                  }`}
                />
                {s.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Stickers &amp; Badges
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: 'NEW', bg: '#DC2626', color: '#FFFFFF' },
                { label: 'LIMITED', bg: '#111827', color: '#FDE047' },
                { label: 'SALE 50%', bg: '#EA580C', color: '#FFFFFF' },
                { label: 'OFFICIAL', bg: '#1D4ED8', color: '#FFFFFF' },
                { label: 'VIP ACCESS', bg: '#7C3AED', color: '#FFFFFF' },
                { label: 'FREE ENTRY', bg: '#059669', color: '#FFFFFF' },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => {
                    const base = createDefaultTextLayer('badge', project.width, project.height, b.label);
                    addLayer({
                      ...base,
                      name: `${b.label} Badge`,
                      textStyle: base.textStyle
                        ? { ...base.textStyle, bgColor: b.bg, color: b.color }
                        : base.textStyle,
                    });
                    setMobileSheetOpen(false);
                  }}
                  className="h-9 rounded-full text-[10px] font-extrabold tracking-wider border border-white/15 active:scale-95 transition-transform"
                  style={{ backgroundColor: b.bg, color: b.color }}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Icons &amp; Stamps
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {['🔥', '⭐', '🎉', '🏆', '💯', '🚀', '🎓', '📅', '📍', '✅', '❤️', '🎵', '📸', '⚡', '👑'].map((glyph) => (
                <button
                  key={glyph}
                  type="button"
                  onClick={() => {
                    const size = Math.round(Math.min(project.width, project.height) * 0.16);
                    addLayer({
                      id: makeId('stk'),
                      name: `Sticker ${glyph}`,
                      type: 'text',
                      x: Math.round((project.width - size) / 2),
                      y: Math.round((project.height - size) / 2),
                      width: size,
                      height: size,
                      rotation: 0,
                      opacity: 1,
                      visible: true,
                      locked: false,
                      text: glyph,
                      textStyle: {
                        fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif',
                        fontSize: Math.round(size * 0.72),
                        fontWeight: 400,
                        italic: false,
                        underline: false,
                        color: '#FFFFFF',
                        align: 'center',
                        letterSpacing: 0,
                        lineHeight: 1,
                        bgColor: 'transparent',
                        bgPadding: 0,
                        bgRadius: 0,
                      },
                    });
                    setMobileSheetOpen(false);
                  }}
                  className="aspect-square rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-xl active:scale-90 transition-transform"
                  title={`Add ${glyph} sticker`}
                >
                  {glyph}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              {ui.quickColorAccents}
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {STUDIO_COLOR_SWATCHES.slice(0, 12).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => addLayer(createDefaultShapeLayer('circle', project.width, project.height, c))}
                  className="aspect-square rounded-lg border border-white/20"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (drawerTab === 'media') {
      return (
        <div className="space-y-3">
          <label className="relative w-full h-12 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer overflow-hidden">
            <ImageIcon className="w-4 h-4" />
            {ui.addPhotoGallery}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (f) {
                  handleUploadImageLayer(f);
                  setMobileSheetOpen(false);
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>

          <label className="relative w-full h-12 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer overflow-hidden">
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#EF4444]" />}
            {ui.importPdfOrPoster}
            <input
              type="file"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (f) {
                  handleImportExistingPosterOrPdf(f);
                  setMobileSheetOpen(false);
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>

          <button
            type="button"
            disabled={ocrBusy || !activePage.background.imageUrl}
            onClick={handleOcrCurrentPoster}
            className="w-full h-11 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {ocrBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
            {ui.extractOcrText}
          </button>

          <p className="text-[11px] text-gray-400 leading-relaxed">
            {ui.mediaHint}
          </p>
        </div>
      );
    }

    if (drawerTab === 'background') {
      const bg = activePage.background;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {(['solid', 'gradient', 'transparent'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  updateBackground({
                    type: t,
                    gradient: t === 'gradient' ? bg.gradient || STUDIO_GRADIENT_PRESETS[0].gradient : bg.gradient,
                  })
                }
                className={`h-8 rounded-lg text-[11px] font-semibold capitalize ${
                  bg.type === t ? 'bg-[#DC2626] text-white' : 'bg-white/8 hover:bg-white/15'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-400">Solid Color</span>
              <input
                type="color"
                value={bg.color || '#FFFFFF'}
                onChange={(e) => updateBackground({ type: 'solid', color: e.target.value }, false)}
                className="w-8 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {STUDIO_COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateBackground({ type: 'solid', color: c })}
                  className="aspect-square rounded-md border border-white/20"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Gradients
            </div>
            <div className="grid grid-cols-2 gap-2">
              {STUDIO_GRADIENT_PRESETS.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => updateBackground({ type: 'gradient', gradient: g.gradient })}
                  className="h-10 rounded-lg border border-white/15 text-[10px] font-bold text-white shadow-inner px-2 text-left"
                  style={{
                    background: `linear-gradient(${g.gradient.angle}deg, ${g.gradient.start}, ${g.gradient.end})`,
                    textShadow: '0 1px 4px rgba(0,0,0,0.6)',
                  }}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          <label className="relative w-full h-10 rounded-xl border border-dashed border-white/25 hover:border-[#DC2626] flex items-center justify-center gap-2 text-xs font-medium cursor-pointer overflow-hidden">
            <ImageIcon className="w-3.5 h-3.5 text-[#EF4444]" />
            Upload Background Image
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (f) handleUploadBgImage(f);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>

          {bg.type === 'image' && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-400">Background blur</span>
                  <span className="font-mono">{bg.imageBlur || 0}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={bg.imageBlur || 0}
                  onChange={(e) => updateBackground({ imageBlur: Number(e.target.value) }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-400">Background opacity</span>
                  <span className="font-mono">{Math.round((bg.imageOpacity ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round((bg.imageOpacity ?? 1) * 100)}
                  onChange={(e) => updateBackground({ imageOpacity: Number(e.target.value) / 100 }, false)}
                  className="w-full accent-[#DC2626]"
                />
              </label>
              <button
                type="button"
                onClick={() => updateBackground({ type: 'solid', imageUrl: undefined })}
                className="w-full h-8 rounded-lg bg-red-500/15 text-red-300 text-xs font-medium"
              >
                Remove Background Image
              </button>
            </div>
          )}
        </div>
      );
    }

    if (drawerTab === 'layers') {
      const reversed = [...activePage.layers].reverse();
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-gray-400 pb-1">
            <span>{reversed.length} layers (top first)</span>
          </div>
          {reversed.length === 0 ? (
            <div className="text-xs text-gray-400 py-8 text-center">
              No layers yet. Add text, shapes, or images.
            </div>
          ) : (
            reversed.map((l) => {
              const sel = l.id === selectedId;
              return (
                <div
                  key={l.id}
                  onClick={() => setSelectedId(l.id)}
                  className={`rounded-xl p-2 border transition-colors cursor-pointer space-y-1.5 ${
                    sel
                      ? 'bg-blue-500/15 border-blue-400/60'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
                      {l.type === 'text' ? (
                        <Type className="w-3.5 h-3.5 text-red-400" />
                      ) : l.type === 'image' ? (
                        <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                      ) : (
                        <Shapes className="w-3.5 h-3.5 text-amber-400" />
                      )}
                    </div>
                    {renamingLayerId === l.id ? (
                      <input
                        autoFocus
                        value={l.name}
                        onChange={(e) => updateLayer(l.id, { name: e.target.value }, false)}
                        onBlur={() => setRenamingLayerId(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setRenamingLayerId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-1 min-w-0 h-6 px-1.5 rounded bg-black border border-blue-400 text-xs"
                      />
                    ) : (
                      <button
                        type="button"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setRenamingLayerId(l.id);
                        }}
                        className="flex-1 min-w-0 text-left text-xs font-medium truncate"
                      >
                        {l.name}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(l.id, { visible: !l.visible }, true);
                      }}
                      className="p-1 rounded hover:bg-white/10"
                      title={l.visible ? 'Hide' : 'Show'}
                    >
                      {l.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-gray-500" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(l.id, { locked: !l.locked }, true);
                      }}
                      className="p-1 rounded hover:bg-white/10"
                      title={l.locked ? 'Unlock' : 'Lock'}
                    >
                      {l.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 text-gray-400" />}
                    </button>
                  </div>
                  {sel && (
                    <div className="flex items-center gap-1 pt-1 border-t border-white/10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, 'front');
                        }}
                        className="flex-1 h-6 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        Front
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, 'forward');
                        }}
                        className="px-2 h-6 rounded bg-white/10 hover:bg-white/20"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, 'backward');
                        }}
                        className="px-2 h-6 rounded bg-white/10 hover:bg-white/20"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(l.id, 'back');
                        }}
                        className="flex-1 h-6 rounded bg-white/10 hover:bg-white/20 text-[10px]"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateLayer(l.id);
                        }}
                        className="px-2 h-6 rounded bg-white/10 hover:bg-white/20"
                        title="Duplicate"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteLayer(l.id);
                        }}
                        className="px-2 h-6 rounded bg-red-500/20 text-red-300"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      );
    }

    if (drawerTab === 'ai') {
      const quickChips = [
        'Black and gold luxury style',
        'Make the title bigger',
        'Add a glowing effect',
        'Add a picture of a football player',
        'Modern university event poster',
        'Make it look more professional',
      ];
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-300 flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#EF4444]" />
              {ext.studioAiDesignTitle}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!historyPast.length}
                onClick={handleUndo}
                title="Undo last AI edit"
                className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center disabled:opacity-30"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!historyFuture.length}
                onClick={handleRedo}
                title="Redo"
                className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center disabled:opacity-30"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              {aiLastPrompt && (
                <button
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={() => runAiDesignTurn(aiLastPrompt, 'create')}
                  title="Regenerate last poster"
                  className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center disabled:opacity-30"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <textarea
            rows={3}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                runAiDesignTurn(undefined, 'auto');
              }
            }}
            placeholder={ext.studioPromptPlaceholder}
            className="w-full p-3 rounded-xl bg-[#0B0E14] border border-white/15 text-xs text-white resize-none focus:outline-none focus:border-[#DC2626]"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={aiBusy !== null}
              onClick={() => runAiDesignTurn(undefined, 'create')}
              className="h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiBusy === 'poster' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {ext.studioGeneratePoster}
            </button>
            <button
              type="button"
              disabled={aiBusy !== null}
              onClick={() => runAiDesignTurn(undefined, 'edit')}
              className="h-10 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiBusy === 'edit' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sliders className="w-4 h-4" />}
              {ext.studioApplyEdit}
            </button>
          </div>

          {onSendPosterToChat && (
            <button
              type="button"
              disabled={sendingToChat || aiBusy !== null}
              onClick={() => handleSendCurrentPosterToChat()}
              className="w-full h-9 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {sendingToChat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {ext.studioSendToChat}
            </button>
          )}

          {aiBusy && aiStatusText && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-red-500/15 border border-red-400/30 text-[11px] text-red-100">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-red-300" />
              <span className="truncate">{aiStatusText}</span>
            </div>
          )}

          {/* Quick one-tap designer prompts */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Quick AI Actions
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={() => runAiDesignTurn(chip, 'auto')}
                  className="px-2.5 py-1 rounded-full bg-white/8 hover:bg-[#DC2626]/25 hover:border-red-400/50 border border-white/10 text-[10px] font-medium text-gray-200 transition-colors disabled:opacity-40"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Real AI Editing Conversation with Live Rendered Poster Images */}
          {aiChat.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Design Conversation
              </div>
              {aiChat.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl p-2.5 text-[11px] space-y-2 ${
                    entry.role === 'user'
                      ? 'bg-[#DC2626]/20 border border-red-500/30 text-white ml-4'
                      : entry.isError
                        ? 'bg-red-950/50 border border-red-500/50 text-red-200'
                        : 'bg-white/[0.05] border border-white/10 text-gray-200'
                  }`}
                >
                  <div className="leading-relaxed">{entry.text}</div>
                  {entry.warning && (
                    <div className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2 py-1">
                      Note: {entry.warning}
                    </div>
                  )}
                  {entry.previewDataUrl && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(entry.previewDataUrl || null)}
                        className="block w-full rounded-lg overflow-hidden border border-white/15 bg-black/40 hover:border-red-400/60 transition-colors"
                      >
                        <img
                          src={entry.previewDataUrl}
                          alt="Generated poster preview"
                          className="w-full max-h-48 object-contain"
                        />
                      </button>
                      {onSendPosterToChat && (
                        <button
                          type="button"
                          disabled={sendingToChat}
                          onClick={() => handleSendCurrentPosterToChat(entry.text)}
                          className="w-full h-7 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-semibold flex items-center justify-center gap-1"
                        >
                          <Send className="w-3 h-3" /> Send This Picture to Chat
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Extra AI Utilities */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={aiBusy !== null}
              onClick={runAiImage}
              className="h-9 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiBusy === 'image' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
              AI Background
            </button>
            <button
              type="button"
              disabled={aiBusy !== null}
              onClick={runAiPalettes}
              className="h-9 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiBusy === 'palette' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Palette className="w-3.5 h-3.5" />}
              AI Palettes
            </button>
          </div>
          <button
            type="button"
            disabled={aiBusy !== null}
            onClick={runAiLayoutTips}
            className="w-full h-8 rounded-xl border border-white/12 hover:bg-white/10 text-[10px] font-medium text-gray-300 flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {aiBusy === 'tips' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sliders className="w-3 h-3" />}
            Design Feedback
          </button>

          {aiPalettes.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              {aiPalettes.map((pal) => (
                <button
                  key={pal.name}
                  type="button"
                  onClick={() => {
                    updateBackground({
                      type: 'gradient',
                      gradient: { start: pal.bgStart, end: pal.bgEnd, angle: 145 },
                    });
                    onNotify('success', `Applied "${pal.name}" palette.`);
                  }}
                  className="w-full rounded-xl p-2 bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2"
                >
                  <span className="text-[11px] font-medium truncate">{pal.name}</span>
                  <div className="flex gap-1 shrink-0">
                    {[pal.bgStart, pal.bgEnd, pal.accent, pal.text].map((hex, i) => (
                      <span
                        key={i}
                        className="w-4 h-4 rounded-full border border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}

          {aiTips && (
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] leading-relaxed text-gray-200 whitespace-pre-wrap">
              {aiTips}
            </div>
          )}
        </div>
      );
    }

    if (drawerTab === 'projects') {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              const blank = createBlankStudioProject();
              setProject(blank);
              setSelectedId(null);
            }}
            className="w-full h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Blank Project
          </button>
          <div className="space-y-2">
            {savedProjects.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 ${
                  p.id === project.id ? 'border-[#DC2626] bg-red-500/10' : 'border-white/10 bg-white/5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setProject(p);
                    setSelectedId(null);
                    setMobileSheetOpen(false);
                  }}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-xs font-semibold truncate">{p.title}</div>
                  <div className="text-[10px] text-gray-400">
                    {p.width}×{p.height} · {p.pages.length}p
                  </div>
                </button>
                {savedProjects.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStudioProject(p.id);
                      refreshSavedProjects();
                    }}
                    className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-400"
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div
      style={
        forceLandscapeRotate
          ? {
              position: 'fixed',
              top: '50%',
              left: '50%',
              width: '100dvh',
              height: '100dvw',
              transform: 'translate(-50%, -50%) rotate(90deg)',
              transformOrigin: 'center center',
            }
          : undefined
      }
      className={`${
        forceLandscapeRotate ? '' : 'fixed inset-0'
      } z-40 bg-[#0D1017] text-white flex flex-col overflow-hidden`}
    >
      {/* FULL-SCREEN TOP TOOLBAR */}
      <header className="h-12 sm:h-14 px-2 sm:px-4 bg-[#12161F] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to PDFLY"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <input
            type="text"
            value={project.title}
            onChange={(e) => setProject((prev) => ({ ...prev, title: e.target.value, updatedAt: Date.now() }))}
            aria-label="Project title"
            className="min-w-0 w-28 sm:w-48 bg-transparent hover:bg-white/5 focus:bg-white/10 rounded-lg px-2 py-1 text-xs sm:text-sm font-semibold focus:outline-none truncate"
          />
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-medium ${
              saveStatus === 'saved' ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            <Check className="w-3 h-3" />
            {saveStatus === 'saved' ? ui.saved : ui.saving}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Mobile-ONLY view switch inside Poster Editor (hidden on PC/desktop) */}
          {isMobileViewport && (
            <button
              type="button"
              onClick={() => {
                const nextMode = mobilePosterMode === 'pc' ? 'mobile' : 'pc';
                setMobilePosterMode(nextMode);
                setMobileSheetOpen(false);
                window.setTimeout(() => setFitRequestToken((n) => n + 1), 90);
                onNotify('info', nextMode === 'pc' ? ui.pcModeSwitchedMsg : ui.mobileModeSwitchedMsg);
              }}
              title={mobilePosterMode === 'pc' ? ui.phoneModeLabel : ui.pcModeLabel}
              className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-semibold border transition-colors ${
                mobilePosterMode === 'pc'
                  ? 'bg-[#DC2626]/20 border-[#DC2626]/40 text-[#FCA5A5]'
                  : 'bg-white/10 border-white/15 text-gray-200'
              }`}
            >
              {mobilePosterMode === 'pc' ? (
                <Monitor className="w-3.5 h-3.5 text-[#FCA5A5]" />
              ) : (
                <Smartphone className="w-3.5 h-3.5" />
              )}
              <span>{mobilePosterMode === 'pc' ? ui.pcModeLabel : ui.phoneModeLabel}</span>
            </button>
          )}
          {pcHorizontal && (
            <button
              type="button"
              onClick={() => {
                setShowDesktopProps((v) => !v);
                window.setTimeout(() => setFitRequestToken((n) => n + 1), 60);
              }}
              title={ui.propertiesPanel}
              aria-label={ui.propertiesPanel}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                showDesktopProps ? 'bg-white/15 text-white' : 'hover:bg-white/10 text-gray-300'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            disabled={!historyPast.length}
            onClick={handleUndo}
            title={ext.studioUndo}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!historyFuture.length}
            onClick={handleRedo}
            title={ext.studioRedo}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openTab('layers')}
            title={ext.studioLayers}
            className="hidden sm:flex w-9 h-9 rounded-full hover:bg-white/10 items-center justify-center"
          >
            <Layers className="w-4 h-4" />
          </button>
          {onSendPosterToChat && (
            <button
              type="button"
              disabled={sendingToChat}
              onClick={() => handleSendCurrentPosterToChat()}
              title={ext.studioSendToChat}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {sendingToChat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{ext.studioSendToChat}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{ext.studioExport}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExportFormat('png');
              handleExport('share');
            }}
            title={ext.share}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              title="More options"
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {moreOpen && (
              <div
                onClick={() => setMoreOpen(false)}
                className="fixed inset-0 z-40"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-3 top-14 w-56 rounded-2xl bg-[#181E2B] border border-white/15 shadow-2xl p-1.5 space-y-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowGrid((v) => !v);
                      setMoreOpen(false);
                    }}
                    className="w-full h-9 px-3 rounded-xl hover:bg-white/10 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2"><Grid3x3 className="w-3.5 h-3.5" /> {ui.gridOverlay}</span>
                    {showGrid && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRulers((v) => !v);
                      setMoreOpen(false);
                    }}
                    className="w-full h-9 px-3 rounded-xl hover:bg-white/10 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2"><Ruler className="w-3.5 h-3.5" /> {ui.rulers}</span>
                    {showRulers && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSmartSnap((v) => !v);
                      setMoreOpen(false);
                    }}
                    className="w-full h-9 px-3 rounded-xl hover:bg-white/10 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2"><Magnet className="w-3.5 h-3.5" /> {ui.smartSnap}</span>
                    {smartSnap && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResizeOpen(true);
                      setMoreOpen(false);
                    }}
                    className="w-full h-9 px-3 rounded-xl hover:bg-white/10 flex items-center gap-2"
                  >
                    <Maximize2 className="w-3.5 h-3.5" /> {ui.resizeCanvas}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Horizontal PC-Style Contextual Ribbon Bar (shown on portrait Android when not in side-rail PC view) */}
      {!pcHorizontal && (
        <div className="lg:hidden h-11 px-2 bg-[#151A24] border-b border-white/10 flex items-center gap-1 overflow-x-auto shrink-0">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = drawerTab === item.id && mobileSheetOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openTab(item.id)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#DC2626] text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN WORKSPACE ROW (Horizontal PC-style side-by-side layout on desktop, landscape Android, and PC View toggle) */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden relative">
        {/* Left Icon Rail (always visible on horizontal PC View / desktop; drag-scrollable even when rotated) */}
        <aside
          onPointerDown={(e) => {
            const el = e.currentTarget;
            railDragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              startScroll: el.scrollTop,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const d = railDragRef.current;
            if (!d.active) return;
            const localDy = forceLandscapeRotate ? -(e.clientX - d.startX) : e.clientY - d.startY;
            if (Math.abs(localDy) > 6) d.moved = true;
            if (d.moved) {
              e.currentTarget.scrollTop = d.startScroll - localDy;
            }
          }}
          onPointerUp={() => {
            const wasMoved = railDragRef.current.moved;
            railDragRef.current.active = false;
            if (wasMoved) {
              window.setTimeout(() => {
                railDragRef.current.moved = false;
              }, 60);
            }
          }}
          onPointerCancel={() => {
            railDragRef.current.active = false;
            railDragRef.current.moved = false;
          }}
          onClickCapture={(e) => {
            if (railDragRef.current.moved) {
              e.preventDefault();
              e.stopPropagation();
              railDragRef.current.moved = false;
            }
          }}
          className={`${pcHorizontal ? 'flex' : 'hidden lg:flex'} flex-col w-[52px] sm:w-[66px] shrink-0 bg-[#12161F] border-r border-white/10 py-1.5 gap-0.5 items-center overflow-y-auto touch-none select-none`}
        >
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = drawerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openTab(item.id)}
                className={`w-[46px] sm:w-14 py-1.5 sm:py-2 rounded-xl flex flex-col items-center gap-0.5 sm:gap-1 transition-colors ${
                  active ? 'bg-[#DC2626]/20 text-[#FCA5A5]' : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[8.5px] sm:text-[10px] font-medium leading-tight truncate max-w-full px-0.5">{item.label}</span>
              </button>
            );
          })}
          {selectedLayer && (
            <div className="w-full mt-1 pt-1.5 border-t border-white/10 flex flex-col items-center gap-0.5">
              <button
                type="button"
                onClick={() => openStyleSection('position')}
                title={ext.edit}
                className={`lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 transition-colors ${
                  drawerTab === 'style' ? 'bg-[#DC2626]/20 text-[#FCA5A5]' : 'text-gray-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ext.edit}</span>
              </button>
              {selectedLayer.type === 'text' && (
                <>
                  <button
                    type="button"
                    onClick={() => openStyleSection('font')}
                    title={ui.font}
                    className="lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <Type className="w-4 h-4" />
                    <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ui.font}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openStyleSection('color')}
                    title={ui.color}
                    className="lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <Palette className="w-4 h-4" />
                    <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ui.color}</span>
                  </button>
                </>
              )}
              {selectedLayer.type === 'image' && (
                <>
                  <button
                    type="button"
                    onClick={() => openStyleSection('bg')}
                    title={ui.bgCrop}
                    className="lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ui.bgCrop}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openStyleSection('filters')}
                    title={ui.filters}
                    className="lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ui.filters}</span>
                  </button>
                </>
              )}
              {selectedLayer.type === 'shape' && (
                <button
                  type="button"
                  onClick={() => openStyleSection('color')}
                  title={ui.color}
                  className="lg:hidden w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <Palette className="w-4 h-4" />
                  <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ui.color}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => moveLayerOrder(selectedLayer.id, 'forward')}
                title="Bring forward"
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <ArrowUp className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight">+1</span>
              </button>
              <button
                type="button"
                onClick={() => moveLayerOrder(selectedLayer.id, 'backward')}
                title="Send backward"
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <ArrowDown className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight">-1</span>
              </button>
              <button
                type="button"
                onClick={() => duplicateLayer(selectedLayer.id)}
                title={ext.copy}
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <Copy className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ext.copy}</span>
              </button>
              <button
                type="button"
                onClick={() => updateLayer(selectedLayer.id, { locked: !selectedLayer.locked }, true)}
                title={selectedLayer.locked ? 'Unlock' : 'Lock'}
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                {selectedLayer.locked ? <Lock className="w-4 h-4 text-amber-400" /> : <Unlock className="w-4 h-4" />}
                <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">
                  {selectedLayer.locked ? 'Unlock' : 'Lock'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => deleteLayer(selectedLayer.id)}
                title={ext.delete}
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-red-400 hover:bg-red-500/15 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ext.delete}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setDrawerTab((prev) => (prev === 'style' ? null : prev));
                }}
                title={ext.done}
                className="w-[46px] sm:w-14 py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-emerald-400 hover:bg-emerald-500/15 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span className="text-[8.5px] font-medium leading-tight truncate max-w-full px-0.5">{ext.done}</span>
              </button>
            </div>
          )}
        </aside>

        {/* Collapsible Horizontal Side Tool Drawer */}
        {drawerTab && (drawerTab !== 'style' || (pcHorizontal && selectedLayer)) && (
          <div className={`${pcHorizontal ? 'flex' : 'hidden lg:flex'} flex-col w-[184px] sm:w-[255px] lg:w-[290px] shrink-0 bg-[#151A24] border-r border-white/10 ${drawerTab === 'style' ? 'lg:hidden' : ''}`}>
            <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-300 truncate">
                {drawerTab === 'style'
                  ? ext.edit
                  : RAIL_ITEMS.find((r) => r.id === drawerTab)?.label || drawerTab}
              </span>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ScrollDownPanel
              className="p-3"
              scrollKey={`${drawerTab}_${templateFilter}_${activePage.layers.length}`}
              rotated90={forceLandscapeRotate}
              onPullDownClose={() => setDrawerTab(null)}
            >
              {renderDrawerBody()}
            </ScrollDownPanel>
          </div>
        )}

        {/* CENTRAL CANVAS AREA (always LTR upright, supports desktop drag-and-drop images/PDFs) */}
        <div
          dir="ltr"
          onDragOver={(e) => {
            if (!Array.from(e.dataTransfer.types).includes('Files')) return;
            e.preventDefault();
            e.stopPropagation();
            if (!canvasDragOver) setCanvasDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
            setCanvasDragOver(false);
          }}
          onDrop={async (e) => {
            if (!e.dataTransfer.files?.length) return;
            e.preventDefault();
            e.stopPropagation();
            setCanvasDragOver(false);
            const files = Array.from(e.dataTransfer.files);
            for (const file of files) {
              if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
                await handleImportExistingPosterOrPdf(file);
              } else if (file.type.startsWith('image/')) {
                try {
                  const src = await normalizeStudioImageFile(file);
                  const dims = await measureImage(src);
                  addLayer(
                    createDefaultImageLayer(
                      src,
                      project.width,
                      project.height,
                      file.name.replace(/\.[^.]+$/, ''),
                      dims.width || undefined,
                      dims.height || undefined
                    )
                  );
                  onNotify('success', `Added "${file.name}" to poster.`);
                } catch {
                  onNotify('error', `Could not read "${file.name}".`);
                }
              }
            }
          }}
          className={`relative flex-1 min-w-0 min-h-0 flex flex-col ${
            canvasDragOver ? 'ring-2 ring-inset ring-[#DC2626]' : ''
          }`}
        >
          <StudioCanvasStage
            page={activePage}
            width={project.width}
            height={project.height}
            zoom={zoom}
            onZoomChange={setZoom}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onUpdateLayer={updateLayer}
            onDuplicate={duplicateLayer}
            onDelete={deleteLayer}
            onMoveOrder={moveLayerOrder}
            showGrid={showGrid}
            showRulers={showRulers}
            smartSnap={smartSnap}
            onOpenLayers={() => openTab('layers')}
            onFitZoom={fitZoom}
            fitRequestToken={fitRequestToken}
            hideFloatingControls={pcHorizontal}
            rotated90={forceLandscapeRotate}
          />

          {/* Bottom Page Strip + Zoom Controls */}
          <div className="h-12 px-3 bg-[#12161F] border-t border-white/10 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-0">
              {project.pages.map((p, idx) => {
                const isAct = p.id === activePage.id;
                return (
                  <div key={p.id} className="relative group shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setProject((prev) => ({ ...prev, activePageId: p.id }));
                        setSelectedId(null);
                      }}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        isAct
                          ? 'bg-[#DC2626] border-[#DC2626] text-white'
                          : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={addPage}
                className="h-8 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> {ui.pageLabel}
              </button>
              <button
                type="button"
                onClick={() => duplicatePage(activePage.id)}
                title={ui.duplicatePage}
                className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {project.pages.length > 1 && (
                <button
                  type="button"
                  onClick={() => deletePage(activePage.id)}
                  title={ui.deletePage}
                  className="h-8 w-8 rounded-lg hover:bg-red-500/20 text-red-400 flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.max(0.15, z - 0.1).toFixed(2)))}
                className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center"
                title="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] text-gray-300 w-10 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.min(2.5, z + 0.1).toFixed(2)))}
                className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center"
                title="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFitRequestToken((n) => n + 1)}
                className="px-2 h-7 rounded-lg bg-white/8 hover:bg-white/15 text-[10px] font-semibold text-gray-200 ml-0.5"
                title={ui.fitPosterTitle}
              >
                {ui.fit}
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Right Context-Sensitive Properties Panel (collapsible, never overlays poster) */}
        {pcHorizontal && showDesktopProps && (
        <aside className="flex flex-col w-[220px] sm:w-[265px] lg:w-[290px] shrink-0 bg-[#151A24] border-l border-white/10">
          <div className="h-11 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-300 truncate">
              {selectedLayer ? `${selectedLayer.type} ${ext.edit}` : ui.canvasInfo}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowDesktopProps(false);
                window.setTimeout(() => setFitRequestToken((n) => n + 1), 60);
              }}
              aria-label={ui.pcReminderClose}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ScrollDownPanel
            className="p-3.5"
            scrollKey={`${selectedLayer?.id || 'none'}_${selectedLayer?.type || ''}`}
            rotated90={forceLandscapeRotate}
          >
            {selectedLayer ? (
              <StudioPropertiesPanel
                layer={selectedLayer}
                canvasW={project.width}
                canvasH={project.height}
                customFonts={project.customFonts || []}
                onUploadCustomFont={handleUploadCustomFont}
                onUpdate={(patch, rec) => updateLayer(selectedLayer.id, patch, rec)}
                onReplaceImage={handleReplaceImage}
                onAiRewriteText={handleAiRewriteSelectedText}
                onDelete={() => deleteLayer(selectedLayer.id)}
                onNotify={onNotify}
                focusSection={styleFocusSection}
                focusToken={styleFocusToken}
              />
            ) : (
              <div className="space-y-4 text-xs text-gray-400">
                <p>{ui.canvasTapHint}</p>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
                  <div className="flex justify-between"><span>{ui.canvasSize}</span><span className="font-mono text-white">{project.width}×{project.height}</span></div>
                  <div className="flex justify-between"><span>{ext.studioPages}</span><span className="font-mono text-white">{project.pages.length}</span></div>
                  <div className="flex justify-between"><span>{ui.layersOnPage}</span><span className="font-mono text-white">{activePage.layers.length}</span></div>
                </div>
                <button
                  type="button"
                  onClick={() => setResizeOpen(true)}
                  className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold"
                >
                  {ui.resizeCanvas}
                </button>
              </div>
            )}
          </ScrollDownPanel>
        </aside>
        )}
      </div>

      {/* MOBILE BOTTOM CONTEXTUAL TOOLBAR (only in Phone mode; hidden completely in PC View) */}
      <nav className={`${pcHorizontal ? 'hidden' : 'lg:hidden'} h-[58px] px-1.5 bg-[#12161F] border-t border-white/10 flex items-center gap-1 overflow-x-auto pb-safe shrink-0`}>
        {selectedLayer ? (
          <>
            <button
              type="button"
              onClick={() => openStyleSection('position')}
              className="flex flex-col items-center justify-center min-w-[60px] h-11 rounded-xl bg-[#DC2626]/20 text-red-200 gap-0.5 shrink-0"
            >
              <Sliders className="w-4 h-4" />
              <span className="text-[10px] font-semibold">{ext.edit}</span>
            </button>
            {selectedLayer.type === 'text' && (
              <>
                <button
                  type="button"
                  onClick={() => openStyleSection('font')}
                  className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-white/10 text-gray-200 gap-0.5 shrink-0"
                >
                  <Type className="w-4 h-4" />
                  <span className="text-[10px]">{ui.font}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openStyleSection('color')}
                  className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-white/10 text-gray-200 gap-0.5 shrink-0"
                >
                  <Palette className="w-4 h-4" />
                  <span className="text-[10px]">{ui.color}</span>
                </button>
              </>
            )}
            {selectedLayer.type === 'image' && (
              <>
                <button
                  type="button"
                  onClick={() => openStyleSection('bg')}
                  className="flex flex-col items-center justify-center min-w-[58px] h-11 rounded-xl hover:bg-white/10 text-gray-200 gap-0.5 shrink-0"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-[10px]">{ui.bgCrop}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openStyleSection('filters')}
                  className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-white/10 text-gray-200 gap-0.5 shrink-0"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="text-[10px]">{ui.filters}</span>
                </button>
              </>
            )}
            {selectedLayer.type === 'shape' && (
              <button
                type="button"
                onClick={() => openStyleSection('color')}
                className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-white/10 text-gray-200 gap-0.5 shrink-0"
              >
                <Palette className="w-4 h-4" />
                <span className="text-[10px]">{ui.color}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openTab('layers')}
              className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-white/10 text-gray-300 gap-0.5 shrink-0"
            >
              <Layers className="w-4 h-4" />
              <span className="text-[10px]">{ext.studioLayers}</span>
            </button>
            <button
              type="button"
              onClick={() => duplicateLayer(selectedLayer.id)}
              className="flex flex-col items-center justify-center min-w-[60px] h-11 rounded-xl hover:bg-white/10 text-gray-300 gap-0.5 shrink-0"
            >
              <Copy className="w-4 h-4" />
              <span className="text-[10px]">{ext.copy}</span>
            </button>
            <button
              type="button"
              onClick={() => deleteLayer(selectedLayer.id)}
              className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-xl hover:bg-red-500/20 text-red-400 gap-0.5 shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span className="text-[10px]">{ext.delete}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                closeMobileSheet();
              }}
              className="flex flex-col items-center justify-center min-w-[54px] h-11 rounded-xl hover:bg-white/10 text-gray-400 gap-0.5 shrink-0 ml-auto"
            >
              <Check className="w-4 h-4" />
              <span className="text-[10px]">{ext.done}</span>
            </button>
          </>
        ) : (
          RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = mobileSheetOpen && !mobileSheetClosing && drawerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openTab(item.id)}
                className={`flex flex-col items-center justify-center min-w-[62px] h-12 rounded-xl gap-0.5 shrink-0 ${
                  active ? 'bg-[#DC2626]/20 text-red-200' : 'text-gray-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })
        )}
      </nav>

      {/* Mobile TikTok-style Draggable Bottom Sheet (Phone mode only; canvas never moves) */}
      {!pcHorizontal && mobileSheetOpen && drawerTab && (
        <>
          <div
            onClick={closeMobileSheet}
            aria-hidden="true"
            style={{
              opacity: mobileSheetClosing
                ? 0
                : Math.max(0.08, Math.min(1, 1 - Math.max(0, sheetDragY) / 360)),
              transition: isSheetDragging ? 'none' : 'opacity 220ms ease',
            }}
            className="lg:hidden fixed inset-0 bottom-[62px] z-30 bg-black/45 backdrop-blur-[1.5px]"
          />
          <div
            style={{
              height: mobileSheetExpanded ? '84dvh' : '52dvh',
              transform:
                sheetDragY !== 0
                  ? `translate3d(0, ${sheetDragY > 0 ? sheetDragY : Math.max(-220, sheetDragY * 0.55)}px, 0)`
                  : undefined,
              transition: isSheetDragging
                ? 'none'
                : 'height 280ms cubic-bezier(0.22,1,0.36,1), transform 280ms cubic-bezier(0.22,1,0.36,1)',
            }}
            className={`lg:hidden fixed inset-x-0 bottom-[62px] z-40 flex flex-col rounded-t-[26px] bg-[#151A24] border-t border-white/15 shadow-[0_-20px_56px_rgba(0,0,0,0.72)] will-change-transform ${
              mobileSheetClosing ? 'pdfly-sheet-exit' : !isSheetDragging && sheetDragY === 0 ? 'pdfly-sheet-enter' : ''
            }`}
          >
            {/* Unified TikTok-style Drag Zone: Pill Handle + Header Bar */}
            <div
              onPointerDown={handleSheetHandleDown}
              onPointerMove={handleSheetHandleMove}
              onPointerUp={handleSheetHandleUp}
              onPointerCancel={handleSheetHandleUp}
              className="select-none touch-none cursor-grab active:cursor-grabbing shrink-0 rounded-t-[26px]"
              aria-label="Drag up to expand or down to minimize editing tools"
            >
              <div className="pt-2.5 pb-1.5 flex items-center justify-center">
                <div className={`w-11 h-1.5 rounded-full transition-colors ${isSheetDragging ? 'bg-white/60' : 'bg-white/30'}`} />
              </div>

              <div className="h-10 px-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-100 truncate">
                    {drawerTab === 'style' && selectedLayer
                      ? `${selectedLayer.type} Style`
                      : RAIL_ITEMS.find((r) => r.id === drawerTab)?.label || drawerTab}
                  </span>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setMobileSheetExpanded((v) => !v)}
                    className="px-2.5 h-6 rounded-full bg-white/10 hover:bg-white/15 text-[10px] font-semibold text-gray-200 active:scale-95"
                  >
                    {mobileSheetExpanded ? 'Minimize' : 'Expand'}
                  </button>
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={closeMobileSheet}
                  aria-label="Close editing panel"
                  title="Close"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-gray-200 active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <ScrollDownPanel
              className="p-4 pb-8"
              scrollKey={`${drawerTab}_${selectedLayer?.id || ''}_${templateFilter}_${mobileSheetExpanded}`}
              rotated90={forceLandscapeRotate}
              onPullDownClose={closeMobileSheet}
            >
              {renderDrawerBody()}
            </ScrollDownPanel>
          </div>
        </>
      )}

      {/* FULL-SCREEN EXPORT OVERLAY */}
      {exportOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D1017] flex flex-col">
          <header className="h-14 px-4 bg-[#12161F] border-b border-white/10 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen(false)}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-bold">Export &amp; Share Design</h2>
          </header>
          <div className="flex-1 overflow-y-auto p-5 max-w-lg w-full mx-auto space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">Format</div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'png', label: 'PNG Image', hint: 'Crisp · Supports transparent' },
                    { id: 'jpg', label: 'JPG Image', hint: 'Small file for sharing' },
                    { id: 'pdf', label: 'PDF Document', hint: 'Multi-page standard PDF' },
                    { id: 'pdf-print', label: 'PDF Print (HD)', hint: '300 DPI print-ready' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={`p-3 rounded-2xl border text-left transition-colors ${
                      exportFormat === fmt.id
                        ? 'border-[#DC2626] bg-red-500/15'
                        : 'border-white/12 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-sm font-bold">{fmt.label}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{fmt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {exportFormat === 'png' && (
              <label className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 border border-white/10 cursor-pointer">
                <span className="text-sm font-medium">Transparent background</span>
                <input
                  type="checkbox"
                  checked={exportTransparent}
                  onChange={(e) => setExportTransparent(e.target.checked)}
                  className="w-5 h-5 accent-[#DC2626]"
                />
              </label>
            )}

            {(exportFormat === 'pdf' || exportFormat === 'pdf-print') && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Page Size</span>
                <select
                  value={exportSizeId}
                  onChange={(e) => setExportSizeId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#151A24] border border-white/15 text-sm"
                >
                  {EXPORT_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">Resolution Scale</div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setExportScale(sc)}
                    className={`h-10 rounded-xl border text-xs font-bold ${
                      exportScale === sc
                        ? 'border-[#DC2626] bg-red-500/15 text-white'
                        : 'border-white/12 bg-white/5 text-gray-300'
                    }`}
                  >
                    {sc}× ({project.width * sc}px)
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport('download')}
                className="w-full h-12 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download {exportFormat.toUpperCase()}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport('library')}
                className="w-full h-11 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ArrowRight className="w-4 h-4" />
                Save PDF to My PDFLY Files
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport('share')}
                className="w-full h-11 rounded-2xl border border-white/15 hover:bg-white/10 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                {ui.shareDesign}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN RESIZE CANVAS OVERLAY */}
      {resizeOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D1017] flex flex-col">
          <header className="h-14 px-4 bg-[#12161F] border-b border-white/10 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setResizeOpen(false)}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-bold">{ui.resizeCanvas}</h2>
          </header>
          <div className="flex-1 overflow-y-auto p-5 max-w-2xl w-full mx-auto space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {STUDIO_CANVAS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    commitChange((prev) => ({
                      ...prev,
                      width: preset.width,
                      height: preset.height,
                    }));
                    setResizeOpen(false);
                    onNotify('success', `Resized to ${preset.label}.`);
                  }}
                  className="p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-left space-y-1"
                >
                  <div className="text-sm font-bold">{preset.label}</div>
                  <div className="text-[11px] text-gray-400">{preset.hint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Size Poster Preview Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size poster"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82dvh] rounded-xl shadow-2xl border border-white/15 object-contain"
          />
          {onSendPosterToChat && (
            <button
              type="button"
              disabled={sendingToChat}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxUrl(null);
                handleSendCurrentPosterToChat();
              }}
              className="mt-4 inline-flex items-center gap-2 px-5 h-11 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-xl"
            >
              <Send className="w-4 h-4" />
              {ext.studioSendToChat}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
