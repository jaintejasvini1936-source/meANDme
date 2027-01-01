import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  limit,
} from 'firebase/firestore';
import { addDaysToDateKey, getBrowserTimezone } from '../lib/dateUtils';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  LIMITS,
  type DailyCheckin,
  type DateFormatOption,
  type DefaultCalendarViewOption,
  type MoodOption,
  type ReminderPreferences,
  type TaskDraftInput,
  type TaskItem,
  type TextScaleOption,
  type ThemeMode,
  type TimeFormatOption,
  type UserProfile,
} from '../types/notebook';

const MAX_TASKS_QUERY = 200;

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(value) ? value : min);
  return Math.max(min, Math.min(max, n));
}

function sanitizeDisplayName(raw: string | null | undefined, email: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length >= LIMITS.DISPLAY_NAME_MIN) {
    return trimmed.slice(0, LIMITS.DISPLAY_NAME_MAX);
  }
  const emailPrefix = (email ?? '').split('@')[0]?.trim();
  if (emailPrefix && emailPrefix.length > 0) {
    return emailPrefix.slice(0, LIMITS.DISPLAY_NAME_MAX);
  }
  return 'Friend';
}

function sanitizeDateString(value: string): string {
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

function sanitizeTimeString(value: string): string {
  const trimmed = value.trim();
  return /^\d{2}:\d{2}$/.test(trimmed) ? trimmed : '';
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function profileDocRef(uid: string) {
  return doc(db, 'users', uid, 'profile', 'main');
}

export function tasksCollectionRef(uid: string) {
  return collection(db, 'users', uid, 'tasks');
}

export function checkinsCollectionRef(uid: string) {
  return collection(db, 'users', uid, 'dailyCheckins');
}

export function taskDocRef(uid: string, taskId: string) {
  return doc(db, 'users', uid, 'tasks', taskId);
}

export function checkinDocRef(uid: string, dateKey: string) {
  return doc(db, 'users', uid, 'dailyCheckins', dateKey);
}

export async function ensureUserProfile(user: User, preferredTheme: ThemeMode = 'light'): Promise<UserProfile> {
  const ref = profileDocRef(user.uid);
  const path = `users/${user.uid}/profile/main`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = {
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName, user.email),
      email: (user.email ?? '').slice(0, LIMITS.EMAIL_MAX),
      theme: preferredTheme,
      waterTargetGlasses: 8,
      glassSizeMl: 200,
      timezone: getBrowserTimezone().slice(0, LIMITS.TIMEZONE_MAX),
      sampleDataSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProfilePreferences(
  uid: string,
  updates: {
    displayName: string;
    theme: ThemeMode;
    waterTargetGlasses: number;
    glassSizeMl: number;
    stepGoal?: number;
    timezone: string;
    dateFormat?: DateFormatOption;
    timeFormat?: TimeFormatOption;
    defaultCalendarView?: DefaultCalendarViewOption;
    accessibilityTextScale?: TextScaleOption;
    accessibilityReducedMotion?: boolean;
    accessibilityHighContrast?: boolean;
    reminderPreferences?: ReminderPreferences;
  }
): Promise<void> {
  const path = `users/${uid}/profile/main`;
  const cleanName = updates.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  if (cleanName.length < LIMITS.DISPLAY_NAME_MIN) {
    throw new Error('Display name cannot be empty.');
  }
  const cleanTz = updates.timezone.trim().slice(0, LIMITS.TIMEZONE_MAX) || 'UTC';
  const payload: Record<string, unknown> = {
    displayName: cleanName,
    theme: updates.theme,
    waterTargetGlasses: clampInt(updates.waterTargetGlasses, LIMITS.WATER_TARGET_MIN, LIMITS.WATER_TARGET_MAX),
    glassSizeMl: clampInt(updates.glassSizeMl, LIMITS.GLASS_SIZE_MIN, LIMITS.GLASS_SIZE_MAX),
    timezone: cleanTz,
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.stepGoal === 'number' && Number.isFinite(updates.stepGoal)) {
    payload.stepGoal = clampInt(updates.stepGoal, 0, LIMITS.STEP_GOAL_MAX);
  }
  if (updates.dateFormat) payload.dateFormat = updates.dateFormat;
  if (updates.timeFormat) payload.timeFormat = updates.timeFormat;
  if (updates.defaultCalendarView) payload.defaultCalendarView = updates.defaultCalendarView;
  if (updates.accessibilityTextScale) payload.accessibilityTextScale = updates.accessibilityTextScale;
  if (typeof updates.accessibilityReducedMotion === 'boolean') {
    payload.accessibilityReducedMotion = updates.accessibilityReducedMotion;
  }
  if (typeof updates.accessibilityHighContrast === 'boolean') {
    payload.accessibilityHighContrast = updates.accessibilityHighContrast;
  }
  if (updates.reminderPreferences) {
    payload.reminderPreferences = {
      browserEnabled: Boolean(updates.reminderPreferences.browserEnabled),
      tasks: Boolean(updates.reminderPreferences.tasks),
      medications: Boolean(updates.reminderPreferences.medications),
      calendarEvents: Boolean(updates.reminderPreferences.calendarEvents),
      routines: Boolean(updates.reminderPreferences.routines),
      emotions: Boolean(updates.reminderPreferences.emotions),
    };
  }
  try {
    await updateDoc(profileDocRef(uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProfileReminderPreferences(
  uid: string,
  prefs: ReminderPreferences
): Promise<void> {
  const path = `users/${uid}/profile/main`;
  try {
    await updateDoc(profileDocRef(uid), {
      reminderPreferences: {
        browserEnabled: Boolean(prefs.browserEnabled),
        tasks: Boolean(prefs.tasks),
        medications: Boolean(prefs.medications),
        calendarEvents: Boolean(prefs.calendarEvents),
        routines: Boolean(prefs.routines),
        emotions: Boolean(prefs.emotions),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProfileTheme(uid: string, theme: ThemeMode): Promise<void> {
  const path = `users/${uid}/profile/main`;
  try {
    await updateDoc(profileDocRef(uid), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProfileMoodColors(
  uid: string,
  moodColors: Record<string, string>
): Promise<void> {
  const path = `users/${uid}/profile/main`;
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(moodColors)) {
    if (Object.keys(clean).length >= 20) break;
    const k = key.trim().slice(0, 32);
    if (k && /^#[0-9a-fA-F]{6}$/.test(value)) {
      clean[k] = value.toUpperCase();
    }
  }
  try {
    await updateDoc(profileDocRef(uid), {
      moodColors: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTask(
  uid: string,
  draft: TaskDraftInput,
  options?: { isSample?: boolean }
): Promise<string> {
  const title = draft.title.trim().slice(0, LIMITS.TASK_TITLE_MAX);
  if (title.length < LIMITS.TASK_TITLE_MIN) {
    throw new Error('Please enter a task title.');
  }
  const taskId = generateId('tsk');
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await setDoc(taskDocRef(uid, taskId), {
      ownerId: uid,
      title,
      notes: draft.notes.trim().slice(0, LIMITS.TASK_NOTES_MAX),
      priority: draft.priority,
      isTopPriority: Boolean(draft.isTopPriority),
      category: draft.category,
      dueDate: sanitizeDateString(draft.dueDate),
      reminderTime: sanitizeTimeString(draft.reminderTime),
      recurrence: draft.recurrence,
      completed: false,
      completedAt: null,
      isSample: Boolean(options?.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskDetails(
  uid: string,
  taskId: string,
  draft: TaskDraftInput
): Promise<void> {
  const title = draft.title.trim().slice(0, LIMITS.TASK_TITLE_MAX);
  if (title.length < LIMITS.TASK_TITLE_MIN) {
    throw new Error('Please enter a task title.');
  }
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(taskDocRef(uid, taskId), {
      title,
      notes: draft.notes.trim().slice(0, LIMITS.TASK_NOTES_MAX),
      priority: draft.priority,
      isTopPriority: Boolean(draft.isTopPriority),
      category: draft.category,
      dueDate: sanitizeDateString(draft.dueDate),
      reminderTime: sanitizeTimeString(draft.reminderTime),
      recurrence: draft.recurrence,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskCompleted(
  uid: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(taskDocRef(uid, taskId), {
      completed,
      completedAt: completed ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskTopPriority(
  uid: string,
  taskId: string,
  isTopPriority: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(taskDocRef(uid, taskId), {
      isTopPriority,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(taskDocRef(uid, taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMorningMood(
  uid: string,
  dateKey: string,
  existing: DailyCheckin | null,
  data: { mood: MoodOption; moodNote: string; energyLevel: number }
): Promise<void> {
  const path = `users/${uid}/dailyCheckins/${dateKey}`;
  const cleanNote = data.moodNote.trim().slice(0, LIMITS.MOOD_NOTE_MAX);
  const cleanEnergy = clampInt(data.energyLevel, 0, LIMITS.ENERGY_MAX);
  try {
    if (existing) {
      await updateDoc(checkinDocRef(uid, dateKey), {
        mood: data.mood,
        moodNote: cleanNote,
        energyLevel: cleanEnergy,
        isSample: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(checkinDocRef(uid, dateKey), {
        ownerId: uid,
        dateKey,
        mood: data.mood,
        moodNote: cleanNote,
        energyLevel: cleanEnergy,
        waterGlasses: 0,
        steps: 0,
        isSample: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDailyWater(
  uid: string,
  dateKey: string,
  existing: DailyCheckin | null,
  waterGlasses: number
): Promise<void> {
  const path = `users/${uid}/dailyCheckins/${dateKey}`;
  const cleanGlasses = clampInt(waterGlasses, 0, LIMITS.WATER_GLASSES_MAX);
  try {
    if (existing) {
      await updateDoc(checkinDocRef(uid, dateKey), {
        waterGlasses: cleanGlasses,
        isSample: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(checkinDocRef(uid, dateKey), {
        ownerId: uid,
        dateKey,
        mood: '',
        moodNote: '',
        energyLevel: 0,
        waterGlasses: cleanGlasses,
        steps: 0,
        isSample: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDailySteps(
  uid: string,
  dateKey: string,
  existing: DailyCheckin | null,
  steps: number
): Promise<void> {
  const path = `users/${uid}/dailyCheckins/${dateKey}`;
  const cleanSteps = clampInt(steps, 0, LIMITS.STEPS_MAX);
  try {
    if (existing) {
      await updateDoc(checkinDocRef(uid, dateKey), {
        steps: cleanSteps,
        isSample: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(checkinDocRef(uid, dateKey), {
        ownerId: uid,
        dateKey,
        mood: '',
        moodNote: '',
        energyLevel: 0,
        waterGlasses: 0,
        steps: cleanSteps,
        isSample: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSampleNotebookEntries(uid: string, todayKey: string): Promise<void> {
  const batch = writeBatch(db);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const inThreeDaysKey = addDaysToDateKey(todayKey, 3);

  const sampleTasks: Array<TaskDraftInput & { id: string; completed?: boolean }> = [
    {
      id: 'sample_task_gsoc',
      title: '[Sample] Outline weekly GSoC reading questions',
      notes: 'Keep notes brief so you can feed your PDF guide directly when Phase 2 unlocks.',
      priority: 'high',
      isTopPriority: true,
      category: 'GSoC 2027',
      dueDate: todayKey,
      reminderTime: '10:00',
      recurrence: 'none',
    },
    {
      id: 'sample_task_walk',
      title: '[Sample] Evening 30-minute walk without headphones',
      notes: 'Log steps manually once back home.',
      priority: 'medium',
      isTopPriority: true,
      category: 'Health',
      dueDate: todayKey,
      reminderTime: '18:30',
      recurrence: 'daily',
    },
    {
      id: 'sample_task_desk',
      title: '[Sample] Tidy study corner and refill water carafe',
      notes: 'Reset desk before tomorrow morning.',
      priority: 'medium',
      isTopPriority: true,
      category: 'Home',
      dueDate: todayKey,
      reminderTime: '',
      recurrence: 'none',
    },
    {
      id: 'sample_task_notes',
      title: '[Sample] Review Git branching commands cheat-sheet',
      notes: 'Prepare before exploring candidate repositories.',
      priority: 'low',
      isTopPriority: false,
      category: 'Learning',
      dueDate: tomorrowKey,
      reminderTime: '16:00',
      recurrence: 'none',
    },
    {
      id: 'sample_task_groceries',
      title: '[Sample] Pick up chamomile tea and oats',
      notes: '',
      priority: 'low',
      isTopPriority: false,
      category: 'Errands',
      dueDate: inThreeDaysKey,
      reminderTime: '',
      recurrence: 'weekly',
    },
    {
      id: 'sample_task_morning_stretch',
      title: '[Sample] Five-minute morning stretch',
      notes: 'Completed example entry — feel free to delete or clear sample data anytime in Settings.',
      priority: 'low',
      isTopPriority: false,
      category: 'Health',
      dueDate: todayKey,
      reminderTime: '08:00',
      recurrence: 'daily',
      completed: true,
    },
  ];

  try {
    for (const item of sampleTasks) {
      const ref = taskDocRef(uid, item.id);
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) continue;
      const isDone = Boolean(item.completed);
      batch.set(ref, {
        ownerId: uid,
        title: item.title,
        notes: item.notes,
        priority: item.priority,
        isTopPriority: item.isTopPriority,
        category: item.category,
        dueDate: item.dueDate,
        reminderTime: item.reminderTime,
        recurrence: item.recurrence,
        completed: isDone,
        completedAt: isDone ? serverTimestamp() : null,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const existingCheckinSnap = await getDoc(checkinDocRef(uid, todayKey));
    if (!existingCheckinSnap.exists()) {
      batch.set(checkinDocRef(uid, todayKey), {
        ownerId: uid,
        dateKey: todayKey,
        mood: 'Calm',
        moodNote: '[Sample] Quiet start to the page — a cup of coffee and a clear plan.',
        energyLevel: 4,
        waterGlasses: 3,
        steps: 2450,
        isSample: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(profileDocRef(uid), {
      sampleDataSeeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/tasks`);
  }
}

export async function clearSampleNotebookEntries(uid: string): Promise<number> {
  try {
    const sampleTasksQuery = query(
      tasksCollectionRef(uid),
      where('ownerId', '==', uid),
      where('isSample', '==', true),
      limit(MAX_TASKS_QUERY)
    );
    const sampleCheckinsQuery = query(
      checkinsCollectionRef(uid),
      where('ownerId', '==', uid),
      where('isSample', '==', true),
      limit(60)
    );
    const [taskSnap, checkinSnap] = await Promise.all([
      getDocs(sampleTasksQuery),
      getDocs(sampleCheckinsQuery),
    ]);

    const batch = writeBatch(db);
    let count = 0;
    taskSnap.forEach((d) => {
      batch.delete(d.ref);
      count += 1;
    });
    checkinSnap.forEach((d) => {
      batch.delete(d.ref);
      count += 1;
    });
    batch.update(profileDocRef(uid), {
      sampleDataSeeded: false,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/tasks`);
  }
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadTasksCsv(tasks: TaskItem[]): void {
  const headers = [
    'Title',
    'Category',
    'Priority',
    'Top Priority',
    'Due Date',
    'Reminder Time',
    'Recurrence',
    'Completed',
    'Notes',
    'Sample Entry',
  ];
  const rows = tasks.map((t) =>
    [
      escapeCsvCell(t.title),
      escapeCsvCell(t.category),
      escapeCsvCell(t.priority),
      escapeCsvCell(t.isTopPriority ? 'Yes' : 'No'),
      escapeCsvCell(t.dueDate),
      escapeCsvCell(t.reminderTime),
      escapeCsvCell(t.recurrence),
      escapeCsvCell(t.completed ? 'Completed' : 'Pending'),
      escapeCsvCell(t.notes),
      escapeCsvCell(t.isSample ? 'Yes' : 'No'),
    ].join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  triggerFileDownload(csv, `meandme-tasks-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function downloadNotebookJson(
  profile: UserProfile | null,
  tasks: TaskItem[],
  todayCheckin: DailyCheckin | null
): void {
  const payload = {
    application: 'meandme.',
    exportedAt: new Date().toISOString(),
    phase: 1,
    note: 'Diary entries are never included in plain JSON exports.',
    preferences: profile
      ? {
          displayName: profile.displayName,
          theme: profile.theme,
          waterTargetGlasses: profile.waterTargetGlasses,
          glassSizeMl: profile.glassSizeMl,
          timezone: profile.timezone,
        }
      : null,
    todayCheckin: todayCheckin
      ? {
          dateKey: todayCheckin.dateKey,
          mood: todayCheckin.mood,
          moodNote: todayCheckin.moodNote,
          energyLevel: todayCheckin.energyLevel,
          waterGlasses: todayCheckin.waterGlasses,
          steps: todayCheckin.steps,
        }
      : null,
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes,
      priority: t.priority,
      isTopPriority: t.isTopPriority,
      category: t.category,
      dueDate: t.dueDate,
      reminderTime: t.reminderTime,
      recurrence: t.recurrence,
      completed: t.completed,
      isSample: t.isSample,
    })),
  };
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `meandme-backup-${new Date().toISOString().slice(0, 10)}.json`,
    'application/json;charset=utf-8;'
  );
}

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
