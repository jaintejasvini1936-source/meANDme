import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { db, getFriendlyErrorMessage } from '../../lib/firebase';
import { requestProgressInsights } from '../../lib/progressApi';
import { saveProgressInsight, setProgressInsightDismissed } from '../../services/progressService';
import {
  getProgressInsightId,
  type MonthlyProgressSummary,
  type ProgressInsightDoc,
  type WeeklyProgressSummary,
} from '../../types/progress';

interface ProgressInsightsTabProps {
  uid: string;
  weekly: WeeklyProgressSummary;
  monthly: MonthlyProgressSummary;
}

export function ProgressInsightsTab({ uid, weekly, monthly }: ProgressInsightsTabProps) {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [savedDocs, setSavedDocs] = useState<ProgressInsightDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'users', uid, 'progressInsights'),
      where('ownerId', '==', uid),
      limit(40)
    );
    return onSnapshot(
      q,
      (snap) => {
        setSavedDocs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProgressInsightDoc, 'id'>),
          }))
        );
      },
      (err) => {
        setErrorMsg(getFriendlyErrorMessage(err));
      }
    );
  }, [uid]);

  const anchorKey = period === 'weekly' ? weekly.weekStart : monthly.monthKey;
  const activeId = getProgressInsightId(period, anchorKey);
  const currentDoc = savedDocs.find((d) => d.id === activeId && !d.dismissed) ?? null;

  const hasEnoughData =
    period === 'weekly'
      ? weekly.tasksDue > 0 ||
        weekly.learningSessions > 0 ||
        weekly.exerciseDaysLogged > 0 ||
        weekly.waterDaysLogged > 0 ||
        weekly.stepsDaysLogged > 0 ||
        weekly.emotionCheckinsCount > 0 ||
        weekly.skincareDaysLogged > 0 ||
        weekly.medsTakenCount > 0
      : monthly.tasksDue > 0 ||
        monthly.learningSessions > 0 ||
        monthly.exerciseDaysLogged > 0 ||
        monthly.waterDaysLogged > 0 ||
        monthly.stepsDaysLogged > 0 ||
        monthly.emotionCheckinsCount > 0 ||
        monthly.skincareCompletedCount > 0 ||
        monthly.medsRecordedCount > 0;

  const handleGenerate = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const rangeStart = period === 'weekly' ? weekly.weekStart : `${monthly.monthKey}-01`;
      const rangeEnd =
        period === 'weekly'
          ? weekly.weekEnd
          : `${monthly.monthKey}-${String(monthly.daysInMonth).padStart(2, '0')}`;

      const payload =
        period === 'weekly'
          ? {
              period: 'weekly' as const,
              rangeStart,
              rangeEnd,
              stats: {
                tasksDue: weekly.tasksDue,
                tasksCompleted: weekly.tasksCompleted,
                tasksPending: weekly.tasksPending,
                taskCompletionPct: weekly.taskCompletionPct,
                learningHours: Math.round((weekly.learningMinutes / 60) * 10) / 10,
                learningSessions: weekly.learningSessions,
                exerciseSessionsCompleted: weekly.exerciseSessionsCompleted,
                exerciseMinutes: weekly.exerciseMinutes,
                exerciseDaysLogged: weekly.exerciseDaysLogged,
                stepsAvg: weekly.stepsAvg,
                stepsDaysLogged: weekly.stepsDaysLogged,
                waterAvgMl: weekly.waterAvgMl,
                waterDaysLogged: weekly.waterDaysLogged,
                skincareConsistencyPct: weekly.skincareConsistencyPct,
                skincareDaysLogged: weekly.skincareDaysLogged,
                medsTakenCount: weekly.medsTakenCount,
                medsSkippedCount: weekly.medsSkippedCount,
                medsConsistencyPct: weekly.medsConsistencyPct,
                emotionCheckinsCount: weekly.emotionCheckinsCount,
                emotionDaysLogged: weekly.emotionDaysLogged,
                gsocMilestonesCompleted: null,
                gsocMilestonesTotal: null,
                prevPeriod: {
                  tasksCompleted: weekly.comparisons.tasksCompleted.previous,
                  learningHours: weekly.comparisons.learningHours.previous,
                  exerciseSessionsCompleted: weekly.comparisons.exerciseSessions.previous,
                  stepsAvg: weekly.comparisons.stepsAvg.previous,
                  waterAvgMl: weekly.comparisons.waterAvgMl.previous,
                  emotionCheckinsCount: weekly.comparisons.emotionCheckins.previous,
                },
              },
            }
          : {
              period: 'monthly' as const,
              rangeStart,
              rangeEnd,
              stats: {
                tasksDue: monthly.tasksDue,
                tasksCompleted: monthly.tasksCompleted,
                tasksPending: Math.max(0, monthly.tasksDue - monthly.tasksCompleted),
                taskCompletionPct: monthly.taskCompletionPct,
                learningHours: Math.round((monthly.learningMinutes / 60) * 10) / 10,
                learningSessions: monthly.learningSessions,
                exerciseSessionsCompleted: monthly.exerciseSessionsCompleted,
                exerciseMinutes: monthly.exerciseMinutes,
                exerciseDaysLogged: monthly.exerciseDaysLogged,
                stepsAvg: monthly.stepsAvg,
                stepsDaysLogged: monthly.stepsDaysLogged,
                waterAvgMl: monthly.waterAvgMl,
                waterDaysLogged: monthly.waterDaysLogged,
                skincareConsistencyPct: monthly.skincareConsistencyPct,
                skincareDaysLogged: monthly.skincareCompletedCount,
                medsTakenCount: monthly.medsTakenCount,
                medsSkippedCount: monthly.medsSkippedCount,
                medsConsistencyPct: null,
                emotionCheckinsCount: monthly.emotionCheckinsCount,
                emotionDaysLogged: monthly.emotionCheckinsCount,
                gsocMilestonesCompleted: monthly.gsocMilestonesCompleted,
                gsocMilestonesTotal: monthly.gsocMilestonesTotal,
                prevPeriod: null,
              },
            };

      const res = await requestProgressInsights(payload);
      await saveProgressInsight(
        uid,
        period,
        anchorKey,
        res.rangeStart,
        res.rangeEnd,
        res.facts,
        res.interpretations
      );
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async () => {
    if (!currentDoc) return;
    try {
      await setProgressInsightDismissed(uid, currentDoc.id, true);
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="notebook-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Gentle growth reflections
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 leading-relaxed">
              Optional Gemini reflection derived strictly from numeric aggregate counts. Private diary content, medication notes, and raw emotion notes are never sent.
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)]"
            role="tablist"
            aria-label="Reflection timeframe"
          >
            {(['weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  period === p
                    ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
            Selected window:{' '}
            <strong>
              {period === 'weekly'
                ? `${formatShortDate(weekly.weekStart)} – ${formatShortDate(weekly.weekEnd)}`
                : monthly.monthLabel}
            </strong>
          </p>

          <button
            type="button"
            disabled={busy || !hasEnoughData}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-55 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : currentDoc ? (
              <RefreshCw className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{busy ? 'Reflecting…' : currentDoc ? 'Regenerate reflection' : 'Generate reflection'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-xs text-[var(--accent-rust)]">
            {errorMsg}
          </div>
        )}

        {!hasEnoughData && (
          <p className="text-xs text-[var(--ink-muted)] italic">
            Record at least one task, learning session, health entry, routine, or check-in in this {period === 'weekly' ? 'week' : 'month'} before generating a reflection.
          </p>
        )}
      </div>

      {currentDoc && (
        <article className="notebook-paper-sheet rounded-2xl p-6 border border-[var(--border-beige)] space-y-5">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
                {period === 'weekly' ? 'weekly note' : 'monthly note'}
              </p>
              <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                {formatShortDate(currentDoc.rangeStart)} – {formatShortDate(currentDoc.rangeEnd)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handleDismiss()}
              aria-label="Dismiss reflection"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Recorded facts (from saved counts)
              </h4>
              {currentDoc.facts.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No facts listed.</p>
              ) : (
                <ul className="space-y-2 text-sm text-[var(--ink-primary)] leading-relaxed list-disc pl-4">
                  {currentDoc.facts.map((fact, idx) => (
                    <li key={idx}>{fact}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Gentle interpretations (non-diagnostic)
              </h4>
              {currentDoc.interpretations.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No observations listed.</p>
              ) : (
                <ul className="space-y-2 text-sm text-[var(--ink-secondary)] leading-relaxed list-disc pl-4">
                  {currentDoc.interpretations.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)]">
            No productivity score is assigned and missing days are never treated as failures. Reflections are informational only and are never medical or psychological advice.
          </p>
        </article>
      )}
    </div>
  );
}
