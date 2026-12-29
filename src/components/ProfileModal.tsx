import { useEffect, useState } from 'react';
import { sendEmailVerification, type User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  LogIn,
  LogOut,
  Mail,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sun,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { TermsModal } from './TermsModal';
import {
  formatBytes,
  isStoragePersisted,
  requestPersistentStorage,
} from '../lib/indexedDb';
import { useLanguage } from '../lib/LanguageContext';

export type ThemeMode = 'system' | 'light' | 'dark';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  documentCount: number;
  starredCount: number;
  folderCount: number;
  storageUsed: number;
  storageQuota: number;
  syncing: boolean;
  onSyncNow: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLanguage: () => void;
  onImportFiles: () => void;
  onImportFolder: () => void;
  onConnectDirectory: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

function formatAccountDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getProviderLabel(user: User): string {
  const ids = user.providerData.map((p) => p.providerId);
  if (ids.includes('google.com')) return 'Google';
  if (ids.includes('password')) return 'Email & Password';
  return ids[0] || 'Account';
}

export function ProfileModal({
  open,
  onClose,
  user,
  themeMode,
  onChangeThemeMode,
  documentCount,
  starredCount,
  folderCount,
  storageUsed,
  storageQuota,
  syncing,
  onSyncNow,
  onSignIn,
  onSignOut,
  onOpenLanguage,
  onImportFiles,
  onImportFolder,
  onConnectDirectory,
  onNotify,
}: ProfileModalProps) {
  const { t } = useLanguage();
  const [persisted, setPersisted] = useState<boolean>(false);
  const [requestingPersist, setRequestingPersist] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const supportsDirectoryPicker =
    typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  useEffect(() => {
    if (!open) return;
    isStoragePersisted().then(setPersisted).catch(() => setPersisted(false));
  }, [open]);

  if (!open) return null;

  const usagePct = Math.min(100, storageQuota > 0 ? (storageUsed / storageQuota) * 100 : 0);

  const handleRequestPersist = async () => {
    setRequestingPersist(true);
    try {
      const res = await requestPersistentStorage();
      setPersisted(res.granted);
      if (res.granted) {
        onNotify('success', 'Persistent storage granted. Your browser will protect your saved PDFs.');
      } else if (!res.supported) {
        onNotify('info', 'This browser manages storage automatically. Your files stay saved locally.');
      } else {
        onNotify('info', 'Storage remains managed by your browser. Keep PDFLY installed for best retention.');
      }
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 1800);
      onNotify('success', 'User ID copied.');
    } catch {
      onNotify('error', 'Could not copy User ID.');
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setSendingVerify(true);
    try {
      await sendEmailVerification(user);
      onNotify('success', 'Verification email sent. Please check your inbox.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to send verification email.');
    } finally {
      setSendingVerify(false);
    }
  };

  const initials = (user?.displayName || user?.email || 'U')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131722] border border-[#E5E7EB] dark:border-[#252C3B] shadow-2xl overflow-hidden animate-pdfly-modal"
      >
        <header className="flex items-center justify-between px-5 h-14 border-b border-[#E5E7EB] dark:border-[#252C3B] shrink-0">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-[#DC2626]" />
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F9FAFB]">
              Profile & Settings
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close profile"
            className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] dark:hover:bg-[#1E2534] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Account Information Card */}
          <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#252C3B] bg-[#F8F9FB] dark:bg-[#0F131C] p-4 space-y-4">
            <div className="flex items-center gap-3.5">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border-2 border-[#DC2626]/30 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#DC2626] text-white font-bold text-lg flex items-center justify-center shrink-0">
                  {user ? initials : <UserIcon className="w-6 h-6" />}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-base font-semibold text-[#111827] dark:text-white truncate">
                  {user ? user.displayName || 'PDFLY Account' : 'Guest (Local Mode)'}
                </div>
                <div className="text-xs text-[#5B6472] dark:text-[#94A3B8] truncate">
                  {user ? user.email || 'No email attached' : 'Sign in to view account info & cloud sync'}
                </div>
                {user && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {user.emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                        <ShieldAlert className="w-3 h-3" />
                        Unverified
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563] dark:text-[#CBD5E1] bg-white dark:bg-[#1A202E] border border-[#E5E7EB] dark:border-[#2C3547] px-2 py-0.5 rounded-full">
                      {getProviderLabel(user)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {user ? (
              <>
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#252C3B] text-xs">
                  <div>
                    <div className="text-[#6B7280] dark:text-[#94A3B8]">Member since</div>
                    <div className="font-medium text-[#111827] dark:text-[#F1F5F9] mt-0.5">
                      {formatAccountDate(user.metadata?.creationTime)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B7280] dark:text-[#94A3B8]">Last sign-in</div>
                    <div className="font-medium text-[#111827] dark:text-[#F1F5F9] mt-0.5">
                      {formatAccountDate(user.metadata?.lastSignInTime)}
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-between gap-2 bg-white dark:bg-[#161B26] border border-[#E5E7EB] dark:border-[#252C3B] rounded-lg px-2.5 py-1.5">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                        User ID
                      </span>
                      <div className="font-mono text-[11px] truncate">{user.uid}</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUid}
                      aria-label="Copy User ID"
                      className="p-1.5 rounded-md hover:bg-[#F3F4F6] dark:hover:bg-[#232B3B] shrink-0"
                    >
                      {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {!user.emailVerified && (
                  <button
                    type="button"
                    disabled={sendingVerify}
                    onClick={handleResendVerification}
                    className="w-full h-9 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {sendingVerify ? 'Sending...' : 'Resend verification email'}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={syncing}
                    className="h-10 rounded-xl bg-white dark:bg-[#191F2C] border border-[#E5E7EB] dark:border-[#2A3242] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {t.sync}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onClose();
                    }}
                    className="h-10 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t.signOut}
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Sign in / Create Account
              </button>
            )}
          </section>

          {/* Workspace Stats & Storage Access */}
          <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#252C3B] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <HardDrive className="w-4 h-4 text-[#DC2626]" />
                Device Storage & Access
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  persisted
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[#F3F4F6] dark:bg-[#1F2533] text-[#5B6472] dark:text-[#94A3B8]'
                }`}
              >
                <Shield className="w-3 h-3" />
                {persisted ? 'Persistent' : 'Standard'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F8F9FB] dark:bg-[#0F131C] py-2.5">
                <div className="text-lg font-bold tabular-nums">{documentCount}</div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">{t.documents}</div>
              </div>
              <div className="rounded-xl bg-[#F8F9FB] dark:bg-[#0F131C] py-2.5">
                <div className="text-lg font-bold tabular-nums">{starredCount}</div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">{t.starred}</div>
              </div>
              <div className="rounded-xl bg-[#F8F9FB] dark:bg-[#0F131C] py-2.5">
                <div className="text-lg font-bold tabular-nums">{folderCount}</div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">{t.folders}</div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#5B6472] dark:text-[#94A3B8]">{t.localStorage}</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatBytes(storageUsed)} / {formatBytes(storageQuota)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#F3F4F6] dark:bg-[#232833] overflow-hidden">
                <div
                  className="h-full bg-[#DC2626] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(storageUsed > 0 ? 3 : 0, usagePct)}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {!persisted && (
                <button
                  type="button"
                  disabled={requestingPersist}
                  onClick={handleRequestPersist}
                  className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Shield className="w-3.5 h-3.5" />
                  {requestingPersist ? 'Requesting...' : 'Grant Persistent Storage Access'}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                {supportsDirectoryPicker ? (
                  <button
                    type="button"
                    onClick={() => {
                      onConnectDirectory();
                      onClose();
                    }}
                    className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2B3344] hover:border-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#DC2626]" />
                    Access Folder
                  </button>
                ) : (
                  <label
                    htmlFor="pdfly-global-folder-input"
                    onClick={() => {
                      window.setTimeout(onClose, 120);
                    }}
                    className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2B3344] hover:border-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#DC2626]" />
                    {t.importFolder}
                  </label>
                )}
                <label
                  htmlFor="pdfly-global-import-input"
                  onClick={() => {
                    window.setTimeout(onClose, 120);
                  }}
                  className="h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2B3344] hover:border-[#DC2626] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#DC2626]" />
                  {t.importDocument}
                </label>
              </div>
              <p className="text-[11px] leading-snug text-[#6B7280] dark:text-[#94A3B8]">
                For security, phones and browsers let you pick which files or folders an app can read. Granting persistent storage protects your saved PDFs from being cleared automatically.
              </p>
            </div>
          </section>

          {/* Theme (Follows Phone Settings by default) */}
          <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#252C3B] p-4 space-y-3">
            <div className="text-sm font-semibold">Appearance</div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F3F4F6] dark:bg-[#0F131C]">
              {(
                [
                  { id: 'system', label: 'System', icon: Monitor },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeThemeMode(opt.id)}
                    className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      active
                        ? 'bg-white dark:bg-[#1E2534] text-[#DC2626] dark:text-[#F87171] shadow-sm'
                        : 'text-[#5B6472] dark:text-[#94A3B8]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
              System matches your phone or computer dark/light mode automatically.
            </p>
          </section>

          {/* Language shortcut */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLanguage();
            }}
            className="w-full h-11 rounded-2xl border border-[#E5E7EB] dark:border-[#252C3B] px-4 flex items-center justify-between text-sm font-medium hover:border-[#DC2626] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="w-4 h-4 text-[#DC2626]" />
              {t.languageLabel}
            </span>
            <span className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{t.changeLanguage}</span>
          </button>

          {/* Terms & Privacy shortcut */}
          <button
            type="button"
            onClick={() => setTermsOpen(true)}
            className="w-full h-11 rounded-2xl border border-[#E5E7EB] dark:border-[#252C3B] px-4 flex items-center justify-between text-sm font-medium hover:border-[#DC2626] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-[#DC2626]" />
              Terms &amp; Privacy Policy
            </span>
            <span className="text-xs text-[#6B7280] dark:text-[#94A3B8]">View</span>
          </button>

          {user && (
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
              <Cloud className="w-3.5 h-3.5 text-[#DC2626]" />
              {user.emailVerified ? t.cloudSyncActive : 'Verify email to enable cloud sync'}
            </div>
          )}
        </div>
      </div>

      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}
