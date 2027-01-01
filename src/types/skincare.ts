import type { Timestamp } from 'firebase/firestore';

export type SkincareCategory =
  | 'Cleanser'
  | 'Moisturiser'
  | 'Sunscreen'
  | 'Serum'
  | 'Toner'
  | 'Exfoliant'
  | 'Treatment'
  | 'Face mask'
  | 'Haircare'
  | 'Scalp care'
  | 'Other';

export type SkincareProductStatus =
  | 'Currently using'
  | 'Not started'
  | 'Paused'
  | 'Finished'
  | 'Expired';

export type SkincarePhotoLabel = 'front' | 'ingredients' | 'other';
export type SkincareMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
export type SkincareRoutineType = 'am' | 'pm' | 'haircare';
export type SkincareUsageRoutineType = SkincareRoutineType | 'standalone';
export type SkincareFrequency = 'daily' | 'weekly' | 'specific-days' | 'custom';
export type SkincareStepStatus = 'pending' | 'completed' | 'skipped';
export type SkincareIntroOutcome = 'testing' | 'continued' | 'paused' | 'stopped';
export type SkincareProgressArea = 'skin' | 'hair' | 'scalp';
export type WeekdayCode = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export const SKINCARE_CATEGORIES: readonly SkincareCategory[] = [
  'Cleanser',
  'Moisturiser',
  'Sunscreen',
  'Serum',
  'Toner',
  'Exfoliant',
  'Treatment',
  'Face mask',
  'Haircare',
  'Scalp care',
  'Other',
];

export const SKINCARE_STATUSES: readonly SkincareProductStatus[] = [
  'Currently using',
  'Not started',
  'Paused',
  'Finished',
  'Expired',
];

export const HAIRCARE_STEP_TYPES: readonly string[] = [
  'Shampoo',
  'Conditioner',
  'Hair mask',
  'Leave-in product',
  'Hair serum',
  'Scalp care',
  'Oil / Pre-wash',
  'Other treatment',
];

export const SKINCARE_WEEKDAYS: readonly { code: WeekdayCode; label: string; short: string }[] = [
  { code: 'mon', label: 'Monday', short: 'Mon' },
  { code: 'tue', label: 'Tuesday', short: 'Tue' },
  { code: 'wed', label: 'Wednesday', short: 'Wed' },
  { code: 'thu', label: 'Thursday', short: 'Thu' },
  { code: 'fri', label: 'Friday', short: 'Fri' },
  { code: 'sat', label: 'Saturday', short: 'Sat' },
  { code: 'sun', label: 'Sunday', short: 'Sun' },
];

export const SKINCARE_JOURNAL_TAGS: readonly string[] = [
  'Dryness',
  'Oiliness',
  'Breakout',
  'Redness',
  'Flaky scalp',
  'Itchy scalp',
  'Smooth texture',
  'Sensitive',
  'Wash day',
  'Humid weather',
  'Dry weather',
  'Balanced',
];

export interface SkincareProduct {
  id: string;
  ownerId: string;
  name: string;
  brand: string;
  category: SkincareCategory;
  productType: string;
  ingredients: string;
  description: string;
  usageInstructions: string;
  purchaseDate: string;
  openingDate: string;
  expiryDate: string;
  notes: string;
  status: SkincareProductStatus;
  photoCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareProductDraft {
  name: string;
  brand: string;
  category: SkincareCategory;
  productType: string;
  ingredients: string;
  description: string;
  usageInstructions: string;
  purchaseDate: string;
  openingDate: string;
  expiryDate: string;
  notes: string;
  status: SkincareProductStatus;
}

export interface SkincareProductPhoto {
  id: string;
  ownerId: string;
  productId: string;
  label: SkincarePhotoLabel;
  mimeType: SkincareMimeType;
  dataUrl: string;
  caption: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareRoutineStep {
  id: string;
  productId: string;
  productName: string;
  stepType: string;
  frequency: SkincareFrequency;
  daysOfWeek: WeekdayCode[];
  intervalDays: number;
  instructions: string;
  waitNotes: string;
  startDate: string;
}

export interface SkincareRoutine {
  id: SkincareRoutineType;
  ownerId: string;
  routineType: SkincareRoutineType;
  steps: SkincareRoutineStep[];
  notes: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareStepResult {
  stepId: string;
  productId: string;
  productName: string;
  status: SkincareStepStatus;
  usedProduct: boolean;
  notes: string;
}

export interface SkincareRoutineLog {
  id: string;
  ownerId: string;
  routineType: SkincareRoutineType;
  dateKey: string;
  stepResults: SkincareStepResult[];
  washDay: boolean;
  observations: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareUsageLog {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  dateKey: string;
  timeHHMM: string;
  routineType: SkincareUsageRoutineType;
  completed: boolean;
  notes: string;
  observations: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareJournalEntry {
  id: string;
  ownerId: string;
  dateKey: string;
  skinObservations: string;
  scalpObservations: string;
  dryness: number;
  oiliness: number;
  texture: number;
  irritation: number;
  tags: string[];
  notes: string;
  photoIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareIntroduction {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  introductionDate: string;
  plannedFrequency: string;
  initialObservations: string;
  followUpObservations: string;
  outcome: SkincareIntroOutcome;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SkincareProgressPhoto {
  id: string;
  ownerId: string;
  area: SkincareProgressArea;
  dateKey: string;
  mimeType: SkincareMimeType;
  dataUrl: string;
  notes: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExtractedProductData {
  name: string;
  brand: string;
  category: SkincareCategory;
  productType: string;
  ingredients: string;
  description: string;
  usageInstructions: string;
  warnings: string[];
}

export interface SkincareAssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function getWeekdayCode(dateKey: string): WeekdayCode {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, m - 1, d);
  const map: WeekdayCode[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[dt.getDay()] ?? 'mon';
}

export function getRoutineLogId(routineType: SkincareRoutineType, dateKey: string): string {
  return `slog_${routineType}_${dateKey}`;
}

export function isStepDueOnDate(step: SkincareRoutineStep, dateKey: string): boolean {
  if (step.startDate && dateKey < step.startDate) return false;
  if (step.frequency === 'daily') return true;
  if (step.frequency === 'specific-days') {
    const code = getWeekdayCode(dateKey);
    return step.daysOfWeek.length === 0 ? true : step.daysOfWeek.includes(code);
  }
  if (step.frequency === 'weekly') {
    if (!step.startDate) return step.daysOfWeek.includes(getWeekdayCode(dateKey));
    const [sy, sm, sd] = step.startDate.split('-').map((n) => Number.parseInt(n, 10));
    const [ty, tm, td] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
    const start = new Date(sy, sm - 1, sd);
    const target = new Date(ty, tm - 1, td);
    const diffDays = Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays % 7 === 0;
  }
  if (step.frequency === 'custom') {
    const interval = Math.max(1, step.intervalDays || 1);
    if (!step.startDate) return true;
    const [sy, sm, sd] = step.startDate.split('-').map((n) => Number.parseInt(n, 10));
    const [ty, tm, td] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
    const start = new Date(sy, sm - 1, sd);
    const target = new Date(ty, tm - 1, td);
    const diffDays = Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays % interval === 0;
  }
  return true;
}

export function getProductUsageFrequencyLabel(
  product: SkincareProduct,
  usageLogs: SkincareUsageLog[],
  todayKey: string
): 'Consistently used' | 'Rarely used' | 'Not yet introduced' | 'Paused' | 'Finished' | 'Expired' {
  if (product.status === 'Paused') return 'Paused';
  if (product.status === 'Finished') return 'Finished';
  if (product.status === 'Expired') return 'Expired';
  const applied = usageLogs.filter((l) => l.productId === product.id && l.completed);
  if (applied.length === 0) {
    return product.status === 'Not started' ? 'Not yet introduced' : 'Rarely used';
  }
  const [ty, tm, td] = todayKey.split('-').map((n) => Number.parseInt(n, 10));
  const today = new Date(ty, tm - 1, td).getTime();
  const recent14 = applied.filter((l) => {
    const [ly, lm, ld] = l.dateKey.split('-').map((n) => Number.parseInt(n, 10));
    const diff = (today - new Date(ly, lm - 1, ld).getTime()) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 14;
  });
  return recent14.length >= 4 ? 'Consistently used' : 'Rarely used';
}

export function describeStepSchedule(step: SkincareRoutineStep): string {
  if (step.frequency === 'daily') return 'Daily';
  if (step.frequency === 'weekly') {
    return step.daysOfWeek.length > 0
      ? `Weekly (${step.daysOfWeek.map((d) => d.charAt(0).toUpperCase() + d.slice(1)).join(', ')})`
      : 'Weekly';
  }
  if (step.frequency === 'specific-days') {
    return step.daysOfWeek.length > 0
      ? step.daysOfWeek.map((d) => d.charAt(0).toUpperCase() + d.slice(1)).join(', ')
      : 'Specific days';
  }
  return `Every ${Math.max(1, step.intervalDays || 1)} day${step.intervalDays === 1 ? '' : 's'}`;
}
