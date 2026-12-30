import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'banner';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          onClick={handleClick}
          title="Install PDFLY App"
          aria-label="Install PDFLY App"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
        >
          <Download className="w-4 h-4" />
        </button>
      ) : variant === 'banner' ? (
        <button
          onClick={handleClick}
          className="btn-tactile w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium bg-white dark:bg-[#1E232D] border border-red-200 dark:border-red-900/60 text-[#DC2626] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Install App
        </button>
      ) : (
        <button
          onClick={handleClick}
          className="btn-tactile w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-[0_4px_12px_-4px_rgba(220,38,38,0.55)] transition-colors"
        >
          <Download className="w-4 h-4 shrink-0" />
          Install PDFLY App
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-white dark:bg-[#161920] border border-[#E5E7EB] dark:border-[#262B36] rounded-t-2xl sm:rounded-2xl p-6 space-y-4 animate-pdfly-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 text-[#DC2626] flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 className="text-base font-semibold">Download PDFLY</h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-[#4B5563] dark:text-[#9CA3AF] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</li>
                <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch PDFLY like a native app.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[#4B5563] dark:text-[#9CA3AF] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>Open your browser menu (<strong>⋮</strong> on Android Chrome or address bar icon on Desktop).</li>
                <li>Select <strong>Install PDFLY</strong> or <strong>Add to Home Screen</strong>.</li>
                <li>Use PDFLY offline anytime with your saved PDFs.</li>
              </ol>
            )}
            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-xl"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
