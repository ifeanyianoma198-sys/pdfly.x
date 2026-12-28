import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  FolderOpen,
  Home,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  ScanLine,
  Sparkles,
  Sun,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Search,
  Upload,
} from 'lucide-react';
import type { NavSection, PdfDocumentRecord, PdfFolder, ToastMessage, ToolId } from './types/pdf';
import {
  deleteDocumentHard,
  deleteFolder as deleteLocalFolder,
  estimateStorageUsage,
  getAllDocuments,
  getAllFolders,
  getDocumentBlob,
  getMetaFlag,
  saveDocumentBlob,
  saveDocumentRecord,
  saveFolder as saveLocalFolder,
  setMetaFlag,
} from './lib/indexedDb';
import { generateWelcomePdfBytes, inspectPdfBytes } from './lib/pdfEngine';
import {
  auth,
  deleteDocumentMetaFromCloud,
  deleteFolderFromCloud,
  pullCloudWorkspace,
  pushDocumentMetaToCloud,
  pushFolderToCloud,
  signInWithGoogleAccount,
  signOutAccount,
  syncUserProfile,
  testConnection,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { ToolsView } from './components/ToolsView';
import { ScanOcrView } from './components/ScanOcrView';
import { AiAssistantView } from './components/AiAssistantView';
import { FilesView } from './components/FilesView';
import { CreatePdfModal } from './components/CreatePdfModal';
import { PdfReaderView } from './components/PdfReaderView';
import { CommandPalette } from './components/CommandPalette';
import { PdfLogo } from './components/PdfLogo';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{ id: NavSection; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'tools', label: 'Tools', shortLabel: 'Tools', icon: Wrench },
  { id: 'scan', label: 'Scan', shortLabel: 'Scan', icon: ScanLine },
  { id: 'ai', label: 'AI Assistant', shortLabel: 'AI', icon: Sparkles },
  { id: 'files', label: 'Files', shortLabel: 'Files', icon: FolderOpen },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [darkMode, setDarkMode] = useState(() =>
    document.documentElement.classList.contains('dark')
  );
  const [documents, setDocuments] = useState<PdfDocumentRecord[]>([]);
  const [folders, setFolders] = useState<PdfFolder[]>([]);
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageQuota, setStorageQuota] = useState(500 * 1024 * 1024);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);
  const [readerDoc, setReaderDoc] = useState<PdfDocumentRecord | null>(null);
  const [readerBytes, setReaderBytes] = useState<Uint8Array | null>(null);
  const [aiInitialDocId, setAiInitialDocId] = useState<string | null>(null);
  const [aiInitialExcerpt, setAiInitialExcerpt] = useState<string | undefined>(undefined);

  // Firebase optional auth & sync
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshStorage = useCallback(async (docs: PdfDocumentRecord[]) => {
    const est = await estimateStorageUsage(docs);
    setStorageUsed(est.usedBytes);
    setStorageQuota(est.quotaBytes);
  }, []);

  // Load local IndexedDB workspace & seed real welcome guide PDF once
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        testConnection();
        const [localDocs, localFolders, seeded] = await Promise.all([
          getAllDocuments(),
          getAllFolders(),
          getMetaFlag('welcome_seeded_v1'),
        ]);
        if (!active) return;

        let nextDocs = localDocs;
        if (!seeded && localDocs.length === 0) {
          const welcomeBytes = await generateWelcomePdfBytes();
          const info = await inspectPdfBytes(welcomeBytes);
          const now = Date.now();
          const welcomeRec: PdfDocumentRecord = {
            id: 'welcome_guide_pdfly',
            title: 'PDFLY Welcome Guide',
            fileName: 'PDFLY_Welcome_Guide.pdf',
            folderId: null,
            sizeBytes: welcomeBytes.byteLength,
            pageCount: info.pageCount,
            starred: true,
            trashed: false,
            trashedAt: null,
            lastOpenedAt: now,
            lastPage: 1,
            bookmarks: [1],
            createdAt: now,
            updatedAt: now,
            source: 'created',
            thumbnailDataUrl: info.thumbnailDataUrl,
            hasBlob: true,
          };
          await saveDocumentBlob(welcomeRec.id, welcomeBytes);
          await saveDocumentRecord(welcomeRec);
          await setMetaFlag('welcome_seeded_v1', '1');
          nextDocs = [welcomeRec];
        }

        if (!active) return;
        setDocuments(nextDocs);
        setFolders(localFolders);
        await refreshStorage(nextDocs);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to load local workspace.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [notify, refreshStorage]);

  // Listen to optional Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        try {
          setSyncing(true);
          const cloud = await pullCloudWorkspace(nextUser);
          const localDocs = await getAllDocuments();
          const localFolders = await getAllFolders();

          // Merge folders
          const folderMap = new Map<string, PdfFolder>();
          localFolders.forEach((f) => folderMap.set(f.id, f));
          for (const cf of cloud.folders) {
            if (!folderMap.has(cf.id)) {
              folderMap.set(cf.id, cf);
              await saveLocalFolder(cf);
            }
          }
          setFolders(Array.from(folderMap.values()).sort((a, b) => a.name.localeCompare(b.name)));

          // Merge document metadata (keep local blobs authoritative)
          const docMap = new Map<string, PdfDocumentRecord>();
          localDocs.forEach((d) => docMap.set(d.id, d));
          for (const cd of cloud.documents) {
            if (!cd.id) continue;
            const existing = docMap.get(cd.id);
            if (!existing) {
              const metaOnly: PdfDocumentRecord = {
                id: cd.id,
                title: cd.title || 'Synced PDF',
                fileName: cd.fileName || 'document.pdf',
                folderId: cd.folderId ?? null,
                sizeBytes: cd.sizeBytes || 0,
                pageCount: cd.pageCount || 0,
                starred: Boolean(cd.starred),
                trashed: Boolean(cd.trashed),
                trashedAt: null,
                lastOpenedAt: cd.lastOpenedAt ?? null,
                lastPage: cd.lastPage || 1,
                bookmarks: cd.bookmarks || [],
                createdAt: cd.createdAt || Date.now(),
                updatedAt: cd.updatedAt || Date.now(),
                hasBlob: false,
              };
              docMap.set(cd.id, metaOnly);
              await saveDocumentRecord(metaOnly);
            }
          }
          const mergedDocs = Array.from(docMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          setDocuments(mergedDocs);
        } catch (err) {
          console.error('Cloud sync merge error:', err);
        } finally {
          setSyncing(false);
        }
      }
    });
    return unsub;
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('pdfly-theme', next ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
    if (user && user.emailVerified) {
      syncUserProfile(user, next ? 'dark' : 'light').catch(() => {});
    }
  };

  const handleManualSync = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      await syncUserProfile(user, darkMode ? 'dark' : 'light');
      for (const f of folders) {
        await pushFolderToCloud(user, f);
      }
      for (const d of documents) {
        await pushDocumentMetaToCloud(user, d);
      }
      notify('success', 'Cloud metadata synced.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogleAccount();
      notify('success', 'Signed in with Google. Cloud sync enabled.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed')) {
        notify('error', msg);
      }
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    notify('info', 'Signed out. Local documents remain available offline.');
  };

  const saveNewPdfRecord = useCallback(
    async (
      title: string,
      bytes: Uint8Array,
      source: 'local' | 'scanned' | 'created' | 'converted' = 'local',
      originalFileName?: string
    ): Promise<PdfDocumentRecord> => {
      let pageCount = 1;
      let thumbnailDataUrl = '';
      try {
        const info = await inspectPdfBytes(bytes);
        pageCount = info.pageCount;
        thumbnailDataUrl = info.thumbnailDataUrl;
      } catch {
        // Password-protected PDFs can still be stored and unlocked inside the reader
        pageCount = 0;
      }
      const now = Date.now();
      const id = `doc_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const safeStem = title.replace(/[^\w\- ]/g, '_').trim() || 'document';
      const rec: PdfDocumentRecord = {
        id,
        title: title.trim() || 'Untitled PDF',
        fileName: originalFileName || `${safeStem}.pdf`,
        folderId: null,
        sizeBytes: bytes.byteLength,
        pageCount,
        starred: false,
        trashed: false,
        trashedAt: null,
        lastOpenedAt: now,
        lastPage: 1,
        bookmarks: [],
        createdAt: now,
        updatedAt: now,
        source,
        thumbnailDataUrl,
        hasBlob: true,
      };
      await saveDocumentBlob(id, bytes);
      await saveDocumentRecord(rec);
      setDocuments((prev) => {
        const next = [rec, ...prev];
        refreshStorage(next);
        return next;
      });
      if (user && user.emailVerified) {
        pushDocumentMetaToCloud(user, rec).catch(() => {});
      }
      return rec;
    },
    [refreshStorage, user]
  );

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let imported = 0;
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await saveNewPdfRecord(file.name.replace(/\.pdf$/i, ''), bytes, 'local', file.name);
        imported++;
      } catch (err) {
        notify('error', `Failed to import ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    }
    if (imported > 0) {
      notify('success', `Imported ${imported} PDF${imported === 1 ? '' : 's'}.`);
    }
    e.target.value = '';
  };

  const openDocumentInReader = async (doc: PdfDocumentRecord) => {
    const bytes = await getDocumentBlob(doc.id);
    if (!bytes) {
      notify('error', 'This file is synced metadata only. Import the PDF locally on this device to view it.');
      return;
    }
    const updated: PdfDocumentRecord = { ...doc, lastOpenedAt: Date.now() };
    await saveDocumentRecord(updated);
    setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
    setReaderBytes(bytes);
    setReaderDoc(updated);
  };

  const updateDocumentMeta = useCallback(
    async (docId: string, partial: Partial<PdfDocumentRecord>) => {
      setDocuments((prev) => {
        const next = prev.map((d) => {
          if (d.id !== docId) return d;
          const merged = { ...d, ...partial, updatedAt: Date.now() };
          saveDocumentRecord(merged).catch(() => {});
          if (user && user.emailVerified) {
            pushDocumentMetaToCloud(user, merged).catch(() => {});
          }
          if (readerDoc?.id === docId) setReaderDoc(merged);
          return merged;
        });
        return next;
      });
    },
    [readerDoc?.id, user]
  );

  const handleToggleStar = (doc: PdfDocumentRecord) => {
    updateDocumentMeta(doc.id, { starred: !doc.starred });
  };

  const handleSaveReaderBytes = async (newBytes: Uint8Array, pageCount?: number) => {
    if (!readerDoc) return;
    await saveDocumentBlob(readerDoc.id, newBytes);
    let thumb = readerDoc.thumbnailDataUrl;
    try {
      const info = await inspectPdfBytes(newBytes);
      thumb = info.thumbnailDataUrl;
      pageCount = info.pageCount;
    } catch {
      // keep existing thumb
    }
    const updated: PdfDocumentRecord = {
      ...readerDoc,
      sizeBytes: newBytes.byteLength,
      pageCount: pageCount ?? readerDoc.pageCount,
      thumbnailDataUrl: thumb,
      updatedAt: Date.now(),
    };
    await saveDocumentRecord(updated);
    setReaderDoc(updated);
    setReaderBytes(newBytes);
    setDocuments((prev) => {
      const next = prev.map((d) => (d.id === updated.id ? updated : d));
      refreshStorage(next);
      return next;
    });
    if (user && user.emailVerified) {
      pushDocumentMetaToCloud(user, updated).catch(() => {});
    }
  };

  const handleCreateFolder = async (name: string) => {
    const now = Date.now();
    const folder: PdfFolder = {
      id: `fld_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      parentId: null,
      color: '#DC2626',
      createdAt: now,
      updatedAt: now,
    };
    await saveLocalFolder(folder);
    setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
    if (user && user.emailVerified) {
      pushFolderToCloud(user, folder).catch(() => {});
    }
    notify('success', `Created folder "${name}".`);
  };

  const handleDeleteFolder = async (folderId: string) => {
    await deleteLocalFolder(folderId);
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    const affected = documents.filter((d) => d.folderId === folderId);
    for (const d of affected) {
      await updateDocumentMeta(d.id, { folderId: null });
    }
    if (user && user.emailVerified) {
      deleteFolderFromCloud(user, folderId).catch(() => {});
    }
    notify('info', 'Folder removed. Documents were moved to All Files.');
  };

  const handleMoveDocuments = async (ids: string[], folderId: string | null) => {
    for (const id of ids) {
      await updateDocumentMeta(id, { folderId });
    }
    notify('success', `Moved ${ids.length} document${ids.length === 1 ? '' : 's'}.`);
  };

  const handleTrashDocuments = async (ids: string[]) => {
    for (const id of ids) {
      await updateDocumentMeta(id, { trashed: true, trashedAt: Date.now() });
    }
    notify('info', `Moved ${ids.length} document${ids.length === 1 ? '' : 's'} to Recently Deleted.`);
  };

  const handleRestoreDocuments = async (ids: string[]) => {
    for (const id of ids) {
      await updateDocumentMeta(id, { trashed: false, trashedAt: null });
    }
    notify('success', `Restored ${ids.length} document${ids.length === 1 ? '' : 's'}.`);
  };

  const handleDeletePermanently = async (ids: string[]) => {
    for (const id of ids) {
      await deleteDocumentHard(id);
      if (user && user.emailVerified) {
        deleteDocumentMetaFromCloud(user, id).catch(() => {});
      }
    }
    setDocuments((prev) => {
      const next = prev.filter((d) => !ids.includes(d.id));
      refreshStorage(next);
      return next;
    });
    notify('info', `Permanently deleted ${ids.length} document${ids.length === 1 ? '' : 's'}.`);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current++;
    setDraggingFiles(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFiles(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFiles(false);
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!files.length) {
      notify('info', 'Drop one or more PDF files to import them.');
      return;
    }
    let imported = 0;
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await saveNewPdfRecord(file.name.replace(/\.pdf$/i, ''), bytes, 'local', file.name);
        imported++;
      } catch (err) {
        notify('error', `Failed to import ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    }
    if (imported > 0) {
      notify('success', `Imported ${imported} PDF${imported === 1 ? '' : 's'}.`);
    }
  };

  return (
    <ErrorBoundary>
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="min-h-screen flex bg-[#F5F7FA] dark:bg-[#0F1115] text-[#111827] dark:text-[#F1F5F9]"
      >
        {/* Hidden global PDF importer */}
        <input
          ref={importInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={handleImportFiles}
          className="hidden"
        />

        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white dark:bg-[#10141D] border-r border-[#E4E7EC] dark:border-[#1E2534] sticky top-0 h-screen no-print">
          <div className="px-5 h-16 flex items-center justify-between border-b border-[#E4E7EC] dark:border-[#1E2534]">
            <PdfLogo />
          </div>

          {/* Quick Command Trigger */}
          <div className="px-3 pt-3">
            <button
              onClick={() => setCommandOpen(true)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#5B6472] dark:text-[#94A3B8] bg-[#F5F7FA] dark:bg-[#161B26] border border-[#E4E7EC] dark:border-[#232B3B] hover:border-[#DC2626]/40 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5" />
                Quick search
              </span>
              <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-white dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B]">
                ⌘K
              </kbd>
            </button>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`btn-tactile w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FEF2F2] dark:bg-[#2D1619] text-[#DC2626] dark:text-[#F87171] shadow-[inset_0_0_0_1px_rgba(220,38,38,0.12)]'
                      : 'text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#171D29] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Install, Theme & Optional Cloud Sync */}
          <div className="p-3 border-t border-[#E4E7EC] dark:border-[#252C3B] space-y-2">
            <PWAInstallButton variant="sidebar" />
            <button
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors"
            >
              <span className="flex items-center gap-2.5">
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {darkMode ? 'Light mode' : 'Dark mode'}
              </span>
            </button>

            {user ? (
              <div className="px-3 py-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] space-y-2">
                <div className="flex items-center gap-2 min-w-0">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-6 h-6 rounded-full shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <Cloud className="w-4 h-4 text-[#DC2626] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{user.displayName || 'Account'}</div>
                    <div className="text-[10px] text-[#5B6472] dark:text-[#94A3B8] truncate">Cloud sync active</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleManualSync}
                    disabled={syncing}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                    Sync
                  </button>
                  <button
                    onClick={handleSignOut}
                    aria-label="Sign out"
                    className="p-1 text-[#5B6472] hover:text-red-600 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] transition-colors"
              >
                <CloudOff className="w-4 h-4 shrink-0" />
                Sign in for cloud sync
              </button>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Compact Mobile Header (52px) */}
          <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-[52px] bg-white/90 dark:bg-[#10141D]/90 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#1E2534] no-print">
            <PdfLogo size="sm" />
            <div className="flex items-center gap-0.5">
              <PWAInstallButton variant="compact" />
              <button
                onClick={() => setCommandOpen(true)}
                aria-label="Quick search"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                onClick={user ? handleManualSync : handleSignIn}
                aria-label={user ? 'Sync cloud' : 'Sign in'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                {user ? (
                  <Cloud className={`w-4 h-4 text-[#DC2626] ${syncing ? 'animate-pulse' : ''}`} />
                ) : (
                  <CloudOff className="w-4 h-4" />
                )}
              </button>
            </div>
          </header>

          {/* Active Section Body */}
          <main className="flex-1 pb-20 lg:pb-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-[60vh] gap-3 text-sm text-[#5B6472]">
                <Loader2 className="w-6 h-6 animate-spin text-[#DC2626]" />
                Loading PDFLY workspace...
              </div>
            ) : section === 'home' ? (
              <HomeDashboard
                documents={documents}
                folderCount={folders.length}
                storageUsed={storageUsed}
                storageQuota={storageQuota}
                onImportClick={() => importInputRef.current?.click()}
                onCreateClick={() => setCreateOpen(true)}
                onOpenCommand={() => setCommandOpen(true)}
                onOpenDocument={openDocumentInReader}
                onToggleStar={handleToggleStar}
                onNavigate={setSection}
                onOpenTool={(toolId) => {
                  setActiveToolId(toolId);
                  setSection('tools');
                }}
                onAskAi={(doc) => {
                  setAiInitialDocId(doc.id);
                  setAiInitialExcerpt(undefined);
                  setSection('ai');
                }}
              />
            ) : section === 'tools' ? (
              <ToolsView
                documents={documents}
                initialToolId={activeToolId}
                onClearInitialTool={() => setActiveToolId(null)}
                onSaveNewPdf={(title, bytes, src) => saveNewPdfRecord(title, bytes, src)}
                onOpenDocumentInReader={openDocumentInReader}
                onNotify={notify}
              />
            ) : section === 'scan' ? (
              <ScanOcrView
                onSaveNewPdf={(title, bytes, src) => saveNewPdfRecord(title, bytes, src)}
                onOpenDocumentInReader={openDocumentInReader}
                onNotify={notify}
              />
            ) : section === 'ai' ? (
              <AiAssistantView
                documents={documents}
                initialDocId={aiInitialDocId}
                initialExcerpt={aiInitialExcerpt}
                onClearInitial={() => {
                  setAiInitialDocId(null);
                  setAiInitialExcerpt(undefined);
                }}
                onNotify={notify}
              />
            ) : (
              <FilesView
                documents={documents}
                folders={folders}
                onImportClick={() => importInputRef.current?.click()}
                onOpenDocument={openDocumentInReader}
                onToggleStar={handleToggleStar}
                onRenameDocument={(doc, title) => updateDocumentMeta(doc.id, { title })}
                onMoveDocuments={handleMoveDocuments}
                onTrashDocuments={handleTrashDocuments}
                onRestoreDocuments={handleRestoreDocuments}
                onDeletePermanently={handleDeletePermanently}
                onCreateFolder={handleCreateFolder}
                onDeleteFolder={handleDeleteFolder}
                onNotify={notify}
              />
            )}
          </main>

          {/* Mobile Fixed Bottom Navigation Bar */}
          <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#10141D]/95 backdrop-blur-md border-t border-[#E4E7EC] dark:border-[#1E2534] pb-safe no-print">
            <div className="grid grid-cols-5 h-[58px]">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setSection(item.id)}
                    className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                      active
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : 'text-[#5B6472] dark:text-[#94A3B8]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="w-8 h-[3px] rounded-full bg-[#DC2626] dark:bg-[#EF4444] absolute top-0"
                      />
                    )}
                    <Icon className="w-5 h-5" />
                    <span className="text-[10px] font-medium whitespace-nowrap">{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Global Drag-and-Drop Overlay */}
        {draggingFiles && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#111827]/50 backdrop-blur-md pointer-events-none">
            <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-[#DC2626] bg-white dark:bg-[#121620] text-[#111827] dark:text-[#F8FAFC] p-10 text-center space-y-3 shadow-2xl animate-pdfly-modal">
              <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#DC2626] dark:text-red-400 flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-semibold">Drop PDFs to import</h2>
              <p className="text-sm text-[#5B6472] dark:text-[#94A3B8]">
                Files are saved locally in your browser for instant offline reading and editing.
              </p>
            </div>
          </div>
        )}

        {/* Global Command Palette (Cmd+K / Ctrl+K) */}
        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          documents={documents}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onImportClick={() => importInputRef.current?.click()}
          onCreateClick={() => setCreateOpen(true)}
          onOpenDocument={openDocumentInReader}
          onOpenTool={(toolId) => {
            setActiveToolId(toolId);
            setSection('tools');
          }}
          onNavigate={setSection}
        />

        {/* Fullscreen PDF Reader & Editor Overlay */}
        {readerDoc && readerBytes && (
          <PdfReaderView
            documentRecord={readerDoc}
            pdfBytes={readerBytes}
            onBack={() => {
              setReaderDoc(null);
              setReaderBytes(null);
            }}
            onUpdateMeta={(partial) => updateDocumentMeta(readerDoc.id, partial)}
            onSaveBytes={handleSaveReaderBytes}
            onAskAi={(sel) => {
              setAiInitialDocId(readerDoc.id);
              setAiInitialExcerpt(sel || undefined);
              setReaderDoc(null);
              setReaderBytes(null);
              setSection('ai');
            }}
            onNotify={notify}
          />
        )}

        {/* Create New PDF Modal */}
        <CreatePdfModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={async (title, bytes, openAfter) => {
            const rec = await saveNewPdfRecord(title, bytes, 'created');
            notify('success', `Created "${rec.title}".`);
            if (openAfter) {
              setReaderBytes(bytes);
              setReaderDoc(rec);
            }
          }}
        />

        {/* Toast Notifications */}
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] shadow-lg text-xs animate-pdfly-in"
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : t.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-snug text-[#111827] dark:text-[#F1F5F9]">{t.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-[#94A3B8] hover:text-[#111827] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </ErrorBoundary>
  );
}
