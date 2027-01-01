import { auth } from './firebase';
import type { AssistantMessage, GsocRoadmapDraft, ScheduleAssignment } from '../types/gsoc';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to use GSoC AI features.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON upstream response
  }
  if (!res.ok) {
    const msg =
      typeof payload === 'object' && payload !== null && 'error' in payload
        ? String((payload as { error?: unknown }).error)
        : `Request failed (${res.status}).`;
    throw new Error(msg);
  }
  return payload as T;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function checkServerAiHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, geminiConfigured: false };
    return (await res.json()) as { ok: boolean; geminiConfigured: boolean };
  } catch {
    return { ok: false, geminiConfigured: false };
  }
}

export async function extractRoadmapFromPdf(params: {
  fileName: string;
  pdfBase64: string;
  prepStart: string;
  prepEnd: string;
}): Promise<GsocRoadmapDraft> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gsoc/extract-pdf', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseApiResponse<GsocRoadmapDraft>(res);
}

export async function requestScheduleProposal(params: {
  weekTitle: string;
  startDate: string;
  endDate: string;
  dailyCapacityMinutes: number;
  tasks: Array<{
    id: string;
    title: string;
    priority: string;
    estimatedMinutes: number;
    dueDate: string;
  }>;
}): Promise<{ summary: string; assignments: ScheduleAssignment[] }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gsoc/distribute-schedule', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseApiResponse<{ summary: string; assignments: ScheduleAssignment[] }>(res);
}

export async function askGsocAssistant(params: {
  messages: AssistantMessage[];
  contextSummary: string;
}): Promise<{ reply: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gsoc/assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseApiResponse<{ reply: string }>(res);
}
