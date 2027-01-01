import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Droplets, Minus, Pencil, Plus, Settings2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDate } from '../../lib/dateUtils';
import { setWaterGlassesForDate } from '../../services/healthService';
import {
  dateKeyToDayOfWeek,
  formatLitres,
  getDayShort,
  getWeekDateKeys,
  getWeekStartMonday,
} from '../../types/health';
import { LIMITS, type DailyCheckin, type NavSectionId, type UserProfile } from '../../types/notebook';

interface HealthWaterTabProps {
  uid: string;
  todayKey: string;
  profile: UserProfile | null;
  checkinsByDate: Map<string, DailyCheckin>;
  onNavigate?: (section: NavSectionId) => void;
  onError: (msg: string) => void;
}

export function HealthWaterTab({
  uid,
  todayKey,
  profile,
  checkinsByDate,
  onNavigate,
  onError,
}: HealthWaterTabProps) {
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const waterTargetGlasses = profile?.waterTargetGlasses ?? 8;
  const waterTargetMl = waterTargetGlasses * glassSizeMl;

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [customMode, setCustomMode] = useState<'set' | 'add'>('set');
  const [customUnit, setCustomUnit] = useState<'glasses' | 'ml'>('glasses');
  const [customValue, setCustomValue] = useState('');

  const currentGlasses = checkinsByDate.get(selectedDate)?.waterGlasses ?? 0;
  const currentMl = currentGlasses * glassSizeMl;
  const progressPct = waterTargetMl > 0 ? Math.min(100, Math.round((currentMl / waterTargetMl) * 100)) : 0;

  useEffect(() => {
    setFeedback(null);
  }, [selectedDate]);

  const weekStart = getWeekStartMonday(selectedDate);
  const weekKeys = useMemo(() => getWeekDateKeys(weekStart), [weekStart]);

  const chartData = useMemo(
    () =>
      weekKeys.map((dk) => {
        const glasses = checkinsByDate.get(dk)?.waterGlasses ?? 0;
        return {
          day: getDayShort(dateKeyToDayOfWeek(dk)),
          dateKey: dk,
          glasses,
          ml: glasses * glassSizeMl,
        };
      }),
    [weekKeys, checkinsByDate, glassSizeMl]
  );

  const weekTotalMl = chartData.reduce((acc, d) => acc + d.ml, 0);
  const weekAvgMl = Math.round(weekTotalMl / 7);

  const historyRows = useMemo(
    () =>
      Array.from(checkinsByDate.values())
        .filter((c) => c.waterGlasses > 0 || c.dateKey === todayKey)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
        .slice(0, 14),
    [checkinsByDate, todayKey]
  );

  const handleAdjust = async (delta: number) => {
    if (busy) return;
    const next = Math.max(0, Math.min(LIMITS.WATER_GLASSES_MAX, currentGlasses + delta));
    if (next === currentGlasses) return;
    setBusy(true);
    setFeedback(null);
    try {
      await setWaterGlassesForDate(uid, selectedDate, next);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update water intake.');
    } finally {
      setBusy(false);
    }
  };

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFeedback(null);
    const parsed = Number.parseFloat(customValue);
    if (Number.isNaN(parsed) || parsed < 0) {
      onError('Enter a valid non-negative quantity.');
      return;
    }
    const deltaGlasses =
      customUnit === 'glasses' ? Math.round(parsed) : Math.round(parsed / glassSizeMl);
    const targetGlasses =
      customMode === 'set'
        ? Math.max(0, Math.min(LIMITS.WATER_GLASSES_MAX, deltaGlasses))
        : Math.max(0, Math.min(LIMITS.WATER_GLASSES_MAX, currentGlasses + deltaGlasses));

    setBusy(true);
    try {
      await setWaterGlassesForDate(uid, selectedDate, targetGlasses);
      setCustomValue('');
      setFeedback(
        `Updated ${selectedDate === todayKey ? 'today' : formatShortDate(selectedDate)} to ${targetGlasses} glasses (${(targetGlasses * glassSizeMl).toLocaleString()} ml).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save custom quantity.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Water tracker card */}
        <section className="lg:col-span-5 notebook-paper-sheet rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
                hydration log
              </p>
              <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                {selectedDate === todayKey ? 'Today’s water' : formatShortDate(selectedDate)}
              </h2>
            </div>
            <input
              aria-label="Select date for water log"
              type="date"
              max={todayKey}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayKey)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          {feedback && (
            <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
              {feedback}
            </div>
          )}

          {/* Readout + progress bar */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-mono-data text-3xl font-medium text-[var(--ink-primary)] tabular-nums">
                {currentMl.toLocaleString()} ml
              </p>
              <span className="font-mono-data text-sm text-[var(--ink-muted)] tabular-nums">
                {formatLitres(currentMl)} / {formatLitres(waterTargetMl)}
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full bg-[var(--bg-paper-subtle)] overflow-hidden"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Daily hydration progress"
            >
              <div
                className="h-full rounded-full bg-[var(--accent-coffee)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
              {currentGlasses} of {waterTargetGlasses} glasses ({glassSizeMl} ml per glass) · {progressPct}%
            </p>
          </div>

          {/* Quick +1 / -1 buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy || currentGlasses <= 0}
              onClick={() => void handleAdjust(-1)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
              Remove 1 glass
            </button>
            <button
              type="button"
              disabled={busy || currentGlasses >= LIMITS.WATER_GLASSES_MAX}
              onClick={() => void handleAdjust(1)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add 1 glass
            </button>
          </div>

          {/* Custom quantity entry (Add vs Replace for safe corrections) */}
          <form onSubmit={handleCustomSubmit} className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                Custom quantity / correction
              </span>
              <div className="inline-flex rounded-md bg-[var(--bg-paper-subtle)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCustomMode('set')}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    customMode === 'set' ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] font-medium' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Set total
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode('add')}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    customMode === 'add' ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] font-medium' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Add
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                step={customUnit === 'ml' ? 50 : 1}
                placeholder={customUnit === 'ml' ? `e.g. ${glassSizeMl * 2}` : 'e.g. 4'}
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                aria-label="Custom water quantity"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <select
                aria-label="Water unit"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as 'glasses' | 'ml')}
                className="px-2.5 py-2 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                <option value="glasses">glasses</option>
                <option value="ml">ml</option>
              </select>
              <button
                type="submit"
                disabled={busy || customValue.trim() === ''}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--accent-coffee)]/40 bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)] hover:bg-[var(--accent-coffee)] hover:text-[#FFFDF8] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                {customMode === 'set' ? 'Save' : 'Add'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Use “Set total” to correct a mistaken entry without creating duplicates. Millilitre entries are rounded to your {glassSizeMl} ml glass size.
            </p>
          </form>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full inline-flex items-center justify-center gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)] hover:text-[var(--accent-coffee)] cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Change daily water target &amp; glass size in Settings
            </button>
          )}
        </section>

        {/* Weekly hydration chart */}
        <section className="lg:col-span-7 notebook-card rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-3 gap-4 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Week total</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {formatLitres(weekTotalMl)}
              </p>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Daily average</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {weekAvgMl.toLocaleString()} ml
              </p>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Daily target</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {formatLitres(waterTargetMl)}
              </p>
            </div>
          </div>

          <div className="w-full h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-paper-elevated)',
                    border: '1px solid var(--border-beige)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--ink-primary)',
                  }}
                  formatter={(v: unknown) => [`${Number(v).toLocaleString()} ml (${formatLitres(Number(v))})`, 'Water']}
                />
                <ReferenceLine
                  y={waterTargetMl}
                  stroke="var(--accent-olive)"
                  strokeDasharray="4 4"
                  label={{ value: `Target ${formatLitres(waterTargetMl)}`, position: 'insideTopRight', fill: 'var(--accent-olive)', fontSize: 11 }}
                />
                <Bar dataKey="ml" fill="var(--accent-coffee)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Showing week of {formatShortDate(weekKeys[0])} – {formatShortDate(weekKeys[6])}. Stored per day in the same record used by My Day.
          </p>
        </section>
      </div>

      {/* Daily hydration history */}
      <section className="notebook-paper-sheet rounded-2xl p-6">
        <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] pb-4 border-b border-[var(--border-subtle)]">
          Hydration history
        </h2>
        {historyRows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
            No water intake logged yet. Tap “Add 1 glass” above to begin.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {historyRows.map((row) => {
              const ml = row.waterGlasses * glassSizeMl;
              const pct = waterTargetMl > 0 ? Math.min(100, Math.round((ml / waterTargetMl) * 100)) : 0;
              return (
                <li key={row.dateKey} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--ink-primary)]">
                      {row.dateKey === todayKey ? 'Today' : formatShortDate(row.dateKey)}
                    </span>
                    <span className="ml-2 text-xs text-[var(--ink-muted)]">
                      {getDayShort(dateKeyToDayOfWeek(row.dateKey))} · {row.dateKey}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono-data tabular-nums text-[var(--ink-primary)]">
                      {ml.toLocaleString()} ml ({formatLitres(ml)})
                      <span className="ml-2 text-xs text-[var(--ink-muted)]">
                        {row.waterGlasses} gl · {pct}%
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(row.dateKey)}
                      aria-label={`Edit water for ${row.dateKey}`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
