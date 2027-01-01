import { useState, type FormEvent } from 'react';
import { Copy, Check, KeyRound, Loader2, Lock, ShieldAlert } from 'lucide-react';
import {
  createNewVault,
  recoverVaultAndResetPin,
  unlockVaultWithPin,
  validatePinFormat,
} from '../../lib/diaryCrypto';
import { saveNewDiaryVaultMeta, updateDiaryPinWrap } from '../../services/diaryService';
import type { DiaryVaultMeta } from '../../types/diary';

interface DiaryVaultScreenProps {
  uid: string;
  meta: DiaryVaultMeta | null;
  onUnlocked: (dekKey: CryptoKey) => void;
  onError: (msg: string) => void;
}

export function DiaryVaultScreen({
  uid,
  meta,
  onUnlocked,
  onError,
}: DiaryVaultScreenProps) {
  // Setup state (when no vault exists yet)
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupRecoveryKey, setSetupRecoveryKey] = useState<string | null>(null);
  const [pendingBundleKey, setPendingBundleKey] = useState<CryptoKey | null>(null);
  const [recoverySavedAck, setRecoverySavedAck] = useState(false);
  const [copied, setCopied] = useState(false);

  // Unlock state
  const [pin, setPin] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [mode, setMode] = useState<'unlock' | 'recover'>('unlock');

  // Recovery state
  const [recoveryInput, setRecoveryInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPinConfirm, setNewPinConfirm] = useState('');
  const [rotateRecovery, setRotateRecovery] = useState(false);
  const [rotatedKeyDisplay, setRotatedKeyDisplay] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const err = validatePinFormat(setupPin);
    if (err) {
      onError(err);
      return;
    }
    if (setupPin !== setupConfirm) {
      onError('The two PINs do not match.');
      return;
    }
    setBusy(true);
    try {
      const bundle = await createNewVault(setupPin);
      await saveNewDiaryVaultMeta(uid, bundle, 5);
      setSetupRecoveryKey(bundle.recoveryKeyDisplay);
      setPendingBundleKey(bundle.dekKey);
      setSetupPin('');
      setSetupConfirm('');
    } catch (err2) {
      onError(err2 instanceof Error ? err2.message : 'Unable to create encrypted diary vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleFinishSetup = () => {
    if (!recoverySavedAck || !pendingBundleKey) return;
    const key = pendingBundleKey;
    setSetupRecoveryKey(null);
    setPendingBundleKey(null);
    onUnlocked(key);
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!meta) return;
    setBusy(true);
    try {
      // Gentle backoff after repeated failures
      if (failedAttempts >= 3) {
        await new Promise((r) => setTimeout(r, Math.min(4000, failedAttempts * 400)));
      }
      const dekKey = await unlockVaultWithPin(pin, meta);
      setPin('');
      setFailedAttempts(0);
      onUnlocked(dekKey);
    } catch (err) {
      setFailedAttempts((c) => c + 1);
      onError(err instanceof Error ? err.message : 'Incorrect PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!meta) return;
    const pinErr = validatePinFormat(newPin);
    if (pinErr) {
      onError(pinErr);
      return;
    }
    if (newPin !== newPinConfirm) {
      onError('New PIN confirmation does not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await recoverVaultAndResetPin(
        recoveryInput,
        newPin,
        meta,
        rotateRecovery
      );
      await updateDiaryPinWrap(uid, {
        kdfIterations: result.kdfIterations,
        pinSalt: result.pinSalt,
        pinWrapIv: result.pinWrapIv,
        pinWrappedDek: result.pinWrappedDek,
        recoverySalt: result.recoverySalt,
        recoveryWrapIv: result.recoveryWrapIv,
        recoveryWrappedDek: result.recoveryWrappedDek,
      });
      setRecoveryInput('');
      setNewPin('');
      setNewPinConfirm('');
      if (result.newRecoveryKeyDisplay) {
        setRotatedKeyDisplay(result.newRecoveryKeyDisplay);
        setPendingBundleKey(result.dekKey);
      } else {
        onUnlocked(result.dekKey);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not recover diary vault.');
    } finally {
      setBusy(false);
    }
  };

  const copyKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Could not copy automatically. Please write down the recovery key carefully.');
    }
  };

  // Show one-time recovery key after initial setup OR key rotation
  const displayedRecovery = setupRecoveryKey || rotatedKeyDisplay;
  if (displayedRecovery && pendingBundleKey) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5 border-2 border-[var(--accent-coffee)]/40">
          <div className="flex items-center gap-2.5 text-[var(--accent-rust)]">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
              Save your recovery key
            </h2>
          </div>

          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            This key is shown <strong>only once</strong> and is never stored in plaintext. Your diary uses real client-side AES-256-GCM encryption: if you lose <strong>both</strong> your PIN and this recovery key, your entries and attachments will be permanently unrecoverable.
          </p>

          <div className="p-4 rounded-xl bg-[var(--bg-paper-subtle)] border border-[var(--border-beige)] flex items-center justify-between gap-3">
            <code className="font-mono-data text-sm sm:text-base tracking-wide text-[var(--ink-primary)] break-all">
              {displayedRecovery}
            </code>
            <button
              type="button"
              onClick={() => void copyKey(displayedRecovery)}
              className="p-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shrink-0 cursor-pointer"
              aria-label="Copy recovery key"
            >
              {copied ? <Check className="w-4 h-4 text-[var(--accent-olive)]" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--ink-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={recoverySavedAck}
              onChange={(e) => setRecoverySavedAck(e.target.checked)}
              className="mt-0.5 accent-[var(--accent-coffee)]"
            />
            <span>
              I have saved this recovery key somewhere safe offline and understand it cannot be retrieved later.
            </span>
          </label>

          <button
            type="button"
            disabled={!recoverySavedAck}
            onClick={() => {
              if (setupRecoveryKey) {
                handleFinishSetup();
              } else {
                const key = pendingBundleKey;
                setRotatedKeyDisplay(null);
                setPendingBundleKey(null);
                onUnlocked(key);
              }
            }}
            className="w-full py-2.5 rounded-lg bg-[var(--accent-coffee)] text-white text-sm font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-40 cursor-pointer"
          >
            Open my private diary
          </button>
        </div>
      </div>
    );
  }

  // First-time PIN setup
  if (!meta) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5 border border-[var(--border-beige)]">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-[var(--accent-coffee-soft)] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[var(--accent-coffee)]" />
            </div>
            <p className="font-handwritten text-xl text-[var(--accent-coffee)]">
              sealed notebook
            </p>
            <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
              Create your diary PIN
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Your diary uses a separate PIN to unlock real client-side AES-256-GCM encryption (PBKDF2-SHA256, 310,000 iterations). Your entries and photos are encrypted on your device before saving and never sent to Gemini.
            </p>
          </div>

          <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Choose a 4–12 digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                required
                value={setupPin}
                onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-center font-mono-data tracking-[0.35em] text-lg text-[var(--ink-primary)]"
                placeholder="••••••"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Confirm PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                required
                value={setupConfirm}
                onChange={(e) => setSetupConfirm(e.target.value.replace(/\D/g, '').slice(0, 12))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-center font-mono-data tracking-[0.35em] text-lg text-[var(--ink-primary)]"
                placeholder="••••••"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[var(--accent-coffee)] text-white text-sm font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? 'Generating encrypted vault…' : 'Set PIN & generate recovery key'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Unlock or Recover existing vault
  return (
    <div className="max-w-md mx-auto py-8">
      <div className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5 border border-[var(--border-beige)]">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-[var(--accent-coffee-soft)] flex items-center justify-center mx-auto">
            {mode === 'unlock' ? (
              <Lock className="w-5 h-5 text-[var(--accent-coffee)]" />
            ) : (
              <KeyRound className="w-5 h-5 text-[var(--accent-coffee)]" />
            )}
          </div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)]">
            for your eyes only
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            {mode === 'unlock' ? 'Unlock my diary' : 'Recover diary access'}
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            {mode === 'unlock'
              ? 'Enter your diary PIN to decrypt your notebook locally on this device.'
              : 'Enter your offline Recovery Key to decrypt your encryption key and set a new PIN.'}
          </p>
        </div>

        {mode === 'unlock' ? (
          <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-4">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
              className="w-full px-3.5 py-3 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-center font-mono-data tracking-[0.4em] text-xl text-[var(--ink-primary)]"
              placeholder="••••"
              aria-label="Diary PIN"
            />
            <button
              type="submit"
              disabled={busy || !pin}
              className="w-full py-2.5 rounded-lg bg-[var(--accent-coffee)] text-white text-sm font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? 'Decrypting…' : 'Unlock notebook'}
            </button>
            <button
              type="button"
              onClick={() => setMode('recover')}
              className="w-full text-xs text-[var(--ink-muted)] hover:text-[var(--accent-coffee)] cursor-pointer"
            >
              Forgot PIN? Use your recovery key
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleRecoverySubmit(e)} className="space-y-3">
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                Recovery key
              </label>
              <input
                type="text"
                required
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX-…"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] font-mono-data text-xs text-[var(--ink-primary)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">New PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-center font-mono-data tracking-widest text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Confirm PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={newPinConfirm}
                  onChange={(e) => setNewPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-center font-mono-data tracking-widest text-sm text-[var(--ink-primary)]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={rotateRecovery}
                onChange={(e) => setRotateRecovery(e.target.checked)}
                className="accent-[var(--accent-coffee)]"
              />
              Also rotate and issue a brand-new recovery key
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[var(--accent-coffee)] text-white text-sm font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? 'Recovering vault…' : 'Recover & set new PIN'}
            </button>
            <button
              type="button"
              onClick={() => setMode('unlock')}
              className="w-full text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              Back to PIN unlock
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
