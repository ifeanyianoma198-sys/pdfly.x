import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Save, Share2, X } from 'lucide-react';
import { destroyPdfDoc, downloadBytes, loadPdfJsDoc, shareOrDownloadFile } from '../lib/pdfEngine';
import { generateAiAnswerPdfBytes, type AiPdfExportOptions } from '../lib/aiPdfExport';
import { formatBytes } from '../lib/indexedDb';

interface AiPdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  exportOptions: AiPdfExportOptions | null;
  onSaveToLibrary: (title: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function AiPdfPreviewModal({
  open,
  onClose,
  exportOptions,
  onSaveToLibrary,
  onNotify,
}: AiPdfPreviewModalProps) {
  const [title, setTitle] = useState('Study Solution');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pagePreviews, setPagePreviews] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const [saving, setSaving] = useState(false);
  const lastKeyRef = useRef('');

  useEffect(() => {
    if (open && exportOptions) {
      setTitle(exportOptions.title || 'Study Solution');
    }
  }, [open, exportOptions]);

  useEffect(() => {
    if (!open || !exportOptions) return;

    const firstEntry = exportOptions.entries[0];
    const key = `${title}__${exportOptions.entries.length}__${firstEntry?.question?.slice(0, 30) || ''}__${firstEntry?.answer?.length || 0}__${firstEntry?.answer?.slice(0, 60) || ''}`;
    if (lastKeyRef.current === key && pdfBytes) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setRendering(true);
      try {
        const bytes = await generateAiAnswerPdfBytes({
          ...exportOptions,
          title: title.trim() || 'Study Solution',
        });
        if (cancelled) return;
        setPdfBytes(bytes);
        lastKeyRef.current = key;

        const pdfDoc = await loadPdfJsDoc(bytes);
        try {
          const urls: string[] = [];
          const count = Math.min(pdfDoc.numPages, 20);
          for (let i = 1; i <= count; i++) {
            const page = await pdfDoc.getPage(i);
            const vp = page.getViewport({ scale: 1.35 });
            const canvas = document.createElement('canvas');
            canvas.width = Math.floor(vp.width);
            canvas.height = Math.floor(vp.height);
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
            urls.push(canvas.toDataURL('image/jpeg', 0.88));
          }
          if (!cancelled) setPagePreviews(urls);
        } finally {
          await destroyPdfDoc(pdfDoc);
        }
      } catch (err) {
        if (!cancelled) {
          onNotify('error', err instanceof Error ? err.message : 'Could not generate PDF preview.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exportOptions, title]);

  if (!open || !exportOptions) return null;

  const fileName = `${(title.trim() || 'Study_Solution').replace(/[^\w\- ]/g, '_').trim()}.pdf`;

  const handleDownload = () => {
    if (!pdfBytes) return;
    downloadBytes(pdfBytes, fileName);
    onNotify('success', 'Downloaded A4 PDF.');
  };

  const handleShare = async () => {
    if (!pdfBytes) return;
    const mode = await shareOrDownloadFile(pdfBytes, fileName);
    onNotify('success', mode === 'shared' ? 'Shared PDF.' : 'Downloaded PDF.');
  };

  const handleSave = async () => {
    if (!pdfBytes) return;
    setSaving(true);
    try {
      await onSaveToLibrary(title.trim() || 'Study Solution', pdfBytes);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0F1115]/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-pdfly-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262B36] shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">PDF Preview (A4)</h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
              {rendering
                ? 'Rendering pages...'
                : `${pagePreviews.length} ${pagePreviews.length === 1 ? 'page' : 'pages'}${pdfBytes ? ` · ${formatBytes(pdfBytes.byteLength)}` : ''}`}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close preview"
            className="p-2 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Editable Title */}
        <div className="px-5 py-3 bg-[#F9FAFB] dark:bg-[#12151B] border-b border-[#E5E7EB] dark:border-[#262B36] flex items-center gap-3 shrink-0">
          <label className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] whitespace-nowrap">
            File Name
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={90}
            className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#2C323E] rounded-lg focus:outline-none focus:border-[#DC2626]"
          />
        </div>

        {/* Scrollable A4 Page Canvas Previews */}
        <div className="flex-1 min-h-0 overflow-y-auto pdf-desk-bg p-4 sm:p-6 space-y-5">
          {rendering && pagePreviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-6 h-6 animate-spin text-[#DC2626]" />
              Formatting A4 document preview...
            </div>
          ) : (
            pagePreviews.map((src, idx) => (
              <div key={idx} className="max-w-[560px] mx-auto space-y-1.5">
                <img
                  src={src}
                  alt={`PDF preview page ${idx + 1}`}
                  className="w-full h-auto bg-white rounded-sm pdf-sheet-shadow"
                />
                <div className="text-center text-[11px] text-[#6B7280] tabular-nums">
                  Page {idx + 1} of {pagePreviews.length}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-[#E5E7EB] dark:border-[#262B36] bg-white dark:bg-[#161920] shrink-0">
          <button
            onClick={handleShare}
            disabled={!pdfBytes || rendering}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F3F4F6] dark:bg-[#232833] hover:bg-gray-200 dark:hover:bg-[#2C323E] rounded-lg disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
          <button
            onClick={handleSave}
            disabled={!pdfBytes || rendering || saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#2C323E] hover:border-[#DC2626] rounded-lg disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[#DC2626]" />}
            Save to Library
          </button>
          <button
            onClick={handleDownload}
            disabled={!pdfBytes || rendering}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
