import { createPortal } from 'react-dom';
import { CheckCircle2, Lock, LogIn, Palette, UserPlus, X } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';

interface PosterAuthGateProps {
  open: boolean;
  onLogin: () => void;
  onCreateAccount: () => void;
  onClose: () => void;
}

export function PosterAuthGate({
  open,
  onLogin,
  onCreateAccount,
  onClose,
}: PosterAuthGateProps) {
  const { ext } = useLanguage();

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdfly-poster-auth-title"
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131722] border border-[#E5E7EB] dark:border-[#252C3B] shadow-2xl overflow-hidden animate-pdfly-modal"
      >
        <div className="relative px-6 pt-6 pb-4 text-center bg-gradient-to-b from-red-50/90 dark:from-[#231418] to-transparent">
          <button
            type="button"
            onClick={onClose}
            aria-label={ext.close}
            className="absolute top-4 end-4 w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8]"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(220,38,38,0.55)]">
            <Palette className="w-7 h-7" />
            <span className="absolute -bottom-1 -end-1 w-6 h-6 rounded-full bg-[#111827] dark:bg-white text-white dark:text-[#111827] border-2 border-white dark:border-[#131722] flex items-center justify-center">
              <Lock className="w-3 h-3" />
            </span>
          </div>

          <h2
            id="pdfly-poster-auth-title"
            className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] dark:text-white"
          >
            {ext.posterAuthTitle}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#5B6472] dark:text-[#94A3B8]">
            {ext.posterAuthSubtitle}
          </p>
        </div>

        <div className="px-6 pb-6 space-y-5">
          <ul className="space-y-2.5 rounded-2xl bg-[#F8F9FB] dark:bg-[#0F131C] border border-[#E5E7EB] dark:border-[#232A38] p-4 text-xs sm:text-[13px] text-[#374151] dark:text-[#D1D5DB]">
            {[ext.posterAuthBenefit1, ext.posterAuthBenefit2, ext.posterAuthBenefit3].map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onLogin}
              className="w-full h-11 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              {ext.posterAuthLoginBtn}
            </button>
            <button
              type="button"
              onClick={onCreateAccount}
              className="w-full h-11 rounded-full bg-[#111827] dark:bg-white hover:opacity-90 active:scale-[0.99] text-white dark:text-[#111827] text-sm font-semibold flex items-center justify-center gap-2 transition-all"
            >
              <UserPlus className="w-4 h-4" />
              {ext.posterAuthCreateBtn}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full h-10 rounded-full text-xs font-medium text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white hover:bg-[#F3F4F6] dark:hover:bg-[#1E2534] transition-colors"
            >
              {ext.posterAuthBackBtn}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
