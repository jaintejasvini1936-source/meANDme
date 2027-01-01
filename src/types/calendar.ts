import type { Timestamp } from 'firebase/firestore';
import type { NavSectionId } from './notebook';

export type CalendarViewMode = 'month' | 'week' | 'day';

export type CalendarFilterCategory =
  | 'gsoc'
  | 'learning'
  | 'health'
  | 'medication'
  | 'skincare'
  | 'emotions'
  | 'personal';

export type PersonalEventCategory =
  | 'Personal'
  | 'GSoC'
  | 'Learning'
  | 'Health'
  | 'Deadline'
  | 'Diary Reminder'
  | 'Other';

export type CalendarEventRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export const CALENDAR_LIMITS = {
  TITLE_MAX: 160,
  DESCRIPTION_MAX: 1000,
  NOTES_MAX: 1500,
} as const;

export const CALENDAR_FILTER_CATEGORIES: readonly {
  id: CalendarFilterCategory;
  label: string;
  accentVar: string;
  softBg: string;
}[] = [
  { id: 'gsoc', label: 'GSoC', accentVar: 'var(--accent-coffee)', softBg: 'rgba(164, 123, 85, 0.14)' },
  { id: 'learning', label: 'Learning', accentVar: '#6C7C89', softBg: 'rgba(108, 124, 137, 0.14)' },
  { id: 'health', label: 'Health', accentVar: 'var(--accent-olive)', softBg: 'rgba(119, 122, 90, 0.14)' },
  { id: 'medication', label: 'Medication', accentVar: '#9B6B5B', softBg: 'rgba(155, 107, 91, 0.14)' },
  { id: 'skincare', label: 'Skincare', accentVar: '#9A8463', softBg: 'rgba(154, 132, 99, 0.14)' },
  { id: 'emotions', label: 'Emotions', accentVar: '#7F6A7E', softBg: 'rgba(127, 106, 126, 0.14)' },
  { id: 'personal', label: 'Personal', accentVar: '#49372B', softBg: 'rgba(73, 55, 43, 0.12)' },
];

export const PERSONAL_EVENT_CATEGORIES: readonly PersonalEventCategory[] = [
  'Personal',
  'Deadline',
  'GSoC',
  'Learning',
  'Health',
  'Diary Reminder',
  'Other',
];

export const EVENT_RECURRENCES: readonly { value: CalendarEventRecurrence; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays (Mon–Fri)' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export const REMINDER_OFFSET_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'At event time' },
  { value: 5, label: '5 minutes before' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
];

/** Stored in /users/{uid}/calendarEvents/{eventId} — independent personal events only. */
export interface PersonalCalendarEvent {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  dateKey: string; // YYYY-MM-DD (start date for recurring)
  startTime: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  category: PersonalEventCategory;
  reminderEnabled: boolean;
  reminderMinutesBefore: number; // 0..60
  recurrence: CalendarEventRecurrence;
  notes: string;
  completed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PersonalCalendarEventDraft {
  title: string;
  description: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  category: PersonalEventCategory;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  recurrence: CalendarEventRecurrence;
  notes: string;
  completed: boolean;
}

export type CalendarEventSource =
  | 'personal'
  | 'task'
  | 'gsoc-task'
  | 'gsoc-milestone'
  | 'learning-log'
  | 'exercise-plan'
  | 'exercise-log'
  | 'medication-dose'
  | 'skincare-routine'
  | 'emotion-checkin'
  | 'emotion-placeholder'
  | 'diary-reminder';

export interface CalendarEventItem {
  id: string;
  source: CalendarEventSource;
  sourceRecordId?: string;
  title: string;
  dateKey: string; // YYYY-MM-DD
  startTime: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  category: CalendarFilterCategory;
  categoryLabel: string;
  description: string;
  status: 'completed' | 'partial' | 'pending' | 'skipped' | 'scheduled' | 'rest';
  statusLabel: string;
  isOverdue: boolean;
  isRestDay: boolean;
  isDeadline: boolean;
  isUpcoming: boolean;
  isEditableDirectly: boolean; // true ONLY for source === 'personal'
  personalEvent?: PersonalCalendarEvent;
  targetSection: NavSectionId;
  targetLabel: string;
}

export function getCategoryMeta(cat: CalendarFilterCategory) {
  return CALENDAR_FILTER_CATEGORIES.find((c) => c.id === cat) ?? CALENDAR_FILTER_CATEGORIES[6];
}

export function mapPersonalCategoryToFilter(cat: PersonalEventCategory): CalendarFilterCategory {
  if (cat === 'GSoC') return 'gsoc';
  if (cat === 'Learning') return 'learning';
  if (cat === 'Health') return 'health';
  return 'personal';
}
