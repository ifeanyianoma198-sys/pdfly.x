import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, Globe, Loader2, Mail, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import welcomeCollageImg from '../assets/images/pdfly_welcome_collage_1798545050573.jpg';
import {
  createEmailAccount,
  sendPasswordReset,
  signInWithEmailAccount,
  signInWithGoogleAccount,
} from '../lib/firebase';
import { getTranslations, resolveLanguageCode, type AppLanguageCode } from '../lib/i18n';
import { getExtendedStrings } from '../lib/i18nExtras';
import { getUiPatch, type UiPatchStrings } from '../lib/i18nUiPatch';
import {
  TermsModal,
  hasAcceptedTerms,
  saveTermsAcceptance,
  type LegalDocTab,
} from './TermsModal';

export type AuthScreenMode = 'welcome' | 'email-signin' | 'email-signup';

interface WelcomeAuthScreenProps {
  language: AppLanguageCode;
  initialMode?: AuthScreenMode;
  mandatory?: boolean;
  headlineOverride?: string;
  subtitleOverride?: string;
  onAuthenticated: (user: User, isNewAccount?: boolean) => void;
  onSkip: () => void;
  onCancelMandatory?: () => void;
  onOpenLanguage: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function PdflyBadgeIcon() {
  return (
    <div className="w-[62px] h-[62px] rounded-2xl bg-[#B30B00] flex items-center justify-center shadow-[0_10px_28px_-6px_rgba(179,11,0,0.65)] ring-1 ring-white/15">
      <svg viewBox="0 0 24 24" fill="none" className="w-9 h-9" aria-hidden="true">
        <path
          d="M6.2 3H13.8L18.4 7.6V19.6C18.4 20.373 17.773 21 17 21H6.2C5.427 21 4.8 20.373 4.8 19.6V4.4C4.8 3.627 5.427 3 6.2 3Z"
          fill="#FFFFFF"
        />
        <path d="M13.6 3V7.6H18.4L13.6 3Z" fill="#FCA5A5" />
        <rect x="6.6" y="12.2" width="10" height="4.8" rx="1" fill="#B30B00" />
        <text
          x="11.6"
          y="16"
          textAnchor="middle"
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight="800"
          fontSize="3.6"
          letterSpacing="0.2"
          fill="#FFFFFF"
        >
          PDF
        </text>
      </svg>
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

function formatAuthError(err: unknown, ui: UiPatchStrings): string {
  const code = (err as { code?: string })?.code || '';
  const raw = err instanceof Error ? err.message : String(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (code === 'auth/unauthorized-domain' || raw.includes('unauthorized-domain')) {
    return `Domain (${host}) is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-blocked' || raw.includes('popup-blocked')) {
    return ui.authPopupBlocked;
  }
  if (code === 'auth/popup-closed-by-user' || raw.includes('popup-closed-by-user')) {
    return ui.authPopupClosed;
  }
  if (code === 'auth/cancelled-popup-request' || raw.includes('cancelled-popup-request')) {
    return ui.authCancelledPopup;
  }
  if (code === 'auth/network-request-failed' || raw.includes('network-request-failed')) {
    return ui.authNetworkError;
  }
  if (code === 'auth/internal-error' || raw.includes('internal-error')) {
    return ui.authInternalError;
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials' ||
    raw.includes('invalid-credential') ||
    raw.includes('INVALID_LOGIN_CREDENTIALS') ||
    raw.includes('wrong-password') ||
    raw.includes('user-not-found')
  ) {
    return ui.authInvalidCredential;
  }
  if (code === 'auth/email-already-in-use' || raw.includes('email-already-in-use')) {
    return ui.authEmailInUse;
  }
  if (code === 'auth/weak-password' || raw.includes('weak-password')) {
    return ui.authWeakPassword;
  }
  if (code === 'auth/invalid-email' || raw.includes('invalid-email')) {
    return ui.authInvalidEmail;
  }
  if (code === 'auth/operation-not-allowed' || raw.includes('operation-not-allowed')) {
    return ui.authOperationNotAllowed;
  }
  if (code === 'auth/too-many-requests' || raw.includes('too-many-requests')) {
    return ui.authTooManyRequests;
  }
  return raw;
}

export function WelcomeAuthScreen({
  language,
  initialMode = 'welcome',
  mandatory = false,
  headlineOverride,
  subtitleOverride,
  onAuthenticated,
  onSkip,
  onCancelMandatory,
  onOpenLanguage,
  onNotify,
}: WelcomeAuthScreenProps) {
  const resolvedLang = resolveLanguageCode(language);
  const t = getTranslations(language);
  const ext = getExtendedStrings(resolvedLang);
  const ui = getUiPatch(resolvedLang);
  const [mode, setMode] = useState<AuthScreenMode>(initialMode);
  const [busy, setBusy] = useState<'google' | 'email' | 'reset' | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [showResetHint, setShowResetHint] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(() => hasAcceptedTerms());
  const [termsError, setTermsError] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsTab, setTermsTab] = useState<LegalDocTab>('terms');

  useEffect(() => {
    setMode(initialMode);
    setFormError('');
    setShowResetHint(false);
  }, [initialMode]);

  const handleCloseAction = mandatory ? (onCancelMandatory || onSkip) : onSkip;

  const openLegalDoc = (targetTab: LegalDocTab) => {
    setTermsTab(targetTab);
    setTermsOpen(true);
  };

  const handleAcceptTerms = () => {
    setAcceptedTerms(true);
    setTermsError(false);
    setFormError('');
    saveTermsAcceptance();
  };

  const ensureTermsAccepted = (): boolean => {
    if (acceptedTerms) {
      saveTermsAcceptance();
      return true;
    }
    setTermsError(true);
    setFormError(ext.termsRequiredError);
    return false;
  };

  const handleGoogleSignIn = async () => {
    setFormError('');
    setShowResetHint(false);
    if (!ensureTermsAccepted()) return;
    setBusy('google');
    try {
      const user = await signInWithGoogleAccount();
      if (user) {
        onAuthenticated(user, false);
      }
      // If null, browser is redirecting to Google Sign-In and will complete automatically on return.
    } catch (err) {
      setFormError(formatAuthError(err, ui));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setShowResetHint(false);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFormError(ext.enterEmailPasswordError);
      return;
    }
    if (mode === 'email-signup' && !ensureTermsAccepted()) return;
    setBusy('email');
    try {
      if (mode === 'email-signup') {
        const user = await createEmailAccount(trimmedEmail, password, fullName);
        onAuthenticated(user, true);
      } else {
        const user = await signInWithEmailAccount(trimmedEmail, password);
        onAuthenticated(user, false);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const raw = err instanceof Error ? err.message : String(err);
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        raw.includes('invalid-credential')
      ) {
        setShowResetHint(true);
      }
      setFormError(formatAuthError(err, ui));
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordReset = async () => {
    setFormError('');
    if (!email.trim()) {
      setFormError(ext.enterEmailFirstError);
      return;
    }
    setBusy('reset');
    try {
      await sendPasswordReset(email.trim());
      onNotify('success', t.resetSent);
      setShowResetHint(false);
    } catch (err) {
      setFormError(formatAuthError(err, ui));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0C0E] text-white overflow-y-auto">
      <div className="min-h-dvh w-full grid grid-cols-1 lg:grid-cols-2 items-stretch">
        {/* Hero Angled PDF Collage Banner (Top on mobile, Left full-height on desktop) */}
        <div className="relative h-[38vh] min-h-[240px] max-h-[380px] lg:h-auto lg:max-h-none lg:min-h-dvh overflow-hidden bg-[#16181D]">
          <img
            src={welcomeCollageImg}
            alt="Editorial PDF brochures and layouts collage"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-[#0B0C0E] lg:bg-gradient-to-r lg:from-black/20 lg:via-black/15 lg:to-[#0B0C0E]"
          />

          {/* Top-right Skip / Close button on mobile */}
          <button
            type="button"
            onClick={handleCloseAction}
            aria-label={mandatory ? ext.close : t.continueWithoutAccount}
            className="lg:hidden absolute top-4 end-4 w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white flex items-center justify-center transition-colors border border-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right / Bottom Content Area */}
        <div className="relative flex flex-col justify-between px-6 sm:px-10 lg:px-16 pb-8 pt-2 lg:py-12 max-w-xl w-full mx-auto lg:max-w-none lg:justify-center">
          {/* Top-right Skip / Close button on desktop */}
          <button
            type="button"
            onClick={handleCloseAction}
            aria-label={mandatory ? ext.close : t.continueWithoutAccount}
            className="hidden lg:flex absolute top-6 end-8 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors border border-white/10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-full max-w-md mx-auto">
            {/* Overlapping red app emblem on mobile, inline on desktop */}
            <div className="-mt-10 lg:mt-0 mb-6 relative z-10">
              <PdflyBadgeIcon />
            </div>

            {mode === 'welcome' ? (
              <>
                <div className="space-y-3 mb-10">
                  <h1 className="text-[28px] sm:text-4xl font-bold tracking-[-0.025em] leading-tight text-white [text-wrap:balance]">
                    {headlineOverride || t.welcomeTitle}
                  </h1>
                  <p className="text-[15px] sm:text-base leading-relaxed text-[#D1D5DB]">
                    {subtitleOverride || t.welcomeSubtitle}
                  </p>
                </div>

                {formError && (
                  <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/30 text-sm text-red-200">
                    {formError}
                  </div>
                )}

                <div className="space-y-3.5">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleGoogleSignIn}
                    className="w-full h-[54px] px-5 rounded-full bg-[#2A2C30] hover:bg-[#35383E] active:scale-[0.99] border border-white/10 text-white text-[15px] font-semibold flex items-center justify-center gap-3 transition-all disabled:opacity-60"
                  >
                    {busy === 'google' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <GoogleGlyph />
                    )}
                    <span className="whitespace-nowrap">{t.continueWithGoogle}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      setFormError('');
                      setTermsError(false);
                      setMode('email-signin');
                    }}
                    className="w-full h-[54px] px-5 rounded-full bg-[#2A2C30] hover:bg-[#35383E] active:scale-[0.99] border border-white/10 text-white text-[15px] font-semibold flex items-center justify-center gap-3 transition-all disabled:opacity-60"
                  >
                    <Mail className="w-5 h-5 text-white/90 shrink-0" />
                    <span className="whitespace-nowrap">{t.continueWithEmail}</span>
                  </button>
                </div>

                {/* Terms & Conditions Acceptance */}
                <div
                  className={`mt-5 rounded-xl px-3.5 py-2.5 border transition-colors flex items-start gap-2.5 ${
                    termsError
                      ? 'bg-red-500/15 border-red-400/60'
                      : 'bg-white/[0.04] border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={acceptedTerms}
                    aria-label="Agree to Terms and Conditions and Privacy Policy"
                    onClick={() => {
                      const next = !acceptedTerms;
                      setAcceptedTerms(next);
                      setTermsError(false);
                      if (next) {
                        setFormError('');
                        saveTermsAcceptance();
                      }
                    }}
                    className={`mt-0.5 w-5 h-5 rounded-md border shrink-0 flex items-center justify-center transition-colors ${
                      acceptedTerms
                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                        : 'border-white/35 bg-black/30 hover:border-white/60'
                    }`}
                  >
                    {acceptedTerms && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>
                  <p className="text-[12.5px] leading-snug text-[#D1D5DB]">
                    {ext.legalAgreePrefix}{' '}
                    <button
                      type="button"
                      onClick={() => openLegalDoc('terms')}
                      className="text-white underline decoration-white/40 underline-offset-2 hover:text-[#FCA5A5] font-medium transition-colors"
                    >
                      {ext.legalTermsTab}
                    </button>{' '}
                    {ext.legalAnd}{' '}
                    <button
                      type="button"
                      onClick={() => openLegalDoc('privacy')}
                      className="text-white underline decoration-white/40 underline-offset-2 hover:text-[#FCA5A5] font-medium transition-colors"
                    >
                      {ext.legalPrivacyTab}
                    </button>
                    .
                  </p>
                </div>

                <div className="mt-7 flex flex-col items-center gap-3">
                  {!mandatory && (
                    <button
                      type="button"
                      onClick={onSkip}
                      className="h-11 px-6 rounded-full border border-white/25 hover:border-white/45 hover:bg-white/5 text-white text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      {t.continueWithoutAccount}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenLanguage}
                    className="inline-flex items-center gap-1.5 min-h-[36px] text-xs text-[#9CA3AF] hover:text-white transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {t.changeLanguage}
                  </button>
                </div>
              </>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setMode('welcome');
                  }}
                  className="inline-flex items-center gap-1.5 text-sm text-[#9CA3AF] hover:text-white mb-5 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {t.back}
                </button>

                <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-6 text-white">
                  {mode === 'email-signup' ? t.createAccountTitle : t.signInTitle}
                </h2>

                {formError && (
                  <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/30 text-sm text-red-200 space-y-1.5">
                    <div>{formError}</div>
                    {showResetHint && mode === 'email-signin' && (
                      <div className="text-xs text-red-100/85">{ui.authPasswordResetHint}</div>
                    )}
                  </div>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-3.5" noValidate>
                  {mode === 'email-signup' && (
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      autoComplete="name"
                      className="w-full h-12 px-4 rounded-xl bg-[#1A1D22] border border-white/15 focus:border-[#DC2626] focus:outline-none text-white placeholder:text-[#9CA3AF] text-base"
                    />
                  )}
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode="email"
                    className="w-full h-12 px-4 rounded-xl bg-[#1A1D22] border border-white/15 focus:border-[#DC2626] focus:outline-none text-white placeholder:text-[#9CA3AF] text-base"
                  />
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      autoComplete={mode === 'email-signup' ? 'new-password' : 'current-password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full h-12 pl-4 pr-12 rounded-xl bg-[#1A1D22] border border-white/15 focus:border-[#DC2626] focus:outline-none text-white placeholder:text-[#9CA3AF] text-base"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? ui.hidePassword : ui.showPassword}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg hover:bg-white/10 text-[#9CA3AF] hover:text-white flex items-center justify-center transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {mode === 'email-signup' && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 border transition-colors flex items-start gap-2.5 ${
                      termsError
                        ? 'bg-red-500/15 border-red-400/60'
                        : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={acceptedTerms}
                      aria-label="Agree to Terms and Conditions and Privacy Policy"
                      onClick={() => {
                        const next = !acceptedTerms;
                        setAcceptedTerms(next);
                        setTermsError(false);
                        if (next) {
                          setFormError('');
                          saveTermsAcceptance();
                        }
                      }}
                      className={`mt-0.5 w-5 h-5 rounded-md border shrink-0 flex items-center justify-center transition-colors ${
                        acceptedTerms
                          ? 'bg-[#DC2626] border-[#DC2626] text-white'
                          : 'border-white/35 bg-black/30 hover:border-white/60'
                      }`}
                    >
                      {acceptedTerms && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                    <p className="text-[12.5px] leading-snug text-[#D1D5DB]">
                      {ext.legalAgreePrefix}{' '}
                      <button
                        type="button"
                        onClick={() => openLegalDoc('terms')}
                        className="text-white underline decoration-white/40 underline-offset-2 hover:text-[#FCA5A5] font-medium transition-colors"
                      >
                        {ext.legalTermsTab}
                      </button>{' '}
                      {ext.legalAnd}{' '}
                      <button
                        type="button"
                        onClick={() => openLegalDoc('privacy')}
                        className="text-white underline decoration-white/40 underline-offset-2 hover:text-[#FCA5A5] font-medium transition-colors"
                      >
                        {ext.legalPrivacyTab}
                      </button>
                      .
                    </p>
                  </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="w-full h-[52px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:scale-[0.99] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60 mt-2"
                  >
                    {busy === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === 'email-signup' ? t.createAccountButton : t.signInButton}
                  </button>
                </form>

                <div className="mt-5 flex flex-col items-center gap-2.5 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setMode(mode === 'email-signup' ? 'email-signin' : 'email-signup');
                    }}
                    className="text-[#FCA5A5] hover:text-white transition-colors"
                  >
                    {mode === 'email-signup' ? t.haveAccount : t.needAccount}
                  </button>
                  {mode === 'email-signin' && (
                    <button
                      type="button"
                      disabled={busy === 'reset'}
                      onClick={handlePasswordReset}
                      className="text-xs text-[#9CA3AF] hover:text-white transition-colors disabled:opacity-50"
                    >
                      {t.forgotPassword}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <TermsModal
        open={termsOpen}
        initialTab={termsTab}
        showAcceptAction
        onClose={() => setTermsOpen(false)}
        onAccept={handleAcceptTerms}
      />
    </div>
  );
}
