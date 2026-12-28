import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderUp,
  Layers,
  Lock,
  Minimize2,
  Moon,
  ScanLine,
  Scissors,
  Search,
  Sparkles,
  Sun,
  Upload,
  Wrench,
  FileOutput,
} from 'lucide-react';
import type { NavSection, PdfDocumentRecord, ToolId } from '../types/pdf';
import { formatBytes } from '../lib/indexedDb';
import { PdfFileIcon } from './PdfLogo';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Documents' | 'Tools' | 'Navigation';
  title: string;
  subtitle?: string;
  icon: typeof FileText;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  documents: PdfDocumentRecord[];
  darkMode: boolean;
  onToggleTheme: () => void;
  onImportClick: () => void;
  onImportFolderClick: () => void;
  onCreateClick: () => void;
  onOpenDocument: (doc: PdfDocumentRecord) => void;
  onOpenTool: (toolId: ToolId) => void;
  onNavigate: (section: NavSection) => void;
}

export function CommandPalette({
  open,
  onClose,
  documents,
  darkMode,
  onToggleTheme,
  onImportClick,
  onImportFolderClick,
  onCreateClick,
  onOpenDocument,
  onOpenTool,
  onNavigate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: 'act-import',
        group: 'Actions',
        title: 'Import document from device',
        subtitle: 'PDF, Word, Excel, PowerPoint, text, or images',
        icon: Upload,
        run: onImportClick,
      },
      {
        id: 'act-import-folder',
        group: 'Actions',
        title: 'Import folder of documents',
        subtitle: 'Keep folder structure & auto-convert docs to PDF',
        icon: FolderUp,
        run: onImportFolderClick,
      },
      {
        id: 'act-create',
        group: 'Actions',
        title: 'Create new PDF',
        subtitle: 'Start blank or typeset text',
        icon: FilePlus2,
        run: onCreateClick,
      },
      {
        id: 'act-scan',
        group: 'Actions',
        title: 'Scan document with OCR',
        subtitle: 'Camera capture & searchable PDF',
        icon: ScanLine,
        run: () => onNavigate('scan'),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: darkMode ? 'Switch to light appearance' : 'Switch to dark appearance',
        subtitle: 'Toggle workspace color theme',
        icon: darkMode ? Sun : Moon,
        run: onToggleTheme,
      },
    ];

    const docItems: CommandItem[] = documents
      .filter((d) => !d.trashed && d.hasBlob !== false)
      .slice(0, 12)
      .map((d) => ({
        id: `doc-${d.id}`,
        group: 'Documents',
        title: d.title,
        subtitle: `${d.pageCount || '—'} pages · ${formatBytes(d.sizeBytes)}`,
        icon: FileText,
        run: () => onOpenDocument(d),
      }));

    const toolItems: CommandItem[] = [
      { id: 't-merge', group: 'Tools', title: 'Merge PDFs', subtitle: 'Combine multiple documents', icon: Layers, run: () => onOpenTool('merge') },
      { id: 't-split', group: 'Tools', title: 'Split PDF', subtitle: 'Separate pages or ranges', icon: Scissors, run: () => onOpenTool('split') },
      { id: 't-compress', group: 'Tools', title: 'Compress PDF', subtitle: 'Reduce file size', icon: Minimize2, run: () => onOpenTool('compress') },
      { id: 't-word', group: 'Tools', title: 'PDF to Word', subtitle: 'Export editable .docx', icon: FileOutput, run: () => onOpenTool('pdf-to-word') },
      { id: 't-protect', group: 'Tools', title: 'Password Protect PDF', subtitle: 'Encrypt with AES-256', icon: Lock, run: () => onOpenTool('protect') },
    ];

    const navItems: CommandItem[] = [
      { id: 'n-tools', group: 'Navigation', title: 'Open all PDF tools', icon: Wrench, run: () => onNavigate('tools') },
      { id: 'n-ai', group: 'Navigation', title: 'Open AI Assistant', icon: Sparkles, run: () => onNavigate('ai') },
      { id: 'n-files', group: 'Navigation', title: 'Open File Manager', icon: FolderOpen, run: () => onNavigate('files') },
    ];

    const all = [...actions, ...docItems, ...toolItems, ...navItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [
    darkMode,
    documents,
    onCreateClick,
    onImportClick,
    onImportFolderClick,
    onNavigate,
    onOpenDocument,
    onOpenTool,
    onToggleTheme,
    query,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const grouped: Array<{ group: string; entries: Array<{ item: CommandItem; flatIdx: number }> }> = [];
  items.forEach((item, flatIdx) => {
    let bucket = grouped.find((g) => g.group === item.group);
    if (!bucket) {
      bucket = { group: item.group, entries: [] };
      grouped.push(bucket);
    }
    bucket.entries.push({ item, flatIdx });
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4 bg-[#0F1115]/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.45)] overflow-hidden animate-pdfly-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-[#E4E7EC] dark:border-[#252C3B]">
          <Search className="w-4 h-4 text-[#5B6472] dark:text-[#94A3B8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a document, PDF tool, or action..."
            className="flex-1 bg-transparent text-sm text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex px-1.5 py-0.5 text-[10px] font-mono text-[#5B6472] dark:text-[#94A3B8] bg-[#F1F3F6] dark:bg-[#191F2C] rounded">
            Esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5B6472] dark:text-[#94A3B8]">
              No matching documents, tools, or commands.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group}>
                <div className="px-2.5 pb-1 text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8]">
                  {section.group}
                </div>
                <div className="space-y-0.5">
                  {section.entries.map(({ item, flatIdx }) => {
                    const Icon = item.icon;
                    const active = flatIdx === activeIdx;
                    return (
                      <button
                        key={item.id}
                        onMouseEnter={() => setActiveIdx(flatIdx)}
                        onClick={() => {
                          item.run();
                          onClose();
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          active
                            ? 'bg-[#F1F3F6] dark:bg-[#191F2C] text-[#111827] dark:text-[#F8FAFC]'
                            : 'text-[#374151] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {item.group === 'Documents' ? (
                          <PdfFileIcon className="w-8 h-8 shrink-0" />
                        ) : (
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#F1F3F6] dark:bg-[#191F2C] text-[#5B6472] dark:text-[#94A3B8]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{item.title}</div>
                          {item.subtitle && (
                            <div className="text-xs text-[#5B6472] dark:text-[#94A3B8] truncate tabular-nums">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                        {active && <ArrowRight className="w-3.5 h-3.5 text-[#5B6472] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between px-4 py-2.5 bg-[#F8F9FB] dark:bg-[#0F1115] border-t border-[#E4E7EC] dark:border-[#252C3B] text-[11px] text-[#5B6472] dark:text-[#94A3B8]">
          <span>Use ↑ ↓ arrows to navigate, Enter to run</span>
          <span className="font-mono">⌘K</span>
        </div>
      </div>
    </div>
  );
}
