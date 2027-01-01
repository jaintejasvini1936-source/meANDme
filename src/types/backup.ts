export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APPLICATION_NAME = 'meandme.';

export type BackupModuleKey =
  | 'profile'
  | 'tasks'
  | 'health'
  | 'gsoc'
  | 'medications'
  | 'skincare'
  | 'emotions'
  | 'calendar'
  | 'progress'
  | 'diaryEncrypted';

export interface BackupModuleMeta {
  key: BackupModuleKey;
  label: string;
  description: string;
  collections: readonly string[];
  sensitive?: boolean;
}

export const BACKUP_MODULES: readonly BackupModuleMeta[] = [
  {
    key: 'profile',
    label: 'Preferences & Profile',
    description: 'Theme, timezone, date/time format, water/step targets, reminders.',
    collections: ['profile'],
  },
  {
    key: 'tasks',
    label: 'My Day Tasks',
    description: 'Personal tasks, priorities, due dates, and recurrence.',
    collections: ['tasks'],
  },
  {
    key: 'health',
    label: 'My Health',
    description: 'Daily check-ins (steps, water, morning mood), exercise plans & logs.',
    collections: ['dailyCheckins', 'exercisePlans', 'exerciseLogs'],
  },
  {
    key: 'gsoc',
    label: 'My Goals / GSoC 2027',
    description: 'Roadmaps, weekly tasks, learning logs, contributions, orgs, proposals, milestones.',
    collections: [
      'gsocRoadmaps',
      'gsocTasks',
      'gsocLearningLogs',
      'gsocContributions',
      'gsocOrganisations',
      'gsocProposals',
      'gsocMilestones',
    ],
  },
  {
    key: 'medications',
    label: 'My Medications',
    description: 'Medication schedules and recorded dose history.',
    collections: ['medications', 'medicationDoses'],
  },
  {
    key: 'skincare',
    label: 'My Skincare',
    description: 'Product inventory, label & progress photos, routines, logs, and notes.',
    collections: [
      'skincareProducts',
      'skincareProductPhotos',
      'skincareRoutines',
      'skincareRoutineLogs',
      'skincareUsageLogs',
      'skincareJournal',
      'skincareIntroductions',
      'skincareProgressPhotos',
    ],
  },
  {
    key: 'emotions',
    label: 'My Emotions',
    description: 'Morning/evening check-ins and saved weekly emotional reflections.',
    collections: ['emotionCheckins', 'emotionSummaries'],
  },
  {
    key: 'calendar',
    label: 'My Calendar',
    description: 'Independent personal calendar events and reminders.',
    collections: ['calendarEvents'],
  },
  {
    key: 'progress',
    label: 'My Progress',
    description: 'Saved weekly and monthly reflection snapshots.',
    collections: ['progressInsights'],
  },
  {
    key: 'diaryEncrypted',
    label: 'Private Diary (encrypted ciphertext)',
    description: 'AES-256-GCM encrypted vault metadata, entries, and photos. Remains locked and unreadable without your PIN.',
    collections: ['diaryMeta', 'diaryEntries', 'diaryAttachments'],
    sensitive: true,
  },
];

export type SerializedRecord = {
  id: string;
  data: Record<string, unknown>;
};

export interface MeandmeBackupEnvelope {
  application: typeof BACKUP_APPLICATION_NAME;
  schemaVersion: number;
  exportedAt: string;
  exportedForUid: string;
  includesEncryptedDiary: boolean;
  note: string;
  collections: Record<string, SerializedRecord[]>;
}

export interface BackupModuleCount {
  key: BackupModuleKey;
  label: string;
  recordCount: number;
  attachmentCount: number;
  duplicateCount: number;
  newCount: number;
  present: boolean;
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  envelope?: MeandmeBackupEnvelope;
  accountMismatch: boolean;
  moduleCounts: BackupModuleCount[];
  totalRecords: number;
  totalAttachments: number;
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreExecutionResult {
  mode: RestoreMode;
  restoredCount: number;
  skippedDuplicates: number;
  deletedCount: number;
  modulesRestored: BackupModuleKey[];
}

export type CsvExportKind =
  | 'tasks'
  | 'dailyCheckins'
  | 'emotionCheckins'
  | 'medications'
  | 'learningLogs'
  | 'calendarEvents';
