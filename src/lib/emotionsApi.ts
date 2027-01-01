import { auth } from './firebase';
import type {
  EmotionCheckin,
  EmotionSummaryFacts,
  EmotionSummaryInterpretations,
} from '../types/emotions';

export interface WeeklyEmotionInsightsResponse {
  weekStart: string;
  weekEnd: string;
  recordCount: number;
  recordedFacts: EmotionSummaryFacts;
  interpretations: EmotionSummaryInterpretations;
}

/**
 * Calls the server-side Gemini endpoint strictly with structured EmotionCheckin fields.
 * Diary data is never imported or accepted by this module.
 */
export async function requestWeeklyEmotionInsights(params: {
  weekStart: string;
  weekEnd: string;
  checkins: EmotionCheckin[];
}): Promise<WeeklyEmotionInsightsResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to generate weekly emotional insights.');
  }
  const token = await user.getIdToken();

  // Explicit allow-list mapping so only structured mood fields ever leave the browser
  const structuredPayload = params.checkins.map((c) => ({
    dateKey: c.dateKey,
    slot: c.slot,
    primaryMood: c.primaryMood,
    emotions: c.emotions,
    intensity: c.intensity,
    energyLevel: c.energyLevel,
    triggers: c.triggers,
    notes: c.notes,
  }));

  const res = await fetch('/api/emotions/weekly-insights', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      weekStart: params.weekStart,
      weekEnd: params.weekEnd,
      checkins: structuredPayload,
    }),
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response
  }
  if (!res.ok) {
    const msg =
      typeof payload === 'object' && payload !== null && 'error' in payload
        ? String((payload as { error?: unknown }).error)
        : `Request failed (${res.status}).`;
    throw new Error(msg);
  }
  return payload as WeeklyEmotionInsightsResponse;
}
