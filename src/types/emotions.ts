import type { Timestamp } from 'firebase/firestore';
import { addDaysToDateKey } from '../lib/dateUtils';

export type EmotionSlot = 'morning' | 'evening';

export const STANDARD_EMOTIONS: readonly string[] = [
  'Happy',
  'Calm',
  'Excited',
  'Grateful',
  'Motivated',
  'Sad',
  'Anxious',
  'Overwhelmed',
  'Frustrated',
  'Lonely',
  'Tired',
  'Confused',
  'Other',
];

export const PRIMARY_MOOD_OPTIONS: readonly string[] = [
  'Happy',
  'Calm',
  'Excited',
  'Grateful',
  'Motivated',
  'Neutral',
  'Tired',
  'Anxious',
  'Overwhelmed',
  'Sad',
  'Frustrated',
  'Lonely',
  'Confused',
  'Other',
];

export const MOOD_COLOR_MAP: Record<string, string> = {
  Happy: '#777A5A',
  Calm: '#6D8576',
  Excited: '#C18B4B',
  Grateful: '#8C9263',
  Motivated: '#A47B55',
  Neutral: '#9B8B78',
  Tired: '#84746A',
  Anxious: '#B37A56',
  Overwhelmed: '#9E4E3D',
  Sad: '#6E7582',
  Frustrated: '#A45B49',
  Lonely: '#7B7285',
  Confused: '#8E8267',
  Other: '#8C7762',
};

export interface EmotionCheckin {
  id: string;
  ownerId: string;
  dateKey: string;
  slot: EmotionSlot;
  timeHHMM: string;
  primaryMood: string;
  emotions: string[];
  intensity: number; // 1-10
  energyLevel: number; // 1-10
  triggers: string;
  notes: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EmotionCheckinDraft {
  dateKey: string;
  slot: EmotionSlot;
  timeHHMM: string;
  primaryMood: string;
  emotions: string[];
  intensity: number;
  energyLevel: number;
  triggers: string;
  notes: string;
}

export interface EmotionSummaryFacts {
  frequentEmotions: string[];
  moodPatterns: string;
  energyTrend: string;
  morningVsEvening: string;
  commonTriggers: string[];
}

export interface EmotionSummaryInterpretations {
  positivePatterns: string;
  gentleObservations: string;
}

export interface EmotionSummary {
  id: string;
  ownerId: string;
  weekStart: string;
  weekEnd: string;
  recordCount: number;
  facts: EmotionSummaryFacts;
  interpretations: EmotionSummaryInterpretations;
  dismissed: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export function getEmotionCheckinId(dateKey: string, slot: EmotionSlot): string {
  return `emo_${dateKey}_${slot}`;
}

export function getWeekBounds(dateKey: string): { weekStart: string; weekEnd: string } {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const diffFromMon = dow === 0 ? -6 : 1 - dow;
  const weekStart = addDaysToDateKey(dateKey, diffFromMon);
  const weekEnd = addDaysToDateKey(weekStart, 6);
  return { weekStart, weekEnd };
}

export function getEmotionSummaryId(weekStart: string): string {
  return `sum_${weekStart}`;
}

export function getMoodDotColor(mood: string): string {
  return MOOD_COLOR_MAP[mood] ?? MOOD_COLOR_MAP.Other;
}
