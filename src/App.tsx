import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  FolderOpen,
  Globe,
  Home,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  ScanLine,
  Brain,
  Smartphone,
  Sun,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Search,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import type { ChatMessage, NavSection, PdfDocumentRecord, PdfFolder, ToastMessage, ToolId } from './types/pdf';
import {
  clearAllLocalWorkspaceData,
  deleteDocumentHard,
  deleteFolder as deleteLocalFolder,
  estimateStorageUsage,
  getAllChatThreads,
  getAllDocuments,
  getAllFolders,
  getChatHistory,
  getDocumentBlob,
  getMetaFlag,
  saveChatHistory,
  saveDocumentBlob,
  saveDocumentRecord,
  saveFolder as saveLocalFolder,
  setMetaFlag,
} from './lib/indexedDb';
import { generateWelcomePdfBytes, inspectPdfBytes } from './lib/pdfEngine';
import {
  auth,
  completeGoogleRedirectSignIn,
  deleteDocumentMetaFromCloud,
  deleteFolderFromCloud,
  fetchUserProfile,
  pullCloudChats,
  pullCloudStudioProjects,
  pullCloudWorkspace,
  pushChatThreadToCloud,
  pushDocumentMetaToCloud,
  pushFolderToCloud,
  pushStudioProjectToCloud,
  signOutAccount,
  syncUserProfile,
  testConnection,
} from './lib/firebase';
import {
  ONBOARDING_LANG_DONE_KEY,
  ONBOARDING_WELCOME_DONE_KEY,
  applyDocumentLanguage,
  getSavedLanguage,
  getTranslations,
  resolveLanguageCode,
  saveLanguagePreference,
  type AppLanguageCode,
} from './lib/i18n';
import { getExtendedStrings } from './lib/i18nExtras';
import { getUiPatch } from './lib/i18nUiPatch';
import { useViewMode } from './lib/ViewModeContext';
import { LanguageContext, buildLanguageContextValue } from './lib/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { ToolsView } from './components/ToolsView';
import { ScanOcrView } from './components/ScanOcrView';
import { AiAssistantView } from './components/AiAssistantView';
import { FilesView } from './components/FilesView';
import { CreatePdfModal } from './components/CreatePdfModal';
import { PdfReaderView } from './components/PdfReaderView';
import { StudioView } from './components/StudioView';
import { CommandPalette } from './components/CommandPalette';
import { PdfLogo } from './components/PdfLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LanguageSelectScreen } from './components/LanguageSelectScreen';
import { WelcomeAuthScreen, type AuthScreenMode } from './components/WelcomeAuthScreen';
import { PosterAuthGate } from './components/PosterAuthGate';
import { PcViewReminderModal } from './components/PcViewReminderModal';
import { TERMS_STORAGE_KEY } from './components/TermsModal';
import { ProfileModal, type ThemeMode } from './components/ProfileModal';
import {
  clearAllStudioProjects,
  clearAppResumeState,
  getStudioProject,
  listStudioProjects,
  loadAppResumeState,
  saveAppResumeState,
  saveStudioProject,
} from './lib/studioStorage';
import type { StudioProject } from './types/studio';
import {
  extractFilesFromDataTransfer,
  getFolderNameFromRelativePath,
  importRealDocumentFile,
  isSupportedDocumentFile,
  type ImportEntry,
} from './lib/documentImport';

const NAV_ITEMS: Array<{ id: NavSection; icon: typeof Home }> = [
  { id: 'home', icon: Home },
  { id: 'tools', icon: Wrench },
  { id: 'scan', icon: ScanLine },
  { id: 'ai', icon: Brain },
  { id: 'files', icon: FolderOpen },
];

const GUEST_SESSION_KEY = 'pdfly_guest_session_active_v1';
const LAST_UID_KEY = 'pdfly-last-uid';
const QR_HISTORY_KEY = 'pdfly-qr-history-v1';

export default function App() {
  const initialResumeRef = useRef(
    typeof sessionStorage !== 'undefined' && sessionStorage.getItem(GUEST_SESSION_KEY)
      ? loadAppResumeState()
      : null
  );
  const resumedRef = useRef(false);
  const [section, setSection] = useState<NavSection>(() => initialResumeRef.current?.section || 'home');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('pdfly-theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'system';
  });
  const [darkMode, setDarkMode] = useState(() =>
    document.documentElement.classList.contains('dark')
  );
  const [profileOpen, setProfileOpen] = useState(false);
  const [documents, setDocuments] = useState<PdfDocumentRecord[]>([]);
  const [folders, setFolders] = useState<PdfFolder[]>([]);
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageQuota, setStorageQuota] = useState(500 * 1024 * 1024);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(
    () => initialResumeRef.current?.activeToolId || null
  );
  const [studioProject, setStudioProject] = useState<StudioProject | null>(null);
  const [readerDoc, setReaderDoc] = useState<PdfDocumentRecord | null>(null);
  const [readerBytes, setReaderBytes] = useState<Uint8Array | null>(null);
  const [aiInitialDocId, setAiInitialDocId] = useState<string | null>(null);
  const [aiInitialExcerpt, setAiInitialExcerpt] = useState<string | undefined>(undefined);
  const [chatRefreshToken, setChatRefreshToken] = useState(0);

  // Firebase auth, cloud sync & mandatory poster auth gate
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [posterAuthGateOpen, setPosterAuthGateOpen] = useState(false);
  const [authScreenMode, setAuthScreenMode] = useState<AuthScreenMode>('welcome');
  const [authMandatory, setAuthMandatory] = useState(false);
  const pendingStudioProjectRef = useRef<StudioProject | null>(null);
  const pendingPosterPromptRef = useRef<string | null>(null);
  const [activePendingPosterPrompt, setActivePendingPosterPrompt] = useState<string | null>(null);

  // Language & Onboarding screens
  const [language, setLanguage] = useState<AppLanguageCode>(() => getSavedLanguage());
  const [showLanguageScreen, setShowLanguageScreen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(ONBOARDING_LANG_DONE_KEY);
    } catch {
      return false;
    }
  });
  const [languageReturnTo, setLanguageReturnTo] = useState<'app' | 'welcome' | 'onboarding'>('onboarding');
  const [showWelcomeScreen, setShowWelcomeScreen] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(ONBOARDING_LANG_DONE_KEY)) && !localStorage.getItem(ONBOARDING_WELCOME_DONE_KEY);
    } catch {
      return false;
    }
  });

  const t = getTranslations(language);
  const ext = getExtendedStrings(resolveLanguageCode(language));
  const ui = getUiPatch(resolveLanguageCode(language));
  const {
    isPcView,
    setViewMode,
    toggleViewMode,
    hasAcknowledgedPosterReminder,
    acknowledgePosterReminder,
  } = useViewMode();
  const [pcReminderProject, setPcReminderProject] = useState<StudioProject | null>(null);

  useEffect(() => {
    applyDocumentLanguage(language);
  }, [language]);

  // Keep app theme synced with phone/OS dark or light mode when set to 'system'
  useEffect(() => {
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const apply = () => {
      const shouldDark = themeMode === 'dark' || (themeMode === 'system' && Boolean(mq?.matches));
      setDarkMode(shouldDark);
      document.documentElement.classList.toggle('dark', shouldDark);
    };
    apply();
    if (!mq) return;
    if (mq.addEventListener) {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    mq.addListener(apply);
    return () => mq.removeListener(apply);
  }, [themeMode]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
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

        // Restore last active Studio project or PDF reader only for active authenticated or same-tab guest session
        if (!resumedRef.current) {
          resumedRef.current = true;
          const resume = initialResumeRef.current;
          if (resume?.studioOpen && auth.currentUser) {
            let proj: StudioProject | null = null;
            if (resume.studioProjectId) {
              proj = await getStudioProject(resume.studioProjectId).catch(() => null);
            }
            if (!proj) {
              const all = await listStudioProjects().catch(() => []);
              proj = all[0] || null;
            }
            if (active && proj) {
              setStudioProject(proj);
            }
          } else if (resume?.readerDocId) {
            const target = nextDocs.find((d) => d.id === resume.readerDocId && !d.trashed);
            if (target) {
              const blob = await getDocumentBlob(target.id).catch(() => null);
              if (active && blob) {
                setReaderBytes(blob);
                setReaderDoc(target);
              }
            }
          }
        }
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

  // Persist navigation & active editor state so the app resumes where the user left off
  useEffect(() => {
    if (loading) return;
    saveAppResumeState({
      section,
      activeToolId,
      studioOpen: Boolean(studioProject),
      studioProjectId: studioProject?.id ?? null,
      readerDocId: readerDoc?.id ?? null,
    });
  }, [loading, section, activeToolId, studioProject, readerDoc]);

  const clearDeviceSessionCaches = useCallback(async (fullSignOut: boolean) => {
    await Promise.all([
      clearAllLocalWorkspaceData().catch(() => {}),
      clearAllStudioProjects().catch(() => {}),
    ]);
    clearAppResumeState();
    try {
      localStorage.removeItem(QR_HISTORY_KEY);
      localStorage.removeItem('pdfly-theme');
      localStorage.removeItem(LAST_UID_KEY);
      if (fullSignOut) {
        localStorage.removeItem('pdfly-language');
        localStorage.removeItem(ONBOARDING_WELCOME_DONE_KEY);
        localStorage.removeItem(TERMS_STORAGE_KEY);
        sessionStorage.removeItem(GUEST_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
    setDocuments([]);
    setFolders([]);
    setStorageUsed(0);
    setStudioProject(null);
    setReaderDoc(null);
    setReaderBytes(null);
    setActiveToolId(null);
    setSection('home');
    setThemeMode('system');
    if (fullSignOut) {
      setLanguage('system');
    }
    setChatRefreshToken((n) => n + 1);
  }, []);

  const restoreCloudAccountState = useCallback(
    async (targetUser: User) => {
      if (!targetUser.emailVerified) return;
      try {
        setSyncing(true);
        const [profile, cloud, cloudProjects, cloudChats] = await Promise.all([
          fetchUserProfile(targetUser).catch(() => null),
          pullCloudWorkspace(targetUser),
          pullCloudStudioProjects(targetUser).catch(() => []),
          pullCloudChats(targetUser).catch(() => []),
        ]);

        // Restore saved language & theme preferences from account profile
        if (profile?.language) {
          setLanguage(profile.language as AppLanguageCode);
          saveLanguagePreference(profile.language as AppLanguageCode);
        }
        if (profile?.themeMode === 'light' || profile?.themeMode === 'dark' || profile?.themeMode === 'system') {
          setThemeMode(profile.themeMode);
          try {
            localStorage.setItem('pdfly-theme', profile.themeMode);
          } catch {
            // ignore
          }
        }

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

        // Restore saved Studio projects / posters into local IndexedDB
        for (const cp of cloudProjects) {
          await saveStudioProject(cp).catch(() => {});
        }

        // Restore saved chat threads into local IndexedDB
        let restoredChat = false;
        for (const thread of cloudChats) {
          if (thread.id && Array.isArray(thread.messages) && thread.messages.length > 0) {
            await saveChatHistory(thread.id, thread.messages).catch(() => {});
            restoredChat = true;
          }
        }
        if (restoredChat) {
          setChatRefreshToken((n) => n + 1);
        }
      } catch (err) {
        console.error('Cloud sync merge error:', err);
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  // Resume pending poster creation / Studio launch immediately after authentication
  const openStudioWithReminderCheck = useCallback(
    (project: StudioProject) => {
      if (!isPcView && !hasAcknowledgedPosterReminder(project.id)) {
        setPcReminderProject(project);
        return;
      }
      setStudioProject(project);
    },
    [hasAcknowledgedPosterReminder, isPcView]
  );

  const resumePendingPosterAction = useCallback(() => {
    if (pendingStudioProjectRef.current) {
      const proj = pendingStudioProjectRef.current;
      pendingStudioProjectRef.current = null;
      openStudioWithReminderCheck(proj);
      return;
    }
    if (pendingPosterPromptRef.current) {
      const prompt = pendingPosterPromptRef.current;
      pendingPosterPromptRef.current = null;
      setSection('ai');
      setActivePendingPosterPrompt(prompt);
    }
  }, [openStudioWithReminderCheck]);

  // Listen to Firebase auth state, enforce fresh guest isolation, account-switch wipe, and cloud restore
  useEffect(() => {
    completeGoogleRedirectSignIn().then((redirectUser) => {
      if (redirectUser) {
        try {
          localStorage.setItem(ONBOARDING_WELCOME_DONE_KEY, '1');
        } catch {
          // ignore
        }
        setShowWelcomeScreen(false);
        setAuthMandatory(false);
        notify('success', `${ext.welcomeUserMsg} ${redirectUser.displayName || redirectUser.email || ''}`.trim());
        resumePendingPosterAction();
      }
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        // Fresh installation / unauthenticated session isolation:
        // If no guest session is active in this tab/session, clear any leftover guest artifacts.
        let guestActive = false;
        try {
          guestActive = Boolean(sessionStorage.getItem(GUEST_SESSION_KEY));
        } catch {
          guestActive = false;
        }
        if (!guestActive) {
          await clearDeviceSessionCaches(false);
          try {
            sessionStorage.setItem(GUEST_SESSION_KEY, '1');
          } catch {
            // ignore
          }
        }
        return;
      }

      // Authenticated user: clear previous account's local cache when switching accounts
      let prevUid: string | null = null;
      try {
        prevUid = localStorage.getItem(LAST_UID_KEY);
      } catch {
        prevUid = null;
      }
      if (prevUid && prevUid !== nextUser.uid) {
        await clearDeviceSessionCaches(false);
      }
      try {
        localStorage.setItem(LAST_UID_KEY, nextUser.uid);
        sessionStorage.setItem(GUEST_SESSION_KEY, '1');
      } catch {
        // ignore
      }

      if (nextUser.emailVerified) {
        await restoreCloudAccountState(nextUser);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAppThemeMode = useCallback(
    (mode: ThemeMode) => {
      setThemeMode(mode);
      try {
        localStorage.setItem('pdfly-theme', mode);
      } catch {
        // ignore storage errors
      }
      if (user && user.emailVerified) {
        const prefersDark = Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
        const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
        syncUserProfile(user, isDark ? 'dark' : 'light', { themeMode: mode, language }).catch(() => {});
      }
    },
    [language, user]
  );

  const toggleTheme = () => {
    setAppThemeMode(darkMode ? 'light' : 'dark');
  };

  const handleSyncStudioProject = useCallback(
    (project: StudioProject) => {
      if (!user || !user.emailVerified) return;
      pushStudioProjectToCloud(user, project).catch(() => {});
    },
    [user]
  );

  const handleSyncChatThread = useCallback(
    (threadId: string, messages: ChatMessage[]) => {
      if (!user || !user.emailVerified) return;
      pushChatThreadToCloud(user, threadId, messages).catch(() => {});
    },
    [user]
  );

  const handleManualSync = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      await syncUserProfile(user, darkMode ? 'dark' : 'light', { themeMode, language });
      for (const f of folders) {
        await pushFolderToCloud(user, f);
      }
      for (const d of documents) {
        await pushDocumentMetaToCloud(user, d);
      }
      const localProjects = await listStudioProjects().catch(() => []);
      for (const p of localProjects) {
        await pushStudioProjectToCloud(user, p).catch(() => {});
      }
      const localThreads = await getAllChatThreads().catch(() => []);
      for (const th of localThreads) {
        await pushChatThreadToCloud(user, th.id, th.messages).catch(() => {});
      }
      notify('success', ext.cloudSyncedMsg);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : ext.cloudSyncFailedMsg);
    } finally {
      setSyncing(false);
    }
  };

  const handleSignIn = () => {
    setAuthMandatory(false);
    setAuthScreenMode('welcome');
    setShowWelcomeScreen(true);
  };

  // Mandatory gate before creating/editing posters in Studio or AI Chat
  const handleOpenStudioProjectGated = useCallback(
    (project: StudioProject) => {
      if (!user) {
        pendingStudioProjectRef.current = project;
        setPosterAuthGateOpen(true);
        return;
      }
      openStudioWithReminderCheck(project);
    },
    [openStudioWithReminderCheck, user]
  );

  const handleRequireAuthForPoster = useCallback((prompt: string) => {
    pendingPosterPromptRef.current = prompt;
    setPosterAuthGateOpen(true);
  }, []);

  const handleLanguageConfirm = (code: AppLanguageCode) => {
    setLanguage(code);
    saveLanguagePreference(code);
    if (user && user.emailVerified) {
      syncUserProfile(user, darkMode ? 'dark' : 'light', { language: code, themeMode }).catch(() => {});
    }
    try {
      localStorage.setItem(ONBOARDING_LANG_DONE_KEY, '1');
    } catch {
      // ignore
    }
    setShowLanguageScreen(false);
    if (languageReturnTo === 'onboarding') {
      try {
        if (!localStorage.getItem(ONBOARDING_WELCOME_DONE_KEY)) {
          setAuthMandatory(false);
          setAuthScreenMode('welcome');
          setShowWelcomeScreen(true);
        }
      } catch {
        setAuthMandatory(false);
        setAuthScreenMode('welcome');
        setShowWelcomeScreen(true);
      }
    } else if (languageReturnTo === 'welcome') {
      setShowWelcomeScreen(true);
    }
  };

  const handleWelcomeSkip = () => {
    try {
      localStorage.setItem(ONBOARDING_WELCOME_DONE_KEY, '1');
    } catch {
      // ignore
    }
    setAuthMandatory(false);
    setShowWelcomeScreen(false);
  };

  const handleSignOut = async () => {
    await signOutAccount();
    await clearDeviceSessionCaches(true);
    notify('info', ext.signedOutFreshMsg);
  };

  const saveNewPdfRecord = useCallback(
    async (
      title: string,
      bytes: Uint8Array,
      source: 'local' | 'scanned' | 'created' | 'converted' = 'local',
      originalFileName?: string,
      folderId: string | null = null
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
        folderId,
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

  const ensureFolderByName = useCallback(
    async (name: string, knownMap: Map<string, PdfFolder>): Promise<string> => {
      const key = name.trim().toLowerCase();
      const existing = knownMap.get(key);
      if (existing) return existing.id;

      const now = Date.now();
      const folder: PdfFolder = {
        id: `fld_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        parentId: null,
        color: '#DC2626',
        createdAt: now,
        updatedAt: now,
      };
      knownMap.set(key, folder);
      await saveLocalFolder(folder);
      setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
      if (user && user.emailVerified) {
        pushFolderToCloud(user, folder).catch(() => {});
      }
      return folder.id;
    },
    [user]
  );

  const processImportedEntries = useCallback(
    async (entries: ImportEntry[]) => {
      const valid = entries.filter((entry) => isSupportedDocumentFile(entry.file, entry.relativePath));
      if (!valid.length) {
        notify('info', 'No supported documents found. Import PDF, Word, Excel, PowerPoint, text, or image files.');
        return;
      }

      const knownFolders = new Map<string, PdfFolder>();
      folders.forEach((f) => knownFolders.set(f.name.trim().toLowerCase(), f));

      const createdFolderNames = new Set<string>();
      let pdfCount = 0;
      let convertedCount = 0;
      let failedCount = 0;

      setImportProgress({ done: 0, total: valid.length, current: valid[0].file.name });

      try {
        for (let i = 0; i < valid.length; i++) {
          const { file, relativePath } = valid[i];
          setImportProgress({ done: i, total: valid.length, current: file.name });
          try {
            const folderLabel = getFolderNameFromRelativePath(relativePath);
            let targetFolderId: string | null = null;
            if (folderLabel) {
              const existed = knownFolders.has(folderLabel.toLowerCase());
              targetFolderId = await ensureFolderByName(folderLabel, knownFolders);
              if (!existed) createdFolderNames.add(folderLabel);
            }

            const payload = await importRealDocumentFile(file);
            await saveNewPdfRecord(
              payload.title,
              payload.bytes,
              payload.source,
              payload.fileName,
              targetFolderId
            );
            if (payload.source === 'converted') convertedCount++;
            else pdfCount++;
          } catch (err) {
            failedCount++;
            console.error('Import error for file:', file.name, err);
            notify(
              'error',
              `Could not import ${file.name}: ${err instanceof Error ? err.message : 'Unsupported file'}`
            );
          }
        }
      } finally {
        setImportProgress(null);
      }

      const totalImported = pdfCount + convertedCount;
      if (totalImported > 0) {
        const parts: string[] = [];
        if (pdfCount > 0) parts.push(`${pdfCount} PDF${pdfCount === 1 ? '' : 's'}`);
        if (convertedCount > 0) parts.push(`${convertedCount} document${convertedCount === 1 ? '' : 's'} converted to PDF`);
        const folderNote =
          createdFolderNames.size > 0
            ? ` into ${createdFolderNames.size === 1 ? `"${Array.from(createdFolderNames)[0]}"` : `${createdFolderNames.size} folders`}`
            : '';
        notify('success', `Imported ${parts.join(' and ')}${folderNote}.`);
        if (createdFolderNames.size > 0) {
          setSection('files');
        }
      } else if (failedCount === 0) {
        notify('info', 'No documents were imported.');
      }
    },
    [ensureFolderByName, folders, notify, saveNewPdfRecord]
  );

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = Array.from(input.files || []);
    window.setTimeout(() => {
      input.value = '';
    }, 0);
    if (!files.length) return;
    await processImportedEntries(
      files.map((file) => ({
        file,
        relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      }))
    );
  };

  const handleConnectDirectory = async () => {
    const win = window as unknown as {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    };
    if (!win.showDirectoryPicker) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const dirHandle = await win.showDirectoryPicker();
      const entries: ImportEntry[] = [];
      const walk = async (handle: FileSystemDirectoryHandle, prefix: string) => {
        const iter = (handle as unknown as {
          values: () => AsyncIterable<FileSystemFileHandle | FileSystemDirectoryHandle>;
        }).values();
        for await (const entry of iter) {
          if (entry.kind === 'file') {
            const file = await entry.getFile();
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (isSupportedDocumentFile(file, rel)) {
              entries.push({ file, relativePath: rel });
            }
          } else if (entry.kind === 'directory' && entries.length < 300) {
            await walk(entry, prefix ? `${prefix}/${entry.name}` : entry.name);
          }
        }
      };
      await walk(dirHandle, dirHandle.name);
      if (!entries.length) {
        notify('info', `No supported documents found inside "${dirHandle.name}".`);
        return;
      }
      await processImportedEntries(entries);
    } catch (err) {
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'AbortError') return;
      // Inside iframes or mobile WebViews, showDirectoryPicker throws SecurityError/NotAllowedError.
      // Automatically fall back to the standard folder/file picker.
      if (errName === 'SecurityError' || errName === 'NotAllowedError' || errName === 'TypeError') {
        importInputRef.current?.click();
        return;
      }
      notify('error', err instanceof Error ? err.message : 'Could not access the selected folder.');
    }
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
    try {
      const entries = await extractFilesFromDataTransfer(e.dataTransfer);
      if (!entries.length) {
        notify('info', 'Drop PDFs, Word/Excel/PowerPoint docs, images, or a folder to import.');
        return;
      }
      await processImportedEntries(entries);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to read dropped folder or files.');
    }
  };

  return (
    <ErrorBoundary>
      <LanguageContext.Provider value={buildLanguageContextValue(language)}>
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`min-h-dvh w-full max-w-full ${
          isPcView ? 'overflow-x-auto' : 'overflow-x-hidden'
        } flex bg-[#F5F7FA] dark:bg-[#0F1115] text-[#111827] dark:text-[#F1F5F9]`}
      >
        {/* Global document & folder importers (no accept filter on main picker so Android/iOS never grey out PDFs or photos) */}
        <input
          id="pdfly-global-import-input"
          ref={importInputRef}
          type="file"
          multiple
          onChange={handleImportFiles}
          className="fixed -top-[9999px] -left-[9999px] w-px h-px opacity-0 pointer-events-none"
        />
        <input
          id="pdfly-global-folder-input"
          ref={folderInputRef}
          type="file"
          multiple
          onChange={handleImportFiles}
          className="fixed -top-[9999px] -left-[9999px] w-px h-px opacity-0 pointer-events-none"
          {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        />

        {/* Desktop Sidebar (always visible in PC View, hidden in Mobile View) */}
        <aside
          className={`${
            isPcView ? 'flex' : 'hidden'
          } flex-col w-56 lg:w-60 shrink-0 bg-white dark:bg-[#10141D] border-r border-[#E4E7EC] dark:border-[#1E2534] sticky top-0 h-screen no-print`}
        >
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
                {t.quickSearch}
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
              const label =
                item.id === 'home'
                  ? t.navHome
                  : item.id === 'tools'
                    ? t.navTools
                    : item.id === 'scan'
                      ? t.navScan
                      : item.id === 'ai'
                        ? t.navAi
                        : t.navFiles;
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
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Install, Language, Theme & Optional Cloud Sync */}
          <div className="p-3 border-t border-[#E4E7EC] dark:border-[#252C3B] space-y-1.5">
            <PWAInstallButton variant="sidebar" />
            <button
              onClick={() => {
                setLanguageReturnTo('app');
                setShowLanguageScreen(true);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Globe className="w-4 h-4" />
                {t.languageLabel}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleViewMode();
                notify('info', isPcView ? ui.mobileModeSwitchedMsg : ui.pcModeSwitchedMsg);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] dark:bg-[#2D1619] text-[#DC2626] dark:text-[#FCA5A5] border border-[#DC2626]/20 hover:bg-[#FEE2E2] dark:hover:bg-[#3A1B1F] transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Smartphone className="w-4 h-4" />
                {ui.phoneModeLabel}
              </span>
            </button>
            <button
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] transition-colors"
            >
              <span className="flex items-center gap-2.5">
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {darkMode ? t.lightMode : t.darkMode}
              </span>
            </button>

            {user ? (
              <div className="px-3 py-2.5 rounded-lg bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] space-y-2">
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="w-full flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition-opacity"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-7 h-7 rounded-full shrink-0 object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <Cloud className="w-4 h-4 text-[#DC2626] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{user.displayName || t.account}</div>
                    <div className="text-[10px] text-[#5B6472] dark:text-[#94A3B8] truncate">
                      {user.email || t.cloudSyncActive}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleManualSync}
                    disabled={syncing}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-md"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                    {t.sync}
                  </button>
                  <button
                    onClick={handleSignOut}
                    aria-label={t.signOut}
                    className="p-1 text-[#5B6472] hover:text-red-600 rounded-md hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setProfileOpen(true)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#5B6472] dark:text-[#94A3B8] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] transition-colors"
              >
                <UserIcon className="w-4 h-4 shrink-0" />
                {ext.profileTitle}
              </button>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <div className={`flex-1 flex flex-col ${isPcView ? 'min-w-[820px] lg:min-w-0' : 'min-w-0'}`}>
          {/* Desktop Top Workspace Bar (PC View only) */}
          {isPcView && (
            <header className="sticky top-0 z-30 h-14 px-6 bg-white/95 dark:bg-[#10141D]/95 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#1E2534] flex items-center justify-between gap-4 no-print">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                  {section === 'home'
                    ? t.navHome
                    : section === 'tools'
                      ? t.navTools
                      : section === 'scan'
                        ? t.navScan
                        : section === 'ai'
                          ? t.navAi
                          : t.navFiles}
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-white/10 text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
                  {ui.desktopWorkspaceHint}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="btn-tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161B26] hover:bg-[#ECEFF4] dark:hover:bg-[#1F2636] border border-[#E4E7EC] dark:border-[#232B3B] text-xs font-medium whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-[#DC2626]" />
                  {t.importDocument}
                </button>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="btn-tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold whitespace-nowrap"
                >
                  {t.createPdf}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleViewMode();
                    notify('info', ui.mobileModeSwitchedMsg);
                  }}
                  title={ui.phoneModeLabel}
                  className="btn-tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-[#161B26] border border-[#E4E7EC] dark:border-[#262E3F] hover:border-[#DC2626]/50 text-xs font-semibold whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#DC2626]" />
                  {ui.phoneModeLabel}
                </button>
              </div>
            </header>
          )}

          {/* Compact Mobile Header (52px, Mobile View only) */}
          <header
            className={`${
              isPcView ? 'hidden' : 'flex'
            } sticky top-0 z-30 items-center justify-between px-3.5 h-[52px] bg-white/90 dark:bg-[#10141D]/90 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#1E2534] no-print`}
          >
            <PdfLogo size="sm" />
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('pc');
                  notify('info', ui.pcModeSwitchedMsg);
                }}
                title={ui.pcModeLabel}
                aria-label={ui.pcModeLabel}
                className="btn-tactile inline-flex items-center gap-1 h-8 px-2.5 mr-1 rounded-full bg-[#FEF2F2] dark:bg-[#2D1619] border border-[#DC2626]/25 text-[#DC2626] dark:text-[#FCA5A5] text-[11px] font-semibold whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{ui.pcModeLabel}</span>
              </button>
              <PWAInstallButton variant="compact" />
              <button
                onClick={() => setCommandOpen(true)}
                aria-label={t.quickSearch}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  setLanguageReturnTo('app');
                  setShowLanguageScreen(true);
                }}
                aria-label={t.languageLabel}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                <Globe className="w-4 h-4" />
              </button>
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setProfileOpen(true)}
                aria-label="Profile and Account"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#5B6472] dark:text-[#94A3B8]"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-[#DC2626]/40"
                  />
                ) : user ? (
                  <Cloud className={`w-4 h-4 text-[#DC2626] ${syncing ? 'animate-pulse' : ''}`} />
                ) : (
                  <UserIcon className="w-4 h-4" />
                )}
              </button>
            </div>
          </header>

          {/* Active Section Body */}
          <main className={`flex-1 ${isPcView ? 'pb-8' : 'pb-20'}`}>
            {loading || !authReady ? (
              <div className="flex flex-col items-center justify-center h-[60vh] gap-3 text-sm text-[#5B6472]">
                <Loader2 className="w-6 h-6 animate-spin text-[#DC2626]" />
                {t.loadingWorkspace}
              </div>
            ) : section === 'home' ? (
              <HomeDashboard
                documents={documents}
                folderCount={folders.length}
                storageUsed={storageUsed}
                storageQuota={storageQuota}
                onImportClick={() => importInputRef.current?.click()}
                onImportFolderClick={() => folderInputRef.current?.click()}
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
                onSaveNewPdf={async (title, bytes, src) => {
                  await saveNewPdfRecord(title, bytes, src);
                }}
                onAskAiWithPrompt={(prompt) => {
                  setAiInitialDocId(null);
                  setAiInitialExcerpt(prompt);
                  setSection('ai');
                }}
                onOpenStudioProject={handleOpenStudioProjectGated}
                onNotify={notify}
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
                onSaveNewPdf={(title, bytes, src) => saveNewPdfRecord(title, bytes, src)}
                onOpenDocumentInReader={openDocumentInReader}
                onOpenStudioProject={handleOpenStudioProjectGated}
                chatRefreshToken={chatRefreshToken}
                isAuthenticated={Boolean(user)}
                onRequireAuthForPoster={handleRequireAuthForPoster}
                pendingPosterPrompt={activePendingPosterPrompt}
                onClearPendingPosterPrompt={() => setActivePendingPosterPrompt(null)}
                onSyncChatThread={handleSyncChatThread}
                onNotify={notify}
              />
            ) : (
              <FilesView
                documents={documents}
                folders={folders}
                onImportClick={() => importInputRef.current?.click()}
                onImportFolderClick={() => folderInputRef.current?.click()}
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

          {/* Mobile Fixed Bottom Navigation Bar (Mobile View only) */}
          <nav
            className={`${
              isPcView ? 'hidden' : 'block'
            } fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#10141D]/95 backdrop-blur-md border-t border-[#E4E7EC] dark:border-[#1E2534] pb-safe no-print`}
          >
            <div className="grid grid-cols-5 h-[58px]">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                const shortLabel =
                  item.id === 'home'
                    ? t.navHome
                    : item.id === 'tools'
                      ? t.navTools
                      : item.id === 'scan'
                        ? t.navScan
                        : item.id === 'ai'
                          ? t.navAiShort
                          : t.navFiles;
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
                    <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-[68px]">{shortLabel}</span>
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
              <h2 className="text-xl font-semibold">Drop files or folders to import</h2>
              <p className="text-sm text-[#5B6472] dark:text-[#94A3B8]">
                PDFs, Word, Excel, PowerPoint, text, and images are saved locally—and dropped folders keep their organization.
              </p>
            </div>
          </div>
        )}

        {/* Active Batch / Folder Import Progress Indicator */}
        {importProgress && (
          <div className="fixed top-4 right-4 z-50 w-72 rounded-xl bg-white dark:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] shadow-xl p-3.5 space-y-2 no-print animate-pdfly-in">
            <div className="flex items-center justify-between gap-2 text-xs font-medium">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />
                Importing documents...
              </span>
              <span className="font-mono tabular-nums text-[#5B6472] dark:text-[#94A3B8]">
                {importProgress.done + 1}/{importProgress.total}
              </span>
            </div>
            <p className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] truncate">{importProgress.current}</p>
            <div className="h-1.5 rounded-full bg-[#F1F3F6] dark:bg-[#252C3B] overflow-hidden">
              <div
                className="h-full bg-[#DC2626] transition-all duration-200"
                style={{ width: `${Math.max(8, Math.round(((importProgress.done + 1) / importProgress.total) * 100))}%` }}
              />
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
          onImportFolderClick={() => folderInputRef.current?.click()}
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
            onSaveNewPdf={async (title, bytes, src) => {
              return saveNewPdfRecord(title, bytes, src);
            }}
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

        {/* Full-Screen PDFLY Studio Graphic Design Editor (only mounted when authenticated) */}
        {studioProject && user && (
          <StudioView
            initialProject={studioProject}
            isAuthenticated={Boolean(user)}
            onRequireAuth={() => {
              pendingStudioProjectRef.current = studioProject;
              setStudioProject(null);
              setPosterAuthGateOpen(true);
            }}
            onBack={() => setStudioProject(null)}
            onProjectChange={(id) =>
              saveAppResumeState({ studioOpen: true, studioProjectId: id })
            }
            onProjectSaved={handleSyncStudioProject}
            onSaveToLibrary={async (title, bytes, src) => {
              await saveNewPdfRecord(title, bytes, src);
            }}
            onSendPosterToChat={async ({ title, dataUrl, mimeType, projectId, summary }) => {
              const safeName =
                (title || 'pdfly-poster')
                  .replace(/[^\w\- ]/g, '')
                  .trim()
                  .replace(/\s+/g, '-') || 'pdfly-poster';
              const existing = await getChatHistory('__general_chat__').catch(() => []);
              const posterMsg: ChatMessage = {
                id: `poster_${Date.now()}`,
                role: 'assistant',
                content: summary || `**${title}**`,
                createdAt: Date.now(),
                mode: 'poster',
                posterProjectId: projectId,
                posterTitle: title,
                images: [
                  {
                    dataUrl,
                    mimeType: mimeType || 'image/png',
                    name: `${safeName}.png`,
                  },
                ],
              };
              const updatedThread = [...existing, posterMsg];
              await saveChatHistory('__general_chat__', updatedThread);
              handleSyncChatThread('__general_chat__', updatedThread);
              setAiInitialDocId(null);
              setAiInitialExcerpt(undefined);
              setStudioProject(null);
              setSection('ai');
              setChatRefreshToken((n) => n + 1);
              notify('success', ext.aiPosterSentToChat);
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

        {/* Language Selection Screen (Onboarding & Settings) */}
        {showLanguageScreen && (
          <LanguageSelectScreen
            initialLanguage={language}
            showBack={languageReturnTo !== 'onboarding'}
            onBack={() => {
              setShowLanguageScreen(false);
              if (languageReturnTo === 'welcome') {
                setShowWelcomeScreen(true);
              }
            }}
            onConfirm={handleLanguageConfirm}
          />
        )}

        {/* Mandatory Poster Auth Gate Modal */}
        <PosterAuthGate
          open={posterAuthGateOpen}
          onLogin={() => {
            setPosterAuthGateOpen(false);
            setAuthMandatory(true);
            setAuthScreenMode('email-signin');
            setShowWelcomeScreen(true);
          }}
          onCreateAccount={() => {
            setPosterAuthGateOpen(false);
            setAuthMandatory(true);
            setAuthScreenMode('email-signup');
            setShowWelcomeScreen(true);
          }}
          onClose={() => {
            setPosterAuthGateOpen(false);
            pendingStudioProjectRef.current = null;
            pendingPosterPromptRef.current = null;
          }}
        />

        {/* PC View Recommendation Modal (shown only when opening a poster/template from Mobile View) */}
        <PcViewReminderModal
          open={Boolean(pcReminderProject)}
          posterTitle={pcReminderProject?.title}
          onSwitchToPc={() => {
            if (!pcReminderProject) return;
            const proj = pcReminderProject;
            setPcReminderProject(null);
            acknowledgePosterReminder(proj.id);
            setViewMode('pc');
            setStudioProject(proj);
            notify('info', ui.pcModeSwitchedMsg);
          }}
          onContinueMobile={() => {
            if (!pcReminderProject) return;
            const proj = pcReminderProject;
            setPcReminderProject(null);
            acknowledgePosterReminder(proj.id);
            setStudioProject(proj);
          }}
          onCancel={() => {
            setPcReminderProject(null);
          }}
        />

        {/* Welcome & Sign-In Screen (Onboarding, Cloud Sync & Mandatory Poster Gate) */}
        {!showLanguageScreen && showWelcomeScreen && (
          <WelcomeAuthScreen
            key={`${authScreenMode}_${authMandatory ? 'req' : 'opt'}`}
            language={language}
            initialMode={authScreenMode}
            mandatory={authMandatory}
            headlineOverride={authMandatory ? ext.posterAuthTitle : undefined}
            subtitleOverride={authMandatory ? ext.posterAuthSubtitle : undefined}
            onAuthenticated={(signedInUser, isNewAccount) => {
              try {
                localStorage.setItem(ONBOARDING_WELCOME_DONE_KEY, '1');
              } catch {
                // ignore
              }
              setShowWelcomeScreen(false);
              setAuthMandatory(false);
              if (isNewAccount && !signedInUser.emailVerified) {
                notify('info', ext.verifyEmailForSync);
              } else {
                notify('success', `${ext.welcomeUserMsg} ${signedInUser.displayName || signedInUser.email || ''}`.trim());
              }
              resumePendingPosterAction();
            }}
            onSkip={handleWelcomeSkip}
            onCancelMandatory={() => {
              setAuthMandatory(false);
              setShowWelcomeScreen(false);
              pendingStudioProjectRef.current = null;
              pendingPosterPromptRef.current = null;
            }}
            onOpenLanguage={() => {
              setLanguageReturnTo('welcome');
              setShowWelcomeScreen(false);
              setShowLanguageScreen(true);
            }}
            onNotify={notify}
          />
        )}

        {/* Profile, Account Information, Storage Access & Theme Settings */}
        <ProfileModal
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          themeMode={themeMode}
          onChangeThemeMode={setAppThemeMode}
          documentCount={documents.filter((d) => !d.trashed).length}
          starredCount={documents.filter((d) => !d.trashed && d.starred).length}
          folderCount={folders.length}
          storageUsed={storageUsed}
          storageQuota={storageQuota}
          syncing={syncing}
          onSyncNow={handleManualSync}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onOpenLanguage={() => {
            setLanguageReturnTo('app');
            setShowLanguageScreen(true);
          }}
          onImportFiles={() => importInputRef.current?.click()}
          onImportFolder={() => folderInputRef.current?.click()}
          onConnectDirectory={handleConnectDirectory}
          onNotify={notify}
        />

        {/* Toast Notifications */}
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-[60] flex flex-col gap-2 w-[min(22rem,calc(100vw-2rem))] pointer-events-none no-print">
          {toasts.map((tItem) => (
            <div
              key={tItem.id}
              className="pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#191F2C] border border-[#E4E7EC] dark:border-[#252C3B] shadow-lg text-xs overflow-hidden animate-pdfly-in"
            >
              {tItem.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : tItem.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              )}
              <span className="flex-1 min-w-0 break-words leading-snug text-[#111827] dark:text-[#F1F5F9]">
                {tItem.message}
              </span>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== tItem.id))}
                className="text-[#94A3B8] hover:text-[#111827] dark:hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
      </LanguageContext.Provider>
    </ErrorBoundary>
  );
}
