import { useState, type FormEvent } from 'react';
import { Moon, Plus, Sun, X } from 'lucide-react';
import { getLocalTimeHHMM } from '../../types/medications';
import { saveEmotionCheckin } from '../../services/emotionsService';
import {
  PRIMARY_MOOD_OPTIONS,
  STANDARD_EMOTIONS,
  type EmotionCheckin,
  type EmotionSlot,
} from '../../types/emotions';

interface EmotionCheckinModalProps {
  uid: string;
  dateKey: string;
  slot: EmotionSlot;
  timeZone?: string;
  existing?: EmotionCheckin | null;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}

export function EmotionCheckinModal({
  uid,
  dateKey,
  slot,
  timeZone,
  existing,
  onClose,
  onSaved,
  onError,
}: EmotionCheckinModalProps) {
  const [primaryMood, setPrimaryMood] = useState(existing?.primaryMood || 'Calm');
  const [emotions, setEmotions] = useState<string[]>(existing?.emotions ?? []);
  const [customEmotion, setCustomEmotion] = useState('');
  const [intensity, setIntensity] = useState(existing?.intensity ?? 5);
  const [energyLevel, setEnergyLevel] = useState(existing?.energyLevel ?? 6);
  const [triggers, setTriggers] = useState(existing?.triggers ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const toggleEmotion = (emo: string) => {
    setEmotions((prev) =>
      prev.includes(emo)
        ? prev.filter((e) => e !== emo)
        : prev.length < 15
        ? [...prev, emo]
        : prev
    );
  };

  const addCustomEmotion = () => {
    const clean = customEmotion.trim().slice(0, 40);
    if (!clean) return;
    if (!emotions.includes(clean) && emotions.length < 15) {
      setEmotions((prev) => [...prev, clean]);
    }
    setCustomEmotion('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveEmotionCheckin(uid, {
        dateKey,
        slot,
        timeHHMM: existing?.timeHHMM || getLocalTimeHHMM(new Date(), timeZone),
        primaryMood,
        emotions,
        intensity,
        energyLevel,
        triggers,
        notes,
      });
      onSaved();
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save check-in.');
    } finally {
      setSaving(false);
    }
  };

  const customTagsSelected = emotions.filter((e) => !STANDARD_EMOTIONS.includes(e));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`${slot} emotional check-in`}
    >
      <div className="notebook-paper-sheet rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {slot === 'morning' ? (
              <Sun className="w-5 h-5 text-[var(--accent-coffee)]" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--accent-coffee)]" />
            )}
            <div>
              <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)] capitalize">
                {slot} check-in
              </h2>
              <p className="text-xs font-mono-data text-[var(--ink-muted)]">{dateKey}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close check-in"
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Primary mood
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRIMARY_MOOD_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPrimaryMood(m)}
                  className={`px-3 py-1.5 rounded-md text-xs cursor-pointer border transition-colors ${
                    primaryMood === m
                      ? 'bg-[var(--accent-coffee)] text-white border-[var(--accent-coffee)]'
                      : 'border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--ink-secondary)]">
              Emotion tags (select any that fit)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STANDARD_EMOTIONS.map((emo) => {
                const picked = emotions.includes(emo);
                return (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => toggleEmotion(emo)}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer border transition-colors ${
                      picked
                        ? 'bg-[var(--accent-olive)] text-white border-[var(--accent-olive)]'
                        : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                    }`}
                  >
                    {emo}
                  </button>
                );
              })}
              {customTagsSelected.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleEmotion(tag)}
                  className="px-2.5 py-1 rounded text-xs cursor-pointer bg-[var(--accent-olive)] text-white border border-[var(--accent-olive)]"
                >
                  {tag} ×
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                maxLength={40}
                value={customEmotion}
                onChange={(e) => setCustomEmotion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomEmotion();
                  }
                }}
                placeholder="Add custom emotion tag…"
                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)]"
              />
              <button
                type="button"
                onClick={addCustomEmotion}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                <span>Emotional intensity</span>
                <span className="font-mono-data text-[var(--ink-primary)] font-medium">
                  {intensity}/10
                </span>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={intensity}
                onChange={(e) => setIntensity(Number.parseInt(e.target.value, 10) || 1)}
                className="w-full accent-[var(--accent-coffee)]"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                <span>Energy level</span>
                <span className="font-mono-data text-[var(--ink-primary)] font-medium">
                  {energyLevel}/10
                </span>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={energyLevel}
                onChange={(e) => setEnergyLevel(Number.parseInt(e.target.value, 10) || 1)}
                className="w-full accent-[var(--accent-olive)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Triggers or context (optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={triggers}
              onChange={(e) => setTriggers(e.target.value)}
              placeholder="e.g. poor sleep, long walk, deadline, kind conversation"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Personal note (optional — stored in My Emotions, separate from My Diary)
            </label>
            <textarea
              rows={3}
              maxLength={1500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything you want to remember about how you feel right now…"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : existing ? 'Update check-in' : 'Save check-in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
