import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { DayOfWeekKey } from '../types/health';
import {
  buildDoseId,
  MED_LIMITS,
  type DoseStatus,
  type Medication,
  type MedicationDose,
  type MedicationFrequency,
  type MedicationStatus,
} from '../types/medications';

function genMedId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `med_${rand}`;
}

function cleanStr(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function cleanDate(val: string): string {
  const t = (val ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

function cleanTime(val: string): string {
  const t = (val ?? '').trim();
  return /^\d{2}:\d{2}$/.test(t) ? t : '';
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

export function medicationsCol(uid: string) {
  return collection(db, 'users', uid, 'medications');
}

export function medicationDosesCol(uid: string) {
  return collection(db, 'users', uid, 'medicationDoses');
}

export function medicationDocRef(uid: string, medicationId: string) {
  return doc(db, 'users', uid, 'medications', medicationId);
}

export function medicationDoseDocRef(uid: string, doseId: string) {
  return doc(db, 'users', uid, 'medicationDoses', doseId);
}

export interface MedicationDraft {
  name: string;
  dosage: string;
  dosageUnit: string;
  instructions: string;
  frequency: MedicationFrequency;
  daysOfWeek: DayOfWeekKey[];
  intervalDays: number;
  scheduledTimes: string[];
  startDate: string;
  endDate: string;
  prescribingDoctor: string;
  notes: string;
  status: MedicationStatus;
}

export async function saveMedication(
  uid: string,
  draft: MedicationDraft,
  editingId?: string
): Promise<string> {
  const name = cleanStr(draft.name, MED_LIMITS.NAME_MAX);
  const dosage = cleanStr(draft.dosage, MED_LIMITS.DOSAGE_MAX);
  const dosageUnit = cleanStr(draft.dosageUnit, MED_LIMITS.UNIT_MAX);
  const startDate = cleanDate(draft.startDate);
  const endDate = cleanDate(draft.endDate);

  if (!name) throw new Error('Medication name is required.');
  if (!dosage || !dosageUnit) throw new Error('Please enter both dosage and dosage unit.');
  if (!startDate) throw new Error('Please select a valid start date.');
  if (endDate && endDate < startDate) throw new Error('End date cannot be earlier than start date.');

  const uniqueTimes = Array.from(
    new Set(draft.scheduledTimes.map(cleanTime).filter(Boolean))
  )
    .sort()
    .slice(0, MED_LIMITS.TIMES_PER_MED_MAX);

  if (uniqueTimes.length === 0) {
    throw new Error('Add at least one scheduled time.');
  }

  const allowedDays: DayOfWeekKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const cleanDays = Array.from(
    new Set(draft.daysOfWeek.filter((d) => allowedDays.includes(d)))
  );

  const id = editingId || genMedId();
  const path = `users/${uid}/medications/${id}`;
  const payload = {
    name,
    dosage,
    dosageUnit,
    instructions: cleanStr(draft.instructions, MED_LIMITS.INSTRUCTIONS_MAX),
    frequency: draft.frequency,
    daysOfWeek: draft.frequency === 'daily' || draft.frequency === 'custom' ? [] : cleanDays,
    intervalDays: clampInt(draft.intervalDays || 1, MED_LIMITS.INTERVAL_MIN, MED_LIMITS.INTERVAL_MAX),
    scheduledTimes: uniqueTimes,
    startDate,
    endDate,
    prescribingDoctor: cleanStr(draft.prescribingDoctor, MED_LIMITS.DOCTOR_MAX),
    notes: cleanStr(draft.notes, MED_LIMITS.NOTES_MAX),
    status: draft.status,
    updatedAt: serverTimestamp(),
  };

  try {
    if (editingId) {
      await updateDoc(medicationDocRef(uid, id), payload);
    } else {
      await setDoc(medicationDocRef(uid, id), {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setMedicationStatus(
  uid: string,
  medicationId: string,
  status: MedicationStatus
): Promise<void> {
  const path = `users/${uid}/medications/${medicationId}`;
  try {
    await updateDoc(medicationDocRef(uid, medicationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMedication(uid: string, medicationId: string): Promise<void> {
  const path = `users/${uid}/medications/${medicationId}`;
  try {
    await deleteDoc(medicationDocRef(uid, medicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Individual Dose Records (deterministic ID prevents duplicates) ----------

export interface DoseUpdateInput {
  status: DoseStatus;
  actualTakenTime?: string;
  reminderTime?: string;
  skipReason?: string;
  notes?: string;
}

export async function recordDoseAction(
  uid: string,
  dose: MedicationDose,
  update: DoseUpdateInput
): Promise<void> {
  const doseId = buildDoseId(dose.medicationId, dose.dateKey, dose.scheduledTime);
  const path = `users/${uid}/medicationDoses/${doseId}`;
  const ref = medicationDoseDocRef(uid, doseId);

  const safeStatus: DoseStatus = update.status;
  const safeActualTime =
    safeStatus === 'taken' ? cleanTime(update.actualTakenTime || '') : '';
  const safeReminderTime =
    safeStatus === 'postponed' ? cleanTime(update.reminderTime || '') : '';
  const safeSkipReason =
    safeStatus === 'skipped' ? cleanStr(update.skipReason ?? dose.skipReason, MED_LIMITS.SKIP_REASON_MAX) : '';
  const safeNotes = cleanStr(update.notes ?? dose.notes, MED_LIMITS.DOSE_NOTES_MAX);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        reminderTime: safeReminderTime,
        status: safeStatus,
        actualTakenTime: safeActualTime,
        takenAt: safeStatus === 'taken' ? serverTimestamp() : null,
        skipReason: safeSkipReason,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        medicationId: dose.medicationId,
        medicationName: cleanStr(dose.medicationName, MED_LIMITS.NAME_MAX),
        dosageLabel: cleanStr(dose.dosageLabel, 80),
        instructionsSnapshot: cleanStr(dose.instructionsSnapshot, MED_LIMITS.INSTRUCTIONS_MAX),
        dateKey: dose.dateKey,
        scheduledTime: dose.scheduledTime,
        reminderTime: safeReminderTime,
        status: safeStatus,
        actualTakenTime: safeActualTime,
        takenAt: safeStatus === 'taken' ? serverTimestamp() : null,
        skipReason: safeSkipReason,
        notes: safeNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDoseLog(uid: string, doseId: string): Promise<void> {
  const path = `users/${uid}/medicationDoses/${doseId}`;
  try {
    await deleteDoc(medicationDoseDocRef(uid, doseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
