import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FileText, Lock, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';

export type LegalDocTab = 'terms' | 'privacy';

export const TERMS_STORAGE_KEY = 'pdfly_terms_accepted_v1';
export const TERMS_VERSION = '1.0';
export const TERMS_UPDATED_DATE = 'December 2026';

export function hasAcceptedTerms(): boolean {
  try {
    const raw = localStorage.getItem(TERMS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { accepted?: boolean; version?: string };
    return Boolean(parsed.accepted && parsed.version === TERMS_VERSION);
  } catch {
    return false;
  }
}

export function saveTermsAcceptance(): void {
  try {
    localStorage.setItem(
      TERMS_STORAGE_KEY,
      JSON.stringify({
        accepted: true,
        version: TERMS_VERSION,
        acceptedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage errors
  }
}

interface TermsModalProps {
  open: boolean;
  initialTab?: LegalDocTab;
  showAcceptAction?: boolean;
  onClose: () => void;
  onAccept?: () => void;
}

export function TermsModal({
  open,
  initialTab = 'terms',
  showAcceptAction = false,
  onClose,
  onAccept,
}: TermsModalProps) {
  const { ext } = useLanguage();
  const [tab, setTab] = useState<LegalDocTab>(initialTab);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setTab(initialTab);
  }

  if (!open || typeof document === 'undefined') return null;

  const termsSections = [
    { title: ext.termsSec1Title, body: ext.termsSec1Body },
    { title: ext.termsSec2Title, body: ext.termsSec2Body },
    { title: ext.termsSec3Title, body: ext.termsSec3Body },
    { title: ext.termsSec4Title, body: ext.termsSec4Body },
    { title: ext.termsSec5Title, body: ext.termsSec5Body },
  ];

  const privacySections = [
    { title: ext.privacySec1Title, body: ext.privacySec1Body },
    { title: ext.privacySec2Title, body: ext.privacySec2Body },
    { title: ext.privacySec3Title, body: ext.privacySec3Body },
    { title: ext.privacySec4Title, body: ext.privacySec4Body },
    { title: ext.privacySec5Title, body: ext.privacySec5Body },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdfly-terms-title"
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131722] text-[#111827] dark:text-[#F9FAFB] border border-[#E5E7EB] dark:border-[#252C3B] shadow-2xl overflow-hidden animate-pdfly-modal"
      >
        {/* Header */}
        <header className="flex items-center justify-between px-5 h-14 border-b border-[#E5E7EB] dark:border-[#252C3B] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 id="pdfly-terms-title" className="text-sm sm:text-base font-semibold leading-tight">
                {ext.legalTitle}
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                v{TERMS_VERSION} · {TERMS_UPDATED_DATE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ext.close}
            className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] dark:hover:bg-[#1E2534] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Tab Switcher */}
        <div className="px-5 pt-3.5 pb-2 shrink-0 border-b border-[#E5E7EB] dark:border-[#252C3B] bg-[#F9FAFB] dark:bg-[#0F131C]">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#ECEEF2] dark:bg-[#1A202E]">
            <button
              type="button"
              onClick={() => setTab('terms')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === 'terms'
                  ? 'bg-white dark:bg-[#252D40] text-[#DC2626] dark:text-[#F87171] shadow-sm'
                  : 'text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {ext.legalTermsTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('privacy')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === 'privacy'
                  ? 'bg-white dark:bg-[#252D40] text-[#DC2626] dark:text-[#F87171] shadow-sm'
                  : 'text-[#5B6472] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              {ext.legalPrivacyTab}
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-[13px] leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
          {tab === 'terms' ? (
            <>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{ext.termsIntro}</p>
              {termsSections.map((sec) => (
                <section key={sec.title} className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">{sec.title}</h3>
                  <p>{sec.body}</p>
                </section>
              ))}
            </>
          ) : (
            <>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{ext.privacyIntro}</p>
              {privacySections.map((sec) => (
                <section key={sec.title} className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">{sec.title}</h3>
                  <p>{sec.body}</p>
                </section>
              ))}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="px-5 py-3.5 border-t border-[#E5E7EB] dark:border-[#252C3B] bg-[#F9FAFB] dark:bg-[#0F131C] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E5E7EB] dark:border-[#2D3546] text-xs sm:text-sm font-medium text-[#374151] dark:text-[#E5E7EB] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2534] transition-colors"
          >
            {showAcceptAction ? ext.legalDeclineBtn : ext.close}
          </button>
          {showAcceptAction && onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="h-10 px-5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Check className="w-4 h-4" />
              {ext.legalAgreeBtn}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}

