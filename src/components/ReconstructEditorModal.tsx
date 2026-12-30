import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCircle2,
  Columns2,
  Download,
  FileDown,
  Image as ImageIcon,
  Italic,
  Loader2,
  MoveDown,
  MoveUp,
  Plus,
  Redo2,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PAPER_SIZES_PT,
  type ReconstructColorMode,
  type ReconstructFontFamily,
  type ReconstructPaperSize,
  type ReconstructedBlock,
  type ReconstructedDocument,
} from '../types/reconstruct';
import {
  applyColorModeToDocument,
  exportReconstructedImage,
  exportReconstructedPdf,
} from '../lib/documentReconstructor';
import { downloadBytes } from '../lib/pdfEngine';

interface ReconstructEditorModalProps {
  open: boolean;
  originalImageUrl: string;
  initialDoc: ReconstructedDocument | null;
  onClose: () => void;
  onSaveToLibrary: (title: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type ViewMode = 'split' | 'edit' | 'slider';

const COLOR_MODES: Array<{ id: ReconstructColorMode; label: string }> = [
  { id: 'color', label: 'Original Colour' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'bw', label: 'Pure B&W' },
  { id: 'enhanced', label: 'Enhanced' },
];

const FONT_FAMILIES: Array<{ id: ReconstructFontFamily; label: string }> = [
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
];

function cssFont(fam: ReconstructFontFamily): string {
  if (fam === 'serif') return 'Georgia, "Times New Roman", serif';
  if (fam === 'mono') return '"Courier New", Courier, monospace';
  return 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
}

export function ReconstructEditorModal({
  open,
  originalImageUrl,
  initialDoc,
  onClose,
  onSaveToLibrary,
  onNotify,
}: ReconstructEditorModalProps) {
  const [doc, setDoc] = useState<ReconstructedDocument | null>(initialDoc);
  const [undoStack, setUndoStack] = useState<ReconstructedDocument[]>([]);
  const [redoStack, setRedoStack] = useState<ReconstructedDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [sliderPos, setSliderPos] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);

  const pageCanvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    blockId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    snapshot: ReconstructedDocument;
  } | null>(null);

  useEffect(() => {
    if (open && initialDoc) {
      setDoc(initialDoc);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedId(initialDoc.blocks[0]?.id ?? null);
      setViewMode(window.innerWidth < 900 ? 'edit' : 'split');
      setZoom(1);
    }
  }, [open, initialDoc]);

  const commitDoc = useCallback((next: ReconstructedDocument, previous?: ReconstructedDocument) => {
    setDoc((curr) => {
      const prev = previous ?? curr;
      if (prev) {
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (!u.length || !doc) return u;
      const prev = u[u.length - 1];
      setRedoStack((r) => [...r.slice(-29), doc]);
      setDoc(prev);
      return u.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (!r.length || !doc) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u.slice(-29), doc]);
      setDoc(next);
      return r.slice(0, -1);
    });
  }, [doc]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleUndo, handleRedo]);

  if (!open || !doc) return null;

  const selectedBlock = doc.blocks.find((b) => b.id === selectedId) || null;
  const reviewCount = doc.blocks.filter((b) => b.needsReview).length;
  const paper = PAPER_SIZES_PT[doc.paperSize] || PAPER_SIZES_PT.A4;
  const pageBaseW = 540;
  const pageBaseH = Math.round(pageBaseW * (paper.height / paper.width));

  const updateBlock = (id: string, patch: Partial<ReconstructedBlock>) => {
    const next: ReconstructedDocument = {
      ...doc,
      blocks: doc.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    };
    commitDoc(next);
  };

  const handleColorMode = async (mode: ReconstructColorMode) => {
    if (mode === doc.colorMode) return;
    setFiltering(true);
    try {
      const prev = doc;
      const updated = await applyColorModeToDocument(doc, mode);
      commitDoc(updated, prev);
    } finally {
      setFiltering(false);
    }
  };

  const handleAddTextBlock = () => {
    const newBlock: ReconstructedBlock = {
      id: `blk_${Date.now()}`,
      type: 'paragraph',
      x: 0.08,
      y: 0.12,
      width: 0.6,
      height: 0.08,
      text: 'New text block — click to edit.',
      align: 'left',
      fontSize: 10.5,
      bold: false,
      italic: false,
      fontFamily: doc.fontFamily,
    };
    commitDoc({ ...doc, blocks: [...doc.blocks, newBlock] });
    setSelectedId(newBlock.id);
  };

  const handleReorderBlock = (id: string, dir: -1 | 1) => {
    const idx = doc.blocks.findIndex((b) => b.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= doc.blocks.length) return;
    const copy = [...doc.blocks];
    // Swap vertical slots smoothly so rearranging visibly moves sections on the page
    const a = copy[idx];
    const b = copy[target];
    copy[idx] = { ...b, y: a.y };
    copy[target] = { ...a, y: b.y };
    commitDoc({ ...doc, blocks: copy });
  };

  const handleDeleteBlock = (id: string) => {
    commitDoc({ ...doc, blocks: doc.blocks.filter((b) => b.id !== id) });
    if (selectedId === id) setSelectedId(null);
  };

  const startPointerDrag = (
    e: React.PointerEvent,
    block: ReconstructedBlock,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    setSelectedId(block.id);
    if (!pageCanvasRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      blockId: block.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: block.x,
      origY: block.y,
      origW: block.width,
      origH: block.height,
      snapshot: doc,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const ds = dragStateRef.current;
    const canvas = pageCanvasRef.current;
    if (!ds || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const innerW = rect.width * (1 - doc.margin * 2);
    const innerH = rect.height * (1 - doc.margin * 2);
    const dx = (e.clientX - ds.startX) / Math.max(innerW, 1);
    const dy = (e.clientY - ds.startY) / Math.max(innerH, 1);

    setDoc((curr) => {
      if (!curr) return curr;
      return {
        ...curr,
        blocks: curr.blocks.map((b) => {
          if (b.id !== ds.blockId) return b;
          if (ds.mode === 'move') {
            return {
              ...b,
              x: Math.max(0, Math.min(1 - b.width, ds.origX + dx)),
              y: Math.max(0, Math.min(1 - b.height, ds.origY + dy)),
            };
          }
          return {
            ...b,
            width: Math.max(0.06, Math.min(1 - b.x, ds.origW + dx)),
            height: Math.max(0.025, Math.min(1 - b.y, ds.origH + dy)),
          };
        }),
      };
    });
  };

  const onPointerUp = () => {
    const ds = dragStateRef.current;
    if (!ds) return;
    dragStateRef.current = null;
    if (doc && JSON.stringify(doc.blocks) !== JSON.stringify(ds.snapshot.blocks)) {
      setUndoStack((u) => [...u.slice(-29), ds.snapshot]);
      setRedoStack([]);
    }
  };

  const safeFileStem = (doc.title.trim() || 'Reconstructed_Document').replace(/[^\w\- ]/g, '_').trim();

  const handleExport = async (kind: 'pdf' | 'searchable-pdf' | 'jpg' | 'png' | 'library') => {
    setExportMenuOpen(false);
    setBusy(true);
    try {
      if (kind === 'pdf' || kind === 'searchable-pdf' || kind === 'library') {
        const bytes = await exportReconstructedPdf(doc, {
          searchableText: kind === 'searchable-pdf',
        });
        if (kind === 'library') {
          await onSaveToLibrary(doc.title.trim() || 'Scanned Document', bytes);
          onNotify('success', 'Saved reconstructed PDF to your library.');
          onClose();
        } else {
          downloadBytes(bytes, `${safeFileStem}.pdf`);
          onNotify(
            'success',
            kind === 'searchable-pdf' ? 'Exported Searchable PDF!' : 'Exported Reconstructed PDF!'
          );
        }
      } else {
        const bytes = await exportReconstructedImage(doc, kind === 'jpg' ? 'jpeg' : 'png', 2.4);
        downloadBytes(
          bytes,
          `${safeFileStem}.${kind}`,
          kind === 'jpg' ? 'image/jpeg' : 'image/png'
        );
        onNotify('success', `Exported high-resolution ${kind.toUpperCase()}!`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const renderReconstructedSheet = (interactive: boolean) => {
    const scaledW = Math.round(pageBaseW * zoom);
    const scaledH = Math.round(pageBaseH * zoom);
    const isGray = doc.colorMode === 'bw' || doc.colorMode === 'grayscale';

    return (
      <div
        ref={interactive ? pageCanvasRef : undefined}
        onClick={interactive ? () => setSelectedId(null) : undefined}
        className="relative bg-white text-[#111827] shadow-xl border border-gray-300 shrink-0 select-none overflow-hidden"
        style={{ width: scaledW, height: scaledH }}
      >
        <div
          className="absolute"
          style={{
            left: `${doc.margin * 100}%`,
            top: `${doc.margin * 100}%`,
            right: `${doc.margin * 100}%`,
            bottom: `${doc.margin * 100}%`,
          }}
        >
          {doc.blocks.map((blk) => {
            const isSel = interactive && selectedId === blk.id;
            const fontPx = blk.fontSize * zoom * (pageBaseW / PAPER_SIZES_PT.A4.width);

            return (
              <div
                key={blk.id}
                onPointerDown={interactive ? (e) => startPointerDrag(e, blk, 'move') : undefined}
                onClick={
                  interactive
                    ? (e) => {
                        e.stopPropagation();
                        setSelectedId(blk.id);
                      }
                    : undefined
                }
                style={{
                  position: 'absolute',
                  left: `${blk.x * 100}%`,
                  top: `${blk.y * 100}%`,
                  width: `${blk.width * 100}%`,
                  height: `${blk.height * 100}%`,
                  fontFamily: cssFont(blk.fontFamily || doc.fontFamily),
                  fontSize: `${fontPx}px`,
                  fontWeight: blk.bold ? 700 : 400,
                  fontStyle: blk.italic ? 'italic' : 'normal',
                  textAlign: blk.align,
                  lineHeight: blk.type === 'heading' ? 1.2 : 1.32,
                  cursor: interactive ? 'move' : 'default',
                }}
                className={`transition-shadow ${
                  isSel
                    ? 'ring-2 ring-[#DC2626] z-20 bg-red-50/15'
                    : interactive
                      ? 'hover:ring-1 hover:ring-[#DC2626]/40 z-10'
                      : ''
                } ${blk.needsReview && interactive ? 'outline-1 outline-dashed outline-amber-500' : ''}`}
              >
                {blk.type === 'image' && blk.displayCropUrl ? (
                  <img
                    src={blk.displayCropUrl}
                    alt={blk.imageLabel || 'Preserved image'}
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                ) : blk.type === 'divider' ? (
                  <div className="w-full h-full flex items-center">
                    <div
                      className="w-full"
                      style={{
                        height: 1,
                        backgroundColor: isGray ? '#3f3f46' : '#cbd5e1',
                      }}
                    />
                  </div>
                ) : blk.type === 'table' && blk.tableRows?.length ? (
                  <div className="w-full h-full overflow-hidden">
                    <table
                      className="w-full border-collapse text-left"
                      style={{ fontSize: `${Math.max(7, fontPx)}px` }}
                    >
                      <tbody>
                        {blk.tableRows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            style={{
                              backgroundColor:
                                rIdx === 0 ? (isGray ? '#ececec' : '#f1f5f9') : 'transparent',
                            }}
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-1.5 py-0.5 align-top"
                                style={{
                                  border: `1px solid ${isGray ? '#737373' : '#cbd5e1'}`,
                                  fontWeight: rIdx === 0 ? 700 : 400,
                                }}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div
                    className={`whitespace-pre-wrap break-words w-full h-full overflow-hidden ${
                      blk.type === 'footer' ? 'text-[#52525b]' : 'text-[#111111]'
                    }`}
                  >
                    {blk.text}
                  </div>
                )}

                {blk.needsReview && interactive && (
                  <span
                    title={blk.reviewNote || 'Check spelling or numbers'}
                    className="absolute -top-2.5 -right-2 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow"
                  >
                    <AlertTriangle className="w-2.5 h-2.5" />
                  </span>
                )}

                {isSel && (
                  <div
                    onPointerDown={(e) => startPointerDrag(e, blk, 'resize')}
                    title="Drag to resize"
                    className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-[#DC2626] border border-white cursor-nwse-resize shadow touch-none"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1115]/80 backdrop-blur-xs flex flex-col"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Top Action Bar */}
      <div className="bg-white dark:bg-[#121620] border-b border-[#E4E7EC] dark:border-[#252C3B] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433]"
          >
            <X className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => commitDoc({ ...doc, title: e.target.value })}
            className="text-sm font-semibold bg-transparent focus:outline-none border-b border-transparent focus:border-[#DC2626] px-1 max-w-[180px] sm:max-w-[260px] truncate"
          />
          {reviewCount > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
              <AlertTriangle className="w-3 h-3" />
              {reviewCount} to review
            </span>
          )}
        </div>

        {/* Comparison Mode + Undo/Redo + Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-[#F3F4F6] dark:bg-[#191F2C] p-0.5 text-[11px] font-medium">
            <button
              onClick={() => setViewMode('split')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                viewMode === 'split' ? 'bg-white dark:bg-[#252C3B] text-[#DC2626] shadow-xs' : ''
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Before / After</span>
            </button>
            <button
              onClick={() => setViewMode('slider')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1 ${
                viewMode === 'slider' ? 'bg-white dark:bg-[#252C3B] text-[#DC2626] shadow-xs' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Slider</span>
            </button>
            <button
              onClick={() => setViewMode('edit')}
              className={`px-2.5 py-1 rounded-md ${
                viewMode === 'edit' ? 'bg-white dark:bg-[#252C3B] text-[#DC2626] shadow-xs' : ''
              }`}
            >
              Edit
            </button>
          </div>

          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            className="p-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433] disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Shift+Z)"
            className="p-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433] disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            disabled={busy}
            onClick={() => handleExport('library')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F3F4F6] dark:bg-[#191F2C] hover:bg-gray-200 dark:hover:bg-[#252C3B] rounded-lg disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#DC2626]" />
            Save PDF
          </button>

          <div className="relative">
            <button
              disabled={busy}
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Export
            </button>
            {exportMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setExportMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-52 z-30 rounded-xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#2A303B] shadow-xl p-1.5 text-xs space-y-0.5">
                  <button
                    onClick={() => handleExport('pdf')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#232833] text-left"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#DC2626]" />
                    PDF (Vector Layout)
                  </button>
                  <button
                    onClick={() => handleExport('searchable-pdf')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#232833] text-left"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#DC2626]" />
                    Searchable PDF (OCR)
                  </button>
                  <button
                    onClick={() => handleExport('jpg')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#232833] text-left"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#DC2626]" />
                    JPG (High Quality)
                  </button>
                  <button
                    onClick={() => handleExport('png')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#232833] text-left"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#DC2626]" />
                    PNG (Crisp Lossless)
                  </button>
                  <div className="my-1 border-t border-[#E5E7EB] dark:border-[#2A303B] sm:hidden" />
                  <button
                    onClick={() => handleExport('library')}
                    className="sm:hidden w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] dark:hover:bg-[#232833] text-left"
                  >
                    <Save className="w-3.5 h-3.5 text-[#DC2626]" />
                    Save to Library
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Formatting & Document Mode Toolbar */}
      <div className="bg-[#F9FAFB] dark:bg-[#161B26] border-b border-[#E4E7EC] dark:border-[#252C3B] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5 flex-wrap">
          {COLOR_MODES.map((m) => (
            <button
              key={m.id}
              disabled={filtering}
              onClick={() => handleColorMode(m.id)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                doc.colorMode === m.id
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-white dark:bg-[#1E2433] border border-[#E4E7EC] dark:border-[#2A303B] hover:border-[#DC2626]/50'
              }`}
            >
              {m.label}
            </button>
          ))}
          {filtering && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={doc.paperSize}
            onChange={(e) => commitDoc({ ...doc, paperSize: e.target.value as ReconstructPaperSize })}
            aria-label="Paper size"
            className="px-2 py-1 rounded-lg bg-white dark:bg-[#1E2433] border border-[#E4E7EC] dark:border-[#2A303B]"
          >
            {(Object.keys(PAPER_SIZES_PT) as ReconstructPaperSize[]).map((sz) => (
              <option key={sz} value={sz}>
                {PAPER_SIZES_PT[sz].label}
              </option>
            ))}
          </select>

          <select
            value={doc.fontFamily}
            onChange={(e) => {
              const fam = e.target.value as ReconstructFontFamily;
              commitDoc({
                ...doc,
                fontFamily: fam,
                blocks: doc.blocks.map((b) => ({ ...b, fontFamily: fam })),
              });
            }}
            aria-label="Document font"
            className="px-2 py-1 rounded-lg bg-white dark:bg-[#1E2433] border border-[#E4E7EC] dark:border-[#2A303B]"
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
            Margin
            <input
              type="range"
              min={0.01}
              max={0.12}
              step={0.005}
              value={doc.margin}
              onChange={(e) => setDoc({ ...doc, margin: Number(e.target.value) })}
              className="w-16 accent-[#DC2626]"
            />
          </label>

          <button
            onClick={handleAddTextBlock}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1E2433] border border-[#E4E7EC] dark:border-[#2A303B] hover:border-[#DC2626]/50 font-medium"
          >
            <Plus className="w-3.5 h-3.5 text-[#DC2626]" />
            Text
          </button>

          <div className="inline-flex items-center gap-0.5 bg-white dark:bg-[#1E2433] border border-[#E4E7EC] dark:border-[#2A303B] rounded-lg px-1">
            <button onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))} className="p-1">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="tabular-nums w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))} className="p-1">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-[#E5E7EB] dark:bg-[#0B0D12]">
        {/* Canvas Area */}
        <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex justify-center items-start gap-6">
          {viewMode === 'split' && (
            <>
              <div className="flex flex-col items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4B5563] dark:text-[#9CA3AF]">
                  Original Picture
                </span>
                <div
                  className="bg-white shadow-xl border border-gray-300 overflow-hidden"
                  style={{ width: Math.round(pageBaseW * zoom), height: Math.round(pageBaseH * zoom) }}
                >
                  <img
                    src={originalImageUrl}
                    alt="Original document"
                    className="w-full h-full object-contain bg-[#F9FAFB]"
                  />
                </div>
              </div>
              <div className="flex flex-col items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                  AI Reconstructed Document
                </span>
                {renderReconstructedSheet(true)}
              </div>
            </>
          )}

          {viewMode === 'edit' && (
            <div className="flex flex-col items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                AI Reconstructed Document (Click blocks to edit, drag to move)
              </span>
              {renderReconstructedSheet(true)}
            </div>
          )}

          {viewMode === 'slider' && (
            <div className="flex flex-col items-center gap-3 shrink-0">
              <div
                className="relative overflow-hidden shadow-xl"
                style={{ width: Math.round(pageBaseW * zoom), height: Math.round(pageBaseH * zoom) }}
              >
                {renderReconstructedSheet(false)}
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={originalImageUrl}
                    alt="Original comparison"
                    className="w-full h-full object-contain bg-white"
                  />
                </div>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#DC2626] pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium pointer-events-none">
                  Original
                </span>
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-medium pointer-events-none">
                  Reconstructed
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Comparison slider"
                className="w-64 sm:w-80 accent-[#DC2626]"
              />
            </div>
          )}
        </div>

        {/* Right Side Block Inspector */}
        <aside className="w-full lg:w-80 bg-white dark:bg-[#121620] border-t lg:border-t-0 lg:border-l border-[#E4E7EC] dark:border-[#252C3B] p-4 space-y-4 overflow-y-auto max-h-[42vh] lg:max-h-none shrink-0">
          {doc.correctionSummary && (
            <div className="p-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] text-[11px] text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
              <strong className="text-[#111827] dark:text-[#F1F5F9]">AI Notes: </strong>
              {doc.correctionSummary}
            </div>
          )}

          {selectedBlock ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#DC2626]">
                  {selectedBlock.type === 'image' ? selectedBlock.imageLabel || 'Image Region' : selectedBlock.type}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => handleReorderBlock(selectedBlock.id, -1)}
                    title="Move section earlier"
                    className="p-1 rounded hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433]"
                  >
                    <MoveUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleReorderBlock(selectedBlock.id, 1)}
                    title="Move section later"
                    className="p-1 rounded hover:bg-[#F3F4F6] dark:hover:bg-[#1E2433]"
                  >
                    <MoveDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteBlock(selectedBlock.id)}
                    title="Delete block"
                    className="p-1 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedBlock.needsReview && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11px] space-y-1.5">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Manual review suggested
                  </div>
                  {selectedBlock.reviewNote && (
                    <p className="text-amber-700 dark:text-amber-200/90">{selectedBlock.reviewNote}</p>
                  )}
                  <button
                    onClick={() => updateBlock(selectedBlock.id, { needsReview: false })}
                    className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium hover:underline"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Mark reviewed
                  </button>
                </div>
              )}

              {selectedBlock.type === 'image' ? (
                <div className="space-y-2 text-xs text-[#5B6472] dark:text-[#94A3B8]">
                  {selectedBlock.displayCropUrl && (
                    <img
                      src={selectedBlock.displayCropUrl}
                      alt={selectedBlock.imageLabel || 'Crop preview'}
                      className="max-h-36 mx-auto rounded border border-[#E4E7EC] dark:border-[#252C3B] bg-white object-contain"
                    />
                  )}
                  <p>
                    Drag this image on the page to reposition it, or drag the red bottom-right handle to resize while preserving proportions.
                  </p>
                </div>
              ) : selectedBlock.type === 'table' && selectedBlock.tableRows?.length ? (
                <div className="space-y-2">
                  <label className="text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8]">
                    Edit table cells
                  </label>
                  <div className="overflow-x-auto max-h-60 border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg">
                    <table className="w-full text-[11px] border-collapse">
                      <tbody>
                        {selectedBlock.tableRows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-[#E4E7EC] dark:border-[#252C3B] p-0.5">
                                <input
                                  type="text"
                                  value={cell}
                                  onChange={(e) => {
                                    const nextRows = selectedBlock.tableRows!.map((r, ri) =>
                                      ri === rIdx ? r.map((c, ci) => (ci === cIdx ? e.target.value : c)) : r
                                    );
                                    updateBlock(selectedBlock.id, { tableRows: nextRows });
                                  }}
                                  className="w-full min-w-[68px] px-1.5 py-1 bg-transparent focus:outline-none focus:bg-red-50/40"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : selectedBlock.type !== 'divider' ? (
                <>
                  <div className="flex flex-wrap items-center gap-1">
                    <select
                      value={selectedBlock.fontFamily || doc.fontFamily}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, { fontFamily: e.target.value as ReconstructFontFamily })
                      }
                      className="text-xs px-2 py-1 rounded bg-[#F3F4F6] dark:bg-[#191F2C]"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={6}
                      max={40}
                      step={0.5}
                      value={selectedBlock.fontSize}
                      onChange={(e) => updateBlock(selectedBlock.id, { fontSize: Number(e.target.value) || 10 })}
                      className="w-14 text-xs px-1.5 py-1 rounded bg-[#F3F4F6] dark:bg-[#191F2C] tabular-nums"
                    />
                    <button
                      onClick={() => updateBlock(selectedBlock.id, { bold: !selectedBlock.bold })}
                      className={`p-1.5 rounded ${selectedBlock.bold ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] dark:bg-[#191F2C]'}`}
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => updateBlock(selectedBlock.id, { italic: !selectedBlock.italic })}
                      className={`p-1.5 rounded ${selectedBlock.italic ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] dark:bg-[#191F2C]'}`}
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    {(['left', 'center', 'right'] as const).map((al) => {
                      const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
                      return (
                        <button
                          key={al}
                          onClick={() => updateBlock(selectedBlock.id, { align: al })}
                          className={`p-1.5 rounded ${selectedBlock.align === al ? 'bg-[#DC2626] text-white' : 'bg-[#F3F4F6] dark:bg-[#191F2C]'}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    rows={6}
                    value={selectedBlock.text}
                    onChange={(e) => updateBlock(selectedBlock.id, { text: e.target.value })}
                    className="w-full p-2.5 text-xs leading-relaxed bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626] resize-y"
                  />
                </>
              ) : null}
            </div>
          ) : (
            <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] space-y-2 py-4 text-center">
              <p>Click any heading, paragraph, table, or image on the reconstructed page to edit, move, resize, or format it.</p>
            </div>
          )}

          {/* Compact Section List */}
          <div className="pt-2 border-t border-[#E4E7EC] dark:border-[#252C3B] space-y-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#9CA3AF]">
              Sections ({doc.blocks.length})
            </div>
            <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
              {doc.blocks.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedId(b.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-[11px] transition-colors ${
                    selectedId === b.id
                      ? 'bg-red-50 dark:bg-red-950/30 text-[#DC2626] font-medium'
                      : 'hover:bg-[#F3F4F6] dark:hover:bg-[#191F2C]'
                  }`}
                >
                  <span className="truncate">
                    {i + 1}. {b.type === 'image' ? b.imageLabel || 'Image' : b.type === 'table' ? 'Table' : b.text.slice(0, 32) || b.type}
                  </span>
                  {b.needsReview && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
