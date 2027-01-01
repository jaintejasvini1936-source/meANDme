/**
 * Unified Calendar Projection Engine
 *
 * Projects real records from existing modules into a unified calendar list
 * without duplicating module records into Firestore.
 *
 * Strict privacy:
 * - Never reads or accepts decrypted diary titles, entries, or ciphertext.
 * - Optional diary reminder is strictly a generic "Optional private diary reminder".
 * - Never exposes private medication notes or prescribing doctor details.
 */

import { addDaysToDateKey } from './dateUtils';
import {
  mapPersonalCategoryToFilter,
  type CalendarEventItem,
  type CalendarFilterCategory,
  type PersonalCalendarEvent,
} from '../types/calendar';
import type { EmotionCheckin } from '../types/emotions';
import type { GsocLearningLog, GsocMilestone, GsocTask } from '../types/gsoc';
import {
  buildEffectiveChecklistEntries,
  dateKeyToDayOfWeek,
  type ExerciseLog,
  type ExercisePlan,
} from '../types/health';
import {
  buildScheduledDosesForDate,
  type Medication,
  type MedicationDose,
} from '../types/medications';
import type { TaskItem } from '../types/notebook';
import {
  getRoutineLogId,
  isStepDueOnDate,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineType,
} from '../types/skincare';

export interface UnifiedCalendarSources {
  uid: string;
  todayKey: string;
  tasks: TaskItem[];
  gsocTasks: GsocTask[];
  gsocMilestones: GsocMilestone[];
  gsocLearningLogs: GsocLearningLog[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  medications: Medication[];
  medicationDoses: MedicationDose[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
  emotionCheckins: EmotionCheckin[];
  personalEvents: PersonalCalendarEvent[];
  showDiaryReminder: boolean;
  diaryReminderTime?: string; // HH:mm
}

export function getMonthGridDateKeys(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const firstDay = new Date(y, (m || 1) - 1, 1);
  // Monday-first grid
  const offset = (firstDay.getDay() + 6) % 7;
  const startKey = formatDateObj(new Date(y, (m || 1) - 1, 1 - offset));
  const lastDay = new Date(y, m || 1, 0);
  const totalCells = Math.ceil((offset + lastDay.getDate()) / 7) * 7;
  const keys: string[] = [];
  for (let i = 0; i < totalCells; i++) {
    keys.push(addDaysToDateKey(startKey, i));
  }
  return keys;
}

export function getMonthBounds(monthKey: string): { startKey: string; endKey: string; daysInMonth: number } {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const last = new Date(y, m || 1, 0).getDate();
  const mm = String(m || 1).padStart(2, '0');
  return {
    startKey: `${y}-${mm}-01`,
    endKey: `${y}-${mm}-${String(last).padStart(2, '0')}`,
    daysInMonth: last,
  };
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, 1);
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(dt);
}

function formatDateObj(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function enumerateDateKeys(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  if (!startKey || !endKey || startKey > endKey) return out;
  let cur = startKey;
  let safety = 0;
  while (cur <= endKey && safety < 120) {
    out.push(cur);
    cur = addDaysToDateKey(cur, 1);
    safety += 1;
  }
  return out;
}

export function doesPersonalEventOccurOnDate(ev: PersonalCalendarEvent, dateKey: string): boolean {
  if (!ev.dateKey || dateKey < ev.dateKey) return false;
  if (ev.recurrence === 'none') return ev.dateKey === dateKey;
  if (ev.recurrence === 'daily') return true;

  const [sy, sm, sd] = ev.dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const [ty, tm, td] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const startDt = new Date(sy, (sm || 1) - 1, sd || 1);
  const targetDt = new Date(ty, (tm || 1) - 1, td || 1);

  if (ev.recurrence === 'weekdays') {
    const day = targetDt.getDay();
    return day >= 1 && day <= 5;
  }
  if (ev.recurrence === 'weekly') {
    return targetDt.getDay() === startDt.getDay();
  }
  if (ev.recurrence === 'monthly') {
    const lastDayOfTargetMonth = new Date(ty, tm || 1, 0).getDate();
    const clampedTargetDay = Math.min(sd || 1, lastDayOfTargetMonth);
    return td === clampedTargetDay;
  }
  return false;
}

export function subtractMinutesFromHHMM(hhmm: string, minutesBefore: number): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  const total = h * 60 + m - Math.max(0, minutesBefore);
  const wrapped = ((total % 1440) + 1440) % 1440;
  const rh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const rm = String(wrapped % 60).padStart(2, '0');
  return `${rh}:${rm}`;
}

export function projectCalendarEvents(
  sources: UnifiedCalendarSources,
  rangeStart: string,
  rangeEnd: string,
  activeFilters?: Set<CalendarFilterCategory>
): CalendarEventItem[] {
  const {
    uid,
    todayKey,
    tasks,
    gsocTasks,
    gsocMilestones,
    gsocLearningLogs,
    exercisePlans,
    exerciseLogs,
    medications,
    medicationDoses,
    skincareRoutines,
    skincareRoutineLogs,
    emotionCheckins,
    personalEvents,
    showDiaryReminder,
    diaryReminderTime = '21:00',
  } = sources;

  const dateKeys = enumerateDateKeys(rangeStart, rangeEnd);
  const items: CalendarEventItem[] = [];
  const allow = (cat: CalendarFilterCategory) => !activeFilters || activeFilters.has(cat);

  const gsocTaskIds = new Set(gsocTasks.map((t) => t.id));
  const exercisePlanByDay = new Map<string, ExercisePlan>();
  exercisePlans.forEach((p) => exercisePlanByDay.set(p.dayOfWeek, p));
  const exerciseLogByDate = new Map<string, ExerciseLog>();
  exerciseLogs.forEach((l) => exerciseLogByDate.set(l.dateKey, l));
  const skincareLogById = new Map<string, SkincareRoutineLog>();
  skincareRoutineLogs.forEach((l) => skincareLogById.set(l.id, l));
  const emotionByKey = new Map<string, EmotionCheckin>();
  emotionCheckins.forEach((c) => emotionByKey.set(`${c.dateKey}_${c.slot}`, c));

  // 1. GSoC Tasks & Milestones
  if (allow('gsoc')) {
    for (const gt of gsocTasks) {
      if (!gt.dueDate || gt.dueDate < rangeStart || gt.dueDate > rangeEnd) continue;
      const isOverdue = !gt.completed && gt.dueDate < todayKey;
      items.push({
        id: `gsoc_task:${gt.id}`,
        source: 'gsoc-task',
        sourceRecordId: gt.id,
        title: gt.title,
        dateKey: gt.dueDate,
        startTime: '',
        endTime: '',
        category: 'gsoc',
        categoryLabel: 'GSoC Task',
        description: [gt.weekTitle, gt.topic, gt.estimatedMinutes > 0 ? `${gt.estimatedMinutes} min planned` : '']
          .filter(Boolean)
          .join(' · '),
        status: gt.completed ? 'completed' : 'pending',
        statusLabel: gt.completed ? 'Completed' : isOverdue ? 'Overdue' : 'Planned',
        isOverdue,
        isRestDay: false,
        isDeadline: false,
        isUpcoming: !gt.completed && gt.dueDate > todayKey,
        isEditableDirectly: false,
        targetSection: 'my-goals',
        targetLabel: 'Open in My Goals',
      });
    }

    for (const ms of gsocMilestones) {
      if (!ms.targetDate || ms.targetDate < rangeStart || ms.targetDate > rangeEnd) continue;
      const isOverdue = !ms.completed && ms.targetDate < todayKey;
      items.push({
        id: `gsoc_ms:${ms.id}`,
        source: 'gsoc-milestone',
        sourceRecordId: ms.id,
        title: `Milestone: ${ms.title}`,
        dateKey: ms.targetDate,
        startTime: '',
        endTime: '',
        category: 'gsoc',
        categoryLabel: 'GSoC Milestone',
        description: ms.notes || ms.category,
        status: ms.completed ? 'completed' : 'pending',
        statusLabel: ms.completed ? 'Completed' : isOverdue ? 'Overdue' : 'Target milestone',
        isOverdue,
        isRestDay: false,
        isDeadline: true,
        isUpcoming: !ms.completed && ms.targetDate >= todayKey,
        isEditableDirectly: false,
        targetSection: 'my-goals',
        targetLabel: 'Open in My Goals',
      });
    }
  }

  // 2. Learning logs
  if (allow('learning')) {
    for (const log of gsocLearningLogs) {
      if (!log.date || log.date < rangeStart || log.date > rangeEnd) continue;
      items.push({
        id: `learn:${log.id}`,
        source: 'learning-log',
        sourceRecordId: log.id,
        title: log.topic,
        dateKey: log.date,
        startTime: '',
        endTime: '',
        category: 'learning',
        categoryLabel: 'Learning',
        description: `${log.skill} · ${log.minutesSpent} min logged`,
        status: 'completed',
        statusLabel: 'Logged',
        isOverdue: false,
        isRestDay: false,
        isDeadline: false,
        isUpcoming: false,
        isEditableDirectly: false,
        targetSection: 'my-goals',
        targetLabel: 'Open Learning Log',
      });
    }
  }

  // 3. My Day Tasks (skip duplicates synced from GSoC when gsocTask exists)
  for (const task of tasks) {
    if (!task.dueDate || task.dueDate < rangeStart || task.dueDate > rangeEnd) continue;
    if (task.gsocTaskId && gsocTaskIds.has(task.gsocTaskId)) continue;

    const filterCat: CalendarFilterCategory =
      task.category === 'GSoC 2027'
        ? 'gsoc'
        : task.category === 'Learning'
          ? 'learning'
          : task.category === 'Health'
            ? 'health'
            : 'personal';

    if (!allow(filterCat)) continue;
    const isOverdue = !task.completed && task.dueDate < todayKey;
    items.push({
      id: `task:${task.id}`,
      source: 'task',
      sourceRecordId: task.id,
      title: task.title,
      dateKey: task.dueDate,
      startTime: task.reminderTime || '',
      endTime: '',
      category: filterCat,
      categoryLabel: task.category,
      description: task.notes || '',
      status: task.completed ? 'completed' : 'pending',
      statusLabel: task.completed ? 'Completed' : isOverdue ? 'Overdue' : 'Pending',
      isOverdue,
      isRestDay: false,
      isDeadline: task.priority === 'high' && !task.completed,
      isUpcoming: !task.completed && task.dueDate > todayKey,
      isEditableDirectly: false,
      targetSection: 'my-day',
      targetLabel: 'Open in My Day',
    });
  }

  // 4. Per-date projections: Exercise, Medication, Skincare, Emotions, Optional Diary Reminder, Personal Events
  for (const dateKey of dateKeys) {
    // Health / Exercise
    if (allow('health')) {
      const dow = dateKeyToDayOfWeek(dateKey);
      const plan = exercisePlanByDay.get(dow);
      const log = exerciseLogByDate.get(dateKey);
      const isRest = log ? log.isRestDay : Boolean(plan?.isRestDay);
      const entries = buildEffectiveChecklistEntries(plan, log);

      if (isRest) {
        items.push({
          id: `ex_rest:${dateKey}`,
          source: log ? 'exercise-log' : 'exercise-plan',
          sourceRecordId: dateKey,
          title: 'Rest day',
          dateKey,
          startTime: '',
          endTime: '',
          category: 'health',
          categoryLabel: 'Exercise · Rest',
          description: log?.dayNotes || plan?.dayNotes || 'Scheduled recovery / rest day.',
          status: 'rest',
          statusLabel: 'Rest day',
          isOverdue: false,
          isRestDay: true,
          isDeadline: false,
          isUpcoming: dateKey > todayKey,
          isEditableDirectly: false,
          targetSection: 'my-health',
          targetLabel: 'Open in My Health',
        });
      } else if (entries.length > 0) {
        const done = entries.filter((e) => e.status === 'completed').length;
        const partial = entries.filter((e) => e.status === 'partial').length;
        const skipped = entries.filter((e) => e.status === 'skipped').length;
        const totalMin = entries.reduce((sum, e) => sum + (e.status === 'completed' || e.status === 'partial' ? e.actualMinutes : e.plannedMinutes), 0);

        let status: CalendarEventItem['status'] = dateKey <= todayKey ? 'pending' : 'scheduled';
        let statusLabel = `${done}/${entries.length} done`;
        if (done === entries.length) {
          status = 'completed';
          statusLabel = 'All completed';
        } else if (done > 0 || partial > 0) {
          status = 'partial';
          statusLabel = `${done} done · ${partial} partial`;
        } else if (skipped === entries.length && skipped > 0) {
          status = 'skipped';
          statusLabel = 'Skipped';
        } else if (dateKey > todayKey) {
          statusLabel = `${entries.length} planned`;
        }

        items.push({
          id: `ex:${dateKey}`,
          source: log ? 'exercise-log' : 'exercise-plan',
          sourceRecordId: dateKey,
          title: entries.length === 1 ? entries[0].name : `Workout (${entries.length} exercises)`,
          dateKey,
          startTime: '',
          endTime: '',
          category: 'health',
          categoryLabel: 'Exercise',
          description: `${entries.map((e) => e.name).slice(0, 4).join(', ')}${entries.length > 4 ? '…' : ''}${totalMin > 0 ? ` · ${totalMin} min` : ''}`,
          status,
          statusLabel,
          isOverdue: false,
          isRestDay: false,
          isDeadline: false,
          isUpcoming: dateKey > todayKey,
          isEditableDirectly: false,
          targetSection: 'my-health',
          targetLabel: 'Open in My Health',
        });
      }
    }

    // Medication reminders — privacy-safe summary ONLY (no private notes or prescribing doctor)
    if (allow('medication')) {
      const doses = buildScheduledDosesForDate(uid, medications, medicationDoses, dateKey);
      for (const dose of doses) {
        const displayTime = dose.reminderTime || dose.scheduledTime;
        const status: CalendarEventItem['status'] =
          dose.status === 'taken'
            ? 'completed'
            : dose.status === 'skipped'
              ? 'skipped'
              : dateKey > todayKey
                ? 'scheduled'
                : 'pending';
        items.push({
          id: `med:${dose.id}`,
          source: 'medication-dose',
          sourceRecordId: dose.id,
          title: `${dose.medicationName}${dose.dosageLabel ? ` (${dose.dosageLabel})` : ''}`,
          dateKey,
          startTime: displayTime,
          endTime: '',
          category: 'medication',
          categoryLabel: 'Medication',
          description: dose.status === 'postponed' ? 'Reminder postponed' : `Scheduled for ${dose.scheduledTime}`,
          status,
          statusLabel:
            dose.status === 'taken'
              ? 'Taken'
              : dose.status === 'skipped'
                ? 'Skipped'
                : dose.status === 'postponed'
                  ? 'Postponed'
                  : 'Scheduled',
          isOverdue: false,
          isRestDay: false,
          isDeadline: false,
          isUpcoming: dose.status === 'pending' && dateKey > todayKey,
          isEditableDirectly: false,
          targetSection: 'my-medications',
          targetLabel: 'Open in My Medications',
        });
      }
    }

    // Skincare & haircare routines
    if (allow('skincare')) {
      const routineMeta: Array<{ type: SkincareRoutineType; label: string; defaultTime: string }> = [
        { type: 'am', label: 'AM skincare routine', defaultTime: '08:00' },
        { type: 'pm', label: 'PM skincare routine', defaultTime: '21:30' },
        { type: 'haircare', label: 'Haircare & scalp routine', defaultTime: '18:00' },
      ];
      for (const rm of routineMeta) {
        const steps = (skincareRoutines[rm.type]?.steps ?? []).filter((s) =>
          isStepDueOnDate(s, dateKey)
        );
        if (steps.length === 0) continue;
        const log = skincareLogById.get(getRoutineLogId(rm.type, dateKey));
        const done = steps.filter(
          (s) => log?.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
        ).length;
        const status: CalendarEventItem['status'] =
          done === steps.length ? 'completed' : done > 0 ? 'partial' : dateKey > todayKey ? 'scheduled' : 'pending';
        items.push({
          id: `skin:${rm.type}:${dateKey}`,
          source: 'skincare-routine',
          sourceRecordId: rm.type,
          title: `${rm.label}${log?.washDay ? ' · Wash day' : ''}`,
          dateKey,
          startTime: rm.defaultTime,
          endTime: '',
          category: 'skincare',
          categoryLabel: 'Skincare',
          description: `${done}/${steps.length} steps completed`,
          status,
          statusLabel: done === steps.length ? 'Completed' : done > 0 ? `${done}/${steps.length} done` : 'Scheduled',
          isOverdue: false,
          isRestDay: false,
          isDeadline: false,
          isUpcoming: done === 0 && dateKey > todayKey,
          isEditableDirectly: false,
          targetSection: 'my-skincare',
          targetLabel: 'Open in My Skincare',
        });
      }
    }

    // Emotion check-ins (morning & evening)
    if (allow('emotions')) {
      for (const slot of ['morning', 'evening'] as const) {
        const saved = emotionByKey.get(`${dateKey}_${slot}`);
        if (saved) {
          items.push({
            id: `emo:${saved.id}`,
            source: 'emotion-checkin',
            sourceRecordId: saved.id,
            title: `${slot === 'morning' ? 'Morning' : 'Evening'} mood: ${saved.primaryMood}`,
            dateKey,
            startTime: saved.timeHHMM || (slot === 'morning' ? '09:00' : '20:30'),
            endTime: '',
            category: 'emotions',
            categoryLabel: 'Emotion Check-in',
            description: `Intensity ${saved.intensity}/10 · Energy ${saved.energyLevel}/10`,
            status: 'completed',
            statusLabel: 'Logged',
            isOverdue: false,
            isRestDay: false,
            isDeadline: false,
            isUpcoming: false,
            isEditableDirectly: false,
            targetSection: 'my-emotions',
            targetLabel: 'Open in My Emotions',
          });
        } else if (dateKey >= todayKey) {
          items.push({
            id: `emo_sched:${dateKey}:${slot}`,
            source: 'emotion-placeholder',
            title: `${slot === 'morning' ? 'Morning' : 'Evening'} mood check-in`,
            dateKey,
            startTime: slot === 'morning' ? '09:00' : '20:30',
            endTime: '',
            category: 'emotions',
            categoryLabel: 'Emotion Check-in',
            description: 'Scheduled daily check-in reminder',
            status: 'scheduled',
            statusLabel: 'Scheduled',
            isOverdue: false,
            isRestDay: false,
            isDeadline: false,
            isUpcoming: dateKey > todayKey,
            isEditableDirectly: false,
            targetSection: 'my-emotions',
            targetLabel: 'Open in My Emotions',
          });
        }
      }
    }

    // Optional private diary reminder (generic label ONLY — zero diary data ever accessed!)
    if (showDiaryReminder && allow('personal') && dateKey >= todayKey) {
      items.push({
        id: `diary_rem:${dateKey}`,
        source: 'diary-reminder',
        title: 'Optional diary reminder',
        dateKey,
        startTime: diaryReminderTime,
        endTime: '',
        category: 'personal',
        categoryLabel: 'Private Diary',
        description: 'Time reserved for private journaling. No diary content is shown here.',
        status: 'scheduled',
        statusLabel: 'Optional',
        isOverdue: false,
        isRestDay: false,
        isDeadline: false,
        isUpcoming: dateKey > todayKey,
        isEditableDirectly: false,
        targetSection: 'my-diary',
        targetLabel: 'Open My Diary',
      });
    }

    // Independent personal calendar events
    for (const ev of personalEvents) {
      const cat = mapPersonalCategoryToFilter(ev.category);
      if (!allow(cat)) continue;
      if (!doesPersonalEventOccurOnDate(ev, dateKey)) continue;
      const isOverdue = !ev.completed && dateKey < todayKey && ev.category === 'Deadline';
      items.push({
        id: `personal:${ev.id}:${dateKey}`,
        source: 'personal',
        sourceRecordId: ev.id,
        title: ev.title,
        dateKey,
        startTime: ev.startTime || '',
        endTime: ev.endTime || '',
        category: cat,
        categoryLabel: ev.category,
        description: ev.description || '',
        status: ev.completed ? 'completed' : dateKey > todayKey ? 'scheduled' : 'pending',
        statusLabel: ev.completed ? 'Completed' : isOverdue ? 'Overdue deadline' : ev.category === 'Deadline' ? 'Deadline' : 'Event',
        isOverdue,
        isRestDay: false,
        isDeadline: ev.category === 'Deadline' && !ev.completed,
        isUpcoming: !ev.completed && dateKey > todayKey,
        isEditableDirectly: true,
        personalEvent: ev,
        targetSection: ev.category === 'Diary Reminder' ? 'my-diary' : 'my-calendar',
        targetLabel: ev.category === 'Diary Reminder' ? 'Open My Diary' : 'Personal event',
      });
    }
  }

  return items.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
    if (a.startTime) return -1;
    if (b.startTime) return 1;
    return a.title.localeCompare(b.title);
  });
}
