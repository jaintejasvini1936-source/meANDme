import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  HEALTH_LIMITS,
  type DayOfWeekKey,
  type ExerciseCategory,
  type ExerciseCompletionStatus,
  type ExerciseLog,
  type ExerciseLogEntry,
  type ExercisePlan,
  type PlannedExercise,
} from '../types/health';
import { LIMITS } from '../types/notebook';
import { checkinDocRef, profileDocRef } from './notebookService';

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

function cleanStr(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function generateExerciseId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `ex_${rand}`;
}

export function exercisePlansCol(uid: string) {
  return collection(db, 'users', uid, 'exercisePlans');
}

export function exerciseLogsCol(uid: string) {
  return collection(db, 'users', uid, 'exerciseLogs');
}

export function exercisePlanDocRef(uid: string, dayOfWeek: DayOfWeekKey) {
  return doc(db, 'users', uid, 'exercisePlans', dayOfWeek);
}

export function exerciseLogDocRef(uid: string, dateKey: string) {
  return doc(db, 'users', uid, 'exerciseLogs', dateKey);
}

// ---------- Daily Step & Water Writes (reusing dailyCheckins without overwriting sibling fields) ----------

export async function setStepsForDate(uid: string, dateKey: string, steps: number): Promise<void> {
  const path = `users/${uid}/dailyCheckins/${dateKey}`;
  const cleanSteps = clampInt(steps, 0, LIMITS.STEPS_MAX);
  const ref = checkinDocRef(uid, dateKey);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        steps: cleanSteps,
        isSample: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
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

export async function setWaterGlassesForDate(
  uid: string,
  dateKey: string,
  waterGlasses: number
): Promise<void> {
  const path = `users/${uid}/dailyCheckins/${dateKey}`;
  const cleanGlasses = clampInt(waterGlasses, 0, LIMITS.WATER_GLASSES_MAX);
  const ref = checkinDocRef(uid, dateKey);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        waterGlasses: cleanGlasses,
        isSample: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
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

export async function updateProfileStepGoal(uid: string, stepGoal: number): Promise<void> {
  const path = `users/${uid}/profile/main`;
  const cleanGoal = clampInt(stepGoal, 0, HEALTH_LIMITS.STEP_GOAL_MAX);
  try {
    await updateDoc(profileDocRef(uid), {
      stepGoal: cleanGoal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Weekly Exercise Plan CRUD ----------

function sanitizePlannedExercise(raw: PlannedExercise): PlannedExercise {
  const allowedCategories: ExerciseCategory[] = [
    'strength',
    'cardio',
    'walking',
    'yoga',
    'stretching',
    'mobility',
    'custom',
  ];
  return {
    id: raw.id || generateExerciseId(),
    name: cleanStr(raw.name, HEALTH_LIMITS.EXERCISE_NAME_MAX),
    category: allowedCategories.includes(raw.category) ? raw.category : 'custom',
    plannedMinutes: clampInt(raw.plannedMinutes, 0, HEALTH_LIMITS.PLANNED_MINUTES_MAX),
    plannedSets: clampInt(raw.plannedSets, 0, HEALTH_LIMITS.SETS_MAX),
    plannedReps: cleanStr(raw.plannedReps, HEALTH_LIMITS.REPS_MAX_LEN),
    notes: cleanStr(raw.notes, HEALTH_LIMITS.EXERCISE_NOTES_MAX),
  };
}

export async function saveExercisePlanDay(
  uid: string,
  dayOfWeek: DayOfWeekKey,
  data: {
    isRestDay: boolean;
    dayNotes: string;
    exercises: PlannedExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/exercisePlans/${dayOfWeek}`;
  const ref = exercisePlanDocRef(uid, dayOfWeek);
  const safeExercises = data.exercises
    .slice(0, HEALTH_LIMITS.EXERCISES_PER_DAY_MAX)
    .map(sanitizePlannedExercise)
    .filter((ex) => ex.name.length > 0);
  const safeNotes = cleanStr(data.dayNotes, HEALTH_LIMITS.DAY_NOTES_MAX);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        isRestDay: Boolean(data.isRestDay),
        dayNotes: safeNotes,
        exercises: safeExercises,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dayOfWeek,
        isRestDay: Boolean(data.isRestDay),
        dayNotes: safeNotes,
        exercises: safeExercises,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Daily Exercise Log / Checklist CRUD ----------

function sanitizeLogEntry(raw: ExerciseLogEntry): ExerciseLogEntry {
  const allowedCategories: ExerciseCategory[] = [
    'strength',
    'cardio',
    'walking',
    'yoga',
    'stretching',
    'mobility',
    'custom',
  ];
  const allowedStatuses: ExerciseCompletionStatus[] = ['pending', 'completed', 'partial', 'skipped'];
  return {
    exerciseId: cleanStr(raw.exerciseId, 64) || generateExerciseId(),
    name: cleanStr(raw.name, HEALTH_LIMITS.EXERCISE_NAME_MAX),
    category: allowedCategories.includes(raw.category) ? raw.category : 'custom',
    plannedMinutes: clampInt(raw.plannedMinutes, 0, HEALTH_LIMITS.PLANNED_MINUTES_MAX),
    plannedSets: clampInt(raw.plannedSets, 0, HEALTH_LIMITS.SETS_MAX),
    plannedReps: cleanStr(raw.plannedReps, HEALTH_LIMITS.REPS_MAX_LEN),
    status: allowedStatuses.includes(raw.status) ? raw.status : 'pending',
    actualMinutes: clampInt(raw.actualMinutes, 0, HEALTH_LIMITS.ACTUAL_MINUTES_MAX),
    completedSets: clampInt(raw.completedSets, 0, HEALTH_LIMITS.SETS_MAX),
    completedReps: cleanStr(raw.completedReps, HEALTH_LIMITS.REPS_MAX_LEN),
    notes: cleanStr(raw.notes, HEALTH_LIMITS.EXERCISE_NOTES_MAX),
  };
}

export async function saveExerciseLogForDate(
  uid: string,
  dateKey: string,
  data: {
    isRestDay: boolean;
    entries: ExerciseLogEntry[];
    dayNotes: string;
  }
): Promise<void> {
  const path = `users/${uid}/exerciseLogs/${dateKey}`;
  const ref = exerciseLogDocRef(uid, dateKey);
  const safeEntries = data.entries
    .slice(0, HEALTH_LIMITS.LOG_ENTRIES_MAX)
    .map(sanitizeLogEntry)
    .filter((en) => en.name.length > 0);
  const safeNotes = cleanStr(data.dayNotes, HEALTH_LIMITS.DAY_NOTES_MAX);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        isRestDay: Boolean(data.isRestDay),
        entries: safeEntries,
        dayNotes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey,
        isRestDay: Boolean(data.isRestDay),
        entries: safeEntries,
        dayNotes: safeNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type { ExercisePlan, ExerciseLog };
