import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react';
import {
  getMoodDotColor,
  type EmotionCheckin,
  type EmotionSlot,
} from '../../types/emotions';

interface EmotionsCalendarTabProps {
  todayKey: string;
  checkins: EmotionCheckin[];
  onOpenCheckin: (dateKey: string, slot: EmotionSlot, existing?: EmotionCheckin | null) => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(year: number, month0: number, day: number): string {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function EmotionsCalendarTab({
  todayKey,
  checkins,
  onOpenCheckin,
}: EmotionsCalendarTabProps) {
  const [initY, initM] = todayKey.split('-').map((n) => Number.parseInt(n, 10));
  const [viewYear, setViewYear] = useState(initY || 2027);
  const [viewMonth0, setViewMonth0] = useState((initM || 1) - 1);
  const [selectedDate, setSelectedDate] = useState(todayKey);

  const byDate = useMemo(() => {
    const map = new Map<string, { morning?: EmotionCheckin; evening?: EmotionCheckin }>();
    checkins.forEach((c) => {
      const entry = map.get(c.dateKey) ?? {};
      if (c.slot === 'morning') entry.morning = c;
      else entry.evening = c;
      map.set(c.dateKey, entry);
    });
    return map;
  }, [checkins]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth0, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon = 0
    const daysInMonth = new Date(viewYear, viewMonth0 + 1, 0).getDate();
    const cells: Array<{ dateKey: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ dateKey: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ dateKey: toDateKey(viewYear, viewMonth0, d), day: d });
    }
    while (cells.length % 7 !== 0) cells.push({ dateKey: null, day: null });
    return cells;
  }, [viewYear, viewMonth0]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
      new Date(viewYear, viewMonth0, 1)
    );
  }, [viewYear, viewMonth0]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
  };

  const selectedPair = byDate.get(selectedDate) ?? {};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <section className="notebook-card rounded-xl p-5 lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="p-2 rounded-lg border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const [ty, tm] = todayKey.split('-').map((n) => Number.parseInt(n, 10));
                setViewYear(ty);
                setViewMonth0(tm - 1);
                setSelectedDate(todayKey);
              }}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="p-2 rounded-lg border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[var(--ink-muted)]">
          {WEEKDAY_LABELS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, i) => {
            if (!cell.dateKey || !cell.day) {
              return <div key={`empty_${i}`} className="h-16 rounded-lg bg-transparent" />;
            }
            const pair = byDate.get(cell.dateKey);
            const isSelected = cell.dateKey === selectedDate;
            const isToday = cell.dateKey === todayKey;
            const hasAny = Boolean(pair?.morning || pair?.evening);

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDate(cell.dateKey!)}
                className={`h-16 rounded-lg border p-1.5 flex flex-col justify-between items-start text-left cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-[var(--accent-coffee)] bg-[var(--accent-coffee-soft)]/50'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-paper)] hover:bg-[var(--bg-paper-subtle)]/70'
                }`}
              >
                <span
                  className={`font-mono-data text-xs ${
                    isToday ? 'text-[var(--accent-coffee)] font-semibold' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {cell.day}
                </span>

                <div className="flex items-center gap-1.5">
                  {pair?.morning ? (
                    <span
                      title={`Morning: ${pair.morning.primaryMood}`}
                      className="w-3 h-3 rounded-full border border-white/60"
                      style={{ backgroundColor: getMoodDotColor(pair.morning.primaryMood) }}
                    />
                  ) : null}
                  {pair?.evening ? (
                    <span
                      title={`Evening: ${pair.evening.primaryMood}`}
                      className="w-3 h-3 rounded-sm border border-white/60"
                      style={{ backgroundColor: getMoodDotColor(pair.evening.primaryMood) }}
                    />
                  ) : null}
                  {!hasAny && <span className="text-[10px] text-[var(--ink-muted)]/60">—</span>}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-[var(--ink-muted)] pt-2 border-t border-[var(--border-subtle)]">
          Circles represent morning check-ins; squares represent evening check-ins. Unrecorded days stay blank.
        </p>
      </section>

      {/* Selected day detail */}
      <section className="notebook-card rounded-xl p-5 space-y-4 h-fit">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">Selected day</p>
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] font-mono-data">
            {selectedDate}
          </h3>
        </div>

        {(['morning', 'evening'] as EmotionSlot[]).map((slot) => {
          const rec = slot === 'morning' ? selectedPair.morning : selectedPair.evening;
          const Icon = slot === 'morning' ? Sun : Moon;
          return (
            <div
              key={slot}
              className="rounded-lg bg-[var(--bg-paper)] border border-[var(--border-subtle)] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)] capitalize">
                  <Icon className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                  {slot}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenCheckin(selectedDate, slot, rec ?? null)}
                  className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
                >
                  {rec ? 'Edit' : 'Add'}
                </button>
              </div>
              {rec ? (
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-medium text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: getMoodDotColor(rec.primaryMood) }}
                    />
                    {rec.primaryMood}
                  </p>
                  <p className="font-mono-data text-[var(--ink-muted)]">
                    Intensity {rec.intensity}/10 · Energy {rec.energyLevel}/10
                  </p>
                  {rec.emotions.length > 0 && (
                    <p className="text-[var(--ink-secondary)]">{rec.emotions.join(', ')}</p>
                  )}
                  {rec.triggers && (
                    <p className="text-[var(--ink-muted)]">Triggers: {rec.triggers}</p>
                  )}
                  {rec.notes && <p className="text-[var(--ink-primary)] pt-1">{rec.notes}</p>}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-muted)]">No {slot} check-in recorded.</p>
              )}
            </div>
          );
        })}

        {selectedPair.morning && selectedPair.evening && (
          <div className="p-3 rounded-lg bg-[var(--bg-paper-subtle)] text-xs text-[var(--ink-secondary)]">
            Shift from morning to evening: <strong>{selectedPair.morning.primaryMood}</strong> →{' '}
            <strong>{selectedPair.evening.primaryMood}</strong> (Energy{' '}
            <span className="font-mono-data">
              {selectedPair.morning.energyLevel} → {selectedPair.evening.energyLevel}
            </span>
            )
          </div>
        )}
      </section>
    </div>
  );
}
