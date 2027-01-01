import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getEmotionCheckinId,
  getEmotionSummaryId,
  type EmotionCheckinDraft,
  type EmotionSummaryFacts,
  type EmotionSummaryInterpretations,
} from '../types/emotions';

function clamp(str: string, max: number): string {
  return str.trim().slice(0, max);
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

export async function saveEmotionCheckin(
  uid: string,
  draft: EmotionCheckinDraft
): Promise<string> {
  const checkinId = getEmotionCheckinId(draft.dateKey, draft.slot);
  const docPath = `users/${uid}/emotionCheckins/${checkinId}`;
  const ref = doc(db, 'users', uid, 'emotionCheckins', checkinId);
  const cleanEmotions = Array.from(
    new Set(draft.emotions.map((e) => clamp(e, 40)).filter(Boolean))
  ).slice(0, 15);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        timeHHMM: clamp(draft.timeHHMM, 5),
        primaryMood: clamp(draft.primaryMood, 60) || 'Neutral',
        emotions: cleanEmotions,
        intensity: clampInt(draft.intensity, 1, 10),
        energyLevel: clampInt(draft.energyLevel, 1, 10),
        triggers: clamp(draft.triggers, 500),
        notes: clamp(draft.notes, 1500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey: draft.dateKey,
        slot: draft.slot,
        timeHHMM: clamp(draft.timeHHMM, 5),
        primaryMood: clamp(draft.primaryMood, 60) || 'Neutral',
        emotions: cleanEmotions,
        intensity: clampInt(draft.intensity, 1, 10),
        energyLevel: clampInt(draft.energyLevel, 1, 10),
        triggers: clamp(draft.triggers, 500),
        notes: clamp(draft.notes, 1500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return checkinId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function deleteEmotionCheckin(uid: string, checkinId: string): Promise<void> {
  const docPath = `users/${uid}/emotionCheckins/${checkinId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'emotionCheckins', checkinId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function saveEmotionSummary(
  uid: string,
  params: {
    weekStart: string;
    weekEnd: string;
    recordCount: number;
    facts: EmotionSummaryFacts;
    interpretations: EmotionSummaryInterpretations;
    dismissed: boolean;
  }
): Promise<void> {
  const summaryId = getEmotionSummaryId(params.weekStart);
  const docPath = `users/${uid}/emotionSummaries/${summaryId}`;
  const ref = doc(db, 'users', uid, 'emotionSummaries', summaryId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        weekEnd: params.weekEnd,
        recordCount: clampInt(params.recordCount, 0, 100),
        facts: params.facts,
        interpretations: params.interpretations,
        dismissed: Boolean(params.dismissed),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        weekStart: params.weekStart,
        weekEnd: params.weekEnd,
        recordCount: clampInt(params.recordCount, 0, 100),
        facts: params.facts,
        interpretations: params.interpretations,
        dismissed: Boolean(params.dismissed),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function setEmotionSummaryDismissed(
  uid: string,
  weekStart: string,
  dismissed: boolean
): Promise<void> {
  const summaryId = getEmotionSummaryId(weekStart);
  const docPath = `users/${uid}/emotionSummaries/${summaryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'emotionSummaries', summaryId), {
      dismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}
