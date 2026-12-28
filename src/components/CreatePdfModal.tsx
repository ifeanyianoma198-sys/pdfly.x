import { useState } from 'react';
import { X, FilePlus2, Loader2 } from 'lucide-react';
import { createPdfFromText } from '../lib/pdfTools';

interface CreatePdfModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (title: string, bytes: Uint8Array, openAfter: boolean) => Promise<void>;
}

export function CreatePdfModal({ open, onClose, onCreated }: CreatePdfModalProps) {
  const [title, setTitle] = useState('Untitled Document');
  const [content, setContent] = useState('');
  const [fontSize, setFontSize] = useState(11.5);
  const [openAfter, setOpenAfter] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim() || 'Untitled Document';
    setBusy(true);
    setError('');
    try {
      const bytes = await createPdfFromText(safeTitle, content, fontSize);
      await onCreated(safeTitle, bytes, openAfter);
      setTitle('Untitled Document');
      setContent('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-t-2xl sm:rounded-xl p-5 sm:p-6 space-y-5 animate-pdfly-in max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-[#3B82F6] flex items-center justify-center">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold leading-tight">Create New PDF</h2>
              <p className="text-xs text-[#5B6472] dark:text-[#94A3B8]">
                Start blank or write structured text directly into a crisp PDF
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] mb-1.5">
              Document title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Meeting Notes, Invoice Draft, Essay..."
              className="w-full px-3 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0B0E14] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              maxLength={140}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#5B6472] dark:text-[#94A3B8]">
                Body content (optional)
              </label>
              <div className="flex items-center gap-2 text-xs text-[#5B6472] dark:text-[#94A3B8]">
                <span>Text size</span>
                <select
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="bg-[#F8F9FB] dark:bg-[#0B0E14] border border-[#E4E7EC] dark:border-[#252C3B] rounded px-2 py-0.5 text-xs tabular-nums"
                >
                  <option value={10}>10 pt</option>
                  <option value={11.5}>11.5 pt</option>
                  <option value={13}>13 pt</option>
                  <option value={15}>15 pt</option>
                </select>
              </div>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={8}
              placeholder="Type or paste content here. Leave blank to create a clean single-page PDF ready for drawing, text boxes, or signatures."
              className="w-full px-3 py-2.5 text-sm bg-[#F8F9FB] dark:bg-[#0B0E14] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8] resize-y leading-relaxed"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#374151] dark:text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={openAfter}
              onChange={(e) => setOpenAfter(e.target.checked)}
              className="w-4 h-4 rounded accent-[#1D4ED8]"
            />
            Open in reader immediately after creation
          </label>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E4E7EC] dark:border-[#252C3B]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Create PDF
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
