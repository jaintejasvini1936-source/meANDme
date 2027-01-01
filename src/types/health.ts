import type { Timestamp } from 'firebase/firestore';

export type DayOfWeekKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type ExerciseCategory =
  | 'strength'
  | 'cardio'
  | 'walking'
  | 'yoga'
  | 'stretching'
  | 'mobility'
  | 'custom';

export type ExerciseCompletionStatus = 'pending' | 'completed' | 'partial' | 'skipped';

export type HealthTabId =
  | 'overview'
  | 'steps'
  | 'water'
  | 'plan'
  | 'checklist'
  | 'weekly';

export const HEALTH_LIMITS = {
  EXERCISE_NAME_MAX: 120,
  EXERCISE_NOTES_MAX: 500,
  DAY_NOTES_MAX: 500,
  REPS_MAX_LEN: 40,
  PLANNED_MINUTES_MAX: 360,
  ACTUAL_MINUTES_MAX: 480,
  SETS_MAX: 50,
  EXERCISES_PER_DAY_MAX: 25,
  LOG_ENTRIES_MAX: 30,
  STEP_GOAL_MAX: 100000,
} as const;

export const DAYS_OF_WEEK: readonly {
  key: DayOfWeekKey;
  label: string;
  short: string;
  jsDay: number; // 0 = Sun, 1 = Mon, ...
}[] = [
  { key: 'mon', label: 'Monday', short: 'Mon', jsDay: 1 },
  { key: 'tue', label: 'Tuesday', short: 'Tue', jsDay: 2 },
  { key: 'wed', label: 'Wednesday', short: 'Wed', jsDay: 3 },
  { key: 'thu', label: 'Thursday', short: 'Thu', jsDay: 4 },
  { key: 'fri', label: 'Friday', short: 'Fri', jsDay: 5 },
  { key: 'sat', label: 'Saturday', short: 'Sat', jsDay: 6 },
  { key: 'sun', label: 'Sunday', short: 'Sun', jsDay: 0 },
];

export const EXERCISE_CATEGORIES: readonly {
  value: ExerciseCategory;
  label: string;
}[] = [
  { value: 'strength', label: 'Strength training' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'walking', label: 'Walking' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'stretching', label: 'Stretching' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'custom', label: 'Custom exercise' },
];

export const CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  strength: 'Strength training',
  cardio: 'Cardio',
  walking: 'Walking',
  yoga: 'Yoga',
  stretching: 'Stretching',
  mobility: 'Mobility',
  custom: 'Custom',
};

export const STATUS_LABEL: Record<ExerciseCompletionStatus, string> = {
  pending: 'Not logged yet',
  completed: 'Completed',
  partial: 'Partially completed',
  skipped: 'Skipped',
};

export interface PlannedExercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  plannedMinutes: number;
  plannedSets: number;
  plannedReps: string;
  notes: string;
}

export interface ExercisePlan {
  ownerId: string;
  dayOfWeek: DayOfWeekKey;
  isRestDay: boolean;
  dayNotes: string;
  exercises: PlannedExercise[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExerciseLogEntry {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  plannedMinutes: number;
  plannedSets: number;
  plannedReps: string;
  status: ExerciseCompletionStatus;
  actualMinutes: number;
  completedSets: number;
  completedReps: string;
  notes: string;
}

export interface ExerciseLog {
  ownerId: string;
  dateKey: string;
  isRestDay: boolean;
  entries: ExerciseLogEntry[];
  dayNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function dateKeyToDayOfWeek(dateKey: string): DayOfWeekKey {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const date = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = date.getDay();
  return DAYS_OF_WEEK.find((day) => day.jsDay === jsDay)?.key ?? 'mon';
}

export function getDayLabel(key: DayOfWeekKey): string {
  return DAYS_OF_WEEK.find((d) => d.key === key)?.label ?? key;
}

export function getDayShort(key: DayOfWeekKey): string {
  return DAYS_OF_WEEK.find((d) => d.key === key)?.short ?? key;
}

/** Returns YYYY-MM-DD for the Monday of the week containing dateKey. */
export function getWeekStartMonday(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const diff = (dt.getDay() + 6) % 7; // Mon=0, ..., Sun=6
  dt.setDate(dt.getDate() - diff);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getWeekDateKeys(weekStartMonday: string): string[] {
  const [y, m, d] = weekStartMonday.split('-').map((n) => Number.parseInt(n, 10));
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(y, (m || 1) - 1, d + i);
    const ny = dt.getFullYear();
    const nm = String(dt.getMonth() + 1).padStart(2, '0');
    const nd = String(dt.getDate()).padStart(2, '0');
    keys.push(`${ny}-${nm}-${nd}`);
  }
  return keys;
}

export function formatLitres(ml: number): string {
  if (ml <= 0) return '0.0 L';
  return `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
}

/** Merges saved daily log entries with the weekday exercise plan without losing history. */
export function buildEffectiveChecklistEntries(
  plan: ExercisePlan | undefined,
  log: ExerciseLog | undefined
): ExerciseLogEntry[] {
  const loggedById = new Map<string, ExerciseLogEntry>();
  if (log) {
    for (const entry of log.entries) {
      loggedById.set(entry.exerciseId, entry);
    }
  }

  const result: ExerciseLogEntry[] = [];
  const usedIds = new Set<string>();

  if (plan && !plan.isRestDay) {
    for (const ex of plan.exercises) {
      const existing = loggedById.get(ex.id);
      usedIds.add(ex.id);
      if (existing) {
        result.push(existing);
      } else {
        result.push({
          exerciseId: ex.id,
          name: ex.name,
          category: ex.category,
          plannedMinutes: ex.plannedMinutes,
          plannedSets: ex.plannedSets,
          plannedReps: ex.plannedReps,
          status: 'pending',
          actualMinutes: 0,
          completedSets: 0,
          completedReps: '',
          notes: '',
        });
      }
    }
  }

  // Keep any historically logged exercises that were later removed from the plan
  if (log) {
    for (const entry of log.entries) {
      if (!usedIds.has(entry.exerciseId)) {
        result.push(entry);
      }
    }
  }

  return result;
}
