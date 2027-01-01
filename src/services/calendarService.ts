import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CALENDAR_LIMITS,
  type PersonalCalendarEventDraft,
} from '../types/calendar';

function genEventId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
  return `cal_${rand}`;
}

export const calendarEventsCol = (uid: string) => collection(db, 'users', uid, 'calendarEvents');
export const calendarEventRef = (uid: string, eventId: string) =>
  doc(db, 'users', uid, 'calendarEvents', eventId);

function sanitizeDraft(draft: PersonalCalendarEventDraft) {
  const title = draft.title.trim().slice(0, CALENDAR_LIMITS.TITLE_MAX);
  if (!title) throw new Error('Event title is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateKey)) {
    throw new Error('Please choose a valid date.');
  }
  const startTime = /^\d{2}:\d{2}$/.test(draft.startTime) ? draft.startTime : '';
  const endTime = /^\d{2}:\d{2}$/.test(draft.endTime) ? draft.endTime : '';
  const reminderMinutesBefore = Math.min(60, Math.max(0, Math.round(draft.reminderMinutesBefore || 0)));

  return {
    title,
    description: draft.description.trim().slice(0, CALENDAR_LIMITS.DESCRIPTION_MAX),
    dateKey: draft.dateKey,
    startTime,
    endTime,
    category: draft.category,
    reminderEnabled: Boolean(draft.reminderEnabled && startTime),
    reminderMinutesBefore,
    recurrence: draft.recurrence,
    notes: draft.notes.trim().slice(0, CALENDAR_LIMITS.NOTES_MAX),
    completed: Boolean(draft.completed),
  };
}

export async function createCalendarEvent(
  uid: string,
  draft: PersonalCalendarEventDraft
): Promise<string> {
  const id = genEventId();
  const path = `users/${uid}/calendarEvents/${id}`;
  const clean = sanitizeDraft(draft);
  try {
    await setDoc(calendarEventRef(uid, id), {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCalendarEvent(
  uid: string,
  eventId: string,
  draft: PersonalCalendarEventDraft
): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  const clean = sanitizeDraft(draft);
  try {
    await updateDoc(calendarEventRef(uid, eventId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleCalendarEventCompleted(
  uid: string,
  eventId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    await updateDoc(calendarEventRef(uid, eventId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function rescheduleCalendarEvent(
  uid: string,
  eventId: string,
  dateKey: string,
  startTime: string,
  endTime: string
): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    await updateDoc(calendarEventRef(uid, eventId), {
      dateKey,
      startTime: /^\d{2}:\d{2}$/.test(startTime) ? startTime : '',
      endTime: /^\d{2}:\d{2}$/.test(endTime) ? endTime : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEvent(uid: string, eventId: string): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    await deleteDoc(calendarEventRef(uid, eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
