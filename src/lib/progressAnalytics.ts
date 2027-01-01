/**
 * Progress Analytics Engine (Pure Derivations from Real Saved Records)
 *
 * Principles:
 * - Never invents missing data or treats unlogged days as failures.
 * - Averages steps and water strictly across days where a value was actually logged (> 0).
 * - Never computes arbitrary "productivity scores".
 * - Never reads diary content or text (only accepts optional Set<string> of dateKeys for an opt-in boolean dot).
 */

import { addDaysToDateKey, formatShortDate } from './dateUtils';
import { getMonthBounds } from './calendarProjection';
import type { EmotionCheckin } from '../types/emotions';
import type {
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocProposal,
  GsocTask,
} from '../types/gsoc';
import {
  dateKeyToDayOfWeek,
  getWeekDateKeys,
  getWeekStartMonday,
  type ExerciseLog,
  type ExercisePlan,
} from '../types/health';
import {
  buildScheduledDosesForDate,
  type Medication,
  type MedicationDose,
} from '../types/medications';
import type { DailyCheckin, TaskItem, UserProfile } from '../types/notebook';
import type {
  ComparisonDelta,
  DailyProgressSummary,
  GoalProgressSummary,
  MonthlyProgressSummary,
  WeeklyProgressSummary,
} from '../types/progress';
import {
  getRoutineLogId,
  isStepDueOnDate,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineType,
} from '../types/skincare';

export interface ProgressDataSources {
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
  // Strictly dateKey-only set (never contains content/titles)
  diaryDateKeys: Set<string>;
}

function makeDelta(
  current: number | null,
  previous: number | null,
  hasPreviousData: boolean,
  unit: string
): ComparisonDelta {
  if (!hasPreviousData || current === null || previous === null) {
    return { current, previous: hasPreviousData ? previous : null, delta: null, unit, hasPreviousData };
  }
  const delta = Math.round((current - previous) * 100) / 100;
  return { current, previous, delta, unit, hasPreviousData: true };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function computeDailyProgress(
  src: ProgressDataSources,
  dateKey: string
): DailyProgressSummary {
  const glassSizeMl = src.profile?.glassSizeMl ?? 200;
  const waterTargetGlasses = src.profile?.waterTargetGlasses ?? 8;
  const stepGoal = src.profile?.stepGoal ?? 0;

  const dueTasks = src.tasks.filter((t) => t.dueDate === dateKey);
  const tasksCompleted = dueTasks.filter((t) => t.completed).length;
  const tasksPending = dueTasks.length - tasksCompleted;

  const dayLearn = src.gsocLearningLogs.filter((l) => l.date === dateKey);
  const learningMinutes = dayLearn.reduce((s, l) => s + l.minutesSpent, 0);

  const exLog = src.exerciseLogs.find((l) => l.dateKey === dateKey);
  const exPlan = src.exercisePlans.find((p) => p.dayOfWeek === dateKeyToDayOfWeek(dateKey));
  const exerciseIsRestDay = exLog ? exLog.isRestDay : Boolean(exPlan?.isRestDay);
  const exEntries = exLog?.entries ?? [];
  const exerciseCompleted = exEntries.filter((e) => e.status === 'completed').length;
  const exercisePartial = exEntries.filter((e) => e.status === 'partial').length;
  const exerciseSkipped = exEntries.filter((e) => e.status === 'skipped').length;
  const exerciseMinutes = exEntries.reduce((s, e) => s + (e.actualMinutes || 0), 0);

  const checkin = src.checkins.find((c) => c.dateKey === dateKey);
  const waterGlasses = checkin?.waterGlasses ?? 0;
  const steps = checkin?.steps ?? 0;

  let skincareDue = 0;
  let skincareCompleted = 0;
  let skincareLogged = 0;
  for (const rt of ['am', 'pm', 'haircare'] as const) {
    const dueSteps = (src.skincareRoutines[rt]?.steps ?? []).filter((s) => isStepDueOnDate(s, dateKey));
    if (dueSteps.length === 0) continue;
    skincareDue += 1;
    const log = src.skincareRoutineLogs.find((l) => l.id === getRoutineLogId(rt, dateKey));
    if (log) {
      skincareLogged += 1;
      const done = dueSteps.filter(
        (s) => log.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
      ).length;
      if (done === dueSteps.length) skincareCompleted += 1;
    }
  }

  const doses = buildScheduledDosesForDate(src.uid, src.medications, src.medicationDoses, dateKey);
  const medsTaken = doses.filter((d) => d.status === 'taken').length;
  const medsSkipped = doses.filter((d) => d.status === 'skipped').length;
  const medsPostponed = doses.filter((d) => d.status === 'postponed').length;
  const medsPending = doses.filter((d) => d.status === 'pending').length;

  const morningEmo = src.emotionCheckins.find((c) => c.dateKey === dateKey && c.slot === 'morning');
  const eveningEmo = src.emotionCheckins.find((c) => c.dateKey === dateKey && c.slot === 'evening');

  return {
    dateKey,
    tasksCompleted,
    tasksPending,
    tasksTotalDue: dueTasks.length,
    learningMinutes,
    learningSessions: dayLearn.length,
    exerciseCompleted,
    exercisePartial,
    exerciseSkipped,
    exerciseMinutes,
    exerciseIsRestDay,
    exerciseHasLog: Boolean(exLog),
    waterGlasses,
    waterMl: waterGlasses * glassSizeMl,
    waterTargetGlasses,
    steps,
    stepGoal,
    skincareDue,
    skincareCompleted,
    skincareLogged,
    medsScheduled: doses.length,
    medsTaken,
    medsSkipped,
    medsPostponed,
    medsPending,
    emotionMorningDone: Boolean(morningEmo),
    emotionEveningDone: Boolean(eveningEmo),
    emotionPrimaryMorning: morningEmo?.primaryMood ?? '',
    emotionPrimaryEvening: eveningEmo?.primaryMood ?? '',
    hasDiaryEntry: src.diaryDateKeys.has(dateKey),
  };
}

function aggregateWindowStats(src: ProgressDataSources, dateKeys: string[]) {
  const glassSizeMl = src.profile?.glassSizeMl ?? 200;
  const keySet = new Set(dateKeys);

  let tasksDue = 0;
  let tasksCompleted = 0;
  for (const t of src.tasks) {
    if (t.dueDate && keySet.has(t.dueDate)) {
      tasksDue += 1;
      if (t.completed) tasksCompleted += 1;
    }
  }

  let learningMinutes = 0;
  let learningSessions = 0;
  for (const l of src.gsocLearningLogs) {
    if (keySet.has(l.date)) {
      learningMinutes += l.minutesSpent;
      learningSessions += 1;
    }
  }

  let exerciseSessionsCompleted = 0;
  let exerciseMinutes = 0;
  let exerciseDaysLogged = 0;
  for (const dk of dateKeys) {
    const log = src.exerciseLogs.find((l) => l.dateKey === dk);
    if (!log) continue;
    exerciseDaysLogged += 1;
    const completedAny = log.entries.some((e) => e.status === 'completed');
    if (completedAny) exerciseSessionsCompleted += 1;
    exerciseMinutes += log.entries.reduce((s, e) => s + (e.actualMinutes || 0), 0);
  }

  let stepsTotal = 0;
  let stepsDaysLogged = 0;
  let waterTotalGlasses = 0;
  let waterDaysLogged = 0;
  for (const dk of dateKeys) {
    const c = src.checkins.find((ch) => ch.dateKey === dk);
    if (!c) continue;
    if (c.steps > 0) {
      stepsTotal += c.steps;
      stepsDaysLogged += 1;
    }
    if (c.waterGlasses > 0) {
      waterTotalGlasses += c.waterGlasses;
      waterDaysLogged += 1;
    }
  }

  let skincareDueCount = 0;
  let skincareCompletedCount = 0;
  const skincareDaysSet = new Set<string>();
  for (const dk of dateKeys) {
    for (const rt of ['am', 'pm', 'haircare'] as const) {
      const dueSteps = (src.skincareRoutines[rt]?.steps ?? []).filter((s) => isStepDueOnDate(s, dk));
      if (dueSteps.length === 0) continue;
      const log = src.skincareRoutineLogs.find((l) => l.id === getRoutineLogId(rt, dk));
      // Only treat days up to today or explicitly logged as part of consistency denominator
      if (dk <= src.todayKey || log) {
        skincareDueCount += 1;
      }
      if (log) {
        skincareDaysSet.add(dk);
        const done = dueSteps.filter(
          (s) => log.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
        ).length;
        if (done === dueSteps.length) skincareCompletedCount += 1;
      }
    }
  }

  let medsDueCount = 0;
  let medsTakenCount = 0;
  let medsSkippedCount = 0;
  let medsRecordedCount = 0;
  for (const dk of dateKeys) {
    if (dk > src.todayKey) continue;
    const doses = buildScheduledDosesForDate(src.uid, src.medications, src.medicationDoses, dk);
    for (const d of doses) {
      medsDueCount += 1;
      if (d.status === 'taken') medsTakenCount += 1;
      if (d.status === 'skipped') medsSkippedCount += 1;
      if (d.isPersisted) medsRecordedCount += 1;
    }
  }

  const emoInRange = src.emotionCheckins.filter((c) => keySet.has(c.dateKey));
  const emoDaysSet = new Set(emoInRange.map((c) => c.dateKey));
  const activeElapsedDays = dateKeys.filter((dk) => dk <= src.todayKey).length || 1;

  return {
    tasksDue,
    tasksCompleted,
    tasksPending: tasksDue - tasksCompleted,
    taskCompletionPct: tasksDue > 0 ? Math.round((tasksCompleted / tasksDue) * 100) : null,
    learningMinutes,
    learningHours: round1(learningMinutes / 60),
    learningSessions,
    exerciseSessionsCompleted,
    exerciseMinutes,
    exerciseDaysLogged,
    stepsAvg: stepsDaysLogged > 0 ? Math.round(stepsTotal / stepsDaysLogged) : null,
    stepsDaysLogged,
    waterAvgGlasses: waterDaysLogged > 0 ? round1(waterTotalGlasses / waterDaysLogged) : null,
    waterAvgMl: waterDaysLogged > 0 ? Math.round((waterTotalGlasses / waterDaysLogged) * glassSizeMl) : null,
    waterDaysLogged,
    skincareDueCount,
    skincareCompletedCount,
    skincareConsistencyPct:
      skincareDueCount > 0 ? Math.round((skincareCompletedCount / skincareDueCount) * 100) : null,
    skincareDaysLogged: skincareDaysSet.size,
    medsDueCount,
    medsTakenCount,
    medsSkippedCount,
    medsRecordedCount,
    medsConsistencyPct:
      medsDueCount > 0 ? Math.round((medsTakenCount / medsDueCount) * 100) : null,
    emotionCheckinsCount: emoInRange.length,
    emotionDaysLogged: emoDaysSet.size,
    emotionConsistencyPct: Math.min(100, Math.round((emoInRange.length / (activeElapsedDays * 2)) * 100)),
    emoInRange,
  };
}

export function computeWeeklyProgress(
  src: ProgressDataSources,
  anchorDateKey: string
): WeeklyProgressSummary {
  const weekStart = getWeekStartMonday(anchorDateKey);
  const weekKeys = getWeekDateKeys(weekStart);
  const weekEnd = weekKeys[6];
  const prevWeekStart = addDaysToDateKey(weekStart, -7);
  const prevKeys = getWeekDateKeys(prevWeekStart);
  const prevWeekEnd = prevKeys[6];

  const cur = aggregateWindowStats(src, weekKeys);
  const prev = aggregateWindowStats(src, prevKeys);

  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dailyBreakdown = weekKeys.map((dk, idx) => {
    const d = computeDailyProgress(src, dk);
    return {
      dateKey: dk,
      label: dayNames[idx],
      tasksCompleted: d.tasksCompleted,
      tasksDue: d.tasksTotalDue,
      learningHours: round1(d.learningMinutes / 60),
      waterMl: d.waterMl,
      steps: d.steps,
      exerciseMinutes: d.exerciseMinutes,
      emotionCount: (d.emotionMorningDone ? 1 : 0) + (d.emotionEveningDone ? 1 : 0),
    };
  });

  return {
    weekStart,
    weekEnd,
    prevWeekStart,
    prevWeekEnd,
    tasksDue: cur.tasksDue,
    tasksCompleted: cur.tasksCompleted,
    tasksPending: cur.tasksPending,
    taskCompletionPct: cur.taskCompletionPct,
    learningMinutes: cur.learningMinutes,
    learningSessions: cur.learningSessions,
    exerciseSessionsCompleted: cur.exerciseSessionsCompleted,
    exerciseMinutes: cur.exerciseMinutes,
    exerciseDaysLogged: cur.exerciseDaysLogged,
    stepsAvg: cur.stepsAvg,
    stepsDaysLogged: cur.stepsDaysLogged,
    waterAvgMl: cur.waterAvgMl,
    waterAvgGlasses: cur.waterAvgGlasses,
    waterDaysLogged: cur.waterDaysLogged,
    skincareDueCount: cur.skincareDueCount,
    skincareCompletedCount: cur.skincareCompletedCount,
    skincareConsistencyPct: cur.skincareConsistencyPct,
    skincareDaysLogged: cur.skincareDaysLogged,
    medsDueCount: cur.medsDueCount,
    medsTakenCount: cur.medsTakenCount,
    medsSkippedCount: cur.medsSkippedCount,
    medsConsistencyPct: cur.medsConsistencyPct,
    emotionCheckinsCount: cur.emotionCheckinsCount,
    emotionDaysLogged: cur.emotionDaysLogged,
    emotionConsistencyPct: cur.emotionConsistencyPct,
    dailyBreakdown,
    comparisons: {
      tasksCompleted: makeDelta(cur.tasksCompleted, prev.tasksCompleted, prev.tasksDue > 0, 'tasks'),
      learningHours: makeDelta(cur.learningHours, prev.learningHours, prev.learningSessions > 0, 'h'),
      exerciseSessions: makeDelta(cur.exerciseSessionsCompleted, prev.exerciseSessionsCompleted, prev.exerciseDaysLogged > 0, 'sessions'),
      stepsAvg: makeDelta(cur.stepsAvg, prev.stepsAvg, prev.stepsDaysLogged > 0, 'steps'),
      waterAvgMl: makeDelta(cur.waterAvgMl, prev.waterAvgMl, prev.waterDaysLogged > 0, 'ml'),
      emotionCheckins: makeDelta(cur.emotionCheckinsCount, prev.emotionCheckinsCount, prev.emotionCheckinsCount > 0, 'check-ins'),
    },
  };
}

export function computeMonthlyProgress(
  src: ProgressDataSources,
  monthKey: string
): MonthlyProgressSummary {
  const { startKey, endKey, daysInMonth } = getMonthBounds(monthKey);
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(y, (m || 1) - 1, 1)
  );
  const keys: string[] = [];
  for (let i = 0; i < daysInMonth; i++) {
    keys.push(addDaysToDateKey(startKey, i));
  }
  const agg = aggregateWindowStats(src, keys);
  const glassSizeMl = src.profile?.glassSizeMl ?? 200;

  // Mood counts + avg energy over recorded check-ins
  const moodCounts = new Map<string, number>();
  let energySum = 0;
  for (const c of agg.emoInRange) {
    moodCounts.set(c.primaryMood, (moodCounts.get(c.primaryMood) ?? 0) + 1);
    energySum += c.energyLevel;
  }
  const moodDistribution = Array.from(moodCounts.entries())
    .map(([mood, count]) => ({ mood, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Weekly trend buckets inside month
  const weeklyTrend: MonthlyProgressSummary['weeklyTrend'] = [];
  for (let i = 0; i < keys.length; i += 7) {
    const chunk = keys.slice(i, i + 7);
    const wAgg = aggregateWindowStats(src, chunk);
    weeklyTrend.push({
      weekLabel: `${formatShortDate(chunk[0])}–${formatShortDate(chunk[chunk.length - 1]).split(' ')[1]}`,
      tasksCompleted: wAgg.tasksCompleted,
      learningHours: wAgg.learningHours,
      exerciseMinutes: wAgg.exerciseMinutes,
      waterAvgMl: wAgg.waterAvgMl ?? 0,
      emotionCheckins: wAgg.emotionCheckinsCount,
    });
  }

  const dailyHydration = keys.map((dk) => {
    const c = src.checkins.find((ch) => ch.dateKey === dk);
    return {
      day: dk.slice(8, 10),
      waterMl: c && c.waterGlasses > 0 ? c.waterGlasses * glassSizeMl : null,
      steps: c && c.steps > 0 ? c.steps : null,
    };
  });

  const milestonesCompleted = src.gsocMilestones.filter((ms) => ms.completed).length;

  return {
    monthKey,
    monthLabel,
    daysInMonth,
    tasksDue: agg.tasksDue,
    tasksCompleted: agg.tasksCompleted,
    taskCompletionPct: agg.taskCompletionPct,
    learningMinutes: agg.learningMinutes,
    learningSessions: agg.learningSessions,
    gsocMilestonesCompleted: milestonesCompleted,
    gsocMilestonesTotal: src.gsocMilestones.length,
    exerciseSessionsCompleted: agg.exerciseSessionsCompleted,
    exerciseMinutes: agg.exerciseMinutes,
    exerciseDaysLogged: agg.exerciseDaysLogged,
    waterDaysLogged: agg.waterDaysLogged,
    waterAvgMl: agg.waterAvgMl,
    stepsDaysLogged: agg.stepsDaysLogged,
    stepsAvg: agg.stepsAvg,
    skincareDueCount: agg.skincareDueCount,
    skincareCompletedCount: agg.skincareCompletedCount,
    skincareConsistencyPct: agg.skincareConsistencyPct,
    medsTakenCount: agg.medsTakenCount,
    medsSkippedCount: agg.medsSkippedCount,
    medsRecordedCount: agg.medsRecordedCount,
    emotionCheckinsCount: agg.emotionCheckinsCount,
    emotionAvgEnergy:
      agg.emoInRange.length > 0 ? round1(energySum / agg.emoInRange.length) : null,
    moodDistribution,
    weeklyTrend,
    dailyHydration,
  };
}

export function computeGoalProgress(src: ProgressDataSources): GoalProgressSummary {
  const gsocTasksCompleted = src.gsocTasks.filter((t) => t.completed).length;
  const gsocTasksTotal = src.gsocTasks.length;
  const milestonesCompleted = src.gsocMilestones.filter((m) => m.completed).length;
  const milestonesTotal = src.gsocMilestones.length;

  const contributionsByStatus: Record<string, number> = {};
  for (const c of src.gsocContributions) {
    contributionsByStatus[c.status] = (contributionsByStatus[c.status] ?? 0) + 1;
  }

  const skillMinutes = new Map<string, number>();
  let learningTotalMinutes = 0;
  for (const log of src.gsocLearningLogs) {
    learningTotalMinutes += log.minutesSpent;
    const key = log.skill || 'General';
    skillMinutes.set(key, (skillMinutes.get(key) ?? 0) + log.minutesSpent);
  }

  const uniqueSkills = Array.from(skillMinutes.entries())
    .map(([skill, minutes]) => ({ skill, minutes }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 10);

  const recentLearning = [...src.gsocLearningLogs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6)
    .map((l) => ({
      id: l.id,
      date: l.date,
      topic: l.topic,
      skill: l.skill,
      minutesSpent: l.minutesSpent,
    }));

  const milestonesList = [...src.gsocMilestones]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m) => ({
      id: m.id,
      title: m.title,
      category: m.category,
      targetDate: m.targetDate,
      completed: m.completed,
    }));

  const proposals = src.gsocProposals.map((p) => ({
    id: p.id,
    title: p.title,
    organisation: p.organisation,
    status: p.status,
    draftProgress: p.draftProgress,
  }));

  return {
    gsocTasksTotal,
    gsocTasksCompleted,
    gsocTasksPct: gsocTasksTotal > 0 ? Math.round((gsocTasksCompleted / gsocTasksTotal) * 100) : null,
    milestonesTotal,
    milestonesCompleted,
    milestonesPct: milestonesTotal > 0 ? Math.round((milestonesCompleted / milestonesTotal) * 100) : null,
    milestonesList,
    contributionsTotal: src.gsocContributions.length,
    contributionsByStatus,
    proposalsTotal: src.gsocProposals.length,
    proposals,
    learningTotalMinutes,
    learningSessionsTotal: src.gsocLearningLogs.length,
    uniqueSkills,
    recentLearning,
  };
}
