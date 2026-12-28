import { useMemo, useState } from 'react';
import {
  FileText,
  FilePlus2,
  Upload,
  Search,
  Star,
  Layers,
  Scissors,
  Minimize2,
  Lock,
  ScanLine,
  FileOutput,
  ArrowUpRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { NavSection, PdfDocumentRecord, ToolId } from '../types/pdf';
import { formatBytes, formatRelativeDate } from '../lib/indexedDb';

interface HomeDashboardProps {
  documents: PdfDocumentRecord[];
  folderCount: number;
  storageUsed: number;
  storageQuota: number;
  onImportClick: () => void;
  onCreateClick: () => void;
  onOpenDocument: (doc: PdfDocumentRecord) => void;
  onToggleStar: (doc: PdfDocumentRecord) => void;
  onNavigate: (section: NavSection) => void;
  onOpenTool: (toolId: ToolId) => void;
  onAskAi: (doc: PdfDocumentRecord) => void;
}

const QUICK_TOOLS: Array<{
  id: ToolId | 'scan';
  label: string;
  desc: string;
  icon: typeof Layers;
}> = [
  { id: 'merge', label: 'Merge PDF', desc: 'Combine files', icon: Layers },
  { id: 'split', label: 'Split PDF', desc: 'Extract ranges', icon: Scissors },
  { id: 'compress', label: 'Compress', desc: 'Shrink file size', icon: Minimize2 },
  { id: 'pdf-to-word', label: 'PDF to Word', desc: 'Export .docx', icon: FileOutput },
  { id: 'protect', label: 'Protect PDF', desc: 'AES-256 lock', icon: Lock },
  { id: 'scan', label: 'Scan & OCR', desc: 'Searchable PDF', icon: ScanLine },
];

export function HomeDashboard({
  documents,
  folderCount,
  storageUsed,
  storageQuota,
  onImportClick,
  onCreateClick,
  onOpenDocument,
  onToggleStar,
  onNavigate,
  onOpenTool,
  onAskAi,
}: HomeDashboardProps) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'recent' | 'opened' | 'starred'>('recent');

  const activeDocs = useMemo(() => documents.filter((d) => !d.trashed), [documents]);
  const starredCount = useMemo(() => activeDocs.filter((d) => d.starred).length, [activeDocs]);
  const usagePct = Math.min(100, storageQuota > 0 ? (storageUsed / storageQuota) * 100 : 0);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = activeDocs;
    if (tab === 'starred') {
      list = list.filter((d) => d.starred);
    } else if (tab === 'opened') {
      list = list
        .filter((d) => d.lastOpenedAt !== null)
        .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    } else {
      list = [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    if (q) {
      list = list.filter(
        (d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)
      );
    }
    return list.slice(0, 12);
  }, [activeDocs, tab, search]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 animate-pdfly-in">
      {/* Header & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
            Workspace
          </h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            Read, edit, convert, scan, and summarize your PDF library in one place.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onCreateClick}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            Create PDF
          </button>
          <button
            onClick={onImportClick}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Import PDF
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#5B6472] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search documents by title or filename..."
          className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-sm bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] transition-shadow"
        />
      </div>

      {/* Clean hairline summary metrics strip (real computed numbers) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC] dark:divide-[#252C3B]">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#5B6472] dark:text-[#94A3B8]">Documents</div>
          <div className="text-2xl font-semibold tabular-nums mt-1">{activeDocs.length}</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#5B6472] dark:text-[#94A3B8]">Starred</div>
          <div className="text-2xl font-semibold tabular-nums mt-1">{starredCount}</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#5B6472] dark:text-[#94A3B8]">Folders</div>
          <div className="text-2xl font-semibold tabular-nums mt-1">{folderCount}</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-[#5B6472] dark:text-[#94A3B8]">
            <span>Local storage</span>
            <span className="font-mono tabular-nums">{usagePct < 0.1 && storageUsed > 0 ? '<0.1%' : `${usagePct.toFixed(1)}%`}</span>
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums mt-1">
            {formatBytes(storageUsed)}
            <span className="text-xs font-normal text-[#5B6472] dark:text-[#94A3B8] ml-1.5">
              / {formatBytes(storageQuota)}
            </span>
          </div>
          <div className="h-1 bg-[#F1F3F6] dark:bg-[#191F2C] rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-[#1D4ED8] dark:bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${Math.max(storageUsed > 0 ? 2 : 0, usagePct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Quick Access Tools */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F1F5F9]">Quick Tools</h2>
          <button
            onClick={() => onNavigate('tools')}
            className="text-xs font-medium text-[#1D4ED8] dark:text-[#3B82F6] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            All tools
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {QUICK_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                onClick={() => (tool.id === 'scan' ? onNavigate('scan') : onOpenTool(tool.id))}
                className="group text-left p-3.5 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#1D4ED8]/50 dark:hover:border-[#3B82F6]/50 rounded-xl transition-all min-h-[88px] flex flex-col justify-between"
              >
                <Icon className="w-4 h-4 text-[#1D4ED8] dark:text-[#3B82F6]" />
                <div className="mt-3">
                  <div className="text-sm font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                    {tool.label}
                  </div>
                  <div className="text-xs text-[#5B6472] dark:text-[#94A3B8] truncate">{tool.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Documents List / Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] dark:bg-[#191F2C] rounded-lg w-fit">
            {(
              [
                { id: 'recent', label: 'Recent' },
                { id: 'opened', label: 'Recently Opened' },
                { id: 'starred', label: 'Starred' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#121620] text-[#111827] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => onNavigate('files')}
            className="text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] inline-flex items-center gap-1 whitespace-nowrap w-fit"
          >
            Manage all files
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {visibleDocs.length === 0 ? (
          <div className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-10 text-center space-y-3">
            <FileText className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <div>
              <h3 className="text-sm font-semibold">
                {search
                  ? 'No matching documents'
                  : tab === 'starred'
                    ? 'No starred documents yet'
                    : tab === 'opened'
                      ? 'No recently opened PDFs'
                      : 'Your library is empty'}
              </h3>
              <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1">
                {search
                  ? 'Try searching a different filename or title.'
                  : 'Import a PDF from your device or create a new document to get started.'}
              </p>
            </div>
            {!search && tab === 'recent' && (
              <button
                onClick={onImportClick}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg"
              >
                <Upload className="w-3.5 h-3.5" />
                Import PDF
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleDocs.map((doc) => (
              <article
                key={doc.id}
                onClick={() => onOpenDocument(doc)}
                className="group cursor-pointer bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#1D4ED8]/45 dark:hover:border-[#3B82F6]/45 rounded-xl overflow-hidden transition-all flex flex-col"
              >
                <div className="relative h-36 bg-[#F1F3F6] dark:bg-[#191F2C] border-b border-[#E4E7EC] dark:border-[#252C3B] flex items-center justify-center overflow-hidden">
                  {doc.thumbnailDataUrl ? (
                    <img
                      src={doc.thumbnailDataUrl}
                      alt={doc.title}
                      className="h-full w-auto max-w-[85%] object-contain shadow-xs transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <FileText className="w-10 h-10 text-[#94A3B8]" />
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                      {doc.title}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-[#5B6472] dark:text-[#94A3B8] mt-1 tabular-nums truncate">
                      <span>{doc.pageCount || '—'} {doc.pageCount === 1 ? 'page' : 'pages'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatBytes(doc.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeDate(tab === 'opened' ? doc.lastOpenedAt : doc.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#F1F3F6] dark:border-[#191F2C]">
                    <span className="text-xs text-[#5B6472] dark:text-[#94A3B8] tabular-nums">
                      {doc.lastPage > 1 ? `Page ${doc.lastPage} saved` : 'Ready to read'}
                    </span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onAskAi(doc)}
                        title="Ask AI Assistant"
                        aria-label={`Ask AI about ${doc.title}`}
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-md text-[#5B6472] dark:text-[#94A3B8] hover:text-[#1D4ED8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onToggleStar(doc)}
                        title={doc.starred ? 'Remove star' : 'Star document'}
                        aria-label={doc.starred ? 'Remove star' : 'Star document'}
                        className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-md hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors ${
                          doc.starred
                            ? 'text-amber-500'
                            : 'text-[#5B6472] dark:text-[#94A3B8] hover:text-amber-500'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" fill={doc.starred ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
