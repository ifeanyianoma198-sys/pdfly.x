import { useMemo, useState } from 'react';
import {
  Folder,
  FolderPlus,
  FileText,
  Star,
  Trash2,
  RotateCcw,
  Upload,
  Search,
  Download,
  Share2,
  Pencil,
  FolderInput,
  CheckSquare,
  Square,
  ArrowUpDown,
  Archive,
  X,
} from 'lucide-react';
import type { PdfDocumentRecord, PdfFolder } from '../types/pdf';
import { formatBytes, formatRelativeDate, getDocumentBlob } from '../lib/indexedDb';
import { downloadBytes, shareOrDownloadFile } from '../lib/pdfEngine';
import { createZipBlob } from '../lib/pdfConverters';
import { useLanguage } from '../lib/LanguageContext';
import { useViewMode } from '../lib/ViewModeContext';
import { PdfFileIcon } from './PdfLogo';

interface FilesViewProps {
  documents: PdfDocumentRecord[];
  folders: PdfFolder[];
  onImportClick: () => void;
  onImportFolderClick: () => void;
  onOpenDocument: (doc: PdfDocumentRecord) => void;
  onToggleStar: (doc: PdfDocumentRecord) => void;
  onRenameDocument: (doc: PdfDocumentRecord, newTitle: string) => void;
  onMoveDocuments: (ids: string[], folderId: string | null) => void;
  onTrashDocuments: (ids: string[]) => void;
  onRestoreDocuments: (ids: string[]) => void;
  onDeletePermanently: (ids: string[]) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function FilesView({
  documents,
  folders,
  onImportClick,
  onImportFolderClick,
  onOpenDocument,
  onToggleStar,
  onRenameDocument,
  onMoveDocuments,
  onTrashDocuments,
  onRestoreDocuments,
  onDeletePermanently,
  onCreateFolder,
  onDeleteFolder,
  onNotify,
}: FilesViewProps) {
  const { t } = useLanguage();
  const { isPcView } = useViewMode();
  const [scope, setScope] = useState<'all' | 'starred' | 'trash' | string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [moveTarget, setMoveTarget] = useState<string>('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = documents;
    if (scope === 'trash') {
      list = list.filter((d) => d.trashed);
    } else {
      list = list.filter((d) => !d.trashed);
      if (scope === 'starred') {
        list = list.filter((d) => d.starred);
      } else if (scope !== 'all') {
        list = list.filter((d) => d.folderId === scope);
      }
    }
    if (q) {
      list = list.filter(
        (d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q)
      );
    }
    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.title.localeCompare(b.title);
      else if (sortBy === 'size') cmp = (a.sizeBytes || 0) - (b.sizeBytes || 0);
      else cmp = (a.updatedAt || 0) - (b.updatedAt || 0);
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [documents, scope, search, sortBy, sortAsc]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((d) => d.id));
    }
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    onCreateFolder(newFolderName.trim());
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const handleBatchExport = async () => {
    const files: Array<{ name: string; bytes: Uint8Array }> = [];
    for (const id of selectedIds) {
      const rec = documents.find((d) => d.id === id);
      if (!rec) continue;
      const bytes = await getDocumentBlob(id);
      if (bytes) files.push({ name: rec.fileName, bytes });
    }
    if (!files.length) {
      onNotify('error', 'No local PDF files available to export for the selection.');
      return;
    }
    if (files.length === 1) {
      downloadBytes(files[0].bytes, files[0].name);
    } else {
      const zip = await createZipBlob(files);
      downloadBytes(zip, `PDFLY_export_${files.length}_files.zip`, 'application/zip');
    }
    onNotify('success', `Exported ${files.length} file${files.length === 1 ? '' : 's'}.`);
  };

  const trashCount = documents.filter((d) => d.trashed).length;

  return (
    <div
      className={`${
        isPcView ? 'max-w-[1440px] px-7 py-7' : 'max-w-6xl px-4 py-6'
      } mx-auto space-y-6 animate-pdfly-in`}
    >
      <div className={`flex ${isPcView ? 'flex-row items-end' : 'flex-col sm:flex-row sm:items-end'} justify-between gap-4`}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t.filesTitle}</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            Organize documents into folders, manage selections, and restore deleted files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setNewFolderOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            {t.newFolder}
          </button>
          <label
            htmlFor="pdfly-global-folder-input"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 hover:bg-red-50/40 dark:hover:bg-red-950/20 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <FolderInput className="w-4 h-4 text-[#DC2626]" />
            {t.importFolder}
          </label>
          <label
            htmlFor="pdfly-global-import-input"
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {t.importDocument}
          </label>
        </div>
      </div>

      {/* Inline New Folder input */}
      {newFolderOpen && (
        <form
          onSubmit={handleCreateFolderSubmit}
          className="flex items-center gap-2 p-3 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl"
        >
          <Folder className="w-4 h-4 text-[#DC2626] shrink-0" />
          <input
            autoFocus
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name (e.g. Contracts, Invoices, Study)"
            className="flex-1 text-sm bg-transparent focus:outline-none"
            maxLength={80}
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-medium bg-[#DC2626] text-white rounded-lg"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => setNewFolderOpen(false)}
            className="p-1.5 text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Folder & Scope Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: t.allFiles, icon: FileText },
          { id: 'starred', label: t.starred, icon: Star },
          { id: 'trash', label: `${t.recentlyDeleted}${trashCount ? ` (${trashCount})` : ''}`, icon: Trash2 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                setScope(item.id);
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 border transition-colors ${
                scope === item.id
                  ? 'bg-[#DC2626] text-white border-[#DC2626]'
                  : 'bg-white dark:bg-[#121620] text-[#5B6472] dark:text-[#94A3B8] border-[#E4E7EC] dark:border-[#252C3B] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}

        {folders.map((folder) => (
          <div key={folder.id} className="inline-flex items-center shrink-0">
            <button
              onClick={() => {
                setScope(folder.id);
                setSelectedIds([]);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap border transition-colors ${
                scope === folder.id
                  ? 'bg-[#DC2626] text-white border-[#DC2626]'
                  : 'bg-white dark:bg-[#121620] text-[#5B6472] dark:text-[#94A3B8] border-[#E4E7EC] dark:border-[#252C3B] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              {folder.name}
            </button>
          </div>
        ))}
      </div>

      {/* Delete active custom folder option */}
      {scope !== 'all' && scope !== 'starred' && scope !== 'trash' && (
        <div className="flex items-center justify-between text-xs text-[#5B6472] dark:text-[#94A3B8] px-1">
          <span>
            Viewing folder: <strong className="text-[#111827] dark:text-[#F1F5F9]">{folders.find((f) => f.id === scope)?.name}</strong>
          </span>
          <button
            onClick={() => {
              onDeleteFolder(scope);
              setScope('all');
            }}
            className="text-red-600 dark:text-red-400 hover:underline"
          >
            Delete folder
          </button>
        </div>
      )}

      {/* Search & Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter files..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg focus:outline-none focus:border-[#DC2626]"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'name' | 'size')}
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
          >
            <option value="date">Sort by Date</option>
            <option value="name">Sort by Name</option>
            <option value="size">Sort by Size</option>
          </select>
          <button
            onClick={() => setSortAsc((v) => !v)}
            title="Toggle sort direction"
            className="p-2 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-Selection Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs">
          <span className="font-medium text-[#991B1B] dark:text-red-200 tabular-nums">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {scope !== 'trash' ? (
              <>
                <div className="flex items-center gap-1">
                  <select
                    value={moveTarget}
                    onChange={(e) => setMoveTarget(e.target.value)}
                    className="px-2 py-1.5 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md text-xs"
                  >
                    <option value="">Root (No folder)</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      onMoveDocuments(selectedIds, moveTarget || null);
                      setSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md font-medium"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    Move
                  </button>
                </div>
                <button
                  onClick={handleBatchExport}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md font-medium"
                >
                  <Archive className="w-3.5 h-3.5" />
                  Export
                </button>
                <button
                  onClick={() => {
                    onTrashDocuments(selectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600 text-white rounded-md font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    onRestoreDocuments(selectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
                <button
                  onClick={() => {
                    onDeletePermanently(selectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600 text-white rounded-md font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Forever
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Document Table */}
      <div className="bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <PdfFileIcon className="w-10 h-10 mx-auto opacity-85" />
            <p className="text-sm font-medium">
              {scope === 'trash' ? 'Recently Deleted is empty' : 'No documents here'}
            </p>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8]">
              {scope === 'trash'
                ? 'Deleted PDFs appear here so you can restore them anytime.'
                : 'Import PDFs, Word, Excel, PowerPoint, text, or image files—or import an entire folder.'}
            </p>
            {scope !== 'trash' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  onClick={onImportClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Files
                </button>
                <button
                  onClick={onImportFolderClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50 rounded-lg"
                >
                  <FolderInput className="w-3.5 h-3.5 text-[#DC2626]" />
                  Import Folder
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-[#252C3B] text-[11px] font-medium text-[#5B6472] dark:text-[#94A3B8]">
                  <th className="w-10 px-4 py-3">
                    <button onClick={handleSelectAll} aria-label="Select all">
                      {selectedIds.length === filtered.length && filtered.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-[#DC2626]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 pr-4">Document</th>
                  <th className="py-3 px-4 hidden md:table-cell">Folder</th>
                  <th className="py-3 px-4 hidden sm:table-cell text-right">Pages</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 hidden lg:table-cell text-right">Modified</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F6] dark:divide-[#191F2C]">
                {filtered.map((doc) => {
                  const isSel = selectedIds.includes(doc.id);
                  const folderName = folders.find((f) => f.id === doc.folderId)?.name || '—';
                  return (
                    <tr
                      key={doc.id}
                      className={`hover:bg-[#F8F9FB] dark:hover:bg-[#191F2C]/60 transition-colors ${
                        isSel ? 'bg-red-50/40 dark:bg-red-950/20' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <button onClick={() => toggleSelect(doc.id)} aria-label={`Select ${doc.title}`}>
                          {isSel ? (
                            <CheckSquare className="w-4 h-4 text-[#DC2626]" />
                          ) : (
                            <Square className="w-4 h-4 text-[#94A3B8]" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 pr-4 max-w-[260px]">
                        {renamingId === doc.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (renameText.trim()) onRenameDocument(doc, renameText.trim());
                              setRenamingId(null);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              autoFocus
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              className="px-2 py-1 text-xs bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#DC2626] rounded w-full"
                            />
                            <button type="submit" className="text-xs text-[#DC2626] font-medium px-2">
                              Save
                            </button>
                          </form>
                        ) : (
                          <button
                            onClick={() => (doc.trashed ? undefined : onOpenDocument(doc))}
                            className="text-left group flex items-center gap-2.5 w-full min-w-0"
                          >
                            <PdfFileIcon className="w-7 h-7 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium truncate group-hover:text-[#DC2626] dark:group-hover:text-[#EF4444]">
                                {doc.title}
                              </div>
                              <div className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] truncate">
                                {doc.fileName}
                                {doc.hasBlob === false && ' · Metadata only'}
                              </div>
                            </div>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5B6472] dark:text-[#94A3B8] hidden md:table-cell">
                        {folderName}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-right hidden sm:table-cell">
                        {doc.pageCount || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-right whitespace-nowrap">
                        {formatBytes(doc.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5B6472] dark:text-[#94A3B8] text-right hidden lg:table-cell whitespace-nowrap">
                        {formatRelativeDate(doc.updatedAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-0.5">
                          {scope !== 'trash' ? (
                            <>
                              <button
                                onClick={() => onToggleStar(doc)}
                                aria-label="Star"
                                className={`p-1.5 rounded-md hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] ${
                                  doc.starred ? 'text-amber-500' : 'text-[#5B6472]'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5" fill={doc.starred ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                onClick={() => {
                                  setRenamingId(doc.id);
                                  setRenameText(doc.title);
                                }}
                                aria-label="Rename"
                                className="p-1.5 rounded-md text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={async () => {
                                  const bytes = await getDocumentBlob(doc.id);
                                  if (!bytes) {
                                    onNotify('error', 'Local PDF file not found on this device.');
                                    return;
                                  }
                                  const mode = await shareOrDownloadFile(bytes, doc.fileName);
                                  onNotify('success', mode === 'shared' ? 'Shared PDF.' : 'Downloaded PDF.');
                                }}
                                aria-label="Share"
                                className="p-1.5 rounded-md text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] hidden sm:inline-flex"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={async () => {
                                  const bytes = await getDocumentBlob(doc.id);
                                  if (!bytes) {
                                    onNotify('error', 'Local PDF file not found on this device.');
                                    return;
                                  }
                                  downloadBytes(bytes, doc.fileName);
                                }}
                                aria-label="Download"
                                className="p-1.5 rounded-md text-[#5B6472] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C]"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onTrashDocuments([doc.id])}
                                aria-label="Delete"
                                className="p-1.5 rounded-md text-[#5B6472] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => onRestoreDocuments([doc.id])}
                                className="px-2 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                              >
                                Restore
                              </button>
                              <button
                                onClick={() => onDeletePermanently([doc.id])}
                                className="px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                              >
                                Purge
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
