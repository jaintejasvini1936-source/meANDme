import { useMemo, useState } from 'react';
import { setWaterGlassesForDate } from '../../services/healthService';
import {
  dateKeyToDayOfWeek,
  type DayOfWeekKey,
  type ExerciseLog,
  type ExercisePlan,
  type HealthTabId,
} from '../../types/health';
import { LIMITS, type DailyCheckin, type NavSectionId, type UserProfile } from '../../types/notebook';
import { HealthChecklistTab } from './HealthChecklistTab';
import { HealthExercisePlanTab } from './HealthExercisePlanTab';
import { HealthOverviewTab } from './HealthOverviewTab';
import { HealthStepsTab } from './HealthStepsTab';
import { HealthWaterTab } from './HealthWaterTab';
import { HealthWeeklyReportTab } from './HealthWeeklyReportTab';

interface MyHealthViewProps {
  uid: string;
  todayKey: string;
  profile: UserProfile | null;
  checkins: DailyCheckin[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  healthLoading: boolean;
  onNavigate: (section: NavSectionId) => void;
}

const TABS: readonly { id: HealthTabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'steps', label: 'Steps' },
  { id: 'water', label: 'Water' },
  { id: 'plan', label: 'Exercise Plan' },
  { id: 'checklist', label: 'Daily Checklist' },
  { id: 'weekly', label: 'Weekly Progress' },
];

export function MyHealthView({
  uid,
  todayKey,
  profile,
  checkins,
  exercisePlans,
  exerciseLogs,
  healthLoading,
  onNavigate,
}: MyHealthViewProps) {
  const [activeTab, setActiveTab] = useState<HealthTabId>('overview');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [waterBusy, setWaterBusy] = useState(false);

  const checkinsByDate = useMemo(() => {
    const map = new Map<string, DailyCheckin>();
    for (const c of checkins) map.set(c.dateKey, c);
    return map;
  }, [checkins]);

  const plansByDay = useMemo(() => {
    const map = new Map<DayOfWeekKey, ExercisePlan>();
    for (const p of exercisePlans) map.set(p.dayOfWeek, p);
    return map;
  }, [exercisePlans]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, ExerciseLog>();
    for (const l of exerciseLogs) map.set(l.dateKey, l);
    return map;
  }, [exerciseLogs]);

  const handleQuickWater = async (delta: number) => {
    if (waterBusy) return;
    setErrorMsg(null);
    const current = checkinsByDate.get(todayKey)?.waterGlasses ?? 0;
    const next = Math.max(0, Math.min(LIMITS.WATER_GLASSES_MAX, current + delta));
    if (next === current) return;
    setWaterBusy(true);
    try {
      await setWaterGlassesForDate(uid, todayKey, next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update water intake.');
    } finally {
      setWaterBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          body &amp; rhythm
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
          My Health
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Manual step tracking, hydration logs, weekly exercise planning, and quiet weekly summaries.
        </p>
      </div>

      {/* Notebook sub-tab switcher */}
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] min-w-max"
          role="tablist"
          aria-label="My Health sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab(tab.id);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-medium underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {healthLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-28 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
            <div className="h-28 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
            <div className="h-28 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
          </div>
          <div className="h-64 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <HealthOverviewTab
              todayKey={todayKey}
              profile={profile}
              checkinsByDate={checkinsByDate}
              plansByDay={plansByDay}
              logsByDate={logsByDate}
              onSwitchTab={setActiveTab}
              onQuickWater={handleQuickWater}
              waterBusy={waterBusy}
            />
          )}
          {activeTab === 'steps' && (
            <HealthStepsTab
              uid={uid}
              todayKey={todayKey}
              profile={profile}
              checkinsByDate={checkinsByDate}
              onError={setErrorMsg}
            />
          )}
          {activeTab === 'water' && (
            <HealthWaterTab
              uid={uid}
              todayKey={todayKey}
              profile={profile}
              checkinsByDate={checkinsByDate}
              onNavigate={onNavigate}
              onError={setErrorMsg}
            />
          )}
          {activeTab === 'plan' && (
            <HealthExercisePlanTab
              uid={uid}
              plansByDay={plansByDay}
              initialDay={dateKeyToDayOfWeek(todayKey)}
              onError={setErrorMsg}
            />
          )}
          {activeTab === 'checklist' && (
            <HealthChecklistTab
              uid={uid}
              todayKey={todayKey}
              plansByDay={plansByDay}
              logsByDate={logsByDate}
              onGoToPlan={() => setActiveTab('plan')}
              onError={setErrorMsg}
            />
          )}
          {activeTab === 'weekly' && (
            <HealthWeeklyReportTab
              todayKey={todayKey}
              profile={profile}
              checkinsByDate={checkinsByDate}
              plansByDay={plansByDay}
              logsByDate={logsByDate}
            />
          )}
        </>
      )}
    </div>
  );
}
