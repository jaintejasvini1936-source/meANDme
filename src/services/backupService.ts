import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  decryptDiaryAttachment,
  decryptDiaryEntry,
  unlockVaultWithPin,
  type VaultWrapFields,
} from '../lib/diaryCrypto';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BACKUP_APPLICATION_NAME,
  BACKUP_MODULES,
  BACKUP_SCHEMA_VERSION,
  type BackupModuleCount,
  type BackupModuleKey,
  type BackupValidationResult,
  type CsvExportKind,
  type MeandmeBackupEnvelope,
  type RestoreExecutionResult,
  type RestoreMode,
  type SerializedRecord,
} from '../types/backup';
import type { DiaryAttachmentEncrypted, DiaryEntryEncrypted, DiaryVaultMeta } from '../types/diary';
import { updateProfilePreferences } from './notebookService';
import type {
  DateFormatOption,
  DefaultCalendarViewOption,
  ReminderPreferences,
  TextScaleOption,
  ThemeMode,
  TimeFormatOption,
  UserProfile,
} from '../types/notebook';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const ATTACHMENT_COLLECTIONS = new Set([
  'skincareProductPhotos',
  'skincareProgressPhotos',
  'diaryAttachments',
]);
const ALLOWED_COLLECTIONS = new Set(BACKUP_MODULES.flatMap((m) => m.collections));
const MAX_BATCH_OPS = 350;

function serializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val ?? null;
  if (val instanceof Timestamp) {
    return { __ts: val.toDate().toISOString() };
  }
  if (Array.isArray(val)) {
    return val.map(serializeValue);
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.toDate === 'function') {
      try {
        return { __ts: (obj.toDate() as Date).toISOString() };
      } catch {
        return null;
      }
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

function deserializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val ?? null;
  if (Array.isArray(val)) {
    return val.map(deserializeValue);
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (
      Object.keys(obj).length === 1 &&
      typeof obj.__ts === 'string' &&
      !Number.isNaN(Date.parse(obj.__ts))
    ) {
      return Timestamp.fromDate(new Date(obj.__ts));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = deserializeValue(v);
    }
    return out;
  }
  return val;
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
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

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Mitigate CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function fetchModuleSummaryCounts(
  uid: string
): Promise<Record<BackupModuleKey, { records: number; attachments: number }>> {
  const result = {} as Record<BackupModuleKey, { records: number; attachments: number }>;
  for (const mod of BACKUP_MODULES) {
    let records = 0;
    let attachments = 0;
    for (const colName of mod.collections) {
      try {
        if (colName === 'profile') {
          const snap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
          if (snap.exists()) records += 1;
        } else if (colName === 'diaryMeta') {
          const snap = await getDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'));
          if (snap.exists()) records += 1;
        } else {
          const snap = await getDocs(
            query(collection(db, 'users', uid, colName), where('ownerId', '==', uid))
          );
          if (ATTACHMENT_COLLECTIONS.has(colName)) {
            attachments += snap.size;
          } else {
            records += snap.size;
          }
        }
      } catch {
        // Leave partial count as 0 if a single subcollection is unreachable
      }
    }
    result[mod.key] = { records, attachments };
  }
  return result;
}

/**
 * Exports a versioned JSON backup strictly scoped to the authenticated user's account.
 * Diary entries and attachments remain AES-256-GCM encrypted ciphertext by default.
 */
export async function exportFullBackupJson(
  uid: string,
  options: { includeEncryptedDiary: boolean; selectedModules?: BackupModuleKey[] }
): Promise<{ filename: string; totalRecords: number; totalAttachments: number }> {
  const selected = new Set<BackupModuleKey>(
    options.selectedModules ?? BACKUP_MODULES.map((m) => m.key)
  );
  if (!options.includeEncryptedDiary) {
    selected.delete('diaryEncrypted');
  }

  const collectionsData: Record<string, SerializedRecord[]> = {};
  let totalRecords = 0;
  let totalAttachments = 0;

  try {
    for (const mod of BACKUP_MODULES) {
      if (!selected.has(mod.key)) continue;
      for (const colName of mod.collections) {
        if (colName === 'profile') {
          const snap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
          if (snap.exists()) {
            collectionsData.profile = [
              { id: 'main', data: serializeValue(snap.data()) as Record<string, unknown> },
            ];
            totalRecords += 1;
          } else {
            collectionsData.profile = [];
          }
        } else if (colName === 'diaryMeta') {
          const snap = await getDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'));
          if (snap.exists()) {
            collectionsData.diaryMeta = [
              { id: 'vault', data: serializeValue(snap.data()) as Record<string, unknown> },
            ];
            totalRecords += 1;
          } else {
            collectionsData.diaryMeta = [];
          }
        } else {
          const snap = await getDocs(
            query(collection(db, 'users', uid, colName), where('ownerId', '==', uid))
          );
          const records: SerializedRecord[] = snap.docs.map((d) => ({
            id: d.id,
            data: serializeValue(d.data()) as Record<string, unknown>,
          }));
          collectionsData[colName] = records;
          if (ATTACHMENT_COLLECTIONS.has(colName)) {
            totalAttachments += records.length;
          } else {
            totalRecords += records.length;
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/backup`);
  }

  const envelope: MeandmeBackupEnvelope = {
    application: BACKUP_APPLICATION_NAME,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exportedForUid: uid,
    includesEncryptedDiary: selected.has('diaryEncrypted'),
    note: selected.has('diaryEncrypted')
      ? 'Private diary records are included strictly as AES-256-GCM encrypted ciphertext. Your PIN or Recovery Key is required to decrypt them.'
      : 'Private diary records were excluded from this backup.',
    collections: collectionsData,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `meandme-backup-v${BACKUP_SCHEMA_VERSION}-${stamp}.json`;
  triggerDownload(JSON.stringify(envelope, null, 2), filename, 'application/json;charset=utf-8;');
  return { filename, totalRecords, totalAttachments };
}

/**
 * Exports clean CSV spreadsheets for safe non-diary modules with formula-injection protection.
 */
export async function exportModuleCsv(uid: string, kind: CsvExportKind): Promise<number> {
  const stamp = new Date().toISOString().slice(0, 10);
  try {
    if (kind === 'tasks') {
      const snap = await getDocs(query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid)));
      const headers = ['Title', 'Category', 'Priority', 'Top Priority', 'Due Date', 'Reminder', 'Recurrence', 'Completed', 'Notes'];
      const rows = snap.docs.map((d) => {
        const t = d.data();
        return [t.title, t.category, t.priority, t.isTopPriority ? 'Yes' : 'No', t.dueDate, t.reminderTime, t.recurrence, t.completed ? 'Yes' : 'No', t.notes].map(escapeCsvCell).join(',');
      });
      triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-tasks-${stamp}.csv`, 'text/csv;charset=utf-8;');
      return snap.size;
    }

    if (kind === 'dailyCheckins') {
      const snap = await getDocs(query(collection(db, 'users', uid, 'dailyCheckins'), where('ownerId', '==', uid)));
      const headers = ['Date', 'Mood', 'Energy (1-5)', 'Water Glasses', 'Steps', 'Note'];
      const rows = snap.docs.map((d) => {
        const c = d.data();
        return [c.dateKey, c.mood, c.energyLevel, c.waterGlasses, c.steps, c.moodNote].map(escapeCsvCell).join(',');
      });
      triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-health-checkins-${stamp}.csv`, 'text/csv;charset=utf-8;');
      return snap.size;
    }

    if (kind === 'emotionCheckins') {
      const snap = await getDocs(query(collection(db, 'users', uid, 'emotionCheckins'), where('ownerId', '==', uid)));
      const headers = ['Date', 'Slot', 'Time', 'Primary Mood', 'Emotions', 'Intensity (1-10)', 'Energy (1-10)', 'Triggers', 'Notes'];
      const rows = snap.docs.map((d) => {
        const e = d.data();
        const tags = Array.isArray(e.emotions) ? e.emotions.join('; ') : '';
        return [e.dateKey, e.slot, e.timeHHMM, e.primaryMood, tags, e.intensity, e.energyLevel, e.triggers, e.notes].map(escapeCsvCell).join(',');
      });
      triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-emotions-${stamp}.csv`, 'text/csv;charset=utf-8;');
      return snap.size;
    }

    if (kind === 'medications') {
      const snap = await getDocs(query(collection(db, 'users', uid, 'medications'), where('ownerId', '==', uid)));
      const headers = ['Name', 'Dosage', 'Unit', 'Frequency', 'Scheduled Times', 'Start Date', 'End Date', 'Status', 'Doctor', 'Instructions', 'Notes'];
      const rows = snap.docs.map((d) => {
        const m = d.data();
        const times = Array.isArray(m.scheduledTimes) ? m.scheduledTimes.join('; ') : '';
        return [m.name, m.dosage, m.dosageUnit, m.frequency, times, m.startDate, m.endDate, m.status, m.prescribingDoctor, m.instructions, m.notes].map(escapeCsvCell).join(',');
      });
      triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-medications-${stamp}.csv`, 'text/csv;charset=utf-8;');
      return snap.size;
    }

    if (kind === 'learningLogs') {
      const snap = await getDocs(query(collection(db, 'users', uid, 'gsocLearningLogs'), where('ownerId', '==', uid)));
      const headers = ['Date', 'Topic', 'Skill', 'Minutes', 'Confidence (1-5)', 'Resource', 'What I Learned', 'Practical Work'];
      const rows = snap.docs.map((d) => {
        const l = d.data();
        return [l.date, l.topic, l.skill, l.minutesSpent, l.confidence, l.resource, l.whatILearned, l.practicalWork].map(escapeCsvCell).join(',');
      });
      triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-learning-logs-${stamp}.csv`, 'text/csv;charset=utf-8;');
      return snap.size;
    }

    const snap = await getDocs(query(collection(db, 'users', uid, 'calendarEvents'), where('ownerId', '==', uid)));
    const headers = ['Date', 'Title', 'Category', 'Start Time', 'End Time', 'Recurrence', 'Completed', 'Description', 'Notes'];
    const rows = snap.docs.map((d) => {
      const ev = d.data();
      return [ev.dateKey, ev.title, ev.category, ev.startTime, ev.endTime, ev.recurrence, ev.completed ? 'Yes' : 'No', ev.description, ev.notes].map(escapeCsvCell).join(',');
    });
    triggerDownload([headers.join(','), ...rows].join('\n'), `meandme-calendar-events-${stamp}.csv`, 'text/csv;charset=utf-8;');
    return snap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/csv-export`);
  }
}

/**
 * Explicit opt-in decrypted diary export.
 * Requires the user's PIN to unlock in-memory via Web Crypto API.
 * Plaintext stays strictly inside this browser download and is NEVER sent to Gemini or Firestore.
 */
export async function exportDecryptedDiaryJson(
  uid: string,
  pin: string,
  includeAttachments: boolean
): Promise<{ entryCount: number; attachmentCount: number }> {
  const metaSnap = await getDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'));
  if (!metaSnap.exists()) {
    throw new Error('No encrypted diary vault was found for this account.');
  }
  const meta = metaSnap.data() as DiaryVaultMeta;
  const wrapFields: VaultWrapFields = {
    kdfIterations: meta.kdfIterations,
    pinSalt: meta.pinSalt,
    pinWrapIv: meta.pinWrapIv,
    pinWrappedDek: meta.pinWrappedDek,
    recoverySalt: meta.recoverySalt,
    recoveryWrapIv: meta.recoveryWrapIv,
    recoveryWrappedDek: meta.recoveryWrappedDek,
  };

  // Throws "Incorrect PIN. Please try again." if AES-GCM unwrap fails
  const dekKey = await unlockVaultWithPin(pin, wrapFields);

  const entriesSnap = await getDocs(
    query(collection(db, 'users', uid, 'diaryEntries'), where('ownerId', '==', uid))
  );
  const decryptedEntries: Array<Record<string, unknown>> = [];
  let attachmentCount = 0;

  for (const entryDoc of entriesSnap.docs) {
    const enc = entryDoc.data() as Omit<DiaryEntryEncrypted, 'id'>;
    const payload = await decryptDiaryEntry(dekKey, enc.iv, enc.ciphertext);
    const entryAttachments: Array<Record<string, unknown>> = [];

    if (includeAttachments && enc.attachmentCount > 0) {
      const attSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'diaryAttachments'),
          where('ownerId', '==', uid),
          where('entryId', '==', entryDoc.id)
        )
      );
      for (const attDoc of attSnap.docs) {
        const encAtt = attDoc.data() as Omit<DiaryAttachmentEncrypted, 'id'>;
        const decAtt = await decryptDiaryAttachment(dekKey, encAtt.iv, encAtt.ciphertext);
        entryAttachments.push({
          id: attDoc.id,
          ...decAtt,
        });
        attachmentCount += 1;
      }
    }

    decryptedEntries.push({
      id: entryDoc.id,
      dateKey: enc.dateKey,
      ...payload,
      attachments: entryAttachments,
    });
  }

  decryptedEntries.sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)));

  const bundle = {
    application: BACKUP_APPLICATION_NAME,
    type: 'decrypted-private-diary-export',
    securityWarning:
      'UNENCRYPTED SENSITIVE FILE. Store offline safely or delete after reading. Never upload this file to public cloud storage.',
    exportedAt: new Date().toISOString(),
    entryCount: decryptedEntries.length,
    attachmentCount,
    entries: decryptedEntries,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    JSON.stringify(bundle, null, 2),
    `meandme-diary-DECRYPTED-${stamp}.json`,
    'application/json;charset=utf-8;'
  );

  return { entryCount: decryptedEntries.length, attachmentCount };
}

/**
 * Pure validator for uploaded backup JSON files.
 * Rejects malformed, wrong-application, unsupported-version, or corrupted structures cleanly.
 */
export function validateBackupFile(rawText: string, currentUid: string): BackupValidationResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      error: 'The selected file is not valid JSON.',
      warnings: [],
      accountMismatch: false,
      moduleCounts: [],
      totalRecords: 0,
      totalAttachments: 0,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      error: 'Backup file format is invalid (expected a JSON object).',
      warnings: [],
      accountMismatch: false,
      moduleCounts: [],
      totalRecords: 0,
      totalAttachments: 0,
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.application !== BACKUP_APPLICATION_NAME) {
    return {
      valid: false,
      error: 'This file does not appear to be a meandme. backup export.',
      warnings: [],
      accountMismatch: false,
      moduleCounts: [],
      totalRecords: 0,
      totalAttachments: 0,
    };
  }

  if (obj.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Unsupported backup schema version (${String(obj.schemaVersion ?? 'missing')}). Expected version ${BACKUP_SCHEMA_VERSION}.`,
      warnings: [],
      accountMismatch: false,
      moduleCounts: [],
      totalRecords: 0,
      totalAttachments: 0,
    };
  }

  if (!obj.collections || typeof obj.collections !== 'object' || Array.isArray(obj.collections)) {
    return {
      valid: false,
      error: 'Backup file is missing the collections container.',
      warnings: [],
      accountMismatch: false,
      moduleCounts: [],
      totalRecords: 0,
      totalAttachments: 0,
    };
  }

  const rawCols = obj.collections as Record<string, unknown>;
  const cleanCols: Record<string, SerializedRecord[]> = {};

  for (const [colName, list] of Object.entries(rawCols)) {
    if (!ALLOWED_COLLECTIONS.has(colName)) {
      warnings.push(`Ignored unrecognized collection "${colName}".`);
      continue;
    }
    if (!Array.isArray(list)) {
      return {
        valid: false,
        error: `Collection "${colName}" is corrupted (expected an array).`,
        warnings: [],
        accountMismatch: false,
        moduleCounts: [],
        totalRecords: 0,
        totalAttachments: 0,
      };
    }
    const validList: SerializedRecord[] = [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i] as Record<string, unknown> | null;
      if (
        !item ||
        typeof item !== 'object' ||
        typeof item.id !== 'string' ||
        !SAFE_ID_RE.test(item.id) ||
        !item.data ||
        typeof item.data !== 'object' ||
        Array.isArray(item.data)
      ) {
        return {
          valid: false,
          error: `Record #${i + 1} in "${colName}" has an invalid ID or payload.`,
          warnings: [],
          accountMismatch: false,
          moduleCounts: [],
          totalRecords: 0,
          totalAttachments: 0,
        };
      }
      // Verify encrypted diary entries never contain unexpected plaintext fields
      if (colName === 'diaryEntries') {
        const d = item.data as Record<string, unknown>;
        if (typeof d.iv !== 'string' || typeof d.ciphertext !== 'string' || typeof d.dateKey !== 'string') {
          return {
            valid: false,
            error: 'Encrypted diary entry is missing required ciphertext fields (iv, ciphertext, dateKey).',
            warnings: [],
            accountMismatch: false,
            moduleCounts: [],
            totalRecords: 0,
            totalAttachments: 0,
          };
        }
      }
      validList.push({ id: item.id, data: item.data as Record<string, unknown> });
    }
    cleanCols[colName] = validList;
  }

  const exportedForUid = typeof obj.exportedForUid === 'string' ? obj.exportedForUid : '';
  const accountMismatch = Boolean(exportedForUid && exportedForUid !== currentUid);
  if (accountMismatch) {
    warnings.push(
      'This backup was exported from a different account. Restoring will reassign ownership strictly to your currently signed-in account (encrypted diary records require the original vault PIN).'
    );
  }

  let totalRecords = 0;
  let totalAttachments = 0;
  const moduleCounts: BackupModuleCount[] = BACKUP_MODULES.map((mod) => {
    let present = false;
    let recordCount = 0;
    let attachmentCount = 0;
    for (const c of mod.collections) {
      if (c in cleanCols) {
        present = true;
        const len = cleanCols[c].length;
        if (ATTACHMENT_COLLECTIONS.has(c)) {
          attachmentCount += len;
        } else {
          recordCount += len;
        }
      }
    }
    totalRecords += recordCount;
    totalAttachments += attachmentCount;
    return {
      key: mod.key,
      label: mod.label,
      recordCount,
      attachmentCount,
      duplicateCount: 0,
      newCount: recordCount + attachmentCount,
      present,
    };
  });

  const envelope: MeandmeBackupEnvelope = {
    application: BACKUP_APPLICATION_NAME,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    exportedForUid,
    includesEncryptedDiary: Boolean(obj.includesEncryptedDiary),
    note: typeof obj.note === 'string' ? obj.note : '',
    collections: cleanCols,
  };

  return {
    valid: true,
    warnings,
    envelope,
    accountMismatch,
    moduleCounts,
    totalRecords,
    totalAttachments,
  };
}

/**
 * Checks existing IDs in Firestore to report exact duplicate vs. new counts before restoring.
 */
export async function estimateRestoreDuplicates(
  uid: string,
  validation: BackupValidationResult
): Promise<BackupValidationResult> {
  if (!validation.valid || !validation.envelope) return validation;
  const cols = validation.envelope.collections;
  const updatedCounts: BackupModuleCount[] = [];

  for (const modMeta of BACKUP_MODULES) {
    const existing = validation.moduleCounts.find((m) => m.key === modMeta.key);
    if (!existing || !existing.present) {
      if (existing) updatedCounts.push(existing);
      continue;
    }

    let dupCount = 0;
    let totalInMod = 0;
    for (const colName of modMeta.collections) {
      const list = cols[colName] ?? [];
      if (list.length === 0) continue;
      totalInMod += list.length;

      try {
        if (colName === 'profile') {
          const snap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
          if (snap.exists()) dupCount += 1;
        } else if (colName === 'diaryMeta') {
          const snap = await getDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'));
          if (snap.exists()) dupCount += 1;
        } else {
          const snap = await getDocs(
            query(collection(db, 'users', uid, colName), where('ownerId', '==', uid))
          );
          const liveIds = new Set(snap.docs.map((d) => d.id));
          for (const rec of list) {
            if (liveIds.has(rec.id)) dupCount += 1;
          }
        }
      } catch {
        // Proceed gracefully without blocking preview
      }
    }

    updatedCounts.push({
      ...existing,
      duplicateCount: dupCount,
      newCount: Math.max(0, totalInMod - dupCount),
    });
  }

  return {
    ...validation,
    moduleCounts: updatedCounts,
  };
}

function normalizeDocForRestore(
  colName: string,
  raw: Record<string, unknown>,
  uid: string
): DocumentData {
  const revived = deserializeValue(raw) as Record<string, unknown>;
  revived.ownerId = uid;
  revived.createdAt = serverTimestamp();
  revived.updatedAt = serverTimestamp();

  // Enforce Firestore rule invariants on completion/submission timestamps
  if (colName === 'tasks' || colName === 'gsocTasks' || colName === 'gsocMilestones') {
    revived.completedAt = revived.completed === true ? serverTimestamp() : null;
  }
  if (colName === 'gsocProposals') {
    revived.submittedAt = revived.status === 'submitted' ? serverTimestamp() : null;
  }
  if (colName === 'medicationDoses') {
    revived.takenAt = revived.status === 'taken' ? serverTimestamp() : null;
  }
  return revived;
}

/**
 * Safely restores selected modules from a validated backup envelope.
 * - Pre-normalizes payloads before any write so malformed data cannot cause partial writes.
 * - Merge mode (default) skips existing record IDs cleanly.
 * - Replace mode requires explicit `confirmReplace: true`.
 */
export async function executeSafeRestore(
  uid: string,
  envelope: MeandmeBackupEnvelope,
  mode: RestoreMode,
  selectedModules: BackupModuleKey[],
  options: { confirmReplace: boolean; currentProfile: UserProfile | null }
): Promise<RestoreExecutionResult> {
  if (mode === 'replace' && !options.confirmReplace) {
    throw new Error('Explicit confirmation is required before replacing existing notebook data.');
  }

  const selectedSet = new Set(selectedModules);
  const colsToProcess = BACKUP_MODULES.filter((m) => selectedSet.has(m.key));

  // Pre-build validated write operations list before mutating Firestore
  const writeOps: Array<{ colName: string; id: string; data: DocumentData }> = [];
  const deleteRefs: Array<{ colName: string; id: string }> = [];
  let skippedDuplicates = 0;

  // Handle profile preferences separately via updateDoc (never delete profile/main)
  let profileUpdates: Record<string, unknown> | null = null;
  if (selectedSet.has('profile') && envelope.collections.profile?.length) {
    const src = envelope.collections.profile[0].data;
    profileUpdates = src;
  }

  for (const mod of colsToProcess) {
    if (mod.key === 'profile') continue;
    for (const colName of mod.collections) {
      const incoming = envelope.collections[colName] ?? [];
      if (colName === 'diaryMeta') {
        const snap = await getDoc(doc(db, 'users', uid, 'diaryMeta', 'vault'));
        if (incoming.length > 0) {
          if (mode === 'merge' && snap.exists()) {
            skippedDuplicates += 1;
          } else {
            writeOps.push({
              colName,
              id: 'vault',
              data: normalizeDocForRestore(colName, incoming[0].data, uid),
            });
          }
        }
        continue;
      }

      const snap = await getDocs(
        query(collection(db, 'users', uid, colName), where('ownerId', '==', uid))
      );
      const liveIds = new Set(snap.docs.map((d) => d.id));
      const incomingIds = new Set(incoming.map((r) => r.id));

      if (mode === 'replace') {
        snap.docs.forEach((d) => {
          if (!incomingIds.has(d.id)) {
            deleteRefs.push({ colName, id: d.id });
          }
        });
      }

      for (const rec of incoming) {
        if (mode === 'merge' && liveIds.has(rec.id)) {
          skippedDuplicates += 1;
          continue;
        }
        writeOps.push({
          colName,
          id: rec.id,
          data: normalizeDocForRestore(colName, rec.data, uid),
        });
      }
    }
  }

  // Apply profile preferences cleanly if selected
  let restoredCount = 0;
  if (profileUpdates) {
    const cur = options.currentProfile;
    await updateProfilePreferences(uid, {
      displayName:
        typeof profileUpdates.displayName === 'string' && profileUpdates.displayName.trim()
          ? profileUpdates.displayName
          : cur?.displayName || 'Friend',
      theme: profileUpdates.theme === 'dark' ? 'dark' : 'light',
      waterTargetGlasses:
        typeof profileUpdates.waterTargetGlasses === 'number'
          ? profileUpdates.waterTargetGlasses
          : cur?.waterTargetGlasses ?? 8,
      glassSizeMl:
        typeof profileUpdates.glassSizeMl === 'number'
          ? profileUpdates.glassSizeMl
          : cur?.glassSizeMl ?? 200,
      stepGoal:
        typeof profileUpdates.stepGoal === 'number' ? profileUpdates.stepGoal : cur?.stepGoal,
      timezone:
        typeof profileUpdates.timezone === 'string' && profileUpdates.timezone.trim()
          ? profileUpdates.timezone
          : cur?.timezone || 'UTC',
      dateFormat: profileUpdates.dateFormat as DateFormatOption | undefined,
      timeFormat: profileUpdates.timeFormat as TimeFormatOption | undefined,
      defaultCalendarView: profileUpdates.defaultCalendarView as
        | DefaultCalendarViewOption
        | undefined,
      accessibilityTextScale: profileUpdates.accessibilityTextScale as TextScaleOption | undefined,
      accessibilityReducedMotion:
        typeof profileUpdates.accessibilityReducedMotion === 'boolean'
          ? profileUpdates.accessibilityReducedMotion
          : undefined,
      accessibilityHighContrast:
        typeof profileUpdates.accessibilityHighContrast === 'boolean'
          ? profileUpdates.accessibilityHighContrast
          : undefined,
      reminderPreferences:
        profileUpdates.reminderPreferences &&
        typeof profileUpdates.reminderPreferences === 'object'
          ? (profileUpdates.reminderPreferences as ReminderPreferences)
          : undefined,
    });
    restoredCount += 1;
  }

  // Execute chunked Firestore write batches (<= 350 ops per batch)
  const allOps: Array<
    | { type: 'set'; colName: string; id: string; data: DocumentData }
    | { type: 'delete'; colName: string; id: string }
  > = [
    ...writeOps.map((w) => ({ type: 'set' as const, ...w })),
    ...deleteRefs.map((d) => ({ type: 'delete' as const, ...d })),
  ];

  try {
    for (let i = 0; i < allOps.length; i += MAX_BATCH_OPS) {
      const chunk = allOps.slice(i, i + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, 'users', uid, op.colName, op.id);
        if (op.type === 'set') {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/restore`);
  }

  return {
    mode,
    restoredCount: restoredCount + writeOps.length,
    skippedDuplicates,
    deletedCount: deleteRefs.length,
    modulesRestored: colsToProcess.map((m) => m.key),
  };
}
