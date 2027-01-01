import type { Timestamp } from 'firebase/firestore';

export const DIARY_WRITING_PROMPTS: readonly string[] = [
  'What made today meaningful?',
  'What am I feeling right now?',
  'What am I grateful for?',
  'What do I want to let go of?',
  'What did I learn about myself today?',
];

export const AUTO_LOCK_OPTIONS: readonly { minutes: number; label: string }[] = [
  { minutes: 2, label: '2 minutes' },
  { minutes: 5, label: '5 minutes' },
  { minutes: 10, label: '10 minutes' },
  { minutes: 15, label: '15 minutes' },
  { minutes: 30, label: '30 minutes' },
];

/**
 * Stored in Firestore at users/{uid}/diaryMeta/vault.
 * Contains ONLY wrapped key material — never plaintext PIN, recovery key, or DEK.
 */
export interface DiaryVaultMeta {
  ownerId: string;
  version: number;
  kdfIterations: number;
  pinSalt: string;
  pinWrapIv: string;
  pinWrappedDek: string;
  recoverySalt: string;
  recoveryWrapIv: string;
  recoveryWrappedDek: string;
  autoLockMinutes: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Stored in Firestore at users/{uid}/diaryEntries/{entryId}.
 * Strictly ciphertext — zero plaintext title, body, prompt, or metadata.
 */
export interface DiaryEntryEncrypted {
  id: string;
  ownerId: string;
  dateKey: string;
  iv: string;
  ciphertext: string;
  attachmentCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Stored in Firestore at users/{uid}/diaryAttachments/{attachmentId}.
 * Strictly ciphertext — zero plaintext filename, MIME type, or image bytes.
 */
export interface DiaryAttachmentEncrypted {
  id: string;
  ownerId: string;
  entryId: string;
  iv: string;
  ciphertext: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * In-memory decrypted payload ONLY while the user's diary vault is unlocked.
 * Cleared immediately on manual lock, inactivity auto-lock, or leaving the diary.
 */
export interface DiaryEntryPayload {
  title: string;
  bodyHtml: string;
  plainText: string;
  promptUsed: string;
  timeHHMM: string;
}

export interface DiaryEntryDecrypted {
  id: string;
  dateKey: string;
  attachmentCount: number;
  updatedAtMs: number;
  payload: DiaryEntryPayload;
}

export interface DiaryAttachmentPayload {
  mimeType: string;
  dataUrl: string;
  caption: string;
}

export interface DiaryAttachmentDecrypted {
  id: string;
  entryId: string;
  payload: DiaryAttachmentPayload;
}
