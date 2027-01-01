import { doesPersonalEventOccurOnDate, subtractMinutesFromHHMM } from './calendarProjection';
import type { PersonalCalendarEvent } from '../types/calendar';
import type { EmotionCheckin } from '../types/emotions';
import type { MedicationDose } from '../types/medications';
import type { ReminderPreferences, TaskItem } from '../types/notebook';
import type { SkincareRoutine, SkincareRoutineLog, SkincareRoutineType } from '../types/skincare';
import { getRoutineLogId } from '../types/skincare';

export type ReminderCategory = 'tasks' | 'medications' | 'calendarEvents' | 'routines' | 'emotions';

export interface DueReminder {
  dedupeKey: string;
  category: ReminderCategory;
  title: string;
  body: string;
  targetTime: string;
}

export interface ReminderEvaluationInput {
  todayKey: string;
  nowHHMM: string;
  prefs: ReminderPreferences;
  tasks: TaskItem[];
  todayMedicationDoses: MedicationDose[];
  calendarEvents: PersonalCalendarEvent[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
  emotionCheckins: EmotionCheckin[];
}

// Default quiet, non-intrusive check-in/routine reminder times when user enables those optional categories
export const DEFAULT_ROUTINE_TIMES: Record<'am' | 'pm', string> = {
  am: '08:00',
  pm: '21:30',
};

export const DEFAULT_EMOTION_CHECKIN_TIMES: Record<'morning' | 'evening', string> = {
  morning: '09:00',
  evening: '21:00',
};

/**
 * Pure central reminder evaluator used by App.tsx and verified by unit tests.
 * Respects per-category toggles and emits deterministic deduplication keys so
 * no reminder fires twice in the same day/minute. Never inspects diary data.
 */
export function evaluateDueReminders(
  input: ReminderEvaluationInput,
  alreadyNotifiedKeys: Set<string>
): DueReminder[] {
  const due: DueReminder[] = [];
  const { todayKey, nowHHMM, prefs } = input;
  if (!prefs.browserEnabled) return due;

  // 1. Tasks with due date today (or recurring) and explicit reminderTime
  if (prefs.tasks) {
    for (const task of input.tasks) {
      if (task.completed || !task.reminderTime) continue;
      if (task.dueDate !== todayKey) continue;
      const key = `task:${todayKey}:${task.id}:${task.reminderTime}`;
      if (task.reminderTime === nowHHMM && !alreadyNotifiedKeys.has(key)) {
        due.push({
          dedupeKey: key,
          category: 'tasks',
          title: 'meandme. task reminder',
          body: `${task.title} — ${task.reminderTime}`,
          targetTime: task.reminderTime,
        });
      }
    }
  }

  // 2. Medication doses scheduled or snoozed for today
  if (prefs.medications) {
    for (const dose of input.todayMedicationDoses) {
      if (dose.status !== 'pending' && dose.status !== 'postponed') continue;
      const target = dose.reminderTime || dose.scheduledTime;
      if (!target) continue;
      const key = `med:${todayKey}:${dose.id}:${target}`;
      if (target === nowHHMM && !alreadyNotifiedKeys.has(key)) {
        due.push({
          dedupeKey: key,
          category: 'medications',
          title: 'meandme. medication reminder',
          body: `${dose.medicationName} (${dose.dosageLabel}) — ${target}`,
          targetTime: target,
        });
      }
    }
  }

  // 3. Personal calendar events occurring today with reminder enabled
  if (prefs.calendarEvents) {
    for (const ev of input.calendarEvents) {
      if (ev.completed || !ev.reminderEnabled || !ev.startTime) continue;
      if (!doesPersonalEventOccurOnDate(ev, todayKey)) continue;
      const target = subtractMinutesFromHHMM(ev.startTime, ev.reminderMinutesBefore);
      const key = `cal:${todayKey}:${ev.id}:${target}`;
      if (target === nowHHMM && !alreadyNotifiedKeys.has(key)) {
        due.push({
          dedupeKey: key,
          category: 'calendarEvents',
          title: 'meandme. calendar reminder',
          body: `${ev.title} — ${ev.startTime}`,
          targetTime: target,
        });
      }
    }
  }

  // 4. Optional Skincare AM/PM routine reminders (fires only if routine has steps & isn't completed today)
  if (prefs.routines) {
    (['am', 'pm'] as const).forEach((type) => {
      const routine = input.skincareRoutines[type];
      if (!routine || routine.steps.length === 0) return;
      const target = DEFAULT_ROUTINE_TIMES[type];
      if (target !== nowHHMM) return;
      const log = input.skincareRoutineLogs.find((l) => l.id === getRoutineLogId(type, todayKey));
      const allDone =
        Boolean(log) &&
        routine.steps.every((step) =>
          log!.stepResults.some((r) => r.stepId === step.id && r.status !== 'pending')
        );
      if (allDone) return;
      const key = `routine:${todayKey}:${type}:${target}`;
      if (!alreadyNotifiedKeys.has(key)) {
        due.push({
          dedupeKey: key,
          category: 'routines',
          title: `meandme. ${type.toUpperCase()} skincare routine`,
          body: `Gentle reminder for your ${type.toUpperCase()} routine (${routine.steps.length} steps).`,
          targetTime: target,
        });
      }
    });
  }

  // 5. Optional Emotion morning/evening check-in reminders (fires only if slot not logged today)
  if (prefs.emotions) {
    (['morning', 'evening'] as const).forEach((slot) => {
      const target = DEFAULT_EMOTION_CHECKIN_TIMES[slot];
      if (target !== nowHHMM) return;
      const done = input.emotionCheckins.some((c) => c.dateKey === todayKey && c.slot === slot);
      if (done) return;
      const key = `emotion:${todayKey}:${slot}:${target}`;
      if (!alreadyNotifiedKeys.has(key)) {
        due.push({
          dedupeKey: key,
          category: 'emotions',
          title: `meandme. ${slot} check-in`,
          body: `Take a quiet moment for your ${slot} mood check-in.`,
          targetTime: target,
        });
      }
    });
  }

  return due;
}
