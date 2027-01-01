import { useEffect, useState } from 'react';
import { Palette, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_MOOD_COLORS,
  FEATURED_MOOD_LEGEND,
  mergeMoodColors,
  MOOD_COLOR_SWATCHES,
  type MoodColorMap,
} from '../../types/monthInColours';

interface MoodColorCustomizerModalProps {
  open: boolean;
  onClose: () => void;
  currentColors?: MoodColorMap;
  onSave: (nextColors: MoodColorMap) => Promise<void>;
}

const CUSTOMIZABLE_MOODS: readonly string[] = [
  ...FEATURED_MOOD_LEGEND,
  'Motivated',
  'Neutral',
  'Overwhelmed',
  'Frustrated',
];

export function MoodColorCustomizerModal({
  open,
  onClose,
  currentColors,
  onSave,
}: MoodColorCustomizerModalProps) {
  const [draft, setDraft] = useState<MoodColorMap>(() => mergeMoodColors(currentColors));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<string>(CUSTOMIZABLE_MOODS[0]);

  useEffect(() => {
    if (open) {
      setDraft(mergeMoodColors(currentColors));
      setError(null);
    }
  }, [open, currentColors]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save mood colours.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_MOOD_COLORS });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mood-colors-modal-title"
      onClick={onClose}
    >
      <div
        className="myday-scrapbook w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--scrap-white)] border border-[var(--scrap-border)] shadow-xl p-6 space-y-5 text-[var(--scrap-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-lavender-soft)] inline-flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5 text-[var(--scrap-lavender-ink)]" />
            </span>
            <div>
              <h3
                id="mood-colors-modal-title"
                className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)]"
              >
                Customise mood colours
              </h3>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5">
                Choose your favourite ink palette — saved to your profile.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close colour customiser"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-[var(--scrap-butter-soft)] text-[var(--scrap-ink-muted)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mood selector grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {CUSTOMIZABLE_MOODS.map((mood) => {
            const isSelected = activeMood === mood;
            const color = draft[mood] ?? DEFAULT_MOOD_COLORS[mood];
            return (
              <button
                key={mood}
                type="button"
                onClick={() => setActiveMood(mood)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--scrap-butter-soft)] border-[var(--scrap-ink)] shadow-sm'
                    : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] hover:bg-[var(--scrap-butter-soft)]/50'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-md border border-black/15 shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="text-xs font-semibold text-[var(--scrap-ink)] truncate">
                  {mood}
                </span>
              </button>
            );
          })}
        </div>

        {/* Swatch picker for selected mood */}
        <div className="rounded-2xl p-4 bg-[var(--scrap-butter-soft)] border border-[var(--scrap-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--scrap-ink)]">
              Colour for <span className="underline">{activeMood}</span>
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--scrap-ink-muted)] cursor-pointer">
              <span>Custom</span>
              <input
                type="color"
                aria-label={`Custom color for ${activeMood}`}
                value={draft[activeMood] ?? DEFAULT_MOOD_COLORS[activeMood]}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [activeMood]: e.target.value.toUpperCase(),
                  }))
                }
                className="w-8 h-7 rounded cursor-pointer border border-[var(--scrap-border)] bg-transparent p-0"
              />
            </label>
          </div>

          <div className="grid grid-cols-8 gap-2">
            {MOOD_COLOR_SWATCHES.map((hex) => {
              const active =
                (draft[activeMood] ?? '').toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select ${hex} for ${activeMood}`}
                  onClick={() => setDraft((prev) => ({ ...prev, [activeMood]: hex }))}
                  className={`aspect-square rounded-lg border-2 cursor-pointer transition-transform hover:scale-110 ${
                    active ? 'border-[var(--scrap-ink)] scale-110' : 'border-black/10'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[var(--scrap-coral-ink)] font-medium">
            {error}
          </p>
        )}

        <div className="pt-3 border-t border-dashed border-[var(--scrap-border)] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset defaults
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="scrap-sticker-btn min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--scrap-coral)] text-[#FFFDF7] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save palette'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
