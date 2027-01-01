import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function SignInCover() {
  const { signInWithGoogle, authBusy, authError, clearAuthError, theme, setTheme } = useAuth();

  return (
    <div className="min-h-screen w-full bg-[var(--bg-parchment)] text-[var(--ink-primary)] relative flex items-center justify-center p-4 sm:p-8">
      <div className="paper-grain-layer fixed inset-0 z-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-5xl notebook-paper-sheet rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left editorial cover photograph */}
        <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[340px] lg:min-h-[620px] bg-[var(--bg-paper-subtle)]">
          <img
            src="/src/assets/images/notebook_cover_desk_1798791625733.jpg"
            alt="A linen-bound vintage notebook resting beside a fountain pen and stoneware coffee cup on an oak desk"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#2B1F17]/70 via-[#2B1F17]/15 to-transparent flex flex-col justify-end p-6 sm:p-8"
            aria-hidden="true"
          >
            <p className="font-handwritten text-2xl sm:text-3xl text-[#FBF6EB] leading-snug">
              quiet mornings, honest pages
            </p>
          </div>
        </div>

        {/* Right notebook title page */}
        <div className="lg:col-span-6 flex flex-col justify-between p-8 sm:p-12 lg:p-14 bg-[var(--bg-paper)]">
          <div className="flex items-center justify-between gap-4">
            <span className="font-mono-data text-xs tracking-wide text-[var(--ink-muted)]">
              Personal edition
            </span>
            <button
              type="button"
              onClick={() => void setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--ink-secondary)] border border-[var(--border-beige)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {theme === 'light' ? 'Dark cover' : 'Paper theme'}
            </button>
          </div>

          <div className="my-10 lg:my-12 max-w-md">
            <h1 className="font-serif-display text-5xl sm:text-6xl font-medium tracking-tight text-[var(--ink-primary)] mb-4">
              meandme.
            </h1>
            <p className="font-serif-display italic text-xl sm:text-2xl text-[var(--accent-coffee)] leading-snug text-balance mb-6">
              A little space to keep track of becoming.
            </p>
            <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)] mb-8">
              One calm notebook for your daily priorities, tasks, goals, health, medication, skincare, and private thoughts — saved securely to your personal account.
            </p>

            {authError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/30 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
              >
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-medium underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.97 2.99v2.48h3.18c1.86-1.71 2.94-4.24 2.94-7.23 0-.41-.04-.82-.11-1.22z"
                />
                <path
                  fill="currentColor"
                  d="M12.17 22c2.66 0 4.89-.88 6.52-2.38l-3.18-2.48c-.88.59-2.01.94-3.34.94-2.57 0-4.74-1.73-5.52-4.06H3.36v2.56A9.83 9.83 0 0 0 12.17 22z"
                />
                <path
                  fill="currentColor"
                  d="M6.65 14.02A5.9 5.9 0 0 1 6.34 12c0-.7.12-1.38.31-2.02V7.42H3.36A9.83 9.83 0 0 0 2.34 12c0 1.59.38 3.09 1.02 4.42l3.29-2.4z"
                />
                <path
                  fill="currentColor"
                  d="M12.17 5.92c1.45 0 2.75.5 3.77 1.48l2.83-2.83C17.05 2.97 14.82 2 12.17 2A9.83 9.83 0 0 0 3.36 7.42l3.29 2.56c.78-2.33 2.95-4.06 5.52-4.06z"
                />
              </svg>
              {authBusy ? 'Opening notebook…' : 'Continue with Google'}
            </button>
          </div>

          <div className="pt-6 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span>Private per-user storage</span>
            <span aria-hidden="true">·</span>
            <span>Vintage paper &amp; dark mode</span>
            <span aria-hidden="true">·</span>
            <span>Phase 1 active</span>
          </div>
        </div>
      </div>
    </div>
  );
}
