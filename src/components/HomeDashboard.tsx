import { useMemo, useState } from 'react';
import {
  FilePlus2,
  FolderUp,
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
  Brain,
  LayoutGrid,
  List as ListIcon,
  Command,
  QrCode,
} from 'lucide-react';
import type { NavSection, PdfDocumentRecord, ToolId } from '../types/pdf';
import type { StudioProject } from '../types/studio';
import { formatBytes, formatRelativeDate } from '../lib/indexedDb';
import { useLanguage } from '../lib/LanguageContext';
import { getUiPatch } from '../lib/i18nUiPatch';
import { useViewMode } from '../lib/ViewModeContext';
import homeHeroBg from '../assets/images/pdfly_home_hero_1798627785758.jpg';
import { PdfFileIcon } from './PdfLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { CreateStudioSection } from './CreateStudioSection';

interface HomeDashboardProps {
  documents: PdfDocumentRecord[];
  folderCount: number;
  storageUsed: number;
  storageQuota: number;
  onImportClick: () => void;
  onImportFolderClick: () => void;
  onCreateClick: () => void;
  onOpenCommand: () => void;
  onOpenDocument: (doc: PdfDocumentRecord) => void;
  onToggleStar: (doc: PdfDocumentRecord) => void;
  onNavigate: (section: NavSection) => void;
  onOpenTool: (toolId: ToolId) => void;
  onAskAi: (doc: PdfDocumentRecord) => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onAskAiWithPrompt: (prompt: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onOpenStudioProject: (project: StudioProject) => void;
}

const QUICK_TOOLS: Array<{
  id: ToolId | 'scan';
  label: string;
  desc: string;
  icon: typeof Layers;
}> = [
  { id: 'qr-scanner', label: 'QR Scanner', desc: 'Scan & create codes', icon: QrCode },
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
  onImportFolderClick,
  onCreateClick,
  onOpenCommand,
  onOpenDocument,
  onToggleStar,
  onNavigate,
  onOpenTool,
  onAskAi,
  onSaveNewPdf,
  onAskAiWithPrompt,
  onNotify,
  onOpenStudioProject,
}: HomeDashboardProps) {
  const { t, ext, resolvedLanguage } = useLanguage();
  const ui = getUiPatch(resolvedLanguage);
  const { isPcView } = useViewMode();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'recent' | 'opened' | 'starred'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return t.greetingMorning;
    if (h < 18) return t.greetingAfternoon;
    return t.greetingEvening;
  })();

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
    <div
      className={`${
        isPcView ? 'max-w-[1440px] px-7 pt-5 pb-10 space-y-8' : 'max-w-6xl px-4 pt-3 pb-8 space-y-7'
      } mx-auto animate-pdfly-in`}
    >
      {/* Blended Editorial Hero Header */}
      <section className="relative overflow-hidden rounded-[26px] bg-white dark:bg-[#12151C] border border-[#E5E7EB]/80 dark:border-[#242A36] px-5 py-7 sm:px-9 sm:py-10 shadow-[0_18px_46px_-26px_rgba(17,24,39,0.2)] dark:shadow-[0_18px_46px_-24px_rgba(0,0,0,0.65)]">
        {/* Background artwork blended smoothly into top/right surface */}
        <img
          src={homeHeroBg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-35 pointer-events-none select-none scale-[1.03]"
        />
        {/* Light-mode atmospheric blend */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none dark:hidden bg-[linear-gradient(100deg,rgba(255,255,255,0.96)_0%,rgba(255,255,255,0.88)_42%,rgba(255,255,255,0.34)_75%,rgba(255,255,255,0.18)_100%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-28 pointer-events-none dark:hidden bg-gradient-to-t from-white via-white/75 to-transparent"
        />
        {/* Dark-mode atmospheric blend */}
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-0 pointer-events-none bg-[linear-gradient(105deg,rgba(18,21,28,0.97)_0%,rgba(18,21,28,0.86)_48%,rgba(127,29,29,0.28)_100%)]"
        />
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-x-0 bottom-0 h-28 pointer-events-none bg-gradient-to-t from-[#12151C] via-[#12151C]/70 to-transparent"
        />

        <div className="relative z-10 flex flex-col gap-6">
          <div className="max-w-xl space-y-2.5">
            <h1 className="text-[26px] sm:text-[36px] font-bold font-display tracking-[-0.03em] text-[#111827] dark:text-[#F9FAFB] leading-[1.12] [text-wrap:balance]">
              {greeting}, {t.heroTitleSuffix}
            </h1>
            <p className="text-[14px] sm:text-[15px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="pdfly-global-import-input"
              className="btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-full shadow-[0_10px_22px_-8px_rgba(220,38,38,0.65)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {t.importDocument}
            </label>
            <label
              htmlFor="pdfly-global-folder-input"
              className="btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white/85 dark:bg-[#1E232D]/85 backdrop-blur-md hover:bg-white dark:hover:bg-[#262C38] border border-[#E5E7EB] dark:border-white/15 text-[#111827] dark:text-[#F3F4F6] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderUp className="w-4 h-4 text-[#DC2626]" />
              {t.importFolder}
            </label>
            <button
              onClick={onCreateClick}
              className="btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white/85 dark:bg-[#1E232D]/85 backdrop-blur-md hover:bg-white dark:hover:bg-[#262C38] border border-[#E5E7EB] dark:border-white/15 text-[#111827] dark:text-[#F3F4F6] rounded-full whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4 text-[#DC2626]" />
              {t.createPdf}
            </button>
            <PWAInstallButton variant="banner" />
          </div>

          {/* Integrated Search + Command Bar */}
          <div className="flex items-center gap-2.5 max-w-2xl pt-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchDocsPlaceholder}
                className="w-full pl-11 pr-4 py-2.5 min-h-[48px] text-sm bg-white/92 dark:bg-[#0F1218]/85 backdrop-blur-md border border-[#E5E7EB] dark:border-white/15 rounded-full shadow-sm focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626] transition-all"
              />
            </div>
            <button
              onClick={onOpenCommand}
              className="btn-tactile hidden sm:inline-flex items-center gap-2 px-4 min-h-[48px] text-xs font-medium text-[#374151] dark:text-[#CBD5E1] bg-white/90 dark:bg-[#0F1218]/85 backdrop-blur-md border border-[#E5E7EB] dark:border-white/15 hover:border-[#DC2626]/40 rounded-full whitespace-nowrap shrink-0"
              title={t.commands}
            >
              <Command className="w-3.5 h-3.5" />
              {t.commands}
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F3F4F6] dark:bg-[#232833]">
                ⌘K
              </kbd>
            </button>
          </div>
        </div>
      </section>

      {/* Real Metrics Strip */}
      <div
        className={`grid ${
          isPcView
            ? 'grid-cols-4 divide-x divide-y-0'
            : 'grid-cols-2 divide-y'
        } bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] rounded-2xl surface-card divide-[#E5E7EB] dark:divide-[#262B36]`}
      >
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">{t.documents}</div>
          <div className="text-2xl sm:text-[28px] font-semibold font-display tabular-nums mt-1 leading-none">
            {activeDocs.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">{t.starred}</div>
          <div className="text-2xl sm:text-[28px] font-semibold font-display tabular-nums mt-1 leading-none">
            {starredCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">{t.folders}</div>
          <div className="text-2xl sm:text-[28px] font-semibold font-display tabular-nums mt-1 leading-none">
            {folderCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            <span>{t.localStorage}</span>
            <span className="font-mono tabular-nums">
              {usagePct < 0.1 && storageUsed > 0 ? '<0.1%' : `${usagePct.toFixed(1)}%`}
            </span>
          </div>
          <div className="text-base sm:text-lg font-semibold font-mono tabular-nums mt-1.5 leading-none">
            {formatBytes(storageUsed)}
            <span className="text-[11px] font-normal text-[#6B7280] dark:text-[#9CA3AF] ml-1.5">
              / {formatBytes(storageQuota)}
            </span>
          </div>
          <div className="h-1.5 bg-[#F3F4F6] dark:bg-[#232833] rounded-full overflow-hidden mt-2.5">
            <div
              className="h-full bg-[#DC2626] dark:bg-[#EF4444] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(storageUsed > 0 ? 3 : 0, usagePct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Quick Tools */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F9FAFB]">{t.quickTools}</h2>
          <button
            onClick={() => onNavigate('tools')}
            className="text-xs font-semibold text-[#DC2626] dark:text-red-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            {t.allToolsLink}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div
          className={
            isPcView
              ? 'grid grid-cols-7 gap-3'
              : 'flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory'
          }
        >
          {QUICK_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const localized =
              tool.id === 'qr-scanner'
                ? { label: ext.quickToolQr, desc: ext.quickToolQrDesc }
                : tool.id === 'merge'
                  ? { label: ext.quickToolMerge, desc: ext.quickToolMergeDesc }
                  : tool.id === 'split'
                    ? { label: ext.quickToolSplit, desc: ext.quickToolSplitDesc }
                    : tool.id === 'compress'
                      ? { label: ext.quickToolCompress, desc: ext.quickToolCompressDesc }
                      : tool.id === 'pdf-to-word'
                        ? { label: ext.quickToolWord, desc: ext.quickToolWordDesc }
                        : tool.id === 'protect'
                          ? { label: ext.quickToolProtect, desc: ext.quickToolProtectDesc }
                          : tool.id === 'scan'
                            ? { label: ext.quickToolScan, desc: ext.quickToolScanDesc }
                            : { label: tool.label, desc: tool.desc };
            return (
              <button
                key={tool.id}
                onClick={() => (tool.id === 'scan' ? onNavigate('scan') : onOpenTool(tool.id))}
                className={`group btn-tactile surface-card surface-card-hover text-left p-4 bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] hover:border-[#DC2626]/50 dark:hover:border-red-500/50 rounded-2xl min-h-[104px] ${
                  isPcView ? 'min-w-0 shrink' : 'min-w-[138px] snap-start shrink-0'
                } flex flex-col justify-between`}
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 group-hover:bg-[#DC2626] flex items-center justify-center transition-colors">
                    <Icon className="w-4 h-4 text-[#DC2626] dark:text-red-400 group-hover:text-white transition-colors" />
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#9CA3AF] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </div>
                <div className="mt-3">
                  <div className="text-[13px] font-semibold text-[#111827] dark:text-[#F9FAFB] truncate">
                    {localized.label}
                  </div>
                  <div className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate mt-0.5">
                    {localized.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Create Studio: Quick actions, Templates & Prompt Bar */}
      <CreateStudioSection
        onCreatePdfClick={onCreateClick}
        onOpenTool={onOpenTool}
        onNavigate={onNavigate}
        onSaveNewPdf={onSaveNewPdf}
        onAskAiWithPrompt={onAskAiWithPrompt}
        onNotify={onNotify}
        onOpenStudioProject={onOpenStudioProject}
      />

      {/* Document Shelf */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFEFEF] dark:bg-[#1F2430] rounded-xl w-fit">
            {(
              [
                { id: 'recent', label: t.recent },
                { id: 'opened', label: t.recentlyOpened },
                { id: 'starred', label: t.starred },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#161920] text-[#DC2626] dark:text-red-400 shadow-xs'
                    : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 self-start sm:self-auto">
            <div className="flex items-center gap-0.5 p-1 bg-[#EFEFEF] dark:bg-[#1F2430] rounded-lg">
              <button
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-[#161920] text-[#DC2626] dark:text-red-400 shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#161920] text-[#DC2626] dark:text-red-400 shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              onClick={() => onNavigate('files')}
              className="text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#DC2626] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {t.allFiles}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {visibleDocs.length === 0 ? (
          <div className="bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] rounded-2xl surface-card p-12 text-center space-y-3">
            <PdfFileIcon className="w-12 h-12 mx-auto" />
            <div>
              <h3 className="text-sm font-semibold">
                {search ? t.noDocsFound : t.noDocsFound}
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-1">
                {t.heroSubtitle}
              </p>
            </div>
            {!search && tab === 'recent' && (
              <button
                onClick={onImportClick}
                className="btn-tactile inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg"
              >
                <Upload className="w-3.5 h-3.5" />
                {t.importDocument}
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className={`grid ${isPcView ? 'grid-cols-3 xl:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'} gap-4`}>
            {visibleDocs.map((doc) => {
              const progressPct =
                doc.pageCount > 1 && doc.lastPage > 1
                  ? Math.min(100, Math.round((doc.lastPage / doc.pageCount) * 100))
                  : 0;
              return (
                <article
                  key={doc.id}
                  onClick={() => onOpenDocument(doc)}
                  className="group cursor-pointer bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] hover:border-[#DC2626]/50 dark:hover:border-red-500/50 rounded-2xl overflow-hidden surface-card surface-card-hover flex flex-col"
                >
                  <div className="relative h-44 bg-[#F7F7F8] dark:bg-[#1D212B] border-b border-[#E5E7EB] dark:border-[#262B36] flex items-center justify-center p-4 overflow-hidden">
                    {doc.thumbnailDataUrl ? (
                      <div className="relative h-full flex items-center justify-center">
                        {doc.pageCount > 1 && (
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-white dark:bg-slate-200 rounded-[3px] rotate-2 translate-x-1.5 translate-y-0.5 border border-black/8"
                          />
                        )}
                        <img
                          src={doc.thumbnailDataUrl}
                          alt={doc.title}
                          className="relative h-full w-auto max-w-[92%] object-contain rounded-[3px] bg-white paper-stack-frame transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      </div>
                    ) : (
                      <PdfFileIcon className="w-14 h-14" />
                    )}

                    {/* Reading progress bar tucked along bottom edge */}
                    {progressPct > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/5 dark:bg-white/10">
                        <div
                          className="h-full bg-[#DC2626] dark:bg-[#EF4444]"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <PdfFileIcon className="w-7 h-7 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F9FAFB] truncate">
                          {doc.title}
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums truncate">
                          <span>
                            {doc.pageCount || '—'} {doc.pageCount === 1 ? ui.pageSingle : ui.pagePlural}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatBytes(doc.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRelativeDate(tab === 'opened' ? doc.lastOpenedAt : doc.updatedAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[#F3F4F6] dark:border-[#212632]">
                      <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                        {doc.lastPage > 1 ? `Page ${doc.lastPage} of ${doc.pageCount}` : 'Ready to read'}
                      </span>
                      <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onAskAi(doc)}
                          title="Ask AI Assistant"
                          aria-label={`Ask AI about ${doc.title}`}
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <Brain className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onToggleStar(doc)}
                          title={doc.starred ? 'Remove star' : 'Star document'}
                          aria-label={doc.starred ? 'Remove star' : 'Star document'}
                          className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors ${
                            doc.starred
                              ? 'text-amber-500'
                              : 'text-[#6B7280] dark:text-[#9CA3AF] hover:text-amber-500'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" fill={doc.starred ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] rounded-2xl surface-card divide-y divide-[#F3F4F6] dark:divide-[#212632] overflow-hidden">
            {visibleDocs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => onOpenDocument(doc)}
                className="flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer hover:bg-red-50/40 dark:hover:bg-red-950/15 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PdfFileIcon className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{doc.title}</div>
                    <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums truncate mt-0.5">
                      {doc.pageCount || '—'} pages · {formatBytes(doc.sizeBytes)} ·{' '}
                      {formatRelativeDate(tab === 'opened' ? doc.lastOpenedAt : doc.updatedAt)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onAskAi(doc)}
                    className="p-2 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30"
                    aria-label="Ask AI"
                  >
                    <Brain className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onToggleStar(doc)}
                    className={`p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 ${
                      doc.starred ? 'text-amber-500' : 'text-[#6B7280]'
                    }`}
                    aria-label="Star"
                  >
                    <Star className="w-4 h-4" fill={doc.starred ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
