import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Target } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDate } from '../../lib/dateUtils';
import { setStepsForDate, updateProfileStepGoal } from '../../services/healthService';
import {
  dateKeyToDayOfWeek,
  getDayShort,
  getWeekDateKeys,
  getWeekStartMonday,
  HEALTH_LIMITS,
} from '../../types/health';
import { LIMITS, type DailyCheckin, type UserProfile } from '../../types/notebook';

interface HealthStepsTabProps {
  uid: string;
  todayKey: string;
  profile: UserProfile | null;
  checkinsByDate: Map<string, DailyCheckin>;
  onError: (msg: string) => void;
}

export function HealthStepsTab({
  uid,
  todayKey,
  profile,
  checkinsByDate,
  onError,
}: HealthStepsTabProps) {
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [stepsInput, setStepsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [goalInput, setGoalInput] = useState(profile?.stepGoal ? String(profile.stepGoal) : '');
  const [goalSaving, setGoalSaving] = useState(false);

  const currentStepGoal = profile?.stepGoal ?? 0;

  useEffect(() => {
    const existing = checkinsByDate.get(selectedDate)?.steps ?? 0;
    setStepsInput(String(existing));
  }, [selectedDate, checkinsByDate]);

  useEffect(() => {
    setGoalInput(profile?.stepGoal ? String(profile.stepGoal) : '');
  }, [profile?.stepGoal]);

  const weekStart = getWeekStartMonday(selectedDate);
  const weekKeys = useMemo(() => getWeekDateKeys(weekStart), [weekStart]);

  const chartData = useMemo(
    () =>
      weekKeys.map((dk) => ({
        day: getDayShort(dateKeyToDayOfWeek(dk)),
        dateKey: dk,
        steps: checkinsByDate.get(dk)?.steps ?? 0,
      })),
    [weekKeys, checkinsByDate]
  );

  const totalWeekSteps = chartData.reduce((acc, d) => acc + d.steps, 0);
  const daysWithEntries = chartData.filter((d) => d.steps > 0).length;
  const avgOverSevenDays = Math.round(totalWeekSteps / 7);
  const avgOverLoggedDays = daysWithEntries > 0 ? Math.round(totalWeekSteps / daysWithEntries) : 0;

  const historyRows = useMemo(() => {
    return Array.from(checkinsByDate.values())
      .filter((c) => c.steps > 0 || c.dateKey === todayKey)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, 14);
  }, [checkinsByDate, todayKey]);

  const handleSaveSteps = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = Number.parseInt(stepsInput, 10);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > LIMITS.STEPS_MAX) {
      onError(`Enter a whole number between 0 and ${LIMITS.STEPS_MAX.toLocaleString()}.`);
      return;
    }
    setSaving(true);
    try {
      await setStepsForDate(uid, selectedDate, parsed);
      setFeedback(
        `Saved ${parsed.toLocaleString()} steps for ${selectedDate === todayKey ? 'today' : formatShortDate(selectedDate)}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save steps.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmed = goalInput.trim();
    const parsed = trimmed === '' ? 0 : Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > HEALTH_LIMITS.STEP_GOAL_MAX) {
      onError(`Daily step goal must be between 0 and ${HEALTH_LIMITS.STEP_GOAL_MAX.toLocaleString()}.`);
      return;
    }
    setGoalSaving(true);
    try {
      await updateProfileStepGoal(uid, parsed);
      setFeedback(parsed > 0 ? `Personal step goal set to ${parsed.toLocaleString()}.` : 'Personal step goal cleared.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save step goal.');
    } finally {
      setGoalSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Manual step entry form */}
        <form onSubmit={handleSaveSteps} className="lg:col-span-5 notebook-paper-sheet rounded-2xl p-6 space-y-5">
          <div>
            <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
              manual step log
            </p>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Record or edit steps
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              Steps are entered manually and sync directly with My Day. No live fitness-device integration is connected.
            </p>
          </div>

          {feedback && (
            <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
              {feedback}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="health-step-date" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Date
              </label>
              <input
                id="health-step-date"
                type="date"
                max={todayKey}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayKey)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label htmlFor="health-step-count" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Step count
              </label>
              <input
                id="health-step-count"
                type="number"
                min={0}
                max={LIMITS.STEPS_MAX}
                step={1}
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-base font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[2500, 5000, 7500, 10000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStepsInput(String(preset))}
                  className="px-3 py-1.5 rounded-md text-xs font-mono-data tabular-nums bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {preset.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving…' : selectedDate === todayKey ? 'Save today’s steps' : `Save steps for ${formatShortDate(selectedDate)}`}
          </button>

          {/* Optional step goal */}
          <div className="pt-5 border-t border-[var(--border-subtle)] space-y-2.5">
            <label htmlFor="health-step-goal" className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
              Optional personal step goal
            </label>
            <div className="flex gap-2">
              <input
                id="health-step-goal"
                type="number"
                min={0}
                max={HEALTH_LIMITS.STEP_GOAL_MAX}
                step={100}
                placeholder="e.g. 8000 (leave blank for none)"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <button
                type="button"
                disabled={goalSaving}
                onClick={(e) => void handleSaveGoal(e)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {goalSaving ? 'Saving…' : 'Set goal'}
              </button>
            </div>
          </div>
        </form>

        {/* Weekly chart + stats */}
        <section className="lg:col-span-7 notebook-card rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-3 gap-4 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Week total</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {totalWeekSteps.toLocaleString()}
              </p>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Daily average (7d)</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {avgOverSevenDays.toLocaleString()}
              </p>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Avg (logged days)</span>
              <p className="font-mono-data text-xl font-medium text-[var(--ink-primary)] tabular-nums mt-0.5">
                {avgOverLoggedDays.toLocaleString()}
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
                  formatter={(v: unknown) => [`${Number(v).toLocaleString()} steps`, 'Steps']}
                />
                {currentStepGoal > 0 && (
                  <ReferenceLine
                    y={currentStepGoal}
                    stroke="var(--accent-coffee)"
                    strokeDasharray="4 4"
                    label={{ value: `Goal ${currentStepGoal.toLocaleString()}`, position: 'insideTopRight', fill: 'var(--accent-coffee)', fontSize: 11 }}
                  />
                )}
                <Bar dataKey="steps" fill="var(--accent-olive)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="text-xs text-[var(--ink-muted)]">
            Showing week of {formatShortDate(weekKeys[0])} – {formatShortDate(weekKeys[6])}. Click any date below to edit it.
          </p>
        </section>
      </div>

      {/* Previous days history */}
      <section className="notebook-paper-sheet rounded-2xl p-6">
        <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] pb-4 border-b border-[var(--border-subtle)]">
          Step history
        </h2>
        {historyRows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
            No step counts saved yet. Enter today’s steps above to get started.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {historyRows.map((row) => {
              const pct = currentStepGoal > 0 ? Math.min(100, Math.round((row.steps / currentStepGoal) * 100)) : null;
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
                      {row.steps.toLocaleString()} steps
                      {pct !== null && (
                        <span className="ml-2 text-xs text-[var(--ink-muted)]">({pct}%)</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(row.dateKey)}
                      aria-label={`Edit steps for ${row.dateKey}`}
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
