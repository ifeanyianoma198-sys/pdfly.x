import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  BookOpen,
  CheckCircle2,
  HelpCircle,
  ListChecks,
  Loader2,
  Send,
  Sigma,
  Sparkles,
  Upload,
  XCircle,
  List,
  Table2,
  Trash2,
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

const SMART_ACTIONS = [
  { id: 'summarize', label: 'Summarize', icon: Sparkles, prompt: 'Provide a clear summary of this document.' },
  { id: 'key_points', label: 'Key Points', icon: List, prompt: 'Distill this document into key bullet points with page citations.' },
  { id: 'explain', label: 'Explain Section', icon: HelpCircle, prompt: 'Explain the most complex concepts in this document simply.' },
  { id: 'extract', label: 'Extract Info', icon: Table2, prompt: 'Extract key dates, names, numbers, action items, and main facts.' },
  { id: 'study_notes', label: 'Study Notes', icon: BookOpen, prompt: 'Generate structured study notes from this document.' },
  { id: 'math', label: 'Explain Math', icon: Sigma, prompt: 'Identify and explain any mathematical equations or formulas in this document step by step.' },
  { id: 'quiz', label: 'Create Quiz', icon: ListChecks, prompt: 'Create a 5-question multiple-choice quiz based strictly on this document.' },
] as const;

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
  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy, quiz]);

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setSelectedDocId('');
    setDocTitle(file.name.replace(/\.pdf$/i, ''));
    setMessages([]);
    setQuiz(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const text = await extractCombinedTextForAI(bytes);
      setDocText(text);
      onNotify('success', `Loaded "${file.name}" for AI analysis.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to extract PDF text.');
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const sendRequest = async (mode: string, promptText: string) => {
    if (!docText && !promptText.trim()) {
      onNotify('error', 'Select or upload a PDF document first.');
      return;
    }
    if (!docText && !selectedDocId && !docTitle) {
      onNotify('info', 'Select or upload a PDF first for document-grounded answers.');
      return;
    }
    if (!docText && docTitle) {
      onNotify('info', 'No selectable text was found in this PDF — try running OCR in Scan first for richer answers.');
    }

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
    }
    setBusy(true);

    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: docTitle || 'Uploaded PDF',
          documentText: docText.slice(0, 80000),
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
    if (selectedDocId) await saveChatHistory(selectedDocId, []);
  };

  const quizScore = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5 h-[calc(100vh-4rem)] lg:h-screen animate-pdfly-in">
      {/* Header & Source Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">AI Assistant</h1>
          <p className="text-sm text-[#5B6472] dark:text-[#94A3B8] mt-1">
            Answers are grounded in your document and distinguish source facts from general knowledge.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:bg-[#F1F3F6] dark:hover:bg-[#191F2C] rounded-lg cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Upload PDF
            <input type="file" accept="application/pdf,.pdf" onChange={handleDirectUpload} className="hidden" />
          </label>
          {messages.length > 0 && (
            <button
              onClick={clearHistory}
              title="Clear conversation"
              className="p-2 text-[#5B6472] hover:text-red-600 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Active Document Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <PdfFileIcon className="w-6 h-6 shrink-0" />
          {activeDocs.length > 0 ? (
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="flex-1 min-w-0 text-sm font-medium bg-transparent focus:outline-none truncate"
            >
              {activeDocs.map((d) => (
                <option key={d.id} value={d.id} className="dark:bg-[#121620]">
                  {d.title} ({d.pageCount} pages)
                </option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-[#5B6472] truncate">{docTitle || 'No document selected'}</span>
          )}
        </div>
        <span className="text-xs text-[#5B6472] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
          {extracting
            ? 'Extracting text...'
            : docText
              ? `${docText.length.toLocaleString()} characters indexed`
              : 'Ready'}
        </span>
      </div>

      {/* Smart Action Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0">
        {SMART_ACTIONS.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              disabled={busy || extracting}
              onClick={() => sendRequest(act.id, act.prompt)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/60 rounded-lg whitespace-nowrap shrink-0 transition-colors disabled:opacity-45"
            >
              <Icon className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#EF4444]" />
              {act.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Chat + Quiz Body */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-4 sm:p-5 space-y-5"
      >
        {messages.length === 0 && !quiz && (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-2">
            <Sparkles className="w-7 h-7 text-[#DC2626] dark:text-[#EF4444]" />
            <h2 className="text-sm font-semibold">Ask anything about {docTitle || 'your PDF'}</h2>
            <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] max-w-md">
              Choose a quick action above or ask a specific question below. Responses cite page numbers and clearly separate document facts from general knowledge.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] text-[#111827] dark:text-[#F1F5F9]'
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

        {/* Interactive Generated Quiz */}
        {quiz && (
          <div className="bg-[#F8F9FB] dark:bg-[#0F1115] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl p-4 sm:p-5 space-y-4">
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
                  <div key={qIdx} className="space-y-2 pt-3 border-t border-[#E4E7EC] dark:border-[#252C3B] first:border-t-0 first:pt-0">
                    <p className="text-sm font-medium">
                      {qIdx + 1}. {q.question}
                      {q.sourcePage && (
                        <span className="text-[11px] text-[#5B6472] dark:text-[#94A3B8] font-normal ml-2">
                          ({q.sourcePage})
                        </span>
                      )}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {q.options.map((opt, oIdx) => {
                        const isRight = oIdx === q.correctIndex;
                        const isPicked = picked === oIdx;
                        let style = 'border-[#E4E7EC] dark:border-[#252C3B] hover:border-[#DC2626]/50';
                        if (answered && isRight) style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200';
                        else if (answered && isPicked && !isRight) style = 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200';
                        return (
                          <button
                            key={oIdx}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            className={`text-left px-3 py-2 text-xs rounded-lg border flex items-center justify-between gap-2 transition-colors ${style}`}
                          >
                            <span>{opt}</span>
                            {answered && isRight && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                            {answered && isPicked && !isRight && <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="text-xs text-[#5B6472] dark:text-[#94A3B8] leading-relaxed">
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
          <div className="flex items-center gap-2 text-xs text-[#5B6472]">
            <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" />
            Analyzing document...
          </div>
        )}
      </div>

      {/* Chat Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim()) return;
          sendRequest('chat', input.trim());
        }}
        className="flex items-center gap-2 shrink-0 pb-16 lg:pb-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this PDF..."
          className="flex-1 px-4 py-3 min-h-[46px] text-sm bg-white dark:bg-[#121620] border border-[#E4E7EC] dark:border-[#252C3B] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim() || extracting}
          className="inline-flex items-center justify-center w-12 h-[46px] bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-xl transition-colors disabled:opacity-45 shrink-0"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
