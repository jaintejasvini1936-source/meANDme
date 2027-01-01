import type { DateFormatOption, TaskRecurrence, TimeFormatOption } from '../types/notebook';

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getLocalDateKey(date: Date = new Date(), timeZone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || getBrowserTimezone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getLocalHour(timeZone?: string): number {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || getBrowserTimezone(),
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const h = Number.parseInt(hourStr, 10);
    return Number.isNaN(h) ? new Date().getHours() : h % 24;
  } catch {
    return new Date().getHours();
  }
}

export function getGreeting(name: string, timeZone?: string): string {
  const hour = getLocalHour(timeZone);
  const firstName = name.trim().split(/\s+/)[0] || 'Friend';
  if (hour < 5) return `Quiet night, ${firstName}`;
  if (hour < 12) return `Good morning, ${firstName}`;
  if (hour < 17) return `Good afternoon, ${firstName}`;
  if (hour < 21) return `Good evening, ${firstName}`;
  return `Winding down, ${firstName}`;
}

export function formatLongDate(date: Date = new Date(), timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || getBrowserTimezone(),
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatShortDate(dateKey: string): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatRelativeDate(dateKey: string, todayKey: string): string {
  if (!dateKey) return '';
  if (dateKey === todayKey) return 'Today';
  const [ty, tm, td] = todayKey.split('-').map((n) => Number.parseInt(n, 10));
  const [dy, dm, dd] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const today = new Date(ty, tm - 1, td);
  const target = new Date(dy, dm - 1, dd);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays < -1) return `${Math.abs(diffDays)}d overdue`;
  if (diffDays <= 6) {
    return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(target);
  }
  return formatShortDate(dateKey);
}

export function formatTime12Hour(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function formatTimeByPref(hhmm: string, timeFormat: TimeFormatOption = '12h'): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  return timeFormat === '24h' ? hhmm : formatTime12Hour(hhmm);
}

export function formatDateByPref(
  dateKey: string,
  dateFormat: DateFormatOption = 'MMM D, YYYY'
): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-');
  if (dateFormat === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  if (dateFormat === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
  if (dateFormat === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  const date = new Date(Number.parseInt(y, 10), Number.parseInt(m, 10) - 1, Number.parseInt(d, 10));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function getNextOccurrenceDate(baseDateKey: string, recurrence: TaskRecurrence): string {
  const startKey = /^\d{4}-\d{2}-\d{2}$/.test(baseDateKey) ? baseDateKey : getLocalDateKey();
  const [y, m, d] = startKey.split('-').map((n) => Number.parseInt(n, 10));
  const next = new Date(y, m - 1, d);
  if (recurrence === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (recurrence === 'weekdays') {
    next.setDate(next.getDate() + 1);
    while (next.getDay() === 0 || next.getDay() === 6) {
      next.setDate(next.getDate() + 1);
    }
  } else if (recurrence === 'weekly') {
    next.setDate(next.getDate() + 7);
  }
  const ny = next.getFullYear();
  const nm = String(next.getMonth() + 1).padStart(2, '0');
  const nd = String(next.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const next = new Date(y, m - 1, d);
  next.setDate(next.getDate() + days);
  const ny = next.getFullYear();
  const nm = String(next.getMonth() + 1).padStart(2, '0');
  const nd = String(next.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export const COMMON_TIMEZONES: readonly string[] = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
];
