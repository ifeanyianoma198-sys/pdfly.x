import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  getTranslations,
  type AppLanguageCode,
} from '../lib/i18n';

interface LanguageSelectScreenProps {
  initialLanguage: AppLanguageCode;
  showBack?: boolean;
  onBack?: () => void;
  onConfirm: (code: AppLanguageCode) => void;
}

function LanguageBadge({ code }: { code: AppLanguageCode }) {
  switch (code) {
    case 'system':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <circle cx="20" cy="20" r="19" fill="#9BD15B" />
          <path d="M10 15c2.5 2 4.5 1 6 4s1 6 4 7 4 3 3 7A19 19 0 0 1 10 15Z" fill="#77B943" opacity="0.65" />
          <rect x="6" y="13" width="14" height="12" rx="3" fill="#E6EEFB" stroke="#FFFFFF" strokeWidth="1" />
          <text x="13" y="22.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#5D6B82" fontFamily="sans-serif">
            A
          </text>
          <rect x="21" y="7" width="13" height="12" rx="3" fill="#E12529" stroke="#FFFFFF" strokeWidth="1" />
          <text x="27.5" y="16" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" fontFamily="sans-serif">
            文
          </text>
          <rect x="19" y="21" width="14" height="12" rx="3" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1" />
          <text x="26" y="30" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" fontFamily="sans-serif">
            अ
          </text>
        </svg>
      );
    case 'en':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 rounded-full overflow-hidden" aria-hidden="true">
          <defs>
            <clipPath id="flag-us">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-us)">
            <rect width="40" height="40" fill="#FFFFFF" />
            {[0, 6, 12, 18, 24, 30, 36].map((y) => (
              <rect key={y} y={y} width="40" height="3.1" fill="#D22630" />
            ))}
            <rect width="20" height="21" fill="#1F3E7A" />
            {[4, 10, 16].map((cx) =>
              [4, 9.5, 15].map((cy) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.2" fill="#FFFFFF" />)
            )}
          </g>
          <circle cx="20" cy="20" r="19.5" fill="none" stroke="rgba(0,0,0,0.06)" />
        </svg>
      );
    case 'ar':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 rounded-full" aria-hidden="true">
          <circle cx="20" cy="20" r="20" fill="#006C35" />
          <path d="M11 26h18" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M26 24.5v3" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
          <path
            d="M11 18c2-1.5 3.5-1 5 0 1.4-2 3-1 4.2 0 1.2-1.4 3.2-1.4 4.8-.2 1.2-1 2.4-.8 3.8.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M13 14.5h14" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
        </svg>
      );
    case 'es':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <defs>
            <clipPath id="flag-es">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-es)">
            <rect width="40" height="40" fill="#AA151B" />
            <rect y="10" width="40" height="20" fill="#F1BF00" />
            <rect x="9" y="15.5" width="6.5" height="9" rx="2" fill="#AA151B" />
            <circle cx="12.2" cy="19.5" r="2" fill="#F1BF00" />
          </g>
        </svg>
      );
    case 'pt':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <defs>
            <clipPath id="flag-pt">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-pt)">
            <rect width="17" height="40" fill="#006600" />
            <rect x="17" width="23" height="40" fill="#D52B1E" />
            <circle cx="17" cy="20" r="6.8" fill="#FFCC00" />
            <circle cx="17" cy="20" r="4.3" fill="#D52B1E" />
            <circle cx="17" cy="20" r="2.2" fill="#FFFFFF" />
          </g>
        </svg>
      );
    case 'fr':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <defs>
            <clipPath id="flag-fr">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-fr)">
            <rect width="13.5" height="40" fill="#0055A4" />
            <rect x="13.5" width="13" height="40" fill="#FFFFFF" />
            <rect x="26.5" width="13.5" height="40" fill="#EF4135" />
          </g>
          <circle cx="20" cy="20" r="19.5" fill="none" stroke="rgba(0,0,0,0.08)" />
        </svg>
      );
    case 'ko':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <circle cx="20" cy="20" r="19.5" fill="#FFFFFF" stroke="rgba(0,0,0,0.08)" />
          <path d="M13 20a7 7 0 0 1 14 0" fill="#CD2E3A" />
          <path d="M27 20a7 7 0 0 1-14 0" fill="#0047A0" />
          <circle cx="16.5" cy="20" r="3.5" fill="#CD2E3A" />
          <circle cx="23.5" cy="20" r="3.5" fill="#0047A0" />
          <g stroke="#111827" strokeWidth="1.5" strokeLinecap="round">
            <line x1="8" y1="12" x2="12" y2="8" />
            <line x1="9.8" y1="13.8" x2="13.8" y2="9.8" />
            <line x1="28" y1="8" x2="32" y2="12" />
            <line x1="26.2" y1="9.8" x2="30.2" y2="13.8" />
            <line x1="8" y1="28" x2="12" y2="32" />
            <line x1="9.8" y1="26.2" x2="13.8" y2="30.2" />
            <line x1="28" y1="32" x2="32" y2="28" />
            <line x1="26.2" y1="30.2" x2="30.2" y2="26.2" />
          </g>
        </svg>
      );
    case 'ja':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <circle cx="20" cy="20" r="19.5" fill="#F8F9FA" stroke="rgba(0,0,0,0.08)" />
          <circle cx="20" cy="20" r="8.2" fill="#BC002D" />
        </svg>
      );
    case 'id':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <defs>
            <clipPath id="flag-id">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-id)">
            <rect width="40" height="20" fill="#CE1126" />
            <rect y="20" width="40" height="20" fill="#FFFFFF" />
          </g>
          <circle cx="20" cy="20" r="19.5" fill="none" stroke="rgba(0,0,0,0.08)" />
        </svg>
      );
    case 'de':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0" aria-hidden="true">
          <defs>
            <clipPath id="flag-de">
              <circle cx="20" cy="20" r="20" />
            </clipPath>
          </defs>
          <g clipPath="url(#flag-de)">
            <rect width="40" height="13.5" fill="#111111" />
            <rect y="13.5" width="40" height="13" fill="#DD0000" />
            <rect y="26.5" width="40" height="13.5" fill="#FFCE00" />
          </g>
        </svg>
      );
  }
}

export function LanguageSelectScreen({
  initialLanguage,
  showBack = false,
  onBack,
  onConfirm,
}: LanguageSelectScreenProps) {
  const [selected, setSelected] = useState<AppLanguageCode>(initialLanguage);
  const t = getTranslations(selected);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#0F1115] text-[#111827] dark:text-[#F1F5F9]">
      {/* Top Bar */}
      <header className="w-full max-w-2xl mx-auto flex items-center justify-between px-4 sm:px-6 h-16 sm:h-20 shrink-0">
        <div className="w-20 flex items-center">
          {showBack && onBack ? (
            <button
              onClick={onBack}
              aria-label={t.back}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F1F3F6] dark:hover:bg-[#1A202D] transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : null}
        </div>

        <h1 className="text-[22px] sm:text-2xl font-bold tracking-[-0.02em] text-[#D10034] dark:text-[#F87171] whitespace-nowrap">
          {t.languageTitle}
        </h1>

        <div className="w-20 flex justify-end">
          <button
            onClick={() => onConfirm(selected)}
            className="h-10 px-5 rounded-full bg-[#D10034] hover:bg-[#B0002B] active:scale-[0.97] text-white text-sm font-semibold shadow-[0_4px_14px_-4px_rgba(209,0,52,0.55)] transition-all whitespace-nowrap shrink-0"
          >
            {t.next}
          </button>
        </div>
      </header>

      {/* Scrollable Language List */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 pb-8">
        <div
          role="radiogroup"
          aria-label={t.languageTitle}
          className="w-full max-w-2xl mx-auto space-y-2.5 pt-1"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const isSelected = selected === opt.code;
            const isSystemSelected = isSelected && opt.code === 'system';
            return (
              <button
                key={opt.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelected(opt.code)}
                className={`w-full min-h-[70px] px-4 py-3 rounded-2xl flex items-center justify-between gap-4 text-left transition-all active:scale-[0.99] border ${
                  isSystemSelected
                    ? 'bg-[#E8F1FC] dark:bg-[#182436] border-[#DCE8F8] dark:border-[#24344D]'
                    : isSelected
                      ? 'bg-[#FFF5F7] dark:bg-[#2A161B] border-[#F8C8D4] dark:border-[#5C2230]'
                      : 'bg-[#FAFAFB] dark:bg-[#141821] border-transparent hover:bg-[#F3F4F6] dark:hover:bg-[#1A202C]'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <LanguageBadge code={opt.code} />
                  <div className="min-w-0">
                    <div className="text-[17px] font-semibold leading-snug text-[#111827] dark:text-[#F8FAFC] truncate">
                      {opt.label}
                    </div>
                    {opt.nativeLabel && (
                      <div className="text-[14px] text-[#6B7280] dark:text-[#94A3B8] leading-snug mt-0.5 truncate">
                        {opt.nativeLabel}
                      </div>
                    )}
                  </div>
                </div>

                {/* Crimson radio circle */}
                <span
                  aria-hidden="true"
                  className={`w-7 h-7 rounded-full border-[2.5px] shrink-0 flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'border-[#D10034] dark:border-[#F43F5E]'
                      : 'border-[#D10034]/85 dark:border-[#F43F5E]/75'
                  }`}
                >
                  {isSelected && (
                    <span className="w-3.5 h-3.5 rounded-full bg-[#D10034] dark:bg-[#F43F5E]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
