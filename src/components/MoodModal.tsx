import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { LIMITS, MOOD_OPTIONS, type DailyCheckin, type MoodOption } from '../types/notebook';

interface MoodModalProps {
  open: boolean;
  onClose: () => void;
  checkin: DailyCheckin | null;
  onSave: (data: { mood: MoodOption; moodNote: string; energyLevel: number }) => Promise<void>;
}

const ENERGY_LABELS = ['Unset', 'Very low', 'Low', 'Steady', 'Good', 'Bright'] as const;

export function MoodModal({ open, onClose, checkin, onSave }: MoodModalProps) {
  const [mood, setMood] = useState<MoodOption>('');
  const [energyLevel, setEnergyLevel] = useState(3);
  const [moodNote, setMoodNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMood(checkin?.mood ?? '');
    setEnergyLevel(checkin?.energyLevel && checkin.energyLevel > 0 ? checkin.energyLevel : 3);
    setMoodNote(checkin?.moodNote ?? '');
  }, [open, checkin]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mood) {
      setError('Choose a word that best matches your morning.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ mood, moodNote, energyLevel });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save mood check-in.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1411]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mood-modal-title"
    >
      <div className="notebook-paper-sheet w-full max-w-md rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="font-handwritten text-lg text-[var(--accent-coffee)] leading-none mb-0.5">
              morning page
            </p>
            <h2 id="mood-modal-title" className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              How are you arriving today?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mood check-in"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
              {error}
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-[var(--ink-secondary)] mb-2">
              Mood
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MOOD_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMood(option)}
                  className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    mood === option
                      ? 'bg-[var(--accent-coffee)] border-[var(--accent-coffee)] text-[#FFFDF8]'
                      : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Energy level</span>
              <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums">
                {energyLevel}/5 · {ENERGY_LABELS[energyLevel]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setEnergyLevel(val)}
                  className={`py-2 rounded-lg text-sm font-mono-data tabular-nums border transition-colors cursor-pointer ${
                    energyLevel === val
                      ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                      : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="mood-note" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              One quiet line <span className="text-[var(--ink-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="mood-note"
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              maxLength={LIMITS.MOOD_NOTE_MAX}
              rows={3}
              placeholder="A brief check-in note (keep private thoughts for your encrypted diary in Phase 6)…"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70 resize-none"
            />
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
              {saving ? 'Saving…' : 'Save check-in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
