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
  Sparkles,
  PenTool,
} from 'lucide-react';
import {
  STUDIO_TEMPLATES,
  TemplateStudioModal,
  type StudioTemplateDef,
  type TemplateCategory,
} from './TemplateStudioModal';
import { QuickImageToolsModal } from './QuickImageToolsModal';
import { useLanguage } from '../lib/LanguageContext';
import { getUiPatch } from '../lib/i18nUiPatch';
import { useViewMode } from '../lib/ViewModeContext';
import {
  createBlankStudioProject,
  createProjectFromCatalogTemplate,
} from '../lib/studioTemplates';
import type { NavSection, ToolId } from '../types/pdf';
import type { StudioProject } from '../types/studio';

interface CreateStudioSectionProps {
  onCreatePdfClick: () => void;
  onOpenTool: (toolId: ToolId) => void;
  onNavigate: (section: NavSection) => void;
  onSaveNewPdf: (title: string, bytes: Uint8Array, source: 'created') => Promise<void>;
  onAskAiWithPrompt: (prompt: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onOpenStudioProject?: (project: StudioProject) => void;
}

const TEMPLATE_TABS: Array<{ id: 'all' | TemplateCategory }> = [
  { id: 'all' },
  { id: 'flyer' },
  { id: 'resume' },
  { id: 'instagram' },
  { id: 'card' },
  { id: 'academic' },
];

function TemplateMiniPreview({ tpl }: { tpl: StudioTemplateDef }) {
  const st = tpl.style;
  const kicker = tpl.fields.find((f) => f.key === 'kicker' || f.key === 'subtitle' || f.key === 'role')?.defaultValue || '';
  const headline = tpl.fields.find((f) => f.key === 'headline' || f.key === 'title' || f.key === 'name')?.defaultValue || tpl.name;
  const footer = tpl.fields.find((f) => f.key === 'cta' || f.key === 'date' || f.key === 'from')?.defaultValue || '';

  if (tpl.layout === 'research-poster') {
    return (
      <div
        className="w-full h-full p-2.5 flex flex-col gap-1.5"
        style={{ background: `linear-gradient(160deg, ${st.bgStart}, ${st.bgEnd})` }}
      >
        <div className="text-center leading-tight">
          <div className="text-[9px] font-bold font-serif text-white truncate">{headline}</div>
          <div className="text-[5.5px] text-white/85 truncate">{kicker}</div>
        </div>
        <div className="grid grid-cols-3 gap-1 flex-1">
          <div className="bg-white rounded p-1 text-[4.5px] font-semibold text-[#111827]">Background</div>
          <div className="bg-white rounded p-1 text-[4.5px] font-semibold text-[#111827]">Purpose</div>
          <div className="bg-white rounded p-1 text-[4.5px] font-semibold text-[#111827]">Hypothesis</div>
        </div>
        <div className="bg-white rounded p-1 h-9 text-[4.5px] font-semibold text-[#111827]">Charts & Photos</div>
        <div className="grid grid-cols-2 gap-1 h-7">
          <div className="bg-white rounded p-1 text-[4.5px] font-semibold text-[#111827]">Result</div>
          <div className="bg-white rounded p-1 text-[4.5px] font-semibold text-[#111827]">Conclusion</div>
        </div>
      </div>
    );
  }

  if (tpl.layout === 'match-flyer') {
    return (
      <div
        className="w-full h-full relative overflow-hidden p-2.5 flex flex-col justify-between"
        style={{ background: `linear-gradient(180deg, ${st.bgStart}, ${st.bgEnd})` }}
      >
        <div className="text-[6.5px] font-extrabold tracking-wide text-center truncate" style={{ color: st.text }}>
          {kicker}
        </div>
        <div className="relative flex-1 flex items-center justify-center my-1">
          <span
            className="absolute -left-3 text-[18px] font-black -rotate-90 tracking-tight leading-none select-none"
            style={{ color: st.accent }}
          >
            {headline.split(' ')[0]}
          </span>
          <div className="w-12 h-20 rounded-lg bg-[#111827] flex items-center justify-center ml-3 shadow-md">
            <div
              className="w-7 h-7 rounded-full text-white text-[8px] font-black flex items-center justify-center"
              style={{ backgroundColor: st.accent }}
            >
              VS
            </div>
          </div>
        </div>
        <div
          className="mx-auto px-2 py-0.5 rounded-full text-white text-[5.5px] font-bold truncate max-w-full"
          style={{ backgroundColor: st.accent }}
        >
          {footer || 'MATCH DAY'}
        </div>
      </div>
    );
  }

  if (tpl.layout === 'sidebar-resume') {
    return (
      <div className="w-full h-full bg-white flex overflow-hidden">
        <div className="w-[34%] h-full p-2 flex flex-col items-center gap-1.5" style={{ backgroundColor: st.accent }}>
          <div className="w-7 h-7 rounded-full bg-white/25" />
          <div className="w-full h-0.5 bg-white/40 rounded mt-1" />
          <div className="w-4/5 h-0.5 bg-white/30 rounded" />
          <div className="w-full h-0.5 bg-white/30 rounded mt-1" />
          <div className="w-3/4 h-0.5 bg-white/30 rounded" />
        </div>
        <div className="flex-1 p-2 space-y-2">
          <div>
            <div className="text-[7px] font-extrabold text-[#111827] truncate">{headline}</div>
            <div className="text-[5px] font-semibold truncate" style={{ color: st.accent }}>{kicker}</div>
          </div>
          <div className="space-y-1">
            <div className="h-1 w-8 rounded" style={{ backgroundColor: st.accent, opacity: 0.7 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-4/5 bg-gray-200 rounded" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-10 rounded" style={{ backgroundColor: st.accent, opacity: 0.7 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-5/6 bg-gray-200 rounded" />
            <div className="h-1 w-2/3 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (tpl.layout === 'minimal-resume') {
    return (
      <div className="w-full h-full bg-white flex flex-col overflow-hidden">
        <div className="h-1.5 w-full" style={{ backgroundColor: st.accent }} />
        <div className="p-2.5 space-y-2 flex-1">
          <div className="border-b border-[#111827] pb-1.5">
            <div className="text-[9px] font-bold font-serif text-[#111827] truncate">{headline}</div>
            <div className="text-[5.5px] font-semibold truncate" style={{ color: st.accent }}>{kicker}</div>
          </div>
          <div className="space-y-1">
            <div className="h-1 w-9 rounded" style={{ backgroundColor: st.accent, opacity: 0.8 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-5/6 bg-gray-200 rounded" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-11 rounded" style={{ backgroundColor: st.accent, opacity: 0.8 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-3/4 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (tpl.layout === 'modern-resume') {
    return (
      <div className="w-full h-full bg-white flex flex-col overflow-hidden">
        <div className="p-2.5 text-white" style={{ backgroundColor: st.accent }}>
          <div className="text-[8.5px] font-bold leading-tight truncate">{headline}</div>
          <div className="text-[5.5px] opacity-90 truncate">{kicker}</div>
        </div>
        <div className="p-2.5 space-y-2 flex-1">
          <div className="space-y-1">
            <div className="h-1 w-9 rounded" style={{ backgroundColor: st.accent, opacity: 0.7 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-4/5 bg-gray-200 rounded" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-12 rounded" style={{ backgroundColor: st.accent, opacity: 0.7 }} />
            <div className="h-1 w-full bg-gray-200 rounded" />
            <div className="h-1 w-5/6 bg-gray-200 rounded" />
            <div className="h-1 w-3/4 bg-gray-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (tpl.layout === 'frame-card') {
    return (
      <div
        className="w-full h-full p-2 flex items-center justify-center relative overflow-hidden"
        style={{ background: `linear-gradient(155deg, ${st.bgStart}, ${st.bgEnd})` }}
      >
        <div className="absolute top-0 inset-x-0 h-1" style={{ backgroundColor: st.accent }} />
        <div
          className="w-full h-full rounded-lg border-2 p-2 flex flex-col items-center justify-center text-center gap-1"
          style={{ borderColor: st.accent }}
        >
          <div className="text-[5.5px] font-extrabold tracking-widest truncate max-w-full" style={{ color: st.accent }}>
            {kicker}
          </div>
          <div className="text-[10px] font-bold font-serif leading-tight line-clamp-3" style={{ color: st.text }}>
            {headline}
          </div>
          {footer && (
            <div className="text-[5px] font-medium truncate max-w-full mt-1" style={{ color: st.muted }}>
              {footer}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tpl.layout === 'bold-poster' || tpl.layout === 'editorial-poster') {
    return (
      <div
        className="w-full h-full relative overflow-hidden p-2.5 flex flex-col justify-between"
        style={{
          background: `radial-gradient(circle at 88% 12%, ${st.accent}55 0%, transparent 55%), radial-gradient(circle at 10% 90%, ${st.accent}33 0%, transparent 48%), linear-gradient(155deg, ${st.bgStart}, ${st.bgEnd})`,
        }}
      >
        <div
          className="absolute -right-5 -top-5 w-20 h-20 rounded-full border-2 opacity-25"
          style={{ borderColor: st.accent }}
        />
        <div
          className="absolute -left-8 -bottom-8 w-24 h-24 rounded-full opacity-15"
          style={{ backgroundColor: st.accent }}
        />
        <div className="relative z-10 space-y-1.5">
          <span
            className="inline-block px-2 py-0.5 rounded-full text-[5px] font-extrabold text-white uppercase tracking-wider truncate max-w-full shadow-sm"
            style={{ backgroundColor: st.accent }}
          >
            {kicker}
          </span>
          <div
            className={`text-[12px] leading-[1.05] line-clamp-3 drop-shadow-sm ${
              tpl.layout === 'editorial-poster' ? 'font-serif font-bold' : 'font-black tracking-tight'
            }`}
            style={{ color: st.text }}
          >
            {headline}
          </div>
          <div className="w-7 h-1 rounded-full" style={{ backgroundColor: st.accent }} />
        </div>
        <div className="relative z-10 flex items-center justify-between gap-1">
          <span
            className="px-2 py-0.5 rounded-md text-[5px] font-bold text-white truncate max-w-full shadow-sm"
            style={{ backgroundColor: st.accent }}
          >
            {footer || 'EXPLORE'}
          </span>
        </div>
      </div>
    );
  }

  if (tpl.layout === 'quote-social') {
    return (
      <div
        className="w-full h-full p-2.5 flex flex-col items-center justify-center text-center gap-1 relative overflow-hidden"
        style={{
          background: `radial-gradient(circle at 50% 0%, ${st.accent}38 0%, transparent 58%), linear-gradient(155deg, ${st.bgStart}, ${st.bgEnd})`,
        }}
      >
        <div
          className="absolute inset-2 rounded-lg border opacity-25 pointer-events-none"
          style={{ borderColor: st.accent }}
        />
        <div className="text-[24px] font-serif leading-none -mb-2.5" style={{ color: st.accent }}>
          “
        </div>
        <div className="text-[5px] font-extrabold tracking-widest uppercase truncate max-w-full" style={{ color: st.accent }}>
          {kicker}
        </div>
        <div className="text-[9.5px] font-serif font-bold leading-snug line-clamp-3" style={{ color: st.text }}>
          {headline}
        </div>
        <div className="w-6 h-0.5 rounded-full mt-1" style={{ backgroundColor: st.accent }} />
      </div>
    );
  }

  if (tpl.layout === 'split-poster') {
    return (
      <div
        className="w-full h-full flex flex-col overflow-hidden relative"
        style={{
          background: `radial-gradient(circle at 80% 80%, ${st.accent}28 0%, transparent 55%), linear-gradient(160deg, ${st.bgStart}, ${st.bgEnd})`,
        }}
      >
        <div
          className="px-2 py-1.5 text-[5.5px] font-extrabold text-white text-center uppercase tracking-wider truncate shadow-sm"
          style={{ backgroundColor: st.accent }}
        >
          {kicker}
        </div>
        <div className="flex-1 p-2.5 flex flex-col items-center justify-center text-center gap-1.5">
          <div className="text-[11px] font-extrabold leading-tight line-clamp-3" style={{ color: st.text }}>
            {headline}
          </div>
          {footer && (
            <div
              className="px-2.5 py-0.5 rounded-full text-[5px] font-bold text-white truncate max-w-full shadow-sm"
              style={{ backgroundColor: st.accent }}
            >
              {footer}
            </div>
          )}
        </div>
        <div className="h-1.5 w-full" style={{ backgroundColor: st.accent }} />
      </div>
    );
  }

  // Default: center-social / promo-flyer / minimal-card
  return (
    <div
      className="w-full h-full p-2.5 flex flex-col items-center justify-center text-center gap-1.5 relative overflow-hidden"
      style={{
        background: `radial-gradient(circle at 85% 15%, ${st.accent}42 0%, transparent 55%), radial-gradient(circle at 12% 88%, ${st.accent}26 0%, transparent 50%), linear-gradient(155deg, ${st.bgStart}, ${st.bgEnd})`,
      }}
    >
      <div className="absolute top-0 inset-x-0 h-1" style={{ backgroundColor: st.accent }} />
      <div
        className="w-16 h-16 rounded-full border opacity-15 absolute -right-5 -bottom-5 pointer-events-none"
        style={{ borderColor: st.accent }}
      />
      <div className="text-[5.5px] font-extrabold tracking-widest uppercase truncate max-w-full" style={{ color: st.accent }}>
        {kicker}
      </div>
      <div className="text-[11px] font-extrabold leading-tight line-clamp-3" style={{ color: st.text }}>
        {headline}
      </div>
      {footer && (
        <div
          className="mt-1 px-2 py-0.5 rounded-full text-[5px] font-bold text-white truncate max-w-full"
          style={{ backgroundColor: st.accent }}
        >
          {footer}
        </div>
      )}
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
  onOpenStudioProject,
}: CreateStudioSectionProps) {
  const { t, resolvedLanguage } = useLanguage();
  const ui = getUiPatch(resolvedLanguage);
  const { isPcView } = useViewMode();
  const [actionsOpen, setActionsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | TemplateCategory>('all');
  const [showAllInAll, setShowAllInAll] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<StudioTemplateDef | null>(null);
  const [promptSeed, setPromptSeed] = useState<string>('');
  const [promptText, setPromptText] = useState('');
  const [imageModalMode, setImageModalMode] = useState<'edit' | 'remove-bg' | null>(null);
  const [listening, setListening] = useState(false);

  const openTemplateInEditor = (tpl: StudioTemplateDef | null, seed = '') => {
    if (!tpl) return;
    if (onOpenStudioProject) {
      const proj = createProjectFromCatalogTemplate(tpl, seed);
      onOpenStudioProject(proj);
      return;
    }
    setPromptSeed(seed);
    setSelectedTemplate(tpl);
  };

  const filteredTemplates = useMemo(() => {
    if (activeTab === 'all') return STUDIO_TEMPLATES;
    return STUDIO_TEMPLATES.filter((tpl) => tpl.category === activeTab);
  }, [activeTab]);

  const visibleTemplates = useMemo(() => {
    if (activeTab !== 'all' || showAllInAll) return filteredTemplates;
    return filteredTemplates.slice(0, 12);
  }, [activeTab, filteredTemplates, showAllInAll]);

  const handlePromptSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = promptText.trim();
    if (!q) return;
    const low = q.toLowerCase();
    if (low.includes('resume') || low.includes('cv')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'modern-resume') || null, '');
    } else if (low.includes('match') || low.includes('football') || low.includes('sport')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'match-flyer') || null, q);
    } else if (low.includes('research') || low.includes('project') || low.includes('science')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'research-poster') || null, q);
    } else if (low.includes('greeting') || low.includes('whatsapp') || low.includes('birthday') || low.includes('card')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'greeting-card') || null, q);
    } else if (low.includes('instagram') || low.includes('social')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'ig-promo') || null, q);
    } else if (low.includes('poster') || low.includes('flyer')) {
      openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'swiss-design') || null, q);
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
      onClick: () => openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'modern-resume') || null, ''),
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
      onClick: () => openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'match-flyer') || null, ''),
    },
    {
      label: t.whatsappGreetings,
      icon: MessageCircleHeart,
      boxClass: 'bg-pink-50 dark:bg-[#2D1422] border-pink-200 dark:border-pink-900/60 text-pink-600 dark:text-pink-300',
      onClick: () => openTemplateInEditor(STUDIO_TEMPLATES.find((tpl) => tpl.id === 'greeting-card') || null, ''),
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

  const getTabLabel = (id: 'all' | TemplateCategory) => {
    if (id === 'all') return t.all;
    if (id === 'flyer') return t.flyer;
    if (id === 'resume') return t.resume;
    if (id === 'instagram') return t.instagramPost;
    if (id === 'card') return t.card;
    return t.poster;
  };

  return (
    <section className="space-y-6 rounded-2xl bg-white dark:bg-[#12151C] border border-[#E5E7EB] dark:border-[#242A36] p-4 sm:p-6 surface-card">
      {/* Collapsible Quick actions grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-[#111827] dark:text-white tracking-tight">
            {t.quickActions}
          </h2>
          <div className="flex items-center gap-2">
            {onOpenStudioProject && (
              <button
                type="button"
                onClick={() => onOpenStudioProject(createBlankStudioProject())}
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shadow-sm whitespace-nowrap"
              >
                <PenTool className="w-3.5 h-3.5" />
                {ui.openDesignStudio}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionsOpen((v) => !v)}
              aria-label={actionsOpen ? ui.showLess : ui.openDesignStudio}
              className="w-9 h-9 rounded-full bg-[#F3F4F6] dark:bg-[#232730] hover:bg-[#E5E7EB] dark:hover:bg-[#2E3442] flex items-center justify-center transition-colors shrink-0"
            >
              {actionsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {onOpenStudioProject && (
          <button
            type="button"
            onClick={() => onOpenStudioProject(createBlankStudioProject())}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#181B24] via-[#1F2433] to-[#2B161B] hover:brightness-110 text-white border border-[#2C3344] transition-all text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#DC2626] flex items-center justify-center shrink-0 shadow-md">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight truncate">
                  {ui.studioBannerTitle}
                </div>
                <div className="text-[11px] text-white/75 truncate">
                  {ui.studioBannerSubtitle}
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-white/15 text-xs font-semibold whitespace-nowrap shrink-0">
              {ui.startDesign}
            </span>
          </button>
        )}

        {actionsOpen && (
          <div className={`grid ${isPcView ? 'grid-cols-8' : 'grid-cols-4'} gap-3`}>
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

      {/* Templates Gallery — 100 templates (20 per category) */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-baseline gap-2">
            <h3 className="text-lg font-bold text-[#111827] dark:text-white tracking-tight">{t.templates}</h3>
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
              {filteredTemplates.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {TEMPLATE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'all') setShowAllInAll(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#DC2626] text-white'
                    : 'text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E232E]'
                }`}
              >
                {getTabLabel(tab.id)}
              </button>
            ))}
          </div>
        </div>

        <div className={`grid ${isPcView ? 'grid-cols-6' : 'grid-cols-2 sm:grid-cols-3'} gap-3`}>
          {visibleTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => openTemplateInEditor(tpl, '')}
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

        {activeTab === 'all' && filteredTemplates.length > 12 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllInAll((v) => !v)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#E5E7EB] dark:border-[#2B3242] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors"
            >
              {showAllInAll
                ? ui.showLess
                : `${ui.viewAllTemplatesPrefix} ${filteredTemplates.length}${ui.viewAllTemplatesSuffix ? ` ${ui.viewAllTemplatesSuffix}` : ''}`}
            </button>
          </div>
        )}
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
