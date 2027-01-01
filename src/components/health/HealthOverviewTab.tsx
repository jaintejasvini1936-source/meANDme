import { useMemo } from 'react';
import { ArrowRight, Check, Droplets, Footprints, Minus, Plus, SunMedium } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDate } from '../../lib/dateUtils';
import {
  buildEffectiveChecklistEntries,
  CATEGORY_LABEL,
  dateKeyToDayOfWeek,
  formatLitres,
  getDayLabel,
  getDayShort,
  getWeekDateKeys,
  getWeekStartMonday,
  STATUS_LABEL,
  type DayOfWeekKey,
  type ExerciseLog,
  type ExercisePlan,
  type HealthTabId,
} from '../../types/health';
import type { DailyCheckin, UserProfile } from '../../types/notebook';

interface HealthOverviewTabProps {
  todayKey: string;
  profile: UserProfile | null;
  checkinsByDate: Map<string, DailyCheckin>;
  plansByDay: Map<DayOfWeekKey, ExercisePlan>;
  logsByDate: Map<string, ExerciseLog>;
  onSwitchTab: (tab: HealthTabId) => void;
  onQuickWater: (delta: number) => Promise<void>;
  waterBusy: boolean;
}

export function HealthOverviewTab({
  todayKey,
  profile,
  checkinsByDate,
  plansByDay,
  logsByDate,
  onSwitchTab,
  onQuickWater,
  waterBusy,
}: HealthOverviewTabProps) {
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const waterTargetGlasses = profile?.waterTargetGlasses ?? 8;
  const waterTargetMl = waterTargetGlasses * glassSizeMl;
  const stepGoal = profile?.stepGoal ?? 0;

  const todayCheckin = checkinsByDate.get(todayKey);
  const todaySteps = todayCheckin?.steps ?? 0;
  const todayWaterGlasses = todayCheckin?.waterGlasses ?? 0;
  const todayWaterMl = todayWaterGlasses * glassSizeMl;
  const waterPct = waterTargetMl > 0 ? Math.min(100, Math.round((todayWaterMl / waterTargetMl) * 100)) : 0;
  const stepPct = stepGoal > 0 ? Math.min(100, Math.round((todaySteps / stepGoal) * 100)) : 0;

  const todayDow = dateKeyToDayOfWeek(todayKey);
  const todayPlan = plansByDay.get(todayDow);
  const todayLog = logsByDate.get(todayKey);
  const isTodayRest = todayLog ? todayLog.isRestDay : Boolean(todayPlan?.isRestDay);
  const todayEntries = useMemo(
    () => buildEffectiveChecklistEntries(todayPlan, todayLog),
    [todayPlan, todayLog]
  );

  const completedExercises = todayEntries.filter((e) => e.status === 'completed').length;
  const partialExercises = todayEntries.filter((e) => e.status === 'partial').length;
  const skippedExercises = todayEntries.filter((e) => e.status === 'skipped').length;
  const plannedCount = todayEntries.length;

  const weekStart = getWeekStartMonday(todayKey);
  const weekKeys = useMemo(() => getWeekDateKeys(weekStart), [weekStart]);

  const weeklyChartData = useMemo(
    () =>
      weekKeys.map((dk) => {
        const c = checkinsByDate.get(dk);
        const dow = dateKeyToDayOfWeek(dk);
        return {
          day: getDayShort(dow),
          date: dk,
          steps: c?.steps ?? 0,
          waterMl: (c?.waterGlasses ?? 0) * glassSizeMl,
        };
      }),
    [weekKeys, checkinsByDate, glassSizeMl]
  );

  const weekTotalSteps = weeklyChartData.reduce((acc, d) => acc + d.steps, 0);
  const weekTotalWaterMl = weeklyChartData.reduce((acc, d) => acc + d.waterMl, 0);

  const recentHistory = useMemo(() => {
    const keys = new Set<string>();
    checkinsByDate.forEach((c, dk) => {
      if (c.steps > 0 || c.waterGlasses > 0) keys.add(dk);
    });
    logsByDate.forEach((l, dk) => {
      if (l.isRestDay || l.entries.some((e) => e.status !== 'pending')) keys.add(dk);
    });
    return Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 6)
      .map((dk) => {
        const c = checkinsByDate.get(dk);
        const l = logsByDate.get(dk);
        const done = l ? l.entries.filter((e) => e.status === 'completed').length : 0;
        const partial = l ? l.entries.filter((e) => e.status === 'partial').length : 0;
        return {
          dateKey: dk,
          steps: c?.steps ?? 0,
          waterGlasses: c?.waterGlasses ?? 0,
          waterMl: (c?.waterGlasses ?? 0) * glassSizeMl,
          isRestDay: Boolean(l?.isRestDay),
          done,
          partial,
          totalLogged: l ? l.entries.filter((e) => e.status !== 'pending').length : 0,
        };
      });
  }, [checkinsByDate, logsByDate, glassSizeMl]);

  return (
    <div className="space-y-6">
      {/* KPI row — strictly from actual saved Firestore records */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="notebook-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
              <Footprints className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
              Today’s steps
            </span>
            <button
              type="button"
              onClick={() => onSwitchTab('steps')}
              className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              Log
            </button>
          </div>
          <div>
            <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
              {todaySteps.toLocaleString()}
            </p>
            <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
              {stepGoal > 0 ? `${stepPct}% of ${stepGoal.toLocaleString()} goal` : 'Manual entry · optional goal in Settings'}
            </p>
          </div>
          {stepGoal > 0 && (
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-paper-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent-olive)] transition-all duration-300"
                style={{ width: `${stepPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="notebook-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
              Water consumed
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={waterBusy || todayWaterGlasses <= 0}
                onClick={() => void onQuickWater(-1)}
                aria-label="Remove one glass of water"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => void onQuickWater(1)}
                aria-label="Add one glass of water"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[var(--accent-coffee-soft)] border border-[var(--accent-coffee)]/40 text-[var(--ink-primary)] hover:bg-[var(--accent-coffee)] hover:text-[#FFFDF8] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div>
            <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
              {todayWaterMl.toLocaleString()} ml
              <span className="text-sm font-normal text-[var(--ink-muted)] ml-2">
                {formatLitres(todayWaterMl)}
              </span>
            </p>
            <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
              {todayWaterGlasses} of {waterTargetGlasses} glasses · {waterPct}% of {formatLitres(waterTargetMl)}
            </p>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-paper-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent-coffee)] transition-all duration-300"
              style={{ width: `${waterPct}%` }}
            />
          </div>
        </div>

        <div className="notebook-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
              <SunMedium className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
              Exercise completion
            </span>
            <button
              type="button"
              onClick={() => onSwitchTab('checklist')}
              className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              Open
            </button>
          </div>
          {isTodayRest ? (
            <div>
              <p className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                Rest day
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Scheduled recovery for {getDayLabel(todayDow)}. Not counted as missed.
              </p>
            </div>
          ) : plannedCount === 0 ? (
            <div>
              <p className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                No plan yet
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Add exercises for {getDayLabel(todayDow)} in your weekly planner.
              </p>
            </div>
          ) : (
            <div>
              <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
                {completedExercises} / {plannedCount}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
                {partialExercises > 0 ? `${partialExercises} partial · ` : ''}
                {skippedExercises > 0 ? `${skippedExercises} skipped · ` : ''}
                {getDayLabel(todayDow)} plan
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Weekly Activity Overview + Today's Exercise Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 notebook-card rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Weekly activity overview
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                {weekTotalSteps.toLocaleString()} steps · {formatLitres(weekTotalWaterMl)} water this week
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab('weekly')}
              className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Weekly report
            </button>
          </div>

          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                  formatter={(value: unknown, name: unknown) => [
                    name === 'steps' ? `${Number(value).toLocaleString()} steps` : `${Number(value).toLocaleString()} ml`,
                    name === 'steps' ? 'Steps' : 'Water',
                  ]}
                />
                <Bar dataKey="steps" name="steps" fill="var(--accent-olive)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] mt-2">
            Steps are entered manually. No live fitness-device sync is connected.
          </p>
        </section>

        <section className="xl:col-span-5 notebook-card rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Daily health checklist
              </h2>
              <button
                type="button"
                onClick={() => onSwitchTab(plannedCount === 0 && !isTodayRest ? 'plan' : 'checklist')}
                className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer whitespace-nowrap"
              >
                {plannedCount === 0 && !isTodayRest ? 'Build plan' : 'Edit log'}
              </button>
            </div>

            {isTodayRest ? (
              <div className="py-6 text-center space-y-1">
                <p className="font-handwritten text-2xl text-[var(--accent-olive)]">
                  quiet recovery day
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {todayPlan?.dayNotes || `${getDayLabel(todayDow)} is planned as a rest day.`}
                </p>
              </div>
            ) : todayEntries.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-[var(--ink-muted)]">
                  No exercises planned for {getDayLabel(todayDow)} yet.
                </p>
                <button
                  type="button"
                  onClick={() => onSwitchTab('plan')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                >
                  Create weekly exercise plan
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {todayEntries.slice(0, 6).map((entry) => (
                  <li key={entry.exerciseId} className="py-3 flex items-start gap-3">
                    <span
                      className={`mt-0.5 w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                        entry.status === 'completed'
                          ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                          : entry.status === 'partial'
                          ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--accent-coffee)]'
                          : entry.status === 'skipped'
                          ? 'border-[var(--border-beige)] bg-[var(--bg-paper-subtle)] text-[var(--ink-muted)]'
                          : 'border-[var(--border-beige)]'
                      }`}
                      aria-hidden="true"
                    >
                      {entry.status === 'completed' && <Check className="w-3 h-3" strokeWidth={2.5} />}
                      {entry.status === 'partial' && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-coffee)]" />}
                      {entry.status === 'skipped' && <Minus className="w-2.5 h-2.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm ${
                          entry.status === 'completed'
                            ? 'text-[var(--ink-muted)] line-through'
                            : entry.status === 'skipped'
                            ? 'text-[var(--ink-muted)]'
                            : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {entry.name}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {CATEGORY_LABEL[entry.category]}
                        {entry.plannedMinutes > 0 && ` · ${entry.plannedMinutes} min`}
                        {' · '}
                        <span
                          className={
                            entry.status === 'completed'
                              ? 'text-[var(--accent-olive)]'
                              : entry.status === 'partial'
                              ? 'text-[var(--accent-coffee)]'
                              : ''
                          }
                        >
                          {STATUS_LABEL[entry.status]}
                        </span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Hydration today</span>
            <span className="font-mono-data tabular-nums text-[var(--ink-primary)]">
              {todayWaterGlasses}/{waterTargetGlasses} glasses · {formatLitres(todayWaterMl)}
            </span>
          </div>
        </section>
      </div>

      {/* Recent Activity History */}
      <section className="notebook-paper-sheet rounded-2xl p-6">
        <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Recent activity history
          </h2>
          <button
            type="button"
            onClick={() => onSwitchTab('weekly')}
            className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
          >
            View weekly totals
          </button>
        </div>

        {recentHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
            No health activity recorded yet. Log today’s steps, water, or exercise checklist to start building your history.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentHistory.map((row) => (
              <li key={row.dateKey} className="py-3.5 flex flex-wrap items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-[var(--ink-primary)] tabular-nums">
                  {row.dateKey === todayKey ? 'Today' : formatShortDate(row.dateKey)}
                  <span className="ml-2 text-xs font-normal text-[var(--ink-muted)]">
                    {getDayShort(dateKeyToDayOfWeek(row.dateKey))}
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-secondary)] font-mono-data tabular-nums">
                  <span>{row.steps.toLocaleString()} steps</span>
                  <span aria-hidden="true" className="text-[var(--border-beige)]">·</span>
                  <span>
                    {row.waterGlasses} glasses ({formatLitres(row.waterMl)})
                  </span>
                  <span aria-hidden="true" className="text-[var(--border-beige)]">·</span>
                  <span className="font-sans">
                    {row.isRestDay
                      ? 'Rest day'
                      : row.totalLogged > 0
                      ? `${row.done} done${row.partial > 0 ? `, ${row.partial} partial` : ''}`
                      : 'No exercise logged'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
