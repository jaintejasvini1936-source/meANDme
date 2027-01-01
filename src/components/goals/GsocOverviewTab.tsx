import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Circle, GitPullRequest } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDate } from '../../lib/dateUtils';
import type {
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocOrganisation,
  GsocProposal,
  GsocRoadmap,
  GsocSectionTab,
  GsocTask,
} from '../../types/gsoc';

interface GsocOverviewTabProps {
  todayKey: string;
  roadmaps: GsocRoadmap[];
  tasks: GsocTask[];
  learningLogs: GsocLearningLog[];
  contributions: GsocContribution[];
  organisations: GsocOrganisation[];
  proposals: GsocProposal[];
  milestones: GsocMilestone[];
  onSwitchTab: (tab: GsocSectionTab) => void;
}

const CONTRIB_STATUS_LABEL: Record<GsocContribution['status'], string> = {
  exploring: 'Exploring',
  'in-progress': 'In progress',
  submitted: 'Submitted',
  'changes-requested': 'Changes requested',
  merged: 'Merged',
  closed: 'Closed',
};

export function GsocOverviewTab({
  todayKey,
  roadmaps,
  tasks,
  learningLogs,
  contributions,
  organisations,
  proposals,
  milestones,
  onSwitchTab,
}: GsocOverviewTabProps) {
  const completedTasks = tasks.filter((t) => t.completed);
  const pendingTasks = tasks.filter((t) => !t.completed);
  const overallPct = tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  const focusedMinutesFromLogs = learningLogs.reduce((acc, l) => acc + l.minutesSpent, 0);
  const focusedMinutesFromTasks = tasks.reduce((acc, t) => acc + (t.actualMinutes || 0), 0);
  const totalHours = ((focusedMinutesFromLogs + focusedMinutesFromTasks) / 60).toFixed(1);

  // Current week derived from earliest pending task or latest completed task
  const activeWeekInfo = useMemo(() => {
    const nextPending = pendingTasks
      .filter((t) => t.weekNumber > 0)
      .sort((a, b) => a.weekNumber - b.weekNumber || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0];
    if (nextPending) {
      const weekTasks = tasks.filter((t) => t.weekNumber === nextPending.weekNumber);
      const done = weekTasks.filter((t) => t.completed).length;
      return {
        label: nextPending.weekTitle || `Week ${nextPending.weekNumber}`,
        weekNumber: nextPending.weekNumber,
        done,
        total: weekTasks.length,
        pct: weekTasks.length > 0 ? Math.round((done / weekTasks.length) * 100) : 0,
      };
    }
    if (tasks.length > 0) {
      const lastCompleted = [...completedTasks].sort((a, b) => b.weekNumber - a.weekNumber)[0];
      const wNum = lastCompleted?.weekNumber || 0;
      const wTasks = wNum ? tasks.filter((t) => t.weekNumber === wNum) : tasks;
      return {
        label: lastCompleted?.weekTitle || 'All scheduled tasks complete',
        weekNumber: wNum,
        done: wTasks.filter((t) => t.completed).length,
        total: wTasks.length,
        pct: 100,
      };
    }
    return { label: 'Getting started', weekNumber: 0, done: 0, total: 0, pct: 0 };
  }, [tasks, pendingTasks, completedTasks]);

  const weeklyChartData = useMemo(() => {
    const byWeek = new Map<number, { week: string; completed: number; pending: number }>();
    for (const t of tasks) {
      const key = t.weekNumber || 0;
      const entry = byWeek.get(key) || {
        week: key === 0 ? 'Unassigned' : `W${key}`,
        completed: 0,
        pending: 0,
      };
      if (t.completed) entry.completed += 1;
      else entry.pending += 1;
      byWeek.set(key, entry);
    }
    return Array.from(byWeek.entries())
      .sort(([a], [b]) => a - b)
      .map(([, v]) => v);
  }, [tasks]);

  const upcomingMilestones = useMemo(
    () =>
      milestones
        .filter((m) => !m.completed)
        .sort((a, b) => (a.targetDate || '9999-99-99').localeCompare(b.targetDate || '9999-99-99') || a.sortOrder - b.sortOrder)
        .slice(0, 5),
    [milestones]
  );

  const recentContributions = useMemo(
    () => [...contributions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4),
    [contributions]
  );

  const nextTask = useMemo(() => {
    const todayPending = pendingTasks.find((t) => t.dueDate === todayKey);
    if (todayPending) return todayPending;
    return [...pendingTasks].sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))[0] || null;
  }, [pendingTasks, todayKey]);

  const isEmpty =
    roadmaps.length === 0 &&
    tasks.length === 0 &&
    learningLogs.length === 0 &&
    contributions.length === 0 &&
    milestones.length === 0;

  return (
    <div className="space-y-6">
      {/* KPI strip derived strictly from saved Firestore records */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Overall progress</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {overallPct}%
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {completedTasks.length} of {tasks.length} tasks done
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Current stage</span>
          <p className="font-serif-display text-lg font-medium text-[var(--ink-primary)] truncate">
            {activeWeekInfo.weekNumber > 0 ? `Week ${activeWeekInfo.weekNumber}` : activeWeekInfo.label}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 truncate">
            {activeWeekInfo.total > 0
              ? `${activeWeekInfo.done}/${activeWeekInfo.total} week tasks · ${activeWeekInfo.pct}%`
              : '7 Jan – 30 Mar 2027'}
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Focused learning</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {totalHours} hrs
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {learningLogs.length} session{learningLogs.length === 1 ? '' : 's'} logged
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Open source</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {contributions.length}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {organisations.length} orgs · {proposals.length} proposal{proposals.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Continue Learning callout */}
      <section className="notebook-paper-sheet rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            {isEmpty ? 'start your preparation page' : 'continue learning'}
          </p>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)] truncate">
            {nextTask
              ? nextTask.title
              : roadmaps.length === 0
              ? 'Upload your GSoC PDF roadmap or log your first study session'
              : 'Every scheduled GSoC task is marked complete'}
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            {nextTask
              ? `${nextTask.topic || 'General'} · ${nextTask.dueDate ? `Due ${formatShortDate(nextTask.dueDate)}` : 'Unscheduled'} · ${nextTask.estimatedMinutes} min est.`
              : 'All figures above are calculated directly from your saved Firestore records.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSwitchTab(roadmaps.length === 0 && !nextTask ? 'roadmap' : nextTask ? 'planner' : 'learning')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {roadmaps.length === 0 && !nextTask ? 'Upload PDF roadmap' : 'Continue Learning'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* Weekly Completion Chart + Milestones + Recent Contributions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 notebook-card rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Weekly task completion
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Completed vs. pending tasks across your GSoC planner.
              </p>
            </div>
            <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums">
              {pendingTasks.length} pending
            </span>
          </div>

          {weeklyChartData.length === 0 ? (
            <div className="flex-1 min-h-[200px] flex items-center justify-center text-center px-4">
              <p className="text-sm text-[var(--ink-muted)]">
                Add tasks in Planner or import a PDF roadmap to see weekly progress bars here.
              </p>
            </div>
          ) : (
            <div className="w-full h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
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
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="var(--accent-olive)" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="var(--border-beige)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 notebook-card rounded-xl p-6 flex flex-col gap-6">
          {/* Upcoming Milestones */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Upcoming milestones
              </h3>
              <button
                type="button"
                onClick={() => onSwitchTab('milestones')}
                className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {upcomingMilestones.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                {milestones.length === 0
                  ? 'No milestones added yet. Load the 10 suggested milestones or add your own.'
                  : 'All saved milestones are complete.'}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {upcomingMilestones.map((m) => (
                  <li key={m.id} className="flex items-start gap-2.5 text-sm">
                    {m.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent-olive)] mt-0.5 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[var(--ink-muted)] mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 flex items-baseline justify-between gap-2">
                      <span className="text-[var(--ink-primary)] truncate">{m.title}</span>
                      {m.targetDate && (
                        <span className="font-mono-data text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0">
                          {formatShortDate(m.targetDate)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] flex items-center gap-2">
                <GitPullRequest className="w-4 h-4 text-[var(--accent-coffee)]" />
                Recent contributions
              </h3>
              <button
                type="button"
                onClick={() => onSwitchTab('github')}
                className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            {recentContributions.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No GitHub or open-source entries recorded yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {recentContributions.map((c) => (
                  <li key={c.id} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-[var(--ink-primary)] font-medium truncate">
                      {c.organisation} / {c.repo}
                    </span>
                    <span className="text-[var(--ink-muted)] whitespace-nowrap shrink-0">
                      {CONTRIB_STATUS_LABEL[c.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
