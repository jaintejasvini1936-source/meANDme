import type { Timestamp } from 'firebase/firestore';

export type ProgressPeriodTab = 'daily' | 'weekly' | 'monthly' | 'goals' | 'insights';

export interface DailyProgressSummary {
  dateKey: string;
  tasksCompleted: number;
  tasksPending: number;
  tasksTotalDue: number;
  learningMinutes: number;
  learningSessions: number;
  exerciseCompleted: number;
  exercisePartial: number;
  exerciseSkipped: number;
  exerciseMinutes: number;
  exerciseIsRestDay: boolean;
  exerciseHasLog: boolean;
  waterGlasses: number;
  waterMl: number;
  waterTargetGlasses: number;
  steps: number;
  stepGoal: number;
  skincareDue: number;
  skincareCompleted: number;
  skincareLogged: number;
  medsScheduled: number;
  medsTaken: number;
  medsSkipped: number;
  medsPostponed: number;
  medsPending: number;
  emotionMorningDone: boolean;
  emotionEveningDone: boolean;
  emotionPrimaryMorning: string;
  emotionPrimaryEvening: string;
  // Strictly optional boolean completion flag; never contains diary text or title.
  hasDiaryEntry: boolean;
}

export interface ComparisonDelta {
  current: number | null;
  previous: number | null;
  delta: number | null;
  unit: string;
  hasPreviousData: boolean;
}

export interface WeeklyProgressSummary {
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  prevWeekEnd: string;
  tasksDue: number;
  tasksCompleted: number;
  tasksPending: number;
  taskCompletionPct: number | null;
  learningMinutes: number;
  learningSessions: number;
  exerciseSessionsCompleted: number;
  exerciseMinutes: number;
  exerciseDaysLogged: number;
  stepsAvg: number | null;
  stepsDaysLogged: number;
  waterAvgMl: number | null;
  waterAvgGlasses: number | null;
  waterDaysLogged: number;
  skincareDueCount: number;
  skincareCompletedCount: number;
  skincareConsistencyPct: number | null;
  skincareDaysLogged: number;
  medsDueCount: number;
  medsTakenCount: number;
  medsSkippedCount: number;
  medsConsistencyPct: number | null;
  emotionCheckinsCount: number;
  emotionDaysLogged: number;
  emotionConsistencyPct: number;
  dailyBreakdown: Array<{
    dateKey: string;
    label: string;
    tasksCompleted: number;
    tasksDue: number;
    learningHours: number;
    waterMl: number;
    steps: number;
    exerciseMinutes: number;
    emotionCount: number;
  }>;
  comparisons: {
    tasksCompleted: ComparisonDelta;
    learningHours: ComparisonDelta;
    exerciseSessions: ComparisonDelta;
    stepsAvg: ComparisonDelta;
    waterAvgMl: ComparisonDelta;
    emotionCheckins: ComparisonDelta;
  };
}

export interface MonthlyProgressSummary {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  daysInMonth: number;
  tasksDue: number;
  tasksCompleted: number;
  taskCompletionPct: number | null;
  learningMinutes: number;
  learningSessions: number;
  gsocMilestonesCompleted: number;
  gsocMilestonesTotal: number;
  exerciseSessionsCompleted: number;
  exerciseMinutes: number;
  exerciseDaysLogged: number;
  waterDaysLogged: number;
  waterAvgMl: number | null;
  stepsDaysLogged: number;
  stepsAvg: number | null;
  skincareDueCount: number;
  skincareCompletedCount: number;
  skincareConsistencyPct: number | null;
  medsTakenCount: number;
  medsSkippedCount: number;
  medsRecordedCount: number;
  emotionCheckinsCount: number;
  emotionAvgEnergy: number | null;
  moodDistribution: Array<{ mood: string; count: number }>;
  weeklyTrend: Array<{
    weekLabel: string;
    tasksCompleted: number;
    learningHours: number;
    exerciseMinutes: number;
    waterAvgMl: number;
    emotionCheckins: number;
  }>;
  dailyHydration: Array<{
    day: string;
    waterMl: number | null;
    steps: number | null;
  }>;
}

export interface GoalProgressSummary {
  gsocTasksTotal: number;
  gsocTasksCompleted: number;
  gsocTasksPct: number | null;
  milestonesTotal: number;
  milestonesCompleted: number;
  milestonesPct: number | null;
  milestonesList: Array<{
    id: string;
    title: string;
    category: string;
    targetDate: string;
    completed: boolean;
  }>;
  contributionsTotal: number;
  contributionsByStatus: Record<string, number>;
  proposalsTotal: number;
  proposals: Array<{
    id: string;
    title: string;
    organisation: string;
    status: string;
    draftProgress: number;
  }>;
  learningTotalMinutes: number;
  learningSessionsTotal: number;
  uniqueSkills: Array<{ skill: string; minutes: number }>;
  recentLearning: Array<{
    id: string;
    date: string;
    topic: string;
    skill: string;
    minutesSpent: number;
  }>;
}

export interface ProgressInsightDoc {
  id: string;
  ownerId: string;
  period: 'weekly' | 'monthly';
  rangeStart: string;
  rangeEnd: string;
  facts: string[];
  interpretations: string[];
  dismissed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function getProgressInsightId(period: 'weekly' | 'monthly', anchorKey: string): string {
  const safe = anchorKey.replace(/[^a-zA-Z0-9_-]/g, '');
  return `pins_${period}_${safe}`.slice(0, 128);
}
