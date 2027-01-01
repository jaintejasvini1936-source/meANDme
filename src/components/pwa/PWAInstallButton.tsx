import { useState } from 'react';
import { CheckCircle2, Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'sidebar';
  compact?: boolean;
}

export function PWAInstallButton({ variant = 'default', compact = false }: PWAInstallButtonProps) {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'sidebar') return null;
    return (
      <div className="inline-flex items-center gap-2 text-xs text-[var(--accent-olive)]">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Installed on this device</span>
      </div>
    );
  }

  // Only show sidebar install button when browser offers install prompt or on iOS Safari
  if (variant === 'sidebar' && !canPromptInstall && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label="Install meandme. app"
          className={`w-full flex items-center rounded-lg text-xs font-medium text-[var(--ink-primary)] bg-[var(--accent-coffee-soft)] border border-[var(--accent-coffee)]/40 hover:bg-[var(--accent-coffee-soft)]/80 transition-colors cursor-pointer min-h-[38px] ${
            compact ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Download className="w-3.5 h-3.5 text-[var(--accent-coffee)] shrink-0" />
            {!compact && <span>Install app</span>}
          </span>
        </button>
        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!canPromptInstall && !isIOS}
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Install meandme.
        </button>
        {!canPromptInstall && !isIOS && (
          <p className="text-xs text-[var(--ink-muted)]">
            Install option appears in Chromium-based browsers (Chrome, Edge) or via browser menu → Install app / Add to Home Screen.
          </p>
        )}
      </div>
      {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
    </>
  );
}

function IOSInstallModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1411]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
    >
      <div className="notebook-paper-sheet rounded-2xl max-w-sm w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 id="ios-install-title" className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Install on iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ol className="text-sm text-[var(--ink-secondary)] space-y-2.5 list-decimal list-inside">
          <li>
            Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-[var(--accent-coffee)]" /> <strong>Share</strong> button in Safari.
          </li>
          <li>
            Scroll down and choose <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong> to keep <strong>meandme.</strong> on your home screen.
          </li>
        </ol>
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
