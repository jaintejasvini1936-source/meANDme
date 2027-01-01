import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  encryptDiaryAttachment,
  encryptDiaryEntry,
  type NewVaultSetupBundle,
} from '../lib/diaryCrypto';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  DiaryAttachmentEncrypted,
  DiaryAttachmentPayload,
  DiaryEntryPayload,
} from '../types/diary';

/**
 * Saves initial vault key-wrapping metadata. No plaintext PIN, recovery key, or DEK is stored.
 */
export async function saveNewDiaryVaultMeta(
  uid: string,
  bundle: NewVaultSetupBundle,
  autoLockMinutes = 5
): Promise<void> {
  const docPath = `users/${uid}/diaryMeta/vault`;
  try {
    await setDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'), {
      ownerId: uid,
      version: bundle.version,
      kdfIterations: bundle.kdfIterations,
      pinSalt: bundle.pinSalt,
      pinWrapIv: bundle.pinWrapIv,
      pinWrappedDek: bundle.pinWrappedDek,
      recoverySalt: bundle.recoverySalt,
      recoveryWrapIv: bundle.recoveryWrapIv,
      recoveryWrappedDek: bundle.recoveryWrappedDek,
      autoLockMinutes: Math.max(1, Math.min(60, Math.round(autoLockMinutes))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function updateDiaryPinWrap(
  uid: string,
  wrap: {
    kdfIterations: number;
    pinSalt: string;
    pinWrapIv: string;
    pinWrappedDek: string;
    recoverySalt?: string;
    recoveryWrapIv?: string;
    recoveryWrappedDek?: string;
  }
): Promise<void> {
  const docPath = `users/${uid}/diaryMeta/vault`;
  const patch: Record<string, unknown> = {
    kdfIterations: wrap.kdfIterations,
    pinSalt: wrap.pinSalt,
    pinWrapIv: wrap.pinWrapIv,
    pinWrappedDek: wrap.pinWrappedDek,
    updatedAt: serverTimestamp(),
  };
  if (wrap.recoverySalt && wrap.recoveryWrapIv && wrap.recoveryWrappedDek) {
    patch.recoverySalt = wrap.recoverySalt;
    patch.recoveryWrapIv = wrap.recoveryWrapIv;
    patch.recoveryWrappedDek = wrap.recoveryWrappedDek;
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function updateDiaryAutoLock(
  uid: string,
  autoLockMinutes: number
): Promise<void> {
  const docPath = `users/${uid}/diaryMeta/vault`;
  try {
    await updateDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'), {
      autoLockMinutes: Math.max(1, Math.min(60, Math.round(autoLockMinutes))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

/**
 * Encrypts the entry payload in the browser via AES-256-GCM BEFORE writing to Firestore.
 * Zero plaintext title, body, or prompt ever touches the network or database.
 */
export async function createEncryptedDiaryEntry(
  uid: string,
  dekKey: CryptoKey,
  dateKey: string,
  payload: DiaryEntryPayload,
  attachmentPayloads: DiaryAttachmentPayload[] = []
): Promise<string> {
  const colPath = `users/${uid}/diaryEntries`;
  const encrypted = await encryptDiaryEntry(dekKey, payload);
  if (encrypted.ciphertext.length > 295_000) {
    throw new Error('This diary entry is too large. Try shortening the text.');
  }

  try {
    const entryRef = await addDoc(collection(db, 'users', uid, 'diaryEntries'), {
      ownerId: uid,
      dateKey,
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      attachmentCount: Math.min(6, attachmentPayloads.length),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const att of attachmentPayloads.slice(0, 6)) {
      const encAtt = await encryptDiaryAttachment(dekKey, att);
      if (encAtt.ciphertext.length > 840_000) {
        throw new Error('An encrypted photo attachment exceeded the size limit.');
      }
      await addDoc(collection(db, 'users', uid, 'diaryAttachments'), {
        ownerId: uid,
        entryId: entryRef.id,
        iv: encAtt.iv,
        ciphertext: encAtt.ciphertext,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return entryRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateEncryptedDiaryEntry(
  uid: string,
  dekKey: CryptoKey,
  entryId: string,
  dateKey: string,
  payload: DiaryEntryPayload,
  attachmentCount: number
): Promise<void> {
  const docPath = `users/${uid}/diaryEntries/${entryId}`;
  const encrypted = await encryptDiaryEntry(dekKey, payload);
  if (encrypted.ciphertext.length > 295_000) {
    throw new Error('This diary entry is too large. Try shortening the text.');
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'diaryEntries', entryId), {
      dateKey,
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      attachmentCount: Math.max(0, Math.min(6, Math.round(attachmentCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function addEncryptedDiaryAttachment(
  uid: string,
  dekKey: CryptoKey,
  entryId: string,
  attachment: DiaryAttachmentPayload,
  currentCount: number
): Promise<string> {
  const colPath = `users/${uid}/diaryAttachments`;
  if (currentCount >= 6) throw new Error('Maximum 6 encrypted photos per entry.');
  const encAtt = await encryptDiaryAttachment(dekKey, attachment);
  if (encAtt.ciphertext.length > 840_000) {
    throw new Error('Encrypted photo is too large after compression.');
  }
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'diaryAttachments'), {
      ownerId: uid,
      entryId,
      iv: encAtt.iv,
      ciphertext: encAtt.ciphertext,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const entryRef = doc(db, 'users', uid, 'diaryEntries', entryId);
    // Re-read not required; caller provides current encrypted doc count
    await updateDoc(entryRef, {
      attachmentCount: Math.min(6, currentCount + 1),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function fetchEncryptedAttachmentsForEntry(
  uid: string,
  entryId: string
): Promise<DiaryAttachmentEncrypted[]> {
  const colPath = `users/${uid}/diaryAttachments`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'diaryAttachments'),
        where('ownerId', '==', uid),
        where('entryId', '==', entryId),
        limit(12)
      )
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DiaryAttachmentEncrypted, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function deleteEncryptedDiaryAttachment(
  uid: string,
  entryId: string,
  attachmentId: string,
  currentCount: number
): Promise<void> {
  const docPath = `users/${uid}/diaryAttachments/${attachmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'diaryAttachments', attachmentId));
    await updateDoc(doc(db, 'users', uid, 'diaryEntries', entryId), {
      attachmentCount: Math.max(0, currentCount - 1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function deleteEncryptedDiaryEntry(
  uid: string,
  entryId: string
): Promise<void> {
  const docPath = `users/${uid}/diaryEntries/${entryId}`;
  try {
    const attSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'diaryAttachments'),
        where('ownerId', '==', uid),
        where('entryId', '==', entryId),
        limit(20)
      )
    );
    for (const a of attSnap.docs) {
      await deleteDoc(a.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'diaryEntries', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
