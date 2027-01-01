import { useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { rewrapPinWithCurrentPin, validatePinFormat } from '../../lib/diaryCrypto';
import { updateDiaryAutoLock, updateDiaryPinWrap } from '../../services/diaryService';
import { AUTO_LOCK_OPTIONS, type DiaryVaultMeta } from '../../types/diary';

interface DiarySettingsPanelProps {
  uid: string;
  meta: DiaryVaultMeta;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function DiarySettingsPanel({
  uid,
  meta,
  onSuccess,
  onError,
}: DiarySettingsPanelProps) {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const handleChangePin = async (e: FormEvent) => {
    e.preventDefault();
    const err = validatePinFormat(newPin);
    if (err) {
      onError(err);
      return;
    }
    if (newPin !== confirmPin) {
      onError('New PIN confirmation does not match.');
      return;
    }
    setSavingPin(true);
    try {
      const nextWrap = await rewrapPinWithCurrentPin(currentPin, newPin, meta);
      await updateDiaryPinWrap(uid, nextWrap);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      onSuccess('Diary PIN updated and encryption key securely re-wrapped.');
    } catch (err2) {
      onError(err2 instanceof Error ? err2.message : 'Unable to change PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleAutoLockChange = async (minutes: number) => {
    try {
      await updateDiaryAutoLock(uid, minutes);
      onSuccess(`Auto-lock set to ${minutes} minutes of inactivity.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update auto-lock timeout.');
    }
  };

  return (
    <div className="space-y-5">
      <section className="notebook-card rounded-xl p-5 space-y-2">
        <div className="flex items-center gap-2 text-[var(--accent-olive)]">
          <ShieldCheck className="w-4 h-4" />
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Encryption architecture
          </h3>
        </div>
        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
          All diary entries and photo attachments are encrypted on your device using{' '}
          <strong>AES-256-GCM</strong> with unique random IVs before uploading to Firestore. Your 256-bit diary key is never stored in plaintext — it is separately wrapped with keys derived via{' '}
          <strong>PBKDF2-SHA256 ({meta.kdfIterations.toLocaleString()} iterations)</strong> from your PIN and your offline Recovery Key. Neither your PIN nor decrypted text is ever sent to Gemini or saved in application logs.
        </p>
      </section>

      <section className="notebook-card rounded-xl p-5 space-y-3">
        <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
          Automatic lock after inactivity
        </h3>
        <div className="flex flex-wrap gap-2">
          {AUTO_LOCK_OPTIONS.map((opt) => (
            <button
              key={opt.minutes}
              type="button"
              onClick={() => void handleAutoLockChange(opt.minutes)}
              className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer border transition-colors ${
                meta.autoLockMinutes === opt.minutes
                  ? 'bg-[var(--accent-coffee)] text-white border-[var(--accent-coffee)]'
                  : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="notebook-card rounded-xl p-5 space-y-3">
        <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
          Change diary PIN
        </h3>
        <p className="text-xs text-[var(--ink-muted)]">
          Re-wraps your encryption key under a fresh salt and IV. Your existing entries remain seamlessly readable.
        </p>
        <form onSubmit={(e) => void handleChangePin(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="password"
            inputMode="numeric"
            required
            placeholder="Current PIN"
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <input
            type="password"
            inputMode="numeric"
            required
            placeholder="New PIN (4–12 digits)"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <input
            type="password"
            inputMode="numeric"
            required
            placeholder="Confirm new PIN"
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 12))}
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <button
            type="submit"
            disabled={savingPin}
            className="px-4 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {savingPin && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Update PIN
          </button>
        </form>
      </section>
    </div>
  );
}
