import type { Timestamp } from 'firebase/firestore';
import type { DayOfWeekKey } from './health';
import { dateKeyToDayOfWeek } from './health';

export type MedicationFrequency = 'daily' | 'specific-days' | 'weekly' | 'custom';
export type MedicationStatus = 'active' | 'paused';
export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'postponed';
export type DayPeriodKey = 'morning' | 'afternoon' | 'evening' | 'night';
export type MedTabId = 'schedule' | 'medications' | 'history' | 'reminders';

export const MED_LIMITS = {
  NAME_MAX: 120,
  DOSAGE_MAX: 40,
  UNIT_MAX: 30,
  INSTRUCTIONS_MAX: 500,
  DOCTOR_MAX: 120,
  NOTES_MAX: 1000,
  DOSE_NOTES_MAX: 500,
  SKIP_REASON_MAX: 300,
  TIMES_PER_MED_MAX: 8,
  INTERVAL_MIN: 1,
  INTERVAL_MAX: 90,
} as const;

export const DOSAGE_UNIT_PRESETS: readonly string[] = [
  'mg',
  'mcg',
  'g',
  'ml',
  'tablet',
  'capsule',
  'drop',
  'puff',
  'unit',
  'IU',
];

export const FREQUENCY_OPTIONS: readonly { value: MedicationFrequency; label: string; hint: string }[] = [
  { value: 'daily', label: 'Daily', hint: 'Every day at your scheduled times' },
  { value: 'specific-days', label: 'Specific days', hint: 'Selected days of the week' },
  { value: 'weekly', label: 'Weekly', hint: 'Once a week on chosen day(s)' },
  { value: 'custom', label: 'Custom interval', hint: 'Every N days from start date' },
];

export const DOSE_STATUS_LABEL: Record<DoseStatus, string> = {
  pending: 'Pending',
  taken: 'Taken',
  skipped: 'Skipped',
  postponed: 'Reminder postponed',
};

export const DAY_PERIODS: readonly { key: DayPeriodKey; label: string; range: string }[] = [
  { key: 'morning', label: 'Morning', range: '5:00 AM – 11:59 AM' },
  { key: 'afternoon', label: 'Afternoon', range: '12:00 PM – 4:59 PM' },
  { key: 'evening', label: 'Evening', range: '5:00 PM – 8:59 PM' },
  { key: 'night', label: 'Night', range: '9:00 PM – 4:59 AM' },
];

export interface Medication {
  id: string;
  ownerId: string;
  name: string;
  dosage: string;
  dosageUnit: string;
  instructions: string; // user-entered medical instructions
  frequency: MedicationFrequency;
  daysOfWeek: DayOfWeekKey[];
  intervalDays: number;
  scheduledTimes: string[]; // sorted unique HH:mm
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD or ''
  prescribingDoctor: string;
  notes: string; // personal notes (kept distinct from instructions)
  status: MedicationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MedicationDose {
  id: string;
  ownerId: string;
  medicationId: string;
  medicationName: string;
  dosageLabel: string;
  instructionsSnapshot: string;
  dateKey: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  reminderTime: string; // HH:mm or '' (postponed target time)
  status: DoseStatus;
  actualTakenTime: string; // HH:mm or ''
  takenAt: Timestamp | null;
  skipReason: string;
  notes: string;
  isPersisted: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function buildDoseId(medicationId: string, dateKey: string, scheduledTime: string): string {
  const safeMed = medicationId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const safeTime = scheduledTime.replace(':', '');
  return `dose_${safeMed}_${dateKey}_${safeTime}`.slice(0, 128);
}

export function getLocalTimeHHMM(date: Date = new Date(), timeZone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const rawH = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const h = String(Number.parseInt(rawH, 10) % 24).padStart(2, '0');
    return `${h}:${m}`;
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function getDayPeriod(hhmm: string): DayPeriodKey {
  const h = Number.parseInt(hhmm.split(':')[0] || '0', 10);
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

export function diffDaysBetweenDateKeys(startKey: string, targetKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map((n) => Number.parseInt(n, 10));
  const [ty, tm, td] = targetKey.split('-').map((n) => Number.parseInt(n, 10));
  const start = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const target = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((target - start) / (1000 * 60 * 60 * 24));
}

export function isMedicationDueOnDate(med: Medication, dateKey: string): boolean {
  if (med.status !== 'active') return false;
  if (!med.startDate || dateKey < med.startDate) return false;
  if (med.endDate && dateKey > med.endDate) return false;

  if (med.frequency === 'daily') return true;

  if (med.frequency === 'specific-days' || med.frequency === 'weekly') {
    const dow = dateKeyToDayOfWeek(dateKey);
    if (med.daysOfWeek.length === 0) {
      return dow === dateKeyToDayOfWeek(med.startDate);
    }
    return med.daysOfWeek.includes(dow);
  }

  if (med.frequency === 'custom') {
    const interval = Math.max(1, med.intervalDays || 1);
    const diff = diffDaysBetweenDateKeys(med.startDate, dateKey);
    return diff >= 0 && diff % interval === 0;
  }

  return false;
}

/**
 * Combines persisted dose records with active medication schedules for a given date.
 * Never creates duplicate doses and never auto-marks missed doses as taken.
 */
export function buildScheduledDosesForDate(
  uid: string,
  medications: Medication[],
  persistedDoses: MedicationDose[],
  dateKey: string
): MedicationDose[] {
  const byId = new Map<string, MedicationDose>();
  const result: MedicationDose[] = [];

  for (const d of persistedDoses) {
    if (d.dateKey === dateKey) {
      byId.set(d.id, d);
    }
  }

  const usedIds = new Set<string>();

  for (const med of medications) {
    if (!isMedicationDueOnDate(med, dateKey)) continue;
    const dosageLabel = `${med.dosage} ${med.dosageUnit}`.trim();
    for (const time of med.scheduledTimes) {
      if (!/^\d{2}:\d{2}$/.test(time)) continue;
      const doseId = buildDoseId(med.id, dateKey, time);
      if (usedIds.has(doseId)) continue;
      usedIds.add(doseId);

      const saved = byId.get(doseId);
      if (saved) {
        result.push(saved);
      } else {
        result.push({
          id: doseId,
          ownerId: uid,
          medicationId: med.id,
          medicationName: med.name,
          dosageLabel,
          instructionsSnapshot: med.instructions,
          dateKey,
          scheduledTime: time,
          reminderTime: '',
          status: 'pending',
          actualTakenTime: '',
          takenAt: null,
          skipReason: '',
          notes: '',
          isPersisted: false,
        });
      }
    }
  }

  // Keep any persisted historical doses even if the medication was paused, edited, or deleted
  for (const d of byId.values()) {
    if (!usedIds.has(d.id)) {
      result.push(d);
    }
  }

  return result.sort((a, b) => {
    const ta = a.reminderTime || a.scheduledTime;
    const tb = b.reminderTime || b.scheduledTime;
    return ta.localeCompare(tb) || a.medicationName.localeCompare(b.medicationName);
  });
}

export function formatFrequencySummary(med: Medication): string {
  if (med.frequency === 'daily') return 'Daily';
  if (med.frequency === 'custom') {
    return med.intervalDays === 1 ? 'Every day' : `Every ${med.intervalDays} days`;
  }
  const dayNames: Record<DayOfWeekKey, string> = {
    mon: 'Mon',
    tue: 'Tue',
    wed: 'Wed',
    thu: 'Thu',
    fri: 'Fri',
    sat: 'Sat',
    sun: 'Sun',
  };
  const label = med.daysOfWeek.map((d) => dayNames[d]).join(', ');
  return med.frequency === 'weekly'
    ? `Weekly${label ? ` (${label})` : ''}`
    : label || 'Specific days';
}
