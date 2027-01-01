import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { LIMITS } from '../types/notebook';

interface StepsModalProps {
  open: boolean;
  onClose: () => void;
  currentSteps: number;
  onSave: (steps: number) => Promise<void>;
}

export function StepsModal({ open, onClose, currentSteps, onSave }: StepsModalProps) {
  const [value, setValue] = useState(String(currentSteps || 0));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setValue(String(currentSteps || 0));
  }, [open, currentSteps]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > LIMITS.STEPS_MAX) {
      setError(`Enter a whole number between 0 and ${LIMITS.STEPS_MAX.toLocaleString()}.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save steps.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1411]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="steps-modal-title"
    >
      <div className="notebook-paper-sheet w-full max-w-sm rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="font-handwritten text-lg text-[var(--accent-coffee)] leading-none mb-0.5">
              manual log
            </p>
            <h2 id="steps-modal-title" className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Today’s steps
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close steps modal"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="steps-input" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Number of steps walked today
            </label>
            <input
              id="steps-input"
              type="number"
              min={0}
              max={LIMITS.STEPS_MAX}
              step={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-lg text-base font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[2500, 5000, 8000, 10000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setValue(String(preset))}
                className="px-3 py-1.5 rounded-md text-xs font-mono-data tabular-nums bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                {preset.toLocaleString()}
              </button>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save steps'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
