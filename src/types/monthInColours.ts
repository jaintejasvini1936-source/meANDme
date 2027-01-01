import type { EmotionCheckin } from './emotions';
import type { ExerciseLogEntry } from './health';
import type { MedicationDose } from './medications';
import type { NavSectionId } from './notebook';
import type { SkincareRoutineType, SkincareStepResult } from './skincare';

export type MoodColorMap = Record<string, string>;

/**
 * Default playful journal palette for moods (exact user-specified mapping first,
 * plus harmonious defaults for additional moods used elsewhere in meandme.).
 */
export const DEFAULT_MOOD_COLORS: Readonly<MoodColorMap> = {
  Happy: '#F8D86A', // butter yellow
  Calm: '#9BBE91', // sage green
  Excited: '#FF6B62', // tomato coral
  Sad: '#7DA2C8', // muted blue
  Anxious: '#B9A1DC', // lavender
  Angry: '#C94740', // deep coral
  Tired: '#ADA7B5', // muted grey
  Grateful: '#F2B2C2', // soft pink
  // Additional moods from existing My Emotions & My Day records
  Motivated: '#5267D8', // cobalt blue
  Neutral: '#D9D2C5', // warm stone
  Overwhelmed: '#9A78C4', // deeper lavender
  Frustrated: '#D95D52', // warm deep coral
  Lonely: '#6E85A6', // slate blue
  Confused: '#E0C88F', // soft ochre
  Hopeful: '#F6E19C', // light butter
  Focused: '#6B7FD7', // soft cobalt
  Reflective: '#C9B5E2', // pale lavender
  Other: '#C4BBB0', // taupe
};

/** Primary mood options highlighted in the colour customiser and legend. */
export const FEATURED_MOOD_LEGEND: readonly string[] = [
  'Happy',
  'Calm',
  'Excited',
  'Sad',
  'Anxious',
  'Angry',
  'Tired',
  'Grateful',
];

/** Curated swatch palette for easy one-tap customisation. */
export const MOOD_COLOR_SWATCHES: readonly string[] = [
  '#F8D86A',
  '#F8E9C8',
  '#9BBE91',
  '#74A46B',
  '#FF6B62',
  '#C94740',
  '#F2B2C2',
  '#B9A1DC',
  '#8D74B8',
  '#5267D8',
  '#7DA2C8',
  '#8CC2C4',
  '#E0A458',
  '#ADA7B5',
  '#D9D2C5',
  '#6E85A6',
];

export const STATUS_COLORS = {
  exercise: {
    completed: '#7DA873',
    partial: '#F6D56E',
    skipped: '#B8B2BF',
    rest: '#E9E2D4',
    unlogged: 'transparent',
  },
  medication: {
    allTaken: '#7DA873',
    partial: '#F6D56E',
    missed: '#FF6B62',
    skipped: '#B8B2BF',
    none: 'transparent',
  },
  skincare: {
    completed: '#FF6B62',
    partial: '#F6D56E',
    skipped: '#B8B2BF',
    unlogged: 'transparent',
  },
  water: {
    none: 'transparent',
    low: '#DCE4FA',
    mid: '#A3B6EF',
    high: '#7389E1',
    full: '#5267D8',
  },
  steps: {
    none: 'transparent',
    loggedNoGoal: '#B8D4B0',
    low: '#D8E8D3',
    mid: '#B0D0A7',
    high: '#86B37C',
    full: '#57874D',
  },
} as const;

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

export function resolveMoodColor(mood: string, customColors?: MoodColorMap): string {
  if (customColors && isValidHexColor(customColors[mood])) {
    return customColors[mood];
  }
  return DEFAULT_MOOD_COLORS[mood] ?? DEFAULT_MOOD_COLORS.Other;
}

export function mergeMoodColors(customColors?: MoodColorMap): MoodColorMap {
  const merged: MoodColorMap = { ...DEFAULT_MOOD_COLORS };
  if (!customColors) return merged;
  for (const [k, v] of Object.entries(customColors)) {
    if (isValidHexColor(v)) {
      merged[k] = v;
    }
  }
  return merged;
}

export function sanitizeMoodColorMap(raw: unknown): MoodColorMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: MoodColorMap = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (result && Object.keys(result).length >= 20) break;
    const cleanKey = key.trim().slice(0, 32);
    if (cleanKey && isValidHexColor(value)) {
      result[cleanKey] = value.toUpperCase();
    }
  }
  return result;
}

export type ExerciseDayStatus = 'completed' | 'partial' | 'skipped' | 'rest' | 'unlogged';
export type MedicationDayStatus = 'all-taken' | 'partial' | 'missed' | 'skipped' | 'none';
export type SkincareDayStatus = 'completed' | 'partial' | 'skipped' | 'unlogged';

export interface MoodDayCell {
  dateKey: string;
  dayNumber: number;
  hasEntry: boolean;
  primaryMood: string;
  primaryColor: string;
  secondaryMood: string;
  secondaryColor: string;
  checkInCount: number;
  morningEntry: EmotionCheckin | null;
  eveningEntry: EmotionCheckin | null;
  legacyMood: string; // from Phase 1 dailyCheckins.mood when emotionCheckins is absent
  legacyMoodNote: string;
  legacyEnergy: number;
  isFuture: boolean;
}

export interface ExerciseDayCell {
  dateKey: string;
  dayNumber: number;
  status: ExerciseDayStatus;
  color: string;
  completedCount: number;
  partialCount: number;
  skippedCount: number;
  totalCount: number;
  isRestDay: boolean;
  entries: ExerciseLogEntry[];
  dayNotes: string;
  isFuture: boolean;
}

export interface MedicationDayCell {
  dateKey: string;
  dayNumber: number;
  status: MedicationDayStatus;
  color: string;
  scheduledCount: number;
  takenCount: number;
  skippedCount: number;
  missedCount: number;
  pendingCount: number;
  doses: MedicationDose[];
  isFuture: boolean;
}

export interface MedicationMonthRow {
  medicationId: string;
  medicationName: string;
  dosageLabel: string;
  scheduledTimesCount: number;
  cells: MedicationDayCell[];
  takenDoses: number;
  applicableDoses: number;
  adherencePct: number | null;
}

export interface SkincareDayCell {
  dateKey: string;
  dayNumber: number;
  routineType: SkincareRoutineType;
  status: SkincareDayStatus;
  color: string;
  completedCount: number;
  skippedCount: number;
  dueCount: number;
  washDay: boolean;
  observations: string;
  stepResults: SkincareStepResult[];
  isFuture: boolean;
}

export interface SkincareMonthRow {
  routineType: SkincareRoutineType;
  label: string;
  cells: SkincareDayCell[];
  completedDays: number;
  loggedDays: number;
  completionPct: number | null;
}

export interface WaterDayCell {
  dateKey: string;
  dayNumber: number;
  glasses: number;
  ml: number;
  targetMl: number;
  pct: number;
  color: string;
  isLogged: boolean;
  isFuture: boolean;
}

export interface StepsDayCell {
  dateKey: string;
  dayNumber: number;
  steps: number;
  goal: number;
  pct: number | null;
  color: string;
  isLogged: boolean;
  isFuture: boolean;
}

export interface MoodDistributionItem {
  mood: string;
  color: string;
  count: number;
  pct: number;
}

export interface MonthSummaryStats {
  daysInMonth: number;
  elapsedDays: number;
  daysWithAnyRecord: number;
  daysWithNoRecords: number;
  moodDistribution: MoodDistributionItem[];
  moodLoggedDays: number;
  exerciseCompletedDays: number;
  exerciseLoggedDays: number;
  exerciseRatePct: number | null;
  medicationTakenDoses: number;
  medicationApplicableDoses: number;
  medicationAdherencePct: number | null;
  skincareCompletedRows: number;
  skincareLoggedRows: number;
  skincareRatePct: number | null;
  waterTargetDays: number;
  waterLoggedDays: number;
  waterRatePct: number | null;
  waterAvgMl: number | null;
  stepsGoalDays: number;
  stepsLoggedDays: number;
  stepsGoalRatePct: number | null;
  stepsAvg: number | null;
  hasStepGoal: boolean;
}

export interface MonthColoursInspectorPayload {
  kind: 'mood' | 'exercise' | 'medication' | 'skincare' | 'water' | 'steps';
  dateKey: string;
  sourceLabel: string;
  sourceSection: NavSectionId;
  moodCell?: MoodDayCell;
  exerciseCell?: ExerciseDayCell;
  medicationCell?: MedicationDayCell;
  medicationName?: string;
  skincareCell?: SkincareDayCell;
  skincareLabel?: string;
  waterCell?: WaterDayCell;
  stepsCell?: StepsDayCell;
}
