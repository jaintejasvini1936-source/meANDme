import type { Timestamp } from 'firebase/firestore';

export type NavSectionId =
  | 'my-day'
  | 'my-goals'
  | 'my-health'
  | 'my-medications'
  | 'my-skincare'
  | 'my-emotions'
  | 'my-diary'
  | 'my-calendar'
  | 'my-progress'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type TaskPriority = 'high' | 'medium' | 'low';

export type TaskCategory =
  | 'Personal'
  | 'GSoC 2027'
  | 'Learning'
  | 'Health'
  | 'Home'
  | 'Errands'
  | 'Other';

export type TaskRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly';

export type MoodOption =
  | ''
  | 'Calm'
  | 'Hopeful'
  | 'Focused'
  | 'Grateful'
  | 'Neutral'
  | 'Tired'
  | 'Reflective'
  | 'Overwhelmed';

// Validation constants mirrored verbatim from firebase-blueprint.json
export const LIMITS = {
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 200,
  TIMEZONE_MAX: 80,
  WATER_TARGET_MIN: 1,
  WATER_TARGET_MAX: 30,
  GLASS_SIZE_MIN: 50,
  GLASS_SIZE_MAX: 1000,
  WATER_GLASSES_MAX: 60,
  STEPS_MAX: 200000,
  TASK_TITLE_MIN: 1,
  TASK_TITLE_MAX: 160,
  TASK_NOTES_MAX: 2000,
  MOOD_NOTE_MAX: 500,
  ENERGY_MAX: 5,
  TOP_PRIORITIES_MAX: 3,
} as const;

export const TASK_CATEGORIES: readonly TaskCategory[] = [
  'Personal',
  'GSoC 2027',
  'Learning',
  'Health',
  'Home',
  'Errands',
  'Other',
];

export const TASK_PRIORITIES: readonly TaskPriority[] = ['high', 'medium', 'low'];

export const TASK_RECURRENCES: readonly { value: TaskRecurrence; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
];

export const MOOD_OPTIONS: readonly Exclude<MoodOption, ''>[] = [
  'Calm',
  'Hopeful',
  'Focused',
  'Grateful',
  'Neutral',
  'Tired',
  'Reflective',
  'Overwhelmed',
];

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  theme: ThemeMode;
  waterTargetGlasses: number;
  glassSizeMl: number;
  timezone: string;
  sampleDataSeeded: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  isTopPriority: boolean;
  category: TaskCategory;
  dueDate: string; // YYYY-MM-DD or ''
  reminderTime: string; // HH:mm or ''
  recurrence: TaskRecurrence;
  completed: boolean;
  completedAt: Timestamp | null;
  isSample: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskDraftInput {
  title: string;
  notes: string;
  priority: TaskPriority;
  isTopPriority: boolean;
  category: TaskCategory;
  dueDate: string;
  reminderTime: string;
  recurrence: TaskRecurrence;
}

export interface DailyCheckin {
  ownerId: string;
  dateKey: string; // YYYY-MM-DD
  mood: MoodOption;
  moodNote: string;
  energyLevel: number; // 0 (unset) to 5
  waterGlasses: number;
  steps: number;
  isSample: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NavItemDefinition {
  id: NavSectionId;
  label: string;
  phase: number;
  isLive: boolean;
  subtitle: string;
}

export const NAV_ITEMS: readonly NavItemDefinition[] = [
  { id: 'my-day', label: 'My Day', phase: 1, isLive: true, subtitle: 'Priorities, tasks & morning page' },
  { id: 'my-goals', label: 'My Goals', phase: 2, isLive: false, subtitle: 'GSoC 2027, DSA & extra learning' },
  { id: 'my-health', label: 'My Health', phase: 3, isLive: false, subtitle: 'Steps, water & exercise planner' },
  { id: 'my-medications', label: 'My Medications', phase: 4, isLive: false, subtitle: 'Schedules, doses & reminders' },
  { id: 'my-skincare', label: 'My Skincare', phase: 5, isLive: false, subtitle: 'Inventory & routine builder' },
  { id: 'my-emotions', label: 'My Emotions', phase: 6, isLive: false, subtitle: 'Check-ins & weekly patterns' },
  { id: 'my-diary', label: 'My Diary', phase: 6, isLive: false, subtitle: 'Encrypted private journal' },
  { id: 'my-calendar', label: 'My Calendar', phase: 7, isLive: false, subtitle: 'Unified schedule view' },
  { id: 'my-progress', label: 'My Progress', phase: 7, isLive: false, subtitle: 'Analytics & nightly summary' },
  { id: 'settings', label: 'Settings', phase: 1, isLive: true, subtitle: 'Preferences, export & account' },
];
