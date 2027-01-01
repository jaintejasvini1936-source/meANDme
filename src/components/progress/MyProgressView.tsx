import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Minus } from 'lucide-react';
import { shiftMonthKey } from '../../lib/calendarProjection';
import { addDaysToDateKey, formatShortDate } from '../../lib/dateUtils';
import {
  computeDailyProgress,
  computeGoalProgress,
  computeMonthlyProgress,
  computeWeeklyProgress,
  type ProgressDataSources,
} from '../../lib/progressAnalytics';
import type { EmotionCheckin } from '../../types/emotions';
import type {
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocProposal,
  GsocTask,
} from '../../types/gsoc';
import { formatLitres, type ExerciseLog, type ExercisePlan } from '../../types/health';
import type { Medication, MedicationDose } from '../../types/medications';
import type { DailyCheckin, NavSectionId, TaskItem, UserProfile } from '../../types/notebook';
import type { ComparisonDelta, ProgressPeriodTab } from '../../types/progress';
import type { SkincareRoutine, SkincareRoutineLog, SkincareRoutineType } from '../../types/skincare';
import { ProgressInsightsTab } from './ProgressInsightsTab';

interface MyProgressViewProps {
  uid: string;
  todayKey: string;
  profile: UserProfile | null;
  tasks: TaskItem[];
  checkins: DailyCheckin[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  medications: Medication[];
  medicationDoses: MedicationDose[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
  emotionCheckins: EmotionCheckin[];
  gsocTasks: GsocTask[];
  gsocMilestones: GsocMilestone[];
  gsocLearningLogs: GsocLearningLog[];
  gsocContributions: GsocContribution[];
  gsocProposals: GsocProposal[];
  diaryDateKeys: Set<string>;
  loadingExtra: boolean;
  onNavigate: (section: NavSectionId) => void;
}

const TABS: readonly { id: ProgressPeriodTab; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'goals', label: 'Goals' },
  { id: 'insights', label: 'Insights' },
];

function DeltaCaption({ delta }: { delta: ComparisonDelta }) {
  if (!delta.hasPreviousData || delta.delta === null) {
    return <p className="text-[11px] text-[var(--ink-muted)] mt-1">Not enough prior-week logs</p>;
  }
  if (delta.delta === 0) {
    return <p className="text-[11px] text-[var(--ink-muted)] mt-1 tabular-nums">Same as last week</p>;
  }
  const sign = delta.delta > 0 ? '+' : '';
  return (
    <p
      className={`text-[11px] mt-1 tabular-nums ${
        delta.delta > 0 ? 'text-[var(--accent-olive)]' : 'text-[var(--ink-secondary)]'
      }`}
    >
      {sign}
      {delta.delta} {delta.unit} vs last week
    </p>
  );
}

export function MyProgressView(props: MyProgressViewProps) {
  const { todayKey, loadingExtra, onNavigate } = props;
  const [activeTab, setActiveTab] = useState<ProgressPeriodTab>('weekly');
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [selectedMonthKey, setSelectedMonthKey] = useState(todayKey.slice(0, 7));
  const [showDiaryIndicator, setShowDiaryIndicator] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('meandme_progress_show_diary_indicator') === 'true';
    } catch {
      return false;
    }
  });

  const sources: ProgressDataSources = useMemo(
    () => ({
      uid: props.uid,
      todayKey: props.todayKey,
      profile: props.profile,
      tasks: props.tasks,
      checkins: props.checkins,
      exercisePlans: props.exercisePlans,
      exerciseLogs: props.exerciseLogs,
      medications: props.medications,
      medicationDoses: props.medicationDoses,
      skincareRoutines: props.skincareRoutines,
      skincareRoutineLogs: props.skincareRoutineLogs,
      emotionCheckins: props.emotionCheckins,
      gsocTasks: props.gsocTasks,
      gsocMilestones: props.gsocMilestones,
      gsocLearningLogs: props.gsocLearningLogs,
      gsocContributions: props.gsocContributions,
      gsocProposals: props.gsocProposals,
      diaryDateKeys: props.diaryDateKeys,
    }),
    [
      props.uid,
      props.todayKey,
      props.profile,
      props.tasks,
      props.checkins,
      props.exercisePlans,
      props.exerciseLogs,
      props.medications,
      props.medicationDoses,
      props.skincareRoutines,
      props.skincareRoutineLogs,
      props.emotionCheckins,
      props.gsocTasks,
      props.gsocMilestones,
      props.gsocLearningLogs,
      props.gsocContributions,
      props.gsocProposals,
      props.diaryDateKeys,
    ]
  );

  const daily = useMemo(
    () => computeDailyProgress(sources, selectedDateKey),
    [sources, selectedDateKey]
  );
  const weekly = useMemo(
    () => computeWeeklyProgress(sources, selectedDateKey),
    [sources, selectedDateKey]
  );
  const monthly = useMemo(
    () => computeMonthlyProgress(sources, selectedMonthKey),
    [sources, selectedMonthKey]
  );
  const goals = useMemo(() => computeGoalProgress(sources), [sources]);

  const toggleDiaryIndicator = () => {
    setShowDiaryIndicator((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('meandme_progress_show_diary_indicator', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            looking back with kindness
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-medium text-[var(--ink-primary)] tracking-tight">
            My Progress
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            A calm review of consistency across your saved records. Unlogged days are never counted as failures, and private diary contents stay sealed.
          </p>
        </div>

        {loadingExtra && (
          <p className="text-xs text-[var(--ink-muted)] whitespace-nowrap">Loading GSoC records…</p>
        )}
      </header>

      {/* Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] w-fit"
        role="tablist"
        aria-label="Progress sections"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* DAILY VIEW */}
      {activeTab === 'daily' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDateKey((d) => addDaysToDateKey(d, -1))}
                aria-label="Previous day"
                className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateKey((d) => addDaysToDateKey(d, 1))}
                aria-label="Next day"
                className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="font-serif-display text-xl text-[var(--ink-primary)] ml-1 tabular-nums">
                {formatShortDate(selectedDateKey)}
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDiaryIndicator}
                onChange={toggleDiaryIndicator}
                className="rounded border-[var(--border-beige)] accent-[var(--accent-coffee)]"
              />
              <span>Show optional journal completion dot</span>
            </label>
          </div>

          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Tasks due</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.tasksTotalDue === 0 ? 'None scheduled' : `${daily.tasksCompleted} completed`}
              </p>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {daily.tasksPending} pending
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Focused learning</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.learningMinutes > 0
                  ? `${Math.round((daily.learningMinutes / 60) * 10) / 10} hrs`
                  : 'Not logged'}
              </p>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {daily.learningSessions} session{daily.learningSessions === 1 ? '' : 's'} ({daily.learningMinutes} min)
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Exercise</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.exerciseIsRestDay
                  ? 'Rest day'
                  : daily.exerciseHasLog
                    ? `${daily.exerciseCompleted} done`
                    : 'Not logged'}
              </p>
              {!daily.exerciseIsRestDay && (
                <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                  {daily.exercisePartial} partial · {daily.exerciseMinutes} min
                </p>
              )}
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Water &amp; steps</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.waterGlasses > 0 ? formatLitres(daily.waterMl) : 'Water not logged'}
              </p>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {daily.waterGlasses}/{daily.waterTargetGlasses} glasses ·{' '}
                {daily.steps > 0 ? `${daily.steps.toLocaleString()} steps` : 'Steps not logged'}
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Skincare &amp; haircare</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.skincareDue === 0
                  ? 'No routine due'
                  : `${daily.skincareCompleted}/${daily.skincareDue} completed`}
              </p>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {daily.skincareLogged} routine log{daily.skincareLogged === 1 ? '' : 's'} saved
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1">
              <p className="text-xs text-[var(--ink-muted)]">Medications</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] tabular-nums">
                {daily.medsScheduled === 0
                  ? 'None scheduled'
                  : `${daily.medsTaken}/${daily.medsScheduled} taken`}
              </p>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {daily.medsSkipped} skipped · {daily.medsPending} pending
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5 space-y-1 sm:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[var(--ink-muted)]">Emotion check-ins</p>
                  <p className="text-sm text-[var(--ink-primary)] mt-1">
                    Morning:{' '}
                    <strong>
                      {daily.emotionMorningDone
                        ? `Completed (${daily.emotionPrimaryMorning})`
                        : 'Not logged'}
                    </strong>
                    <span className="mx-2 text-[var(--border-beige)]">·</span>
                    Evening:{' '}
                    <strong>
                      {daily.emotionEveningDone
                        ? `Completed (${daily.emotionPrimaryEvening})`
                        : 'Not logged'}
                    </strong>
                  </p>
                </div>

                {showDiaryIndicator && (
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full ${
                        daily.hasDiaryEntry
                          ? 'bg-[var(--accent-olive)] text-[#FFFDF8]'
                          : 'bg-[var(--bg-paper-subtle)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {daily.hasDiaryEntry ? <Check className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                    </span>
                    <span>
                      Private journal: {daily.hasDiaryEntry ? 'entry exists' : 'no entry'} (not counted in metrics)
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {activeTab === 'weekly' && (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDateKey((d) => addDaysToDateKey(d, -7))}
              aria-label="Previous week"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDateKey(todayKey)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setSelectedDateKey((d) => addDaysToDateKey(d, 7))}
              aria-label="Next week"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-serif-display text-xl text-[var(--ink-primary)] ml-1 tabular-nums">
              {formatShortDate(weekly.weekStart)} – {formatShortDate(weekly.weekEnd)}
            </span>
          </div>

          {/* Weekly metric cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Tasks completed</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.tasksCompleted}
                {weekly.tasksDue > 0 ? ` / ${weekly.tasksDue}` : ''}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.taskCompletionPct !== null ? `${weekly.taskCompletionPct}% of planned` : 'No tasks scheduled'}
              </p>
              <DeltaCaption delta={weekly.comparisons.tasksCompleted} />
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Focused learning</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {Math.round((weekly.learningMinutes / 60) * 10) / 10} hrs
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.learningSessions} session{weekly.learningSessions === 1 ? '' : 's'}
              </p>
              <DeltaCaption delta={weekly.comparisons.learningHours} />
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Exercise sessions</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.exerciseSessionsCompleted}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.exerciseMinutes} min · {weekly.exerciseDaysLogged} day{weekly.exerciseDaysLogged === 1 ? '' : 's'} logged
              </p>
              <DeltaCaption delta={weekly.comparisons.exerciseSessions} />
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Avg daily steps</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.stepsAvg !== null ? weekly.stepsAvg.toLocaleString() : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                Across {weekly.stepsDaysLogged} logged day{weekly.stepsDaysLogged === 1 ? '' : 's'}
              </p>
              <DeltaCaption delta={weekly.comparisons.stepsAvg} />
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Avg water intake</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.waterAvgMl !== null ? formatLitres(weekly.waterAvgMl) : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.waterDaysLogged} logged day{weekly.waterDaysLogged === 1 ? '' : 's'}
              </p>
              <DeltaCaption delta={weekly.comparisons.waterAvgMl} />
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Skincare consistency</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.skincareConsistencyPct !== null ? `${weekly.skincareConsistencyPct}%` : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.skincareCompletedCount}/{weekly.skincareDueCount} due routines completed
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Medication logging</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.medsConsistencyPct !== null ? `${weekly.medsConsistencyPct}%` : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.medsTakenCount} taken · {weekly.medsSkippedCount} skipped
              </p>
            </div>

            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Emotion check-ins</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {weekly.emotionCheckinsCount}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {weekly.emotionDaysLogged} day{weekly.emotionDaysLogged === 1 ? '' : 's'} recorded
              </p>
              <DeltaCaption delta={weekly.comparisons.emotionCheckins} />
            </div>
          </section>

          {/* Weekly minimal charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Tasks completed &amp; learning hours
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekly.dailyBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,107,87,0.18)" />
                    <XAxis dataKey="label" tick={{ fill: '#806B57', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#806B57', fontSize: 11 }} allowDecimals />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FBF6EB',
                        border: '1px solid #D8C9B3',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#49372B',
                      }}
                    />
                    <Bar dataKey="tasksCompleted" name="Tasks completed" fill="#777A5A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="learningHours" name="Learning hrs" fill="#A47B55" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Daily steps &amp; exercise minutes
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weekly.dailyBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,107,87,0.18)" />
                    <XAxis dataKey="label" tick={{ fill: '#806B57', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#806B57', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FBF6EB',
                        border: '1px solid #D8C9B3',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#49372B',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="steps"
                      name="Steps"
                      stroke="#A47B55"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MONTHLY VIEW */}
      {activeTab === 'monthly' && (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMonthKey((mk) => shiftMonthKey(mk, -1))}
              aria-label="Previous month"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonthKey(todayKey.slice(0, 7))}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              This month
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonthKey((mk) => shiftMonthKey(mk, 1))}
              aria-label="Next month"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-serif-display text-xl text-[var(--ink-primary)] ml-1">
              {monthly.monthLabel}
            </span>
          </div>

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Tasks completed</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.tasksCompleted}/{monthly.tasksDue}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {monthly.taskCompletionPct !== null ? `${monthly.taskCompletionPct}%` : 'No tasks due'}
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Learning hours</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {Math.round((monthly.learningMinutes / 60) * 10) / 10} hrs
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">{monthly.learningSessions} logged sessions</p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">GSoC milestones</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.gsocMilestonesCompleted}/{monthly.gsocMilestonesTotal}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">Marked complete by you</p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Exercise activity</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.exerciseSessionsCompleted}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">{monthly.exerciseMinutes} min logged</p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Hydration avg</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.waterAvgMl !== null ? formatLitres(monthly.waterAvgMl) : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">{monthly.waterDaysLogged} days logged</p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Skincare consistency</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.skincareConsistencyPct !== null ? `${monthly.skincareConsistencyPct}%` : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {monthly.skincareCompletedCount}/{monthly.skincareDueCount} due routines
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Medication history</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.medsTakenCount} taken
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {monthly.medsSkippedCount} skipped · {monthly.medsRecordedCount} logs
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Emotion check-ins</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {monthly.emotionCheckinsCount}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {monthly.emotionAvgEnergy !== null ? `Avg energy ${monthly.emotionAvgEnergy}/10` : 'No energy logs'}
              </p>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Weekly trend within {monthly.monthLabel}
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly.weeklyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,107,87,0.18)" />
                    <XAxis dataKey="weekLabel" tick={{ fill: '#806B57', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#806B57', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FBF6EB',
                        border: '1px solid #D8C9B3',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#49372B',
                      }}
                    />
                    <Bar dataKey="tasksCompleted" name="Tasks" fill="#777A5A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="emotionCheckins" name="Check-ins" fill="#A47B55" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Recorded mood patterns
              </h3>
              {monthly.moodDistribution.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] py-12 text-center">
                  No emotion check-ins logged during {monthly.monthLabel}.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthly.moodDistribution} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,107,87,0.18)" />
                      <XAxis type="number" allowDecimals={false} tick={{ fill: '#806B57', fontSize: 11 }} />
                      <YAxis type="category" dataKey="mood" width={88} tick={{ fill: '#49372B', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FBF6EB',
                          border: '1px solid #D8C9B3',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#49372B',
                        }}
                      />
                      <Bar dataKey="count" name="Check-ins" fill="#7F6A7E" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* GOALS VIEW */}
      {activeTab === 'goals' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">GSoC roadmap tasks</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {goals.gsocTasksCompleted}/{goals.gsocTasksTotal}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {goals.gsocTasksPct !== null ? `${goals.gsocTasksPct}% complete` : 'No roadmap tasks yet'}
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Milestones completed</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {goals.milestonesCompleted}/{goals.milestonesTotal}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {goals.milestonesPct !== null ? `${goals.milestonesPct}% complete` : 'No milestones yet'}
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Open-source contributions</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {goals.contributionsTotal}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {goals.contributionsByStatus.merged ?? 0} merged · {goals.contributionsByStatus.submitted ?? 0} submitted
              </p>
            </div>
            <div className="notebook-card rounded-xl p-5">
              <p className="text-xs text-[var(--ink-muted)]">Total logged learning</p>
              <p className="font-serif-display text-2xl text-[var(--ink-primary)] mt-1 tabular-nums">
                {Math.round((goals.learningTotalMinutes / 60) * 10) / 10} hrs
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {goals.learningSessionsTotal} total session{goals.learningSessionsTotal === 1 ? '' : 's'}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                  Milestones
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('my-goals')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
                >
                  Open My Goals
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              {goals.milestonesList.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)]">No GSoC milestones created yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {goals.milestonesList.map((m) => (
                    <li key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <span className={m.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'}>
                        {m.title}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)] shrink-0 tabular-nums">
                        {m.completed ? 'Completed' : m.targetDate ? formatShortDate(m.targetDate) : 'Pending'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-[var(--ink-muted)] italic">
                Milestones are updated strictly by your explicit action—never automatically marked complete.
              </p>
            </section>

            <section className="notebook-paper-sheet rounded-2xl p-5 border border-[var(--border-beige)] space-y-4">
              <div className="pb-2 border-b border-[var(--border-subtle)]">
                <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                  Proposals &amp; skills studied
                </h3>
              </div>

              {goals.proposals.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">Proposals</p>
                  {goals.proposals.map((p) => (
                    <div key={p.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--ink-primary)] font-medium truncate">{p.title}</span>
                        <span className="text-[var(--ink-muted)] capitalize shrink-0">
                          {p.status} · {p.draftProgress}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-paper-subtle)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent-coffee)] rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, p.draftProgress))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-muted)]">No proposal drafts created yet.</p>
              )}

              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                  Extra learning by skill
                </p>
                {goals.uniqueSkills.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">No learning sessions logged yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {goals.uniqueSkills.map((sk) => (
                      <li key={sk.skill} className="flex items-center justify-between">
                        <span className="text-[var(--ink-primary)]">{sk.skill}</span>
                        <span className="font-mono-data text-[var(--ink-muted)] tabular-nums">
                          {Math.round((sk.minutes / 60) * 10) / 10} hrs
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* INSIGHTS VIEW */}
      {activeTab === 'insights' && (
        <ProgressInsightsTab uid={props.uid} weekly={weekly} monthly={monthly} />
      )}
    </div>
  );
}
