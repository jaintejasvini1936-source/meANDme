import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Droplets,
  Moon,
  Plus,
  SkipForward,
  Sparkles,
  Sun,
} from 'lucide-react';
import { addDaysToDateKey, formatShortDate } from '../../lib/dateUtils';
import {
  getRoutineLogId,
  isStepDueOnDate,
  type SkincareIntroduction,
  type SkincareJournalEntry,
  type SkincareProduct,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepStatus,
  type SkincareUsageLog,
} from '../../types/skincare';

interface SkincareOverviewTabProps {
  todayKey: string;
  products: SkincareProduct[];
  routines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  routineLogs: SkincareRoutineLog[];
  usageLogs: SkincareUsageLog[];
  journalEntries: SkincareJournalEntry[];
  introductions: SkincareIntroduction[];
  onQuickStepStatus: (
    routineType: SkincareRoutineType,
    step: SkincareRoutineStep,
    status: SkincareStepStatus
  ) => Promise<void>;
  onNavigateTab: (
    tab: 'overview' | 'inventory' | 'routines' | 'assistant' | 'usage' | 'journal' | 'photos'
  ) => void;
}

const ROUTINE_META: Record<
  SkincareRoutineType,
  { label: string; icon: typeof Sun; hint: string }
> = {
  am: { label: "Today's AM routine", icon: Sun, hint: 'Morning skincare checklist' },
  pm: { label: "Today's PM routine", icon: Moon, hint: 'Evening skincare checklist' },
  haircare: { label: 'Haircare & scalp', icon: Droplets, hint: 'Scheduled washes & treatments' },
};

export function SkincareOverviewTab({
  todayKey,
  products,
  routines,
  routineLogs,
  usageLogs,
  journalEntries,
  introductions,
  onQuickStepStatus,
  onNavigateTab,
}: SkincareOverviewTabProps) {
  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'Currently using'),
    [products]
  );

  const logsById = useMemo(() => {
    const map = new Map<string, SkincareRoutineLog>();
    routineLogs.forEach((l) => map.set(l.id, l));
    return map;
  }, [routineLogs]);

  const weeklyData = useMemo(() => {
    const days: { dateKey: string; label: string; completed: number; due: number; pct: number }[] = [];
    for (let offset = -6; offset <= 0; offset++) {
      const dk = addDaysToDateKey(todayKey, offset);
      let due = 0;
      let completed = 0;
      (['am', 'pm', 'haircare'] as SkincareRoutineType[]).forEach((rt) => {
        const steps = (routines[rt]?.steps ?? []).filter((s) => isStepDueOnDate(s, dk));
        due += steps.length;
        const log = logsById.get(getRoutineLogId(rt, dk));
        if (log) {
          steps.forEach((s) => {
            const found = log.stepResults.find((r) => r.stepId === s.id);
            if (found?.status === 'completed') completed += 1;
          });
        }
      });
      days.push({
        dateKey: dk,
        label: formatShortDate(dk),
        completed,
        due,
        pct: due > 0 ? Math.round((completed / due) * 100) : 0,
      });
    }
    return days;
  }, [todayKey, routines, logsById]);

  const weeklySummary = useMemo(() => {
    const totalDue = weeklyData.reduce((acc, d) => acc + d.due, 0);
    const totalDone = weeklyData.reduce((acc, d) => acc + d.completed, 0);
    return {
      totalDue,
      totalDone,
      pct: totalDue > 0 ? Math.round((totalDone / totalDue) * 100) : 0,
    };
  }, [weeklyData]);

  const recentUsage = useMemo(
    () =>
      [...usageLogs]
        .sort((a, b) => (b.dateKey + b.timeHHMM).localeCompare(a.dateKey + a.timeHHMM))
        .slice(0, 6),
    [usageLogs]
  );

  const recentIntros = useMemo(
    () =>
      [...introductions]
        .sort((a, b) => b.introductionDate.localeCompare(a.introductionDate))
        .slice(0, 4),
    [introductions]
  );

  const recentJournal = useMemo(
    () => [...journalEntries].sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 3),
    [journalEntries]
  );

  return (
    <div className="space-y-6">
      {/* Top KPI summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="notebook-card rounded-xl p-4">
          <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">
            Products in use
          </p>
          <p className="font-mono-data text-3xl font-medium text-[var(--ink-primary)] mt-1">
            {activeProducts.length}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            of {products.length} saved in inventory
          </p>
        </div>

        <div className="notebook-card rounded-xl p-4">
          <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">
            7-day routine completion
          </p>
          <p className="font-mono-data text-3xl font-medium text-[var(--ink-primary)] mt-1">
            {weeklySummary.totalDue > 0 ? `${weeklySummary.pct}%` : '—'}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            {weeklySummary.totalDue > 0
              ? `${weeklySummary.totalDone} of ${weeklySummary.totalDue} scheduled steps`
              : 'No routine steps scheduled yet'}
          </p>
        </div>

        <div className="notebook-card rounded-xl p-4">
          <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">
            Logged applications
          </p>
          <p className="font-mono-data text-3xl font-medium text-[var(--ink-primary)] mt-1">
            {usageLogs.filter((u) => u.completed).length}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Recorded actual product uses
          </p>
        </div>
      </div>

      {/* Today's AM, PM, and Haircare cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['am', 'pm', 'haircare'] as SkincareRoutineType[]).map((rt) => {
          const meta = ROUTINE_META[rt];
          const Icon = meta.icon;
          const dueSteps = (routines[rt]?.steps ?? []).filter((s) => isStepDueOnDate(s, todayKey));
          const log = logsById.get(getRoutineLogId(rt, todayKey));
          const doneCount = dueSteps.filter(
            (s) => log?.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
          ).length;

          return (
            <section key={rt} className="notebook-card rounded-xl p-4 flex flex-col">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-[var(--accent-coffee)] shrink-0" />
                  <div>
                    <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)] leading-tight">
                      {meta.label}
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)]">{meta.hint}</p>
                  </div>
                </div>
                <span className="font-mono-data text-xs text-[var(--ink-secondary)]">
                  {dueSteps.length > 0 ? `${doneCount}/${dueSteps.length}` : '0'}
                </span>
              </div>

              {dueSteps.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
                  <p className="text-xs text-[var(--ink-muted)]">
                    No {rt === 'haircare' ? 'haircare or scalp' : rt.toUpperCase()} steps due today.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('routines')}
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Build routine
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] mt-1 flex-1">
                  {dueSteps.map((step) => {
                    const result = log?.stepResults.find((r) => r.stepId === step.id);
                    const status = result?.status ?? 'pending';
                    return (
                      <li key={step.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              status === 'completed'
                                ? 'line-through text-[var(--ink-muted)]'
                                : 'text-[var(--ink-primary)]'
                            }`}
                          >
                            {step.productName || step.stepType}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] truncate">
                            {step.stepType}
                            {status === 'skipped' ? ' · skipped' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Mark step complete"
                            onClick={() =>
                              void onQuickStepStatus(
                                rt,
                                step,
                                status === 'completed' ? 'pending' : 'completed'
                              )
                            }
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              status === 'completed'
                                ? 'bg-[var(--accent-olive-soft)] text-[var(--accent-olive)]'
                                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] hover:text-[var(--ink-primary)]'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Skip step"
                            onClick={() =>
                              void onQuickStepStatus(
                                rt,
                                step,
                                status === 'skipped' ? 'pending' : 'skipped'
                              )
                            }
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              status === 'skipped'
                                ? 'bg-[var(--accent-rust-soft)] text-[var(--accent-rust)]'
                                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] hover:text-[var(--ink-primary)]'
                            }`}
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {rt === 'haircare' && log?.washDay && (
                <p className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--accent-olive)] font-medium">
                  Wash day recorded today
                </p>
              )}
            </section>
          );
        })}
      </div>

      {/* Weekly completion chart + currently in use */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="notebook-card rounded-xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Weekly routine completion
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Percentage of scheduled AM, PM, and haircare steps completed over the last 7 days
              </p>
            </div>
          </div>
          {weeklySummary.totalDue === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-[var(--ink-muted)] border border-dashed border-[var(--border-beige)] rounded-lg">
              Add routine steps to begin tracking weekly completion.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--border-beige)' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-paper-elevated)',
                      border: '1px solid var(--border-beige)',
                      borderRadius: 8,
                      color: 'var(--ink-primary)',
                      fontSize: 12,
                    }}
                    formatter={(val: unknown, _name: unknown, props: { payload?: { completed: number; due: number } }) => [
                      `${String(val)}% (${props.payload?.completed ?? 0}/${props.payload?.due ?? 0} steps)`,
                      'Completion',
                    ]}
                  />
                  <Bar dataKey="pct" fill="var(--accent-coffee)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="notebook-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
              Currently using
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          {activeProducts.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
              No products marked as &ldquo;Currently using&rdquo; yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] flex-1 overflow-y-auto max-h-56">
              {activeProducts.map((p) => (
                <li key={p.id} className="py-2">
                  <p className="text-sm text-[var(--ink-primary)] font-medium truncate">{p.name}</p>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    {p.brand ? `${p.brand} · ` : ''}
                    {p.category}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom trio: Recent intros, recent observations, recent usage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="notebook-card rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
              Recently introduced
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('journal')}
              className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              Track
            </button>
          </div>
          {recentIntros.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-4">
              Log new product introductions in the Journal tab to follow observations gently.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentIntros.map((intro) => (
                <li key={intro.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-[var(--ink-primary)] truncate">
                      {intro.productName}
                    </span>
                    <span className="text-[11px] font-mono-data text-[var(--ink-muted)] shrink-0">
                      {formatShortDate(intro.introductionDate)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 capitalize">
                    {intro.outcome}
                    {intro.plannedFrequency ? ` · ${intro.plannedFrequency}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="notebook-card rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
              Recent observations
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('journal')}
              className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              Open journal
            </button>
          </div>
          {recentJournal.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-4">
              No skin or scalp observations recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentJournal.map((j) => (
                <li key={j.id} className="py-2.5">
                  <p className="text-[11px] font-mono-data text-[var(--ink-muted)]">
                    {formatShortDate(j.dateKey)}
                  </p>
                  <p className="text-sm text-[var(--ink-primary)] line-clamp-2 mt-0.5">
                    {j.skinObservations || j.scalpObservations || j.notes || 'Observation logged'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="notebook-card rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
              Product usage history
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('usage')}
              className="text-xs text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {recentUsage.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-4">
              No product applications recorded yet. Completion and product usage are tracked separately.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentUsage.map((u) => (
                <li key={u.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--ink-primary)] truncate">{u.productName}</p>
                    <p className="text-[11px] text-[var(--ink-muted)] uppercase">
                      {u.routineType} {u.completed ? '· applied' : '· skipped'}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono-data text-[var(--ink-muted)] shrink-0">
                    {formatShortDate(u.dateKey)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Gentle reminder banner */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[var(--bg-paper-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)]">
        <Sparkles className="w-4 h-4 text-[var(--accent-coffee)] shrink-0 mt-0.5" />
        <p>
          This notebook tracks only the products you already own and choose to use. Need help reading an ingredient list you saved? Open the{' '}
          <button
            type="button"
            onClick={() => onNavigateTab('assistant')}
            className="text-[var(--accent-coffee)] font-medium underline cursor-pointer"
          >
            Ingredient Assistant
          </button>
          .
        </p>
      </div>
    </div>
  );
}
