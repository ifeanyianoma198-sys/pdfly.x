import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  FileOutput,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Lightbulb,
  MessageCircleHeart,
  Mic,
  Search,
  Send,
} from 'lucide-react';
import {
  STUDIO_TEMPLATES,
  TemplateStudioModal,
  type StudioTemplateDef,
  type TemplateCategory,
} from './TemplateStudioModal';
import { QuickImageToolsModal } from './QuickImageToolsModal';
import { useLanguage } from '../lib/LanguageContext';
import type { NavSection, ToolId } from '../types/pdf';

interface CreateStudioSectionProps {
  onCreatePdfClick: () => void;
  onOpenTool: (toolId: ToolId) => void;
  onNavigate: (section: NavSection) => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onAskAiWithPrompt: (prompt: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const TEMPLATE_TABS: Array<{ id: 'all' | TemplateCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'flyer', label: 'Flyer' },
  { id: 'resume', label: 'Resume' },
  { id: 'instagram', label: 'Instagram post' },
  { id: 'card', label: 'Card' },
  { id: 'academic', label: 'Poster' },
];

function TemplateMiniPreview({ tpl }: { tpl: StudioTemplateDef }) {
  if (tpl.id === 'match-flyer') {
    return (
      <div className="w-full h-full bg-[#ECEFF1] relative overflow-hidden p-3 flex flex-col justify-between">
        <div className="text-[8px] font-extrabold tracking-wide text-[#111827] text-center">
          FOOTBALL TOURNAMENT
        </div>
        <div className="relative flex-1 flex items-center justify-center my-1">
          <span className="absolute -left-2 text-[22px] font-black text-[#16A34A] -rotate-90 tracking-tight leading-none select-none">
            MATCH
          </span>
          <div className="w-16 h-24 rounded-lg bg-[#111827] flex items-center justify-center ml-4 shadow-md">
            <div className="w-8 h-8 rounded-full bg-[#16A34A] text-white text-[9px] font-black flex items-center justify-center">
              VS
            </div>
          </div>
        </div>
        <div className="space-y-1 text-center">
          <div className="text-[7px] font-bold text-[#111827]">TEAM WARRIORS VS EMPEROR</div>
          <div className="mx-auto w-20 py-0.5 rounded-full bg-[#16A34A] text-white text-[6px] font-bold">
            SAT · 4:00 PM
          </div>
        </div>
      </div>
    );
  }
  if (tpl.id === 'research-poster') {
    return (
      <div className="w-full h-full bg-[#B43618] p-2.5 flex flex-col gap-1.5">
        <div className="text-center leading-tight">
          <div className="text-[11px] font-bold font-serif text-white">Project Title</div>
          <div className="text-[6px] text-white/85">Research Project</div>
        </div>
        <div className="grid grid-cols-3 gap-1 flex-1">
          <div className="bg-white rounded p-1 text-[5px] font-semibold text-[#111827]">Background</div>
          <div className="bg-white rounded p-1 text-[5px] font-semibold text-[#111827]">Purpose</div>
          <div className="bg-white rounded p-1 text-[5px] font-semibold text-[#111827]">Hypothesis</div>
        </div>
        <div className="bg-white rounded p-1.5 h-11 text-[5px] font-semibold text-[#111827]">
          Charts & Photos
        </div>
        <div className="grid grid-cols-2 gap-1 h-9">
          <div className="bg-white rounded p-1 text-[5px] font-semibold text-[#111827]">Result</div>
          <div className="bg-white rounded p-1 text-[5px] font-semibold text-[#111827]">Conclusion</div>
        </div>
      </div>
    );
  }
  if (tpl.id === 'modern-resume') {
    return (
      <div className="w-full h-full bg-white flex flex-col overflow-hidden">
        <div className="bg-[#DC2626] p-2.5 text-white">
          <div className="text-[10px] font-bold leading-tight">Jordan Taylor</div>
          <div className="text-[6px] opacity-90">Product Designer</div>
        </div>
        <div className="p-2.5 space-y-2 flex-1">
          <div className="space-y-1">
            <div className="h-1 w-10 bg-[#DC2626]/70 rounded" />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-4/5 bg-gray-200 rounded" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-12 bg-[#DC2626]/70 rounded" />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-5/6 bg-gray-200 rounded" />
            <div className="h-1 w-3/4 bg-gray-200 rounded" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-9 bg-[#DC2626]/70 rounded" />
            <div className="h-1 w-2/3 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }
  if (tpl.id === 'greeting-card') {
    return (
      <div className="w-full h-full bg-[#FFF5F7] p-2.5 flex items-center justify-center">
        <div className="w-full h-full rounded-xl border-2 border-[#BE185D] p-3 flex flex-col items-center justify-center text-center gap-1.5">
          <div className="text-[6px] font-extrabold text-[#BE185D] tracking-widest">WARM WISHES</div>
          <div className="text-[12px] font-extrabold text-[#111827] leading-tight">
            Wishing You Joy & Success
          </div>
          <div className="text-[6px] text-gray-500">Peace, happiness & bright days</div>
        </div>
      </div>
    );
  }
  if (tpl.id === 'ig-promo') {
    return (
      <div className="w-full h-full bg-[#0F172A] border-t-4 border-[#DC2626] p-3 flex flex-col items-center justify-center text-center gap-2">
        <div className="text-[6px] font-bold tracking-widest text-[#F87171]">ANNOUNCEMENT</div>
        <div className="text-[11px] font-extrabold text-white leading-tight">
          Make Every Document Stand Out
        </div>
        <div className="px-2.5 py-0.5 rounded-full bg-[#DC2626] text-[6px] font-bold text-white">
          LEARN MORE
        </div>
      </div>
    );
  }
  return (
    <div className="w-full h-full bg-[#0F172A] border-t-4 border-[#1D4ED8] p-3 flex flex-col items-center justify-center text-center gap-2">
      <div className="text-[6px] font-bold tracking-widest text-blue-400">SPECIAL OFFER</div>
      <div className="text-[11px] font-extrabold text-white leading-tight">Grand Opening Workshop</div>
      <div className="px-2.5 py-0.5 rounded-full bg-[#1D4ED8] text-[6px] font-bold text-white">
        FRI · 2:00 PM
      </div>
    </div>
  );
}

export function CreateStudioSection({
  onCreatePdfClick,
  onOpenTool,
  onNavigate,
  onSaveNewPdf,
  onAskAiWithPrompt,
  onNotify,
}: CreateStudioSectionProps) {
  const { t } = useLanguage();
  const [actionsOpen, setActionsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | TemplateCategory>('all');
  const [selectedTemplate, setSelectedTemplate] = useState<StudioTemplateDef | null>(null);
  const [promptSeed, setPromptSeed] = useState<string>('');
  const [promptText, setPromptText] = useState('');
  const [imageModalMode, setImageModalMode] = useState<'edit' | 'remove-bg' | null>(null);
  const [listening, setListening] = useState(false);

  const visibleTemplates = useMemo(() => {
    if (activeTab === 'all') return STUDIO_TEMPLATES;
    return STUDIO_TEMPLATES.filter((t) => t.category === activeTab);
  }, [activeTab]);

  const handlePromptSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = promptText.trim();
    if (!q) return;
    const low = q.toLowerCase();
    if (low.includes('resume') || low.includes('cv')) {
      setPromptSeed('');
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'modern-resume') || null);
    } else if (low.includes('match') || low.includes('football') || low.includes('sport')) {
      setPromptSeed(q);
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'match-flyer') || null);
    } else if (low.includes('research') || low.includes('project') || low.includes('science')) {
      setPromptSeed(q);
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'research-poster') || null);
    } else if (low.includes('greeting') || low.includes('whatsapp') || low.includes('birthday') || low.includes('card')) {
      setPromptSeed(q);
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'greeting-card') || null);
    } else if (low.includes('instagram') || low.includes('social')) {
      setPromptSeed(q);
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'ig-promo') || null);
    } else if (low.includes('poster') || low.includes('flyer')) {
      setPromptSeed(q);
      setSelectedTemplate(STUDIO_TEMPLATES.find((t) => t.id === 'business-flyer') || null);
    } else {
      onAskAiWithPrompt(q);
    }
    setPromptText('');
  };

  const handleVoicePrompt = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify('info', 'Voice input is not supported in this browser. Type your idea instead.');
      return;
    }
    try {
      const rec = new SpeechRec() as {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      rec.lang = document.documentElement.lang || 'en-US';
      setListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) setPromptText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const quickActions = [
    {
      label: t.createPdf,
      icon: FilePlus2,
      boxClass: 'bg-red-50 dark:bg-[#2A1416] border-red-200 dark:border-red-900/60 text-[#DC2626] dark:text-[#F87171]',
      onClick: onCreatePdfClick,
    },
    {
      label: t.createResume,
      icon: FileText,
      boxClass: 'bg-teal-50 dark:bg-[#102627] border-teal-200 dark:border-teal-900/60 text-teal-600 dark:text-teal-300',
      onClick: () => {
        setPromptSeed('');
        setSelectedTemplate(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'modern-resume') || null);
      },
    },
    {
      label: t.ideasToPdf,
      icon: Lightbulb,
      boxClass: 'bg-indigo-50 dark:bg-[#181B33] border-indigo-200 dark:border-indigo-900/60 text-indigo-600 dark:text-indigo-300',
      onClick: () => onAskAiWithPrompt('Create a clean structured PDF guide about: '),
    },
    {
      label: t.editImage,
      icon: ImageIcon,
      boxClass: 'bg-amber-50 dark:bg-[#2A1E10] border-amber-200 dark:border-amber-900/60 text-amber-600 dark:text-amber-300',
      onClick: () => setImageModalMode('edit'),
    },
    {
      label: t.createFlyer,
      icon: LayoutGrid,
      boxClass: 'bg-purple-50 dark:bg-[#221733] border-purple-200 dark:border-purple-900/60 text-purple-600 dark:text-purple-300',
      onClick: () => {
        setPromptSeed('');
        setSelectedTemplate(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'match-flyer') || null);
      },
    },
    {
      label: t.whatsappGreetings,
      icon: MessageCircleHeart,
      boxClass: 'bg-pink-50 dark:bg-[#2D1422] border-pink-200 dark:border-pink-900/60 text-pink-600 dark:text-pink-300',
      onClick: () => {
        setPromptSeed('');
        setSelectedTemplate(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'greeting-card') || null);
      },
    },
    {
      label: t.removeBackground,
      icon: Eraser,
      boxClass: 'bg-emerald-50 dark:bg-[#11261B] border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-300',
      onClick: () => setImageModalMode('remove-bg'),
    },
    {
      label: t.exportPdf,
      icon: FileOutput,
      boxClass: 'bg-cyan-50 dark:bg-[#10242A] border-cyan-200 dark:border-cyan-900/60 text-cyan-700 dark:text-cyan-300',
      onClick: () => {
        onOpenTool('pdf-to-word');
        onNavigate('tools');
      },
    },
  ];

  return (
    <section className="space-y-6 rounded-2xl bg-white dark:bg-[#12151C] border border-[#E5E7EB] dark:border-[#242A36] p-4 sm:p-6 surface-card">
      {/* Collapsible Quick actions grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-[#111827] dark:text-white tracking-tight">
            {t.quickActions}
          </h2>
          <button
            type="button"
            onClick={() => setActionsOpen((v) => !v)}
            aria-label={actionsOpen ? 'Collapse quick actions' : 'Expand quick actions'}
            className="w-9 h-9 rounded-full bg-[#F3F4F6] dark:bg-[#232730] hover:bg-[#E5E7EB] dark:hover:bg-[#2E3442] flex items-center justify-center transition-colors"
          >
            {actionsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {actionsOpen && (
          <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="group flex flex-col items-center gap-2 text-center focus:outline-none"
                >
                  <div
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95 ${act.boxClass}`}
                  >
                    <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-medium leading-tight text-[#374151] dark:text-[#D1D5DB]">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Templates Gallery */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <h3 className="text-lg font-bold text-[#111827] dark:text-white tracking-tight">{t.templates}</h3>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {TEMPLATE_TABS.map((tab) => {
              const tabLabel =
                tab.id === 'all'
                  ? t.all
                  : tab.id === 'flyer'
                    ? t.flyer
                    : tab.id === 'resume'
                      ? t.resume
                      : tab.id === 'instagram'
                        ? t.instagramPost
                        : tab.id === 'card'
                          ? t.card
                          : t.poster;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[#DC2626] text-white'
                      : 'text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E232E]'
                  }`}
                >
                  {tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {visibleTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setPromptSeed('');
                setSelectedTemplate(tpl);
              }}
              className="group text-left space-y-1.5 focus:outline-none"
            >
              <div className="aspect-[3/4] w-full rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#2B3242] shadow-sm group-hover:border-[#DC2626] group-hover:shadow-md transition-all">
                <TemplateMiniPreview tpl={tpl} />
              </div>
              <div className="text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                {tpl.name}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Create Prompt Bar */}
      <form
        onSubmit={handlePromptSubmit}
        className="flex items-center gap-2 p-1.5 pl-4 rounded-full bg-[#F3F4F6] dark:bg-[#1A1E26] border border-[#E5E7EB] dark:border-[#2C3342]"
      >
        <Search className="w-4 h-4 text-[#6B7280] shrink-0" />
        <input
          type="text"
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          placeholder={t.createPromptPlaceholder}
          className="flex-1 min-w-0 bg-transparent text-sm text-[#111827] dark:text-white placeholder:text-[#6B7280] dark:placeholder:text-[#9CA3AF] focus:outline-none"
        />
        {promptText.trim() ? (
          <button
            type="submit"
            aria-label="Create"
            className="w-10 h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleVoicePrompt}
            aria-label="Voice prompt"
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              listening
                ? 'bg-[#DC2626] text-white animate-pulse'
                : 'bg-white dark:bg-[#F8FAFC] text-[#111827] hover:bg-gray-100'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
        )}
      </form>

      <TemplateStudioModal
        template={selectedTemplate}
        initialPrompt={promptSeed}
        onClose={() => setSelectedTemplate(null)}
        onSaveNewPdf={onSaveNewPdf}
        onNotify={onNotify}
      />

      <QuickImageToolsModal
        open={imageModalMode !== null}
        mode={imageModalMode || 'edit'}
        onClose={() => setImageModalMode(null)}
        onSaveNewPdf={onSaveNewPdf}
        onNotify={onNotify}
      />
    </section>
  );
}
