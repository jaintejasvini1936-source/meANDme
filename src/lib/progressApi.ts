/**
 * Authenticated API client for optional Gemini Progress Insights.
 * Privacy guarantee: transmits ONLY aggregate numeric counts — never diary text,
 * diary completion booleans, medication names/notes, or raw emotion notes.
 */

import { auth } from './firebase';

export interface ProgressInsightsPayload {
  period: 'weekly' | 'monthly';
  rangeStart: string;
  rangeEnd: string;
  stats: {
    tasksDue: number;
    tasksCompleted: number;
    tasksPending: number;
    taskCompletionPct: number | null;
    learningHours: number;
    learningSessions: number;
    exerciseSessionsCompleted: number;
    exerciseMinutes: number;
    exerciseDaysLogged: number;
    stepsAvg: number | null;
    stepsDaysLogged: number;
    waterAvgMl: number | null;
    waterDaysLogged: number;
    skincareConsistencyPct: number | null;
    skincareDaysLogged: number;
    medsTakenCount: number;
    medsSkippedCount: number;
    medsConsistencyPct: number | null;
    emotionCheckinsCount: number;
    emotionDaysLogged: number;
    gsocMilestonesCompleted: number | null;
    gsocMilestonesTotal: number | null;
    prevPeriod: {
      tasksCompleted: number | null;
      learningHours: number | null;
      exerciseSessionsCompleted: number | null;
      stepsAvg: number | null;
      waterAvgMl: number | null;
      emotionCheckinsCount: number | null;
    } | null;
  };
}

export interface ProgressInsightsResponse {
  period: 'weekly' | 'monthly';
  rangeStart: string;
  rangeEnd: string;
  facts: string[];
  interpretations: string[];
}

export async function requestProgressInsights(
  payload: ProgressInsightsPayload
): Promise<ProgressInsightsResponse> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to generate progress insights.');
  const idToken = await user.getIdToken();

  const res = await fetch('/api/progress/insights', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<ProgressInsightsResponse> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || 'Could not generate progress insights right now.');
  }

  return {
    period: data.period === 'monthly' ? 'monthly' : 'weekly',
    rangeStart: data.rangeStart || payload.rangeStart,
    rangeEnd: data.rangeEnd || payload.rangeEnd,
    facts: Array.isArray(data.facts) ? data.facts : [],
    interpretations: Array.isArray(data.interpretations) ? data.interpretations : [],
  };
}
