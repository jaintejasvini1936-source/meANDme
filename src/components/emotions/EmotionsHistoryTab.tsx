import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { deleteEmotionCheckin } from '../../services/emotionsService';
import {
  getMoodDotColor,
  PRIMARY_MOOD_OPTIONS,
  type EmotionCheckin,
  type EmotionSlot,
} from '../../types/emotions';

interface EmotionsHistoryTabProps {
  uid: string;
  checkins: EmotionCheckin[];
  onEdit: (dateKey: string, slot: EmotionSlot, existing: EmotionCheckin) => void;
  onError: (msg: string) => void;
}

export function EmotionsHistoryTab({
  uid,
  checkins,
  onEdit,
  onError,
}: EmotionsHistoryTabProps) {
  const [dateFilter, setDateFilter] = useState('');
  const [moodFilter, setMoodFilter] = useState('ALL');
  const [emotionSearch, setEmotionSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState<'ALL' | EmotionSlot>('ALL');
  const [minIntensity, setMinIntensity] = useState(1);

  const filtered = useMemo(() => {
    const q = emotionSearch.trim().toLowerCase();
    return [...checkins]
      .filter((c) => {
        if (dateFilter && c.dateKey !== dateFilter) return false;
        if (moodFilter !== 'ALL' && c.primaryMood !== moodFilter) return false;
        if (slotFilter !== 'ALL' && c.slot !== slotFilter) return false;
        if (c.intensity < minIntensity) return false;
        if (q) {
          const hay = [
            c.primaryMood,
            ...c.emotions,
            c.triggers,
            c.notes,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.dateKey + b.slot).localeCompare(a.dateKey + a.slot));
  }, [checkins, dateFilter, moodFilter, slotFilter, minIntensity, emotionSearch]);

  return (
    <div className="space-y-4">
      <div className="notebook-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-2.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
        />
        <select
          value={moodFilter}
          onChange={(e) => setMoodFilter(e.target.value)}
          className="px-2.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
        >
          <option value="ALL">All moods</option>
          {PRIMARY_MOOD_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={slotFilter}
          onChange={(e) => setSlotFilter(e.target.value as 'ALL' | EmotionSlot)}
          className="px-2.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
        >
          <option value="ALL">Morning &amp; Evening</option>
          <option value="morning">Morning only</option>
          <option value="evening">Evening only</option>
        </select>
        <input
          type="text"
          value={emotionSearch}
          onChange={(e) => setEmotionSearch(e.target.value)}
          placeholder="Search emotion or trigger…"
          className="px-2.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
        />
        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] px-1">
          <span className="shrink-0">Min intensity: {minIntensity}</span>
          <input
            type="range"
            min={1}
            max={10}
            value={minIntensity}
            onChange={(e) => setMinIntensity(Number.parseInt(e.target.value, 10) || 1)}
            className="w-full accent-[var(--accent-coffee)]"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="notebook-card rounded-xl p-10 text-center text-xs text-[var(--ink-muted)]">
          No matching emotion check-ins found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => (
            <article key={c.id} className="notebook-card rounded-xl p-4 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: getMoodDotColor(c.primaryMood) }}
                  />
                  <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
                    {c.primaryMood}
                  </h3>
                  <span className="text-xs font-mono-data text-[var(--ink-muted)]">
                    {c.dateKey} · {c.slot}
                    {c.timeHHMM ? ` · ${c.timeHHMM}` : ''}
                  </span>
                </div>
                <p className="text-xs font-mono-data text-[var(--ink-secondary)]">
                  Intensity {c.intensity}/10 · Energy {c.energyLevel}/10
                </p>
                {c.emotions.length > 0 && (
                  <p className="text-xs text-[var(--ink-secondary)]">{c.emotions.join(', ')}</p>
                )}
                {c.triggers && (
                  <p className="text-xs text-[var(--ink-muted)]">Triggers: {c.triggers}</p>
                )}
                {c.notes && <p className="text-sm text-[var(--ink-primary)] pt-0.5">{c.notes}</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onEdit(c.dateKey, c.slot, c)}
                  className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                  aria-label="Edit check-in"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteEmotionCheckin(uid, c.id).catch((err) => onError(String(err)))
                  }
                  className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                  aria-label="Delete check-in"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
