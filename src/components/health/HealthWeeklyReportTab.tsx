import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDaysToDateKey, formatShortDate } from '../../lib/dateUtils';
import {
  buildEffectiveChecklistEntries,
  dateKeyToDayOfWeek,
  formatLitres,
  getDayShort,
  getWeekDateKeys,
  getWeekStartMonday,
  type DayOfWeekKey,
  type ExerciseLog,
  type ExercisePlan,
} from '../../types/health';
import type { DailyCheckin, UserProfile } from '../../types/notebook';

interface HealthWeeklyReportTabProps {
  todayKey: string;
  profile: UserProfile | null;
  checkinsByDate: Map<string, DailyCheckin>;
  plansByDay: Map<DayOfWeekKey, ExercisePlan>;
  logsByDate: Map<string, ExerciseLog>;
}

export function HealthWeeklyReportTab({
  todayKey,
  profile,
  checkinsByDate,
  plansByDay,
  logsByDate,
}: HealthWeeklyReportTabProps) {
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const [weekStart, setWeekStart] = useState(() => getWeekStartMonday(todayKey));
  const weekKeys = useMemo(() => getWeekDateKeys(weekStart), [weekStart]);

  const report = useMemo(() => {
    let totalSteps = 0;
    let totalWaterMl = 0;
    let totalWaterGlasses = 0;
    let plannedExercises = 0;
    let completedExercises = 0;
    let partialExercises = 0;
    let skippedExercises = 0;
    let totalExerciseMinutes = 0;
    let restDays = 0;
    let activeSessionsCompleted = 0;

    const rows = weekKeys.map((dk) => {
      const c = checkinsByDate.get(dk);
      const dow = dateKeyToDayOfWeek(dk);
      const plan = plansByDay.get(dow);
      const log = logsByDate.get(dk);
      const isRest = log ? log.isRestDay : Boolean(plan?.isRestDay);
      const entries = buildEffectiveChecklistEntries(plan, log);

      const steps = c?.steps ?? 0;
      const glasses = c?.waterGlasses ?? 0;
      const waterMl = glasses * glassSizeMl;

      totalSteps += steps;
      totalWaterGlasses += glasses;
      totalWaterMl += waterMl;

      if (isRest) {
        restDays += 1;
      }

      const dayPlanned = isRest ? 0 : entries.length;
      const dayDone = isRest ? 0 : entries.filter((e) => e.status === 'completed').length;
      const dayPartial = isRest ? 0 : entries.filter((e) => e.status === 'partial').length;
      const daySkipped = isRest ? 0 : entries.filter((e) => e.status === 'skipped').length;
      const dayMinutes = entries.reduce((acc, e) => acc + (e.actualMinutes || 0), 0);

      plannedExercises += dayPlanned;
      completedExercises += dayDone;
      partialExercises += dayPartial;
      skippedExercises += daySkipped;
      totalExerciseMinutes += dayMinutes;

      if (!isRest && (dayDone > 0 || dayPartial > 0)) {
        activeSessionsCompleted += 1;
      }

      return {
        day: getDayShort(dow),
        dateKey: dk,
        steps,
        waterMl,
        planned: dayPlanned,
        completed: dayDone,
        partial: dayPartial,
        skipped: daySkipped,
        minutes: dayMinutes,
        isRest,
      };
    });

    return {
      rows,
      totalSteps,
      avgDailySteps: Math.round(totalSteps / 7),
      totalWaterMl,
      totalWaterGlasses,
      avgDailyWaterMl: Math.round(totalWaterMl / 7),
      plannedExercises,
      completedExercises,
      partialExercises,
      skippedExercises,
      totalExerciseMinutes,
      restDays,
      activeSessionsCompleted,
    };
  }, [weekKeys, checkinsByDate, plansByDay, logsByDate, glassSizeMl]);

  const currentMonday = getWeekStartMonday(todayKey);

  return (
    <div className="space-y-6">
      {/* Week navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-0.5">
            weekly summary
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            {formatShortDate(weekKeys[0])} – {formatShortDate(weekKeys[6])}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWeekStart(addDaysToDateKey(weekStart, -7))}
            aria-label="Previous week"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={weekStart === currentMonday}
            onClick={() => setWeekStart(currentMonday)}
            className="px-3.5 h-9 rounded-lg text-xs font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-45 cursor-pointer"
          >
            This week
          </button>
          <button
            type="button"
            disabled={weekStart >= currentMonday}
            onClick={() => setWeekStart(addDaysToDateKey(weekStart, 7))}
            aria-label="Next week"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Honest factual KPIs — zero health scores or medical claims */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Total steps</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {report.totalSteps.toLocaleString()}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            Avg {report.avgDailySteps.toLocaleString()} / day
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Water consumed</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {formatLitres(report.totalWaterMl)}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {report.totalWaterGlasses} glasses · avg {report.avgDailyWaterMl.toLocaleString()} ml/day
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Planned vs completed</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {report.completedExercises} / {report.plannedExercises}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {report.activeSessionsCompleted} active day{report.activeSessionsCompleted === 1 ? '' : 's'}
            {report.partialExercises > 0 && ` · ${report.partialExercises} partial`}
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Exercise duration</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {report.totalExerciseMinutes} min
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {report.restDays} planned rest day{report.restDays === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="notebook-card rounded-xl p-6 space-y-3">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Planned vs. completed exercises
          </h3>
          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-paper-elevated)',
                    border: '1px solid var(--border-beige)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--ink-primary)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="planned" name="Planned" fill="var(--border-beige)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="var(--accent-olive)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="notebook-card rounded-xl p-6 space-y-3">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Daily water consumption (ml)
          </h3>
          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                  formatter={(v: unknown) => [`${Number(v).toLocaleString()} ml`, 'Water']}
                />
                <Bar dataKey="waterMl" name="Water (ml)" fill="var(--accent-coffee)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Day-by-day factual ledger */}
      <section className="notebook-paper-sheet rounded-2xl p-6 overflow-x-auto">
        <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] pb-4 border-b border-[var(--border-subtle)]">
          Day-by-day record
        </h3>
        <table className="w-full text-sm min-w-[520px]">
          <thead>
            <tr className="text-left text-xs text-[var(--ink-muted)] border-b border-[var(--border-subtle)]">
              <th className="py-2.5 pr-4 font-medium">Day</th>
              <th className="py-2.5 px-3 font-medium">Steps</th>
              <th className="py-2.5 px-3 font-medium">Water</th>
              <th className="py-2.5 px-3 font-medium">Exercise</th>
              <th className="py-2.5 pl-3 font-medium text-right">Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {report.rows.map((r) => (
              <tr key={r.dateKey}>
                <td className="py-3 pr-4 text-[var(--ink-primary)]">
                  <span className="font-medium">{r.day}</span>
                  <span className="ml-2 text-xs text-[var(--ink-muted)]">{formatShortDate(r.dateKey)}</span>
                </td>
                <td className="py-3 px-3 font-mono-data text-xs tabular-nums text-[var(--ink-secondary)]">
                  {r.steps.toLocaleString()}
                </td>
                <td className="py-3 px-3 font-mono-data text-xs tabular-nums text-[var(--ink-secondary)]">
                  {formatLitres(r.waterMl)}
                </td>
                <td className="py-3 px-3 text-xs text-[var(--ink-secondary)]">
                  {r.isRest
                    ? 'Rest day'
                    : r.planned === 0
                    ? 'No plan'
                    : `${r.completed}/${r.planned} done${r.partial > 0 ? ` · ${r.partial} partial` : ''}${r.skipped > 0 ? ` · ${r.skipped} skipped` : ''}`}
                </td>
                <td className="py-3 pl-3 font-mono-data text-xs tabular-nums text-right text-[var(--ink-secondary)]">
                  {r.minutes > 0 ? `${r.minutes} min` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-[var(--ink-muted)] mt-4">
          Summary reflects only records you entered manually. No automated health scores or medical interpretations are generated.
        </p>
      </section>
    </div>
  );
}
