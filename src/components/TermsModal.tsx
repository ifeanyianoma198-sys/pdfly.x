import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FileText, Lock, ShieldCheck, X } from 'lucide-react';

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
  const [tab, setTab] = useState<LegalDocTab>(initialTab);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setTab(initialTab);
  }

  if (!open || typeof document === 'undefined') return null;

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
                Legal &amp; User Agreement
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Version {TERMS_VERSION} · Updated {TERMS_UPDATED_DATE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms and Conditions"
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
              Terms &amp; Conditions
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
              Privacy Policy
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-[13px] leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
          {tab === 'terms' ? (
            <>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                Please read these Terms &amp; Conditions carefully before creating an account or signing in to{' '}
                <strong className="text-[#111827] dark:text-white">PDFLY</strong>. By selecting &ldquo;I Agree&rdquo; or
                continuing to sign in, you accept these terms.
              </p>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">1. Acceptance of Terms</h3>
                <p>
                  These terms govern your use of PDFLY, including PDF viewing, editing, merging, scanning, OCR, QR
                  &amp; barcode tools, poster templates, and optional cloud sync. If you do not agree, please close
                  this notice and do not create an account.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">2. Your Account &amp; Security</h3>
                <p>
                  When you sign in with Google or email, you are responsible for keeping your login credentials secure
                  and for any activity that occurs under your account. Provide accurate account details and notify us
                  promptly if you suspect unauthorized access.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  3. Ownership &amp; Acceptable Use
                </h3>
                <p>
                  You retain full ownership of all PDFs, images, signatures, designs, and content you open, create, or
                  edit in PDFLY. You agree not to use the app for illegal activities, malware distribution, phishing
                  QR codes, infringing others&apos; intellectual property, or attempting to disrupt app services.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  4. Local Storage &amp; Cloud Sync
                </h3>
                <p>
                  Documents are stored locally in your browser&apos;s storage for fast, offline-friendly access. When
                  signed in, supported workspace metadata syncs securely to your account. Browser storage can be
                  cleared by device resets or user settings, so please keep backups of critical documents.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  5. Camera, QR &amp; Barcode Scanner
                </h3>
                <p>
                  Camera access is used solely while the scanner is active to detect QR codes and barcodes. PDFLY never
                  automatically opens scanned links — always inspect destinations carefully before tapping to open
                  external websites.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  6. OCR, AI Tools &amp; Templates
                </h3>
                <p>
                  Text recognition, document enhancement, layout reconstruction, and templates are provided to assist
                  your workflow. Because automated processing can occasionally make errors, please review important
                  documents before printing, signing, or submitting them officially.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  7. Availability &amp; Disclaimer
                </h3>
                <p>
                  PDFLY is provided &ldquo;as is&rdquo; without warranties of uninterrupted availability or fitness for
                  a specific legal purpose. Features may evolve over time to improve security, performance, and
                  usability. To the extent permitted by law, PDFLY is not liable for indirect losses or data loss from
                  unbacked-up local files.
                </p>
              </section>
            </>
          ) : (
            <>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                This Privacy Policy explains how <strong className="text-[#111827] dark:text-white">PDFLY</strong>{' '}
                handles your information when you use the app locally or with a signed-in account.
              </p>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">1. Information We Handle</h3>
                <p>
                  When you sign in with Google or email, we receive basic account information such as your display name,
                  email address, profile photo (if provided), and unique account ID so we can authenticate you and show
                  your profile.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">2. Local-First Processing</h3>
                <p>
                  Most PDF reading, editing, annotating, merging, QR/barcode decoding, and scan history storage happen
                  directly on your device. Scan history is saved locally and can be deleted individually or cleared at
                  any time.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">3. Cloud Services</h3>
                <p>
                  PDFLY uses Firebase Authentication and Cloud Firestore to manage sign-in sessions and sync your
                  account records securely across devices. We do not sell your personal information to third parties.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">4. Device Permissions</h3>
                <p>
                  Camera access is requested only when you launch the scanner or capture feature, and stops as soon as
                  you exit. Storage and folder access permissions apply only to the files or folders you explicitly
                  choose to open or persist.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  5. Retention, Controls &amp; Choices
                </h3>
                <p>
                  You can use PDFLY in guest mode without signing in, sign out at any time from your profile menu,
                  clear QR scan history, and delete saved documents directly from the app or your browser storage
                  settings.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">6. Policy Updates</h3>
                <p>
                  If we make material updates to these Terms or Privacy Policy, the version number and date at the top
                  of this window will be updated and new sign-ins will be asked to confirm the updated terms.
                </p>
              </section>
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
            {showAcceptAction ? 'Decline' : 'Close'}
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
              I Agree
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}
