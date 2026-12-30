import { Monitor, Smartphone, X, Sparkles, Maximize2, Keyboard } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';
import { getUiPatch } from '../lib/i18nUiPatch';

interface PcViewReminderModalProps {
  open: boolean;
  posterTitle?: string;
  onSwitchToPc: () => void;
  onContinueMobile: () => void;
  onCancel: () => void;
}

export function PcViewReminderModal({
  open,
  posterTitle,
  onSwitchToPc,
  onContinueMobile,
  onCancel,
}: PcViewReminderModalProps) {
  const { resolvedLanguage } = useLanguage();
  const ui = getUiPatch(resolvedLanguage);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pc-view-reminder-title"
      onClick={onCancel}
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-pdfly-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#141822] border border-[#E5E7EB] dark:border-[#262E3F] shadow-2xl p-6 space-y-5 animate-pdfly-modal text-[#111827] dark:text-[#F8FAFC]"
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label={ui.pcReminderClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full hover:bg-[#F3F4F6] dark:hover:bg-white/10 flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] dark:bg-[#2D1619] border border-[#DC2626]/20 flex items-center justify-center shrink-0">
            <Monitor className="w-6 h-6 text-[#DC2626] dark:text-[#F87171]" />
          </div>
          <div className="space-y-1 min-w-0">
            <h2
              id="pc-view-reminder-title"
              className="text-lg font-bold tracking-tight text-[#111827] dark:text-white leading-snug"
            >
              {ui.pcReminderTitle}
            </h2>
            {posterTitle && (
              <p className="text-xs font-medium text-[#DC2626] dark:text-[#FCA5A5] truncate">
                {posterTitle}
              </p>
            )}
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#CBD5E1]">
          {ui.pcReminderMessage}
        </p>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/5 border border-[#E5E7EB] dark:border-white/10 p-2.5 space-y-1">
            <Maximize2 className="w-4 h-4 mx-auto text-[#DC2626] dark:text-[#F87171]" />
            <div className="text-[11px] font-medium text-[#374151] dark:text-[#E2E8F0]">
              {ui.pcFeatureCanvas}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/5 border border-[#E5E7EB] dark:border-white/10 p-2.5 space-y-1">
            <Sparkles className="w-4 h-4 mx-auto text-[#DC2626] dark:text-[#F87171]" />
            <div className="text-[11px] font-medium text-[#374151] dark:text-[#E2E8F0]">
              {ui.pcFeaturePanels}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-white/5 border border-[#E5E7EB] dark:border-white/10 p-2.5 space-y-1">
            <Keyboard className="w-4 h-4 mx-auto text-[#DC2626] dark:text-[#F87171]" />
            <div className="text-[11px] font-medium text-[#374151] dark:text-[#E2E8F0]">
              {ui.pcFeatureShortcuts}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={onSwitchToPc}
            className="btn-tactile w-full h-12 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgba(220,38,38,0.75)]"
          >
            <Monitor className="w-4 h-4" />
            {ui.switchToPcView}
          </button>
          <button
            type="button"
            onClick={onContinueMobile}
            className="btn-tactile w-full h-11 rounded-2xl bg-[#F3F4F6] hover:bg-[#E5E7EB] dark:bg-white/10 dark:hover:bg-white/15 text-[#111827] dark:text-[#F1F5F9] text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4" />
            {ui.continueMobileView}
          </button>
        </div>
      </div>
    </div>
  );
}
