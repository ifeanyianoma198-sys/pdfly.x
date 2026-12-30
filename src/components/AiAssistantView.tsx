import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  FileText,
  GraduationCap,
  ImagePlus,
  Languages,
  ListChecks,
  Loader2,
  Maximize2,
  MoreHorizontal,
  Palette,
  Paperclip,
  RefreshCw,
  Share2,
  Sigma,
  Brain,
  Table2,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { ChatMessage, ChatMessageImage, PdfDocumentRecord } from '../types/pdf';
import type { StudioProject } from '../types/studio';
import { getChatHistory, getDocumentBlob, saveChatHistory } from '../lib/indexedDb';
import { extractPdfContextForAI, type PdfAiPageImage } from '../lib/pdfEngine';
import { importRealDocumentFile } from '../lib/documentImport';
import { useLanguage } from '../lib/LanguageContext';
import {
  buildEntriesFromMessages,
  formatReadableMath,
  isPlaceholderDirective,
  type AiPdfExportOptions,
} from '../lib/aiPdfExport';
import { getStudioProject, saveStudioProject } from '../lib/studioStorage';
import { createBlankStudioProject } from '../lib/studioTemplates';
import { detectPosterRequestIntent, runStudioAiAgent } from '../lib/studioAiAgent';
import { AiPdfPreviewModal } from './AiPdfPreviewModal';
import { PdfFileIcon } from './PdfLogo';

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourcePage?: string;
}

interface GeneratedQuiz {
  title: string;
  questions: QuizQuestion[];
}

interface AiAssistantViewProps {
  documents: PdfDocumentRecord[];
  initialDocId: string | null;
  initialExcerpt?: string;
  onClearInitial: () => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<PdfDocumentRecord>;
  onOpenDocumentInReader: (doc: PdfDocumentRecord) => void;
  onOpenStudioProject?: (project: StudioProject) => void;
  chatRefreshToken?: number;
  isAuthenticated?: boolean;
  onRequireAuthForPoster?: (pendingPrompt: string) => void;
  pendingPosterPrompt?: string | null;
  onClearPendingPosterPrompt?: () => void;
  onSyncChatThread?: (threadId: string, messages: ChatMessage[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const TRANSLATE_LANGUAGES = [
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Arabic',
  'Chinese (Simplified)',
  'Hindi',
  'Japanese',
  'Yoruba',
  'Igbo',
  'Hausa',
  'Swahili',
];

const SUGGESTED_PROMPTS = [
  { label: 'Explain this document in simple terms.', mode: 'explain' },
  { label: 'Solve a Math, Physics, or Chemistry problem step by step.', mode: 'math' },
  { label: 'Find the most important information.', mode: 'extract' },
];

async function compressImageForAi(file: File): Promise<ChatMessageImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = dataUrl;
  });

  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return { dataUrl, mimeType: file.type || 'image/jpeg', name: file.name };
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const outUrl = c.toDataURL('image/jpeg', 0.86);
  return { dataUrl: outUrl, mimeType: 'image/jpeg', name: file.name };
}

export function AiAssistantView({
  documents,
  initialDocId,
  initialExcerpt,
  onClearInitial,
  onSaveNewPdf,
  onOpenDocumentInReader,
  onOpenStudioProject,
  chatRefreshToken = 0,
  isAuthenticated = false,
  onRequireAuthForPoster,
  pendingPosterPrompt = null,
  onClearPendingPosterPrompt,
  onSyncChatThread,
  onNotify,
}: AiAssistantViewProps) {
  const { t, ext, resolvedLanguage } = useLanguage();
  const activeDocs = documents.filter((d) => !d.trashed && d.hasBlob !== false);
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDocId || '');
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [docPageImages, setDocPageImages] = useState<PdfAiPageImage[]>([]);
  const [extractStatus, setExtractStatus] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialExcerpt ? `Explain this excerpt:\n"${initialExcerpt}"` : '');
  const [attachedImages, setAttachedImages] = useState<ChatMessageImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyStatus, setBusyStatus] = useState('');
  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [translateOpen, setTranslateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportOptions, setExportOptions] = useState<AiPdfExportOptions | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    dataUrl: string;
    title: string;
    projectId?: string;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const uploadPdfRef = useRef<HTMLInputElement | null>(null);
  const uploadImgRef = useRef<HTMLInputElement | null>(null);
  const cameraImgRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const storageKey = selectedDocId || '__general_chat__';

  useEffect(() => {
    if (initialDocId) {
      setSelectedDocId(initialDocId);
      if (initialExcerpt) setInput(`Explain this excerpt:\n"${initialExcerpt}"`);
      onClearInitial();
    }
  }, [initialDocId, initialExcerpt, onClearInitial]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedDocId) {
      setDocTitle('');
      setDocText('');
      setDocPageImages([]);
      setExtractStatus('');
      setExtracting(false);
      getChatHistory('__general_chat__')
        .then((history) => {
          if (!cancelled) setMessages(history);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    const rec = activeDocs.find((d) => d.id === selectedDocId);
    if (!rec) return;

    setExtracting(true);
    setExtractStatus('Reading PDF...');
    setDocTitle(rec.title);
    setDocPageImages([]);
    setQuiz(null);
    setQuizAnswers({});

    (async () => {
      try {
        const [bytes, history] = await Promise.all([
          getDocumentBlob(rec.id),
          getChatHistory(rec.id),
        ]);
        if (cancelled) return;
        setMessages(history);
        if (bytes) {
          const ctx = await extractPdfContextForAI(bytes, {
            onProgress: (status) => {
              if (!cancelled) setExtractStatus(status);
            },
          });
          if (!cancelled) {
            setDocText(ctx.text);
            setDocPageImages(ctx.pageImages);
          }
        } else {
          setDocText('');
          setDocPageImages([]);
        }
      } catch (err) {
        if (!cancelled) onNotify('error', err instanceof Error ? err.message : 'Could not read PDF.');
      } finally {
        if (!cancelled) {
          setExtracting(false);
          setExtractStatus('');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDocId, chatRefreshToken]);

  useEffect(() => {
    if (chatRefreshToken > 0) {
      setSelectedDocId('');
    }
  }, [chatRefreshToken]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior });
  };

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, busy, quiz]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 140);
  };

  const attachDocumentFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(lower)) {
      await handleAttachImages([file]);
      return;
    }

    setExtracting(true);
    setExtractStatus('Reading document...');
    setSelectedDocId('');
    setDocTitle(file.name.replace(/\.[^.]+$/i, ''));
    setDocPageImages([]);
    setQuiz(null);
    setMenuOpen(false);
    try {
      let bytes: Uint8Array;
      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        bytes = new Uint8Array(await file.arrayBuffer());
      } else {
        setExtractStatus(`Converting ${file.name}...`);
        const converted = await importRealDocumentFile(file);
        bytes = converted.bytes;
        setDocTitle(converted.title);
      }
      const ctx = await extractPdfContextForAI(bytes, {
        onProgress: (status) => setExtractStatus(status),
      });
      setDocText(ctx.text);
      setDocPageImages(ctx.pageImages);
      if (ctx.pageImages.length > 0) {
        onNotify(
          'success',
          `Attached "${file.name}" — auto-reading ${ctx.pageImages.length} scanned page${ctx.pageImages.length === 1 ? '' : 's'} with Vision.`
        );
      } else {
        onNotify('success', `Attached "${file.name}" for PDFLY AI.`);
      }
    } catch (err) {
      setDocTitle('');
      setDocText('');
      setDocPageImages([]);
      onNotify('error', err instanceof Error ? err.message : 'Failed to read document.');
    } finally {
      setExtracting(false);
      setExtractStatus('');
    }
  };

  const handleDirectPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await attachDocumentFile(file);
  };

  const handleAttachImages = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(f.name));
    if (!imgs.length) return;
    const remaining = Math.max(0, 4 - attachedImages.length);
    if (remaining === 0) {
      onNotify('info', 'You can attach up to 4 images per question.');
      return;
    }
    try {
      const processed = await Promise.all(imgs.slice(0, remaining).map(compressImageForAi));
      setAttachedImages((prev) => [...prev, ...processed]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not attach image.');
    }
  };

  const handleImageInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) await handleAttachImages(files);
  };

  const sendRequest = async (
    mode: string,
    promptText: string,
    options?: {
      imagesOverride?: ChatMessageImage[];
      baseMessages?: ChatMessage[];
      skipUserMessage?: boolean;
    }
  ) => {
    const imgsToSend = options?.imagesOverride ?? attachedImages;
    const trimmedPrompt = promptText.trim();

    if (!trimmedPrompt && imgsToSend.length === 0 && !docText && docPageImages.length === 0) {
      onNotify('info', ext.aiTypeFirstPrompt);
      return;
    }

    setTranslateOpen(false);
    setMenuOpen(false);

    const priorMessages = options?.baseMessages ?? messages;
    const looksLikeSolveRequest =
      mode === 'chat' &&
      (/^\s*solve\b|\bcalculate\b|\bwork (?:this|it) out\b|\bfind (?:the value|x|y|the answer)\b/i.test(trimmedPrompt) ||
        (imgsToSend.length > 0 && isPlaceholderDirective(trimmedPrompt)));
    const effectiveMode = looksLikeSolveRequest ? 'math' : mode;
    const displayPrompt =
      trimmedPrompt || (imgsToSend.length > 0 ? 'Extract the exact question shown in the attached image and solve it step by step.' : mode);

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}`,
      role: 'user',
      content: displayPrompt,
      createdAt: Date.now(),
      mode: effectiveMode,
      images: imgsToSend.length > 0 ? imgsToSend : undefined,
    };

    const nextHistory = options?.skipUserMessage ? priorMessages : [...priorMessages, userMsg];
    if (effectiveMode !== 'quiz') {
      setMessages(nextHistory);
      if (!options?.skipUserMessage) {
        setInput('');
        setAttachedImages([]);
        if (composerRef.current) composerRef.current.style.height = 'auto';
      }
    }
    setBusy(true);
    setBusyStatus('');

    try {
      const latestPosterMsg = [...priorMessages].reverse().find((m) => Boolean(m.posterProjectId));
      const posterIntent =
        effectiveMode === 'chat' && imgsToSend.length === 0
          ? detectPosterRequestIntent(trimmedPrompt, Boolean(latestPosterMsg?.posterProjectId))
          : null;

      if (posterIntent) {
        if (!isAuthenticated && onRequireAuthForPoster) {
          setMessages(priorMessages);
          setInput(displayPrompt);
          setBusy(false);
          setBusyStatus('');
          onRequireAuthForPoster(displayPrompt);
          return;
        }
        setBusyStatus(posterIntent === 'create' ? ext.aiDesigningPoster : ext.aiEditingPoster);
        let targetProject: StudioProject | null = null;
        if (posterIntent === 'edit' && latestPosterMsg?.posterProjectId) {
          targetProject = await getStudioProject(latestPosterMsg.posterProjectId).catch(() => null);
        }
        const workingProject =
          targetProject || createBlankStudioProject('AI Poster Design', 1080, 1350);
        const activePage = workingProject.pages[0];
        const agentHistory = priorMessages.slice(-6).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const result = await runStudioAiAgent({
          prompt: displayPrompt,
          project: workingProject,
          activePage,
          mode: posterIntent === 'create' ? 'create' : 'edit',
          history: agentHistory,
          language: resolvedLanguage,
          onStatus: (msg) => setBusyStatus(msg),
        });

        const updatedProject: StudioProject = {
          ...workingProject,
          title: result.nextTitle || workingProject.title,
          updatedAt: Date.now(),
          pages: [result.nextPage, ...workingProject.pages.slice(1)],
        };
        await saveStudioProject(updatedProject).catch(() => {});

        const warningNote =
          result.imageWarnings.length > 0
            ? `\n\n_Note: ${result.imageWarnings[0]}_`
            : '';

        const safeFileName = (updatedProject.title || 'pdfly-poster')
          .replace(/[^\w\- ]/g, '')
          .trim()
          .replace(/\s+/g, '-') || 'pdfly-poster';

        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: `${result.summary}${warningNote}`,
          createdAt: Date.now(),
          mode: 'poster',
          posterProjectId: updatedProject.id,
          posterTitle: updatedProject.title,
          images: [
            {
              dataUrl: result.previewDataUrl,
              mimeType: 'image/png',
              name: `${safeFileName}.png`,
            },
          ],
        };
        const updated = [...nextHistory, assistantMsg];
        setMessages(updated);
        await saveChatHistory(storageKey, updated).catch(() => {});
        onSyncChatThread?.(storageKey, updated);
        onNotify(
          'success',
          posterIntent === 'create' ? ext.aiPosterCreated : ext.aiPosterUpdated
        );
        return;
      }

      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: docTitle || undefined,
          documentText: docText ? docText.slice(0, 60000) : '',
          pdfPageImages: docPageImages.map((im) => ({
            dataUrl: im.dataUrl,
            mimeType: im.mimeType,
            pageNumber: im.pageNumber,
          })),
          mode: effectiveMode,
          prompt: displayPrompt,
          language: resolvedLanguage,
          images: imgsToSend.map((im) => ({ dataUrl: im.dataUrl, mimeType: im.mimeType })),
          history: priorMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const rawText = await res.text();
      let data: { error?: string; type?: string; text?: string; quiz?: GeneratedQuiz } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error(ext.aiErrorGeneric);
      }
      if (!res.ok) {
        throw new Error(data.error || ext.aiErrorGeneric);
      }

      if (data.type === 'quiz' && data.quiz) {
        setQuiz(data.quiz as GeneratedQuiz);
        setQuizAnswers({});
        onNotify('success', ext.aiCreateQuiz);
      } else {
        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.text || ext.aiErrorGeneric,
          createdAt: Date.now(),
          mode,
        };
        const updated = [...nextHistory, assistantMsg];
        setMessages(updated);
        await saveChatHistory(storageKey, updated).catch(() => {});
        onSyncChatThread?.(storageKey, updated);
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : ext.aiErrorGeneric;
      onNotify('error', errText);
      if (mode !== 'quiz') {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content: `**${ext.errorPrefix}:** ${errText}`,
            createdAt: Date.now(),
          },
        ]);
      }
    } finally {
      setBusy(false);
      setBusyStatus('');
    }
  };

  // Auto-resume a pending poster prompt immediately after user signs in
  const pendingPosterRanRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isAuthenticated || !pendingPosterPrompt || busy) return;
    if (pendingPosterRanRef.current === pendingPosterPrompt) return;
    pendingPosterRanRef.current = pendingPosterPrompt;
    onClearPendingPosterPrompt?.();
    const timer = window.setTimeout(() => {
      pendingPosterRanRef.current = null;
      void sendRequest('chat', pendingPosterPrompt);
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, pendingPosterPrompt, busy]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
      onNotify('success', ext.aiCopiedMsg);
    } catch {
      onNotify('error', ext.aiClipboardError);
    }
  };

  const handleShareText = async (text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: t.aiTitle, text });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopy(`share_${Date.now()}`, text);
  };

  const handleDownloadPosterImage = (dataUrl: string, title?: string) => {
    const safeName = (title || 'pdfly-poster')
      .replace(/[^\w\- ]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'pdfly-poster';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify('success', ext.aiPosterDownloaded);
  };

  const handleSharePosterImage = async (dataUrl: string, title?: string) => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const safeName = (title || 'pdfly-poster').replace(/[^\w\- ]/g, '').trim().replace(/\s+/g, '-') || 'pdfly-poster';
      const file = new File([blob], `${safeName}.png`, { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: title || 'PDFLY Poster', files: [file] });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
    handleDownloadPosterImage(dataUrl, title);
  };

  const handleOpenPosterInStudio = async (projectId?: string) => {
    if (!projectId || !onOpenStudioProject) return;
    try {
      const proj = await getStudioProject(projectId);
      if (!proj) {
        onNotify('error', ext.aiImageMissingProject);
        return;
      }
      setLightboxImage(null);
      onOpenStudioProject(proj);
    } catch {
      onNotify('error', ext.aiImageMissingProject);
    }
  };

  const handleRegenerate = (assistantIdx: number) => {
    if (busy) return;
    // Locate preceding user prompt
    let userIdx = assistantIdx - 1;
    while (userIdx >= 0 && messages[userIdx].role !== 'user') userIdx--;
    if (userIdx < 0) return;
    const prevUser = messages[userIdx];
    const baseMessages = messages.slice(0, userIdx + 1);
    sendRequest(prevUser.mode || 'chat', prevUser.content, {
      imagesOverride: prevUser.images || [],
      baseMessages,
      skipUserMessage: true,
    });
  };

  const openSingleExport = (assistantIdx: number) => {
    const answerMsg = messages[assistantIdx];
    const prevMsg = messages[assistantIdx - 1];
    const rawUserQ = prevMsg?.role === 'user' ? prevMsg.content : undefined;
    const qSectionMatch = answerMsg.content.match(
      /(?:^|\n)(?:#{1,3}\s+|\*\*)?(?:ORIGINAL\s+)?QUESTION(?:\*\*)?:?\s*\n+([^\n]+)/i
    );
    const extractedFirstLine = qSectionMatch?.[1]?.trim();
    const safeFileTitle = (
      (!isPlaceholderDirective(rawUserQ) ? rawUserQ : extractedFirstLine) ||
      docTitle ||
      'Solution'
    )
      .replace(/[^\w\- ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    setExportOptions({
      title: safeFileTitle || 'Solution',
      sourceDocTitle: docTitle || undefined,
      entries: [{ question: rawUserQ, answer: answerMsg.content, timestamp: answerMsg.createdAt }],
    });
  };

  const openFullConversationExport = () => {
    setMenuOpen(false);
    const entries = buildEntriesFromMessages(messages);
    if (!entries.length) {
      onNotify('info', 'No AI answers to export yet.');
      return;
    }
    setExportOptions({
      title: docTitle ? `${docTitle} — Notes` : 'Study Notes & Solutions',
      sourceDocTitle: docTitle || undefined,
      entries,
    });
  };

  const clearHistory = async () => {
    setMessages([]);
    setQuiz(null);
    setMenuOpen(false);
    await saveChatHistory(storageKey, []).catch(() => {});
    onSyncChatThread?.(storageKey, []);
  };

  const quizScore = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  const isEmptyState = messages.length === 0 && !quiz && !busy;
  const hasDocContext = Boolean(docText || docTitle || docPageImages.length > 0);

  return (
    <div
      className="max-w-3xl mx-auto px-4 sm:px-6 flex flex-col h-[calc(100dvh-52px-58px)] lg:h-dvh animate-pdfly-in relative"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={async (e) => {
        const files = Array.from(e.dataTransfer.files || []);
        if (!files.length) return;
        e.preventDefault();
        e.stopPropagation();
        const imgFiles = files.filter((f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(f.name));
        const docFile = files.find((f) => !f.type.startsWith('image/') && !/\.(jpg|jpeg|png|webp|gif)$/i.test(f.name));
        if (imgFiles.length) await handleAttachImages(imgFiles);
        if (docFile) await attachDocumentFile(docFile);
      }}
    >
      {/* Hidden File Pickers (positioned off-screen rather than clipped sr-only for reliable mobile WebView support) */}
      <input
        id="pdfly-ai-doc-input"
        ref={uploadPdfRef}
        type="file"
        onChange={handleDirectPdfUpload}
        className="fixed -top-[9999px] -left-[9999px] w-px h-px opacity-0 pointer-events-none"
      />
      <input
        id="pdfly-ai-img-input"
        ref={uploadImgRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleImageInput}
        className="fixed -top-[9999px] -left-[9999px] w-px h-px opacity-0 pointer-events-none"
      />
      <input
        id="pdfly-ai-cam-input"
        ref={cameraImgRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageInput}
        className="fixed -top-[9999px] -left-[9999px] w-px h-px opacity-0 pointer-events-none"
      />

      {/* Top Header matching reference screenshot */}
      <header className="flex items-center justify-between gap-3 py-4 border-b border-[#E5E7EB] dark:border-[#222730] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-[#1E222A] border border-red-100 dark:border-[#2B313C] flex items-center justify-center shrink-0">
            <Brain className="w-5 h-5 text-[#DC2626] dark:text-[#F87171]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold leading-tight tracking-tight text-[#111827] dark:text-[#F9FAFB]">
              {t.aiTitle}
            </h1>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
              {ext.aiSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.some((m) => m.role === 'assistant') && (
            <button
              onClick={openFullConversationExport}
              title={ext.aiExportChat}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 dark:bg-[#231618] text-[#DC2626] dark:text-red-400 border border-red-100 dark:border-red-900/40 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              {ext.aiExportChat}
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Assistant options"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222A] transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                <div className="absolute end-0 mt-1.5 w-56 z-30 rounded-xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#2A303B] shadow-xl p-1.5 space-y-0.5 text-xs">
                  <button
                    onClick={() => uploadPdfRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#DC2626]" />
                    {ext.aiAttachPdf}
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      uploadImgRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#DC2626]" />
                    {ext.aiUploadPhoto}
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      sendRequest('math', 'Identify and solve any mathematical, physics, or chemistry problems step by step with formulas.');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <Sigma className="w-3.5 h-3.5 text-[#DC2626]" />
                    {ext.aiStepByStep}
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      sendRequest('quiz', 'Create a 5-question multiple-choice quiz based on this document or topic.');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-[#DC2626]" />
                    {ext.aiCreateQuiz}
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      sendRequest('extract', 'Extract key dates, names, numbers, action items, and main facts.');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <Table2 className="w-3.5 h-3.5 text-[#DC2626]" />
                    {ext.aiExtractDetails}
                  </button>
                  {messages.some((m) => m.role === 'assistant') && (
                    <>
                      <div className="my-1 border-t border-[#E5E7EB] dark:border-[#2A303B]" />
                      <button
                        onClick={openFullConversationExport}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                      >
                        <FileDown className="w-3.5 h-3.5 text-[#DC2626]" />
                        {ext.aiExportAsPdf}
                      </button>
                      <button
                        onClick={clearHistory}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {ext.aiNewConversation}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Scroll Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto py-5 space-y-5 relative"
      >
        {isEmptyState ? (
          <div className="flex flex-col items-center justify-center min-h-full py-2 sm:py-5 space-y-6">
            {/* Hero Emblem + Question */}
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-[#22262E] border border-red-100 dark:border-[#2F3541] flex items-center justify-center mx-auto shadow-xs">
                <FileText className="w-7 h-7 text-[#DC2626] dark:text-[#F3F4F6]" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#FFFFFF]">
                  {ext.aiEmptyTitle}
                </h2>
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                  {ext.aiEmptySubtitle}
                </p>
              </div>
            </div>

            {/* 2x2 Action Card Grid matching screenshot */}
            <div className="grid grid-cols-2 gap-3 w-full">
              <button
                disabled={busy || extracting}
                onClick={() => {
                  if (!hasDocContext) {
                    uploadPdfRef.current?.click();
                    return;
                  }
                  sendRequest('summarize', 'Provide a clear summary and key points of this document.');
                }}
                className="btn-tactile text-start p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <FileText className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {ext.aiCardSummarize}
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    {hasDocContext ? ext.aiCardSummarizeSub : ext.aiCardSummarizeSubEmpty}
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => {
                  if (!hasDocContext) {
                    setInput(`${ext.aiCardExplain}: `);
                    composerRef.current?.focus();
                    return;
                  }
                  sendRequest('explain', 'Explain the most difficult concepts in this document in clear, simple terms.');
                }}
                className="btn-tactile text-start p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <BookOpen className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {ext.aiCardExplain}
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    {ext.aiCardExplainSub}
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => setTranslateOpen((v) => !v)}
                className={`btn-tactile text-start p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border surface-card space-y-3 disabled:opacity-50 ${
                  translateOpen
                    ? 'border-[#DC2626] ring-1 ring-[#DC2626]/20'
                    : 'border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756]'
                }`}
              >
                <Languages className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {ext.aiCardTranslate}
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    {ext.aiCardTranslateSub}
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => {
                  if (!hasDocContext) {
                    setInput(`${ext.aiCardNotes}: `);
                    composerRef.current?.focus();
                    return;
                  }
                  sendRequest('study_notes', 'Create structured, exam-ready study notes from this document.');
                }}
                className="btn-tactile text-start p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <GraduationCap className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {ext.aiCardNotes}
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    {ext.aiCardNotesSub}
                  </div>
                </div>
              </button>
            </div>

            {/* Inline Language Picker when Translate PDF is tapped */}
            {translateOpen && (
              <div className="w-full rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] p-4 space-y-3 animate-pdfly-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    {ext.aiChooseTargetLang}
                  </span>
                  <button
                    onClick={() => setTranslateOpen(false)}
                    className="p-1 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {TRANSLATE_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      onClick={() => {
                        if (!hasDocContext && !input.trim()) {
                          setInput(`Translate the following into ${lang}:\n`);
                          setTranslateOpen(false);
                          composerRef.current?.focus();
                          return;
                        }
                        sendRequest(
                          'translate',
                          hasDocContext
                            ? `Translate this document clearly into ${lang}.`
                            : `Translate the following into ${lang}:\n${input.trim()}`
                        );
                      }}
                      className="px-3 py-2 text-xs font-medium text-start rounded-xl bg-[#F9FAFB] dark:bg-[#12151B] border border-[#E5E7EB] dark:border-[#2A303B] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors"
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Prompts */}
            <div className="w-full space-y-2.5">
              <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#6B7280] dark:text-[#9CA3AF] px-1">
                {ext.aiSuggestedTitle}
              </div>
              <div className="space-y-2">
                {[
                  { label: ext.aiSuggestPoster, mode: 'poster' },
                  { label: ext.aiSuggest1, mode: 'explain' },
                  { label: ext.aiSuggest2, mode: 'math' },
                  { label: ext.aiSuggest3, mode: 'extract' },
                ].map((item) => (
                  <button
                    key={item.mode}
                    disabled={busy || extracting}
                    onClick={() => {
                      if (item.mode === 'poster') {
                        sendRequest('chat', item.label);
                        return;
                      }
                      if (item.mode === 'math') {
                        setInput(`${item.label} `);
                        composerRef.current?.focus();
                        return;
                      }
                      if (!hasDocContext) {
                        setInput(`${item.label} `);
                        composerRef.current?.focus();
                        return;
                      }
                      sendRequest(item.mode, item.label);
                    }}
                    className="w-full text-start px-4 py-3 rounded-2xl bg-white dark:bg-[#15181F] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] transition-colors disabled:opacity-50"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((msg, idx) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] text-[#111827] dark:text-[#F3F4F6] surface-card'
                  }`}
                >
                  {msg.images && msg.images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {msg.images.map((im, iIdx) => (
                        <button
                          key={iIdx}
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              dataUrl: im.dataUrl,
                              title: msg.posterTitle || im.name || `Image ${iIdx + 1}`,
                              projectId: msg.posterProjectId,
                            })
                          }
                          className="group relative block rounded-xl overflow-hidden border border-black/10 dark:border-white/15 bg-white shadow-sm hover:opacity-95 transition-opacity focus:outline-none focus:ring-2 focus:ring-[#DC2626]"
                          title="Tap to view full size"
                        >
                          <img
                            src={im.dataUrl}
                            alt={im.name || `Attached image ${iIdx + 1}`}
                            className={`${msg.posterProjectId ? 'max-h-80' : 'max-h-48'} max-w-full object-contain bg-white`}
                          />
                          <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {msg.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_strong]:font-semibold [&_code]:text-xs [&_code]:bg-[#F3F4F6] dark:[&_code]:bg-[#12151B] [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_pre]:overflow-x-auto [&_pre]:bg-[#F3F4F6] dark:[&_pre]:bg-[#12151B] [&_pre]:p-3 [&_pre]:rounded-lg">
                      <ReactMarkdown>{formatReadableMath(msg.content)}</ReactMarkdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>

                {/* Per-Response Actions: Copy, Regenerate, Share, Export as PDF, or Poster Actions */}
                {msg.role === 'assistant' && !msg.content.startsWith('**Error:**') && (
                  <div className="flex flex-wrap items-center gap-1 mt-1.5 px-1">
                    {msg.posterProjectId && msg.images && msg.images[0] && (
                      <>
                        {onOpenStudioProject && (
                          <button
                            onClick={() => handleOpenPosterInStudio(msg.posterProjectId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] transition-colors"
                          >
                            <Palette className="w-3 h-3" />
                            {ext.aiEditInStudio}
                          </button>
                        )}
                        <button
                          onClick={() => handleDownloadPosterImage(msg.images![0].dataUrl, msg.posterTitle)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#111827] dark:text-[#F3F4F6] bg-[#F3F4F6] dark:bg-[#232833] hover:bg-[#E5E7EB] dark:hover:bg-[#2E3442] transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          {ext.aiDownloadPng}
                        </button>
                        <button
                          onClick={() => handleSharePosterImage(msg.images![0].dataUrl, msg.posterTitle)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222A] hover:text-[#111827] dark:hover:text-white transition-colors"
                        >
                          <Share2 className="w-3 h-3" />
                          {ext.share}
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222A] hover:text-[#111827] dark:hover:text-white transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === msg.id ? ext.copied : ext.copy}
                    </button>
                    {!msg.posterProjectId && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => handleRegenerate(idx)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222A] hover:text-[#111827] dark:hover:text-white transition-colors disabled:opacity-40"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {ext.aiRegenerate}
                        </button>
                        <button
                          onClick={() => handleShareText(msg.content)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222A] hover:text-[#111827] dark:hover:text-white transition-colors"
                        >
                          <Share2 className="w-3 h-3" />
                          {ext.share}
                        </button>
                        <button
                          onClick={() => openSingleExport(idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#DC2626] dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors"
                        >
                          <FileDown className="w-3 h-3" />
                          {ext.aiExportAsPdf}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}

            {/* Interactive Quiz */}
            {quiz && (
              <div className="bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] rounded-2xl p-4 sm:p-5 space-y-4 surface-card">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{quiz.title}</h3>
                  {Object.keys(quizAnswers).length === quiz.questions.length && (
                    <span className="text-xs font-mono font-semibold text-[#DC2626] tabular-nums">
                      Score: {quizScore} / {quiz.questions.length}
                    </span>
                  )}
                </div>
                <div className="space-y-4">
                  {quiz.questions.map((q, qIdx) => {
                    const picked = quizAnswers[qIdx];
                    const answered = picked !== undefined;
                    return (
                      <div key={qIdx} className="space-y-2 pt-3 border-t border-[#E5E7EB] dark:border-[#282E38] first:border-t-0 first:pt-0">
                        <p className="text-sm font-medium">
                          {qIdx + 1}. {q.question}
                          {q.sourcePage && (
                            <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] font-normal ml-2">
                              ({q.sourcePage})
                            </span>
                          )}
                        </p>
                        <div className="grid grid-cols-1 gap-1.5">
                          {q.options.map((opt, oIdx) => {
                            const isRight = oIdx === q.correctIndex;
                            const isPicked = picked === oIdx;
                            let style = 'border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50';
                            if (answered && isRight) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200';
                            else if (answered && isPicked && !isRight) style = 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200';
                            return (
                              <button
                                key={oIdx}
                                onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                className={`text-left px-3 py-2 text-xs rounded-xl border flex items-center justify-between gap-2 transition-colors ${style}`}
                              >
                                <span>{opt}</span>
                                {answered && isRight && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                                {answered && isPicked && !isRight && <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                        {answered && (
                          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] leading-relaxed">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {busy && (
              <div className="flex items-center gap-2.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] px-2 py-1">
                <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" />
                {busyStatus || ext.aiThinking}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Scroll-to-Bottom Arrow */}
      {showScrollDown && (
        <button
          onClick={() => scrollToBottom('smooth')}
          aria-label="Scroll to bottom"
          className="absolute left-1/2 -translate-x-1/2 bottom-[118px] lg:bottom-[124px] z-10 w-10 h-10 rounded-full bg-white dark:bg-[#2A2F3A] border border-[#E5E7EB] dark:border-[#3A414F] text-[#111827] dark:text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}

      {/* Elevated Rounded Composer Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if ((!input.trim() && attachedImages.length === 0) || busy || extracting) return;
          sendRequest('chat', input);
        }}
        className="shrink-0 pb-3 lg:pb-4 pt-1"
      >
        <div className="rounded-3xl bg-white dark:bg-[#1E222A] border border-[#E5E7EB] dark:border-[#2C323E] shadow-[0_8px_28px_-12px_rgba(15,23,42,0.16)] px-4 pt-3 pb-2.5 space-y-2.5 focus-within:border-[#DC2626]/60 transition-colors">
          {/* Attached Image Preview Strip */}
          {attachedImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachedImages.map((im, idx) => (
                <div key={idx} className="relative group">
                  <img
                    src={im.dataUrl}
                    alt={im.name || `Image ${idx + 1}`}
                    className="h-14 w-14 object-cover rounded-xl border border-[#E5E7EB] dark:border-[#2C323E]"
                  />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => setAttachedImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#111827] text-white flex items-center justify-center shadow"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={composerRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onPaste={async (e) => {
              const items = Array.from(e.clipboardData.items || []);
              const imgFiles = items
                .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
                .map((it) => it.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (imgFiles.length) await handleAttachImages(imgFiles);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if ((input.trim() || attachedImages.length > 0) && !busy && !extracting) {
                  sendRequest('chat', input);
                }
              }
            }}
            placeholder={t.aiPlaceholder}
            className="w-full resize-none bg-transparent text-sm text-[#111827] dark:text-[#F9FAFB] placeholder:text-[#9CA3AF] focus:outline-none leading-relaxed max-h-[120px]"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <label
                htmlFor="pdfly-ai-doc-input"
                title="Attach PDF"
                aria-label="Attach PDF"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#2A303B] hover:text-[#DC2626] shrink-0 transition-colors cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </label>
              <label
                htmlFor="pdfly-ai-img-input"
                title="Attach photo / handwritten question"
                aria-label="Attach image"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#2A303B] hover:text-[#DC2626] shrink-0 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
              </label>
              <label
                htmlFor="pdfly-ai-cam-input"
                title="Take photo of question"
                aria-label="Camera photo"
                className="sm:hidden w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#2A303B] hover:text-[#DC2626] shrink-0 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </label>

              {docTitle && !selectedDocId ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 ml-1 rounded-full bg-[#F3F4F6] dark:bg-[#14171D] border border-[#E5E7EB] dark:border-[#2B313D] text-[11px] font-medium truncate max-w-[200px] sm:max-w-[260px]">
                  <PdfFileIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{docTitle}</span>
                  {docPageImages.length > 0 && (
                    <span className="shrink-0 text-[10px] font-semibold text-[#DC2626]">
                      Vision
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Remove attached PDF"
                    onClick={() => {
                      setDocTitle('');
                      setDocText('');
                      setDocPageImages([]);
                    }}
                    className="text-[#6B7280] hover:text-[#DC2626] shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ) : activeDocs.length > 0 ? (
                <div className="flex items-center gap-1.5 min-w-0 max-w-[180px] sm:max-w-[250px] px-2 py-1 ml-1 rounded-full bg-[#F3F4F6] dark:bg-[#14171D] border border-[#E5E7EB] dark:border-[#2B313D]">
                  {selectedDocId ? (
                    <PdfFileIcon className="w-4 h-4 shrink-0" />
                  ) : (
                    <Brain className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  )}
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    aria-label="Choose context mode"
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#374151] dark:text-[#D1D5DB] focus:outline-none truncate"
                  >
                    <option value="" className="dark:bg-[#191D24]">
                      {ext.aiGeneralMode}
                    </option>
                    {activeDocs.map((d) => (
                      <option key={d.id} value={d.id} className="dark:bg-[#191D24]">
                        {d.title}
                      </option>
                    ))}
                  </select>
                  {selectedDocId && docPageImages.length > 0 && (
                    <span className="shrink-0 text-[10px] font-semibold text-[#DC2626] pr-0.5">
                      Vision
                    </span>
                  )}
                </div>
              ) : null}

              {extracting && (
                <span className="text-[11px] text-[#6B7280] whitespace-nowrap truncate max-w-[160px] ml-1 inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin text-[#DC2626] shrink-0" />
                  <span className="hidden sm:inline">{extractStatus || 'Reading...'}</span>
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || (!input.trim() && attachedImages.length === 0) || extracting}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#E5E7EB] dark:disabled:bg-[#2F3542] text-white disabled:text-[#9CA3AF] flex items-center justify-center shrink-0 transition-colors"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </form>

      {/* Professional A4 PDF Preview & Export Modal */}
      <AiPdfPreviewModal
        open={Boolean(exportOptions)}
        onClose={() => setExportOptions(null)}
        exportOptions={exportOptions}
        onSaveToLibrary={async (pdfTitle, bytes) => {
          const rec = await onSaveNewPdf(pdfTitle, bytes, 'created');
          onNotify('success', `Saved "${rec.title}" to your library.`);
          onOpenDocumentInReader(rec);
        }}
        onNotify={onNotify}
      />

      {/* Full-size Image / Poster Preview Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col p-4 sm:p-6 animate-pdfly-in"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="flex items-center justify-between gap-3 max-w-4xl w-full mx-auto pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                {lightboxImage.title}
              </h3>
            </div>
            <button
              onClick={() => setLightboxImage(null)}
              aria-label={ext.aiClosePreview}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 min-h-0 flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImage.dataUrl}
              alt={lightboxImage.title}
              className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
            />
          </div>
          <div
            className="flex flex-wrap items-center justify-center gap-2 pt-4 max-w-4xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => handleDownloadPosterImage(lightboxImage.dataUrl, lightboxImage.title)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#111827] text-xs sm:text-sm font-semibold hover:bg-gray-100 transition-colors"
            >
              <Download className="w-4 h-4" />
              {ext.aiDownloadPng}
            </button>
            <button
              onClick={() => handleSharePosterImage(lightboxImage.dataUrl, lightboxImage.title)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 text-white text-xs sm:text-sm font-semibold hover:bg-white/25 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              {ext.share}
            </button>
            {lightboxImage.projectId && onOpenStudioProject && (
              <button
                onClick={() => handleOpenPosterInStudio(lightboxImage.projectId)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs sm:text-sm font-semibold hover:bg-[#B91C1C] transition-colors"
              >
                <Palette className="w-4 h-4" />
                {ext.aiEditInStudio}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
