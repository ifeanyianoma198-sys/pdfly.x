import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  Languages,
  ListChecks,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Sigma,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { ChatMessage, PdfDocumentRecord } from '../types/pdf';
import { getChatHistory, getDocumentBlob, saveChatHistory } from '../lib/indexedDb';
import { extractCombinedTextForAI } from '../lib/pdfEngine';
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
  { label: 'Find the most important information.', mode: 'extract' },
];

export function AiAssistantView({
  documents,
  initialDocId,
  initialExcerpt,
  onClearInitial,
  onNotify,
}: AiAssistantViewProps) {
  const activeDocs = documents.filter((d) => !d.trashed && d.hasBlob !== false);
  const [selectedDocId, setSelectedDocId] = useState<string>(initialDocId || activeDocs[0]?.id || '');
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialExcerpt ? `Explain this excerpt:\n"${initialExcerpt}"` : '');
  const [busy, setBusy] = useState(false);
  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [translateOpen, setTranslateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialDocId) {
      setSelectedDocId(initialDocId);
      if (initialExcerpt) setInput(`Explain this excerpt:\n"${initialExcerpt}"`);
      onClearInitial();
    }
  }, [initialDocId, initialExcerpt, onClearInitial]);

  useEffect(() => {
    if (!selectedDocId) return;
    const rec = activeDocs.find((d) => d.id === selectedDocId);
    if (!rec) return;

    let cancelled = false;
    setExtracting(true);
    setDocTitle(rec.title);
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
          const text = await extractCombinedTextForAI(bytes);
          if (!cancelled) setDocText(text);
        } else {
          setDocText('');
        }
      } catch (err) {
        if (!cancelled) onNotify('error', err instanceof Error ? err.message : 'Could not extract PDF text.');
      } finally {
        if (!cancelled) setExtracting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDocId]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior });
  };

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, busy, quiz]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distFromBottom > 140);
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtracting(true);
    setSelectedDocId('');
    setDocTitle(file.name.replace(/\.pdf$/i, ''));
    setMessages([]);
    setQuiz(null);
    setMenuOpen(false);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const text = await extractCombinedTextForAI(bytes);
      setDocText(text);
      onNotify('success', `Loaded "${file.name}" for PDFLY AI.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to extract PDF text.');
    } finally {
      setExtracting(false);
    }
  };

  const sendRequest = async (mode: string, promptText: string) => {
    if (!promptText.trim() && !docText) {
      onNotify('error', 'Select or upload a PDF document first.');
      return;
    }
    if (!docText && docTitle && mode !== 'chat') {
      onNotify('info', 'No selectable text found in this PDF — try running Scan to PDF (OCR) first for better answers.');
    }

    setTranslateOpen(false);
    setMenuOpen(false);

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}`,
      role: 'user',
      content: promptText,
      createdAt: Date.now(),
      mode,
    };
    const nextHistory = [...messages, userMsg];
    if (mode !== 'quiz') {
      setMessages(nextHistory);
      setInput('');
      if (composerRef.current) composerRef.current.style.height = 'auto';
    }
    setBusy(true);

    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: docTitle || 'Uploaded PDF',
          documentText: docText.slice(0, 60000),
          mode,
          prompt: promptText,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const rawText = await res.text();
      let data: { error?: string; type?: string; text?: string; quiz?: GeneratedQuiz } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error(
          res.status === 404
            ? 'AI endpoint (/api/ai/assist) was not found. Redeploy with Vercel serverless functions and set GEMINI_API_KEY in Vercel Environment Variables.'
            : `AI server returned an unexpected response (HTTP ${res.status}). Check your GEMINI_API_KEY and server logs.`
        );
      }
      if (!res.ok) {
        throw new Error(data.error || `AI request failed (HTTP ${res.status}).`);
      }

      if (data.type === 'quiz' && data.quiz) {
        setQuiz(data.quiz as GeneratedQuiz);
        setQuizAnswers({});
        onNotify('success', 'Interactive quiz generated from your document.');
      } else {
        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.text || 'No response returned.',
          createdAt: Date.now(),
          mode,
        };
        const updated = [...nextHistory, assistantMsg];
        setMessages(updated);
        if (selectedDocId) {
          await saveChatHistory(selectedDocId, updated);
        }
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Unable to reach AI assistant.';
      onNotify('error', errText);
      if (mode !== 'quiz') {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content: `**Error:** ${errText}`,
            createdAt: Date.now(),
          },
        ]);
      }
    } finally {
      setBusy(false);
    }
  };

  const clearHistory = async () => {
    setMessages([]);
    setQuiz(null);
    setMenuOpen(false);
    if (selectedDocId) await saveChatHistory(selectedDocId, []);
  };

  const quizScore = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  const isEmptyState = messages.length === 0 && !quiz && !busy;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 flex flex-col h-[calc(100vh-52px-58px)] lg:h-screen animate-pdfly-in relative">
      {/* Hidden PDF Uploader */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleDirectUpload}
        className="hidden"
      />

      {/* Top Header matching reference design */}
      <header className="flex items-center justify-between gap-3 py-4 border-b border-[#E5E7EB] dark:border-[#222730] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-[#1E222A] border border-red-100 dark:border-[#2B313C] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-[#DC2626] dark:text-[#F87171]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold leading-tight tracking-tight text-[#111827] dark:text-[#F9FAFB]">
              PDFLY AI
            </h1>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
              Your intelligent document assistant
            </p>
          </div>
        </div>

        <div className="relative shrink-0">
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
              <div className="absolute right-0 mt-1.5 w-52 z-30 rounded-xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#2A303B] shadow-xl p-1.5 space-y-0.5 text-xs">
                <button
                  onClick={() => uploadInputRef.current?.click()}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                >
                  <Upload className="w-3.5 h-3.5 text-[#DC2626]" />
                  Upload another PDF
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    sendRequest('math', 'Identify and explain any mathematical equations or formulas in this document step by step.');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                >
                  <Sigma className="w-3.5 h-3.5 text-[#DC2626]" />
                  Explain math & formulas
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    sendRequest('quiz', 'Create a 5-question multiple-choice quiz based strictly on this document.');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                >
                  <ListChecks className="w-3.5 h-3.5 text-[#DC2626]" />
                  Create practice quiz
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    sendRequest('extract', 'Extract key dates, names, numbers, action items, and main facts.');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[#F3F4F6] dark:hover:bg-[#232833]"
                >
                  <Table2 className="w-3.5 h-3.5 text-[#DC2626]" />
                  Extract key details
                </button>
                {(messages.length > 0 || quiz) && (
                  <>
                    <div className="my-1 border-t border-[#E5E7EB] dark:border-[#2A303B]" />
                    <button
                      onClick={clearHistory}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      New conversation
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Scroll Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto py-5 space-y-5 relative"
      >
        {isEmptyState ? (
          <div className="flex flex-col items-center justify-center min-h-full py-2 sm:py-6 space-y-7">
            {/* Hero Emblem + Question */}
            <div className="text-center space-y-3.5">
              <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-[#22262E] border border-red-100 dark:border-[#2F3541] flex items-center justify-center mx-auto shadow-xs">
                <FileText className="w-7 h-7 text-[#DC2626] dark:text-[#F3F4F6]" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#FFFFFF]">
                  What would you like to do?
                </h2>
                <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                  Ask questions, understand documents or create something new.
                </p>
              </div>
            </div>

            {/* 2x2 Action Card Grid matching screenshot */}
            <div className="grid grid-cols-2 gap-3 w-full">
              <button
                disabled={busy || extracting}
                onClick={() => sendRequest('summarize', 'Provide a clear summary and key points of this document.')}
                className="btn-tactile text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <FileText className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Summarise PDF
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    Get key points
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => sendRequest('explain', 'Explain the most difficult concepts in this document in clear, simple terms.')}
                className="btn-tactile text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <BookOpen className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Explain document
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    Understand difficult topics
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => setTranslateOpen((v) => !v)}
                className={`btn-tactile text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border surface-card space-y-3 disabled:opacity-50 ${
                  translateOpen
                    ? 'border-[#DC2626] ring-1 ring-[#DC2626]/20'
                    : 'border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756]'
                }`}
              >
                <Languages className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Translate PDF
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    Multiple languages
                  </div>
                </div>
              </button>

              <button
                disabled={busy || extracting}
                onClick={() => sendRequest('study_notes', 'Create structured, exam-ready study notes from this document.')}
                className="btn-tactile text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] surface-card space-y-3 disabled:opacity-50"
              >
                <GraduationCap className="w-5 h-5 text-[#DC2626] dark:text-[#E5E7EB]" />
                <div>
                  <div className="text-[15px] font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Create study notes
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                    Learn faster
                  </div>
                </div>
              </button>
            </div>

            {/* Inline Language Picker when Translate PDF is tapped */}
            {translateOpen && (
              <div className="w-full rounded-2xl bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] p-4 space-y-3 animate-pdfly-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Choose target language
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
                      onClick={() =>
                        sendRequest('translate', `Translate this document clearly into ${lang}.`)
                      }
                      className="px-3 py-2 text-xs font-medium text-left rounded-xl bg-[#F9FAFB] dark:bg-[#12151B] border border-[#E5E7EB] dark:border-[#2A303B] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors"
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Prompts List matching screenshot */}
            <div className="w-full space-y-2.5">
              <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#6B7280] dark:text-[#9CA3AF] px-1">
                Suggested Prompts
              </div>
              <div className="space-y-2.5">
                {SUGGESTED_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    disabled={busy || extracting}
                    onClick={() => sendRequest(item.mode, item.label)}
                    className="w-full text-left px-4 py-3.5 rounded-2xl bg-white dark:bg-[#15181F] border border-[#E5E7EB] dark:border-[#282E38] hover:border-[#DC2626]/50 dark:hover:border-[#3F4756] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] transition-colors disabled:opacity-50"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white dark:bg-[#191D24] border border-[#E5E7EB] dark:border-[#282E38] text-[#111827] dark:text-[#F3F4F6] surface-card'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_strong]:font-semibold">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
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
                Thinking...
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Scroll-to-Bottom Arrow matching screenshot */}
      {showScrollDown && (
        <button
          onClick={() => scrollToBottom('smooth')}
          aria-label="Scroll to bottom"
          className="absolute left-1/2 -translate-x-1/2 bottom-[112px] lg:bottom-[118px] z-10 w-10 h-10 rounded-full bg-white dark:bg-[#2A2F3A] border border-[#E5E7EB] dark:border-[#3A414F] text-[#111827] dark:text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}

      {/* Elevated Rounded Composer Card matching screenshot */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || busy || extracting) return;
          sendRequest('chat', input.trim());
        }}
        className="shrink-0 pb-3 lg:pb-4 pt-1"
      >
        <div className="rounded-3xl bg-white dark:bg-[#1E222A] border border-[#E5E7EB] dark:border-[#2C323E] shadow-[0_8px_28px_-12px_rgba(15,23,42,0.16)] px-4 pt-3.5 pb-2.5 space-y-2.5 focus-within:border-[#DC2626]/60 transition-colors">
          <textarea
            ref={composerRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (input.trim() && !busy && !extracting) {
                  sendRequest('chat', input.trim());
                }
              }
            }}
            placeholder="Ask PDFLY anything..."
            className="w-full resize-none bg-transparent text-sm text-[#111827] dark:text-[#F9FAFB] placeholder:text-[#9CA3AF] focus:outline-none leading-relaxed max-h-[120px]"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                title="Attach PDF"
                aria-label="Attach PDF"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7280] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#2A303B] hover:text-[#DC2626] shrink-0 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {activeDocs.length > 0 ? (
                <div className="flex items-center gap-1.5 min-w-0 max-w-[230px] sm:max-w-xs px-2.5 py-1 rounded-full bg-[#F3F4F6] dark:bg-[#14171D] border border-[#E5E7EB] dark:border-[#2B313D]">
                  <PdfFileIcon className="w-4 h-4 shrink-0" />
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    aria-label="Select active PDF"
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#374151] dark:text-[#D1D5DB] focus:outline-none truncate"
                  >
                    {activeDocs.map((d) => (
                      <option key={d.id} value={d.id} className="dark:bg-[#191D24]">
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                docTitle && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F4F6] dark:bg-[#14171D] text-[11px] font-medium truncate max-w-[200px]">
                    <PdfFileIcon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{docTitle}</span>
                  </span>
                )
              )}

              {extracting && (
                <span className="text-[11px] text-[#6B7280] whitespace-nowrap hidden sm:inline">
                  Indexing...
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || !input.trim() || extracting}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-[#E5E7EB] dark:disabled:bg-[#2F3542] text-white disabled:text-[#9CA3AF] flex items-center justify-center shrink-0 transition-colors"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
