import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getProgressInsightId } from '../types/progress';

export const progressInsightsCol = (uid: string) =>
  collection(db, 'users', uid, 'progressInsights');
export const progressInsightRef = (uid: string, id: string) =>
  doc(db, 'users', uid, 'progressInsights', id);

export async function saveProgressInsight(
  uid: string,
  period: 'weekly' | 'monthly',
  anchorKey: string,
  rangeStart: string,
  rangeEnd: string,
  facts: string[],
  interpretations: string[]
): Promise<string> {
  const id = getProgressInsightId(period, anchorKey);
  const path = `users/${uid}/progressInsights/${id}`;
  const ref = progressInsightRef(uid, id);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        rangeStart,
        rangeEnd,
        facts: facts.slice(0, 12),
        interpretations: interpretations.slice(0, 12),
        dismissed: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        period,
        rangeStart,
        rangeEnd,
        facts: facts.slice(0, 12),
        interpretations: interpretations.slice(0, 12),
        dismissed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setProgressInsightDismissed(
  uid: string,
  insightId: string,
  dismissed: boolean
): Promise<void> {
  const path = `users/${uid}/progressInsights/${insightId}`;
  try {
    await updateDoc(progressInsightRef(uid, insightId), {
      dismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
