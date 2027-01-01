import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { addDaysToDateKey } from '../../lib/dateUtils';
import { requestWeeklyEmotionInsights } from '../../lib/emotionsApi';
import {
  saveEmotionSummary,
  setEmotionSummaryDismissed,
} from '../../services/emotionsService';
import {
  getEmotionSummaryId,
  getWeekBounds,
  type EmotionCheckin,
  type EmotionSummary,
} from '../../types/emotions';

interface EmotionsInsightsTabProps {
  uid: string;
  todayKey: string;
  checkins: EmotionCheckin[];
  summaries: EmotionSummary[];
  onError: (msg: string) => void;
}

export function EmotionsInsightsTab({
  uid,
  todayKey,
  checkins,
  summaries,
  onError,
}: EmotionsInsightsTabProps) {
  const [anchorDate, setAnchorDate] = useState(todayKey);
  const [generating, setGenerating] = useState(false);

  const { weekStart, weekEnd } = useMemo(() => getWeekBounds(anchorDate), [anchorDate]);
  const summaryId = getEmotionSummaryId(weekStart);

  const weekCheckins = useMemo(
    () =>
      checkins
        .filter((c) => c.dateKey >= weekStart && c.dateKey <= weekEnd)
        .sort((a, b) => (a.dateKey + a.slot).localeCompare(b.dateKey + b.slot)),
    [checkins, weekStart, weekEnd]
  );

  const savedSummary = useMemo(
    () => summaries.find((s) => s.id === summaryId) ?? null,
    [summaries, summaryId]
  );

  const handleGenerate = async () => {
    if (weekCheckins.length === 0) {
      onError('Log at least one emotion check-in during this week first.');
      return;
    }
    setGenerating(true);
    try {
      const result = await requestWeeklyEmotionInsights({
        weekStart,
        weekEnd,
        checkins: weekCheckins,
      });
      await saveEmotionSummary(uid, {
        weekStart: result.weekStart,
        weekEnd: result.weekEnd,
        recordCount: result.recordCount,
        facts: result.recordedFacts,
        interpretations: result.interpretations,
        dismissed: false,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate weekly emotional summary.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleDismiss = async (dismissed: boolean) => {
    try {
      await setEmotionSummaryDismissed(uid, weekStart, dismissed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update summary status.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--bg-paper-subtle)] border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)]">
        <Info className="w-4 h-4 text-[var(--accent-coffee)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Weekly reflections analyze <strong>only</strong> your structured emotion check-ins — your private diary is never accessed or sent. Reflections are not a medical assessment or diagnosis, and verifiable facts are always shown separately from AI observations.
        </p>
      </div>

      {/* Week selector */}
      <div className="notebook-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate(addDaysToDateKey(anchorDate, -7))}
            className="p-1.5 rounded-lg border border-[var(--border-beige)] text-[var(--ink-secondary)] cursor-pointer"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-2">
            <p className="text-sm font-medium text-[var(--ink-primary)] font-mono-data">
              {weekStart} — {weekEnd}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {weekCheckins.length} check-in{weekCheckins.length === 1 ? '' : 's'} recorded this week
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAnchorDate(addDaysToDateKey(anchorDate, 7))}
            className="p-1.5 rounded-lg border border-[var(--border-beige)] text-[var(--ink-secondary)] cursor-pointer"
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={generating || weekCheckins.length === 0}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-50 cursor-pointer w-fit"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : savedSummary ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {generating
            ? 'Reflecting…'
            : savedSummary
            ? 'Regenerate summary'
            : 'Generate weekly insight'}
        </button>
      </div>

      {/* Saved Summary */}
      {!savedSummary ? (
        <div className="notebook-card rounded-xl p-10 text-center space-y-2">
          <p className="font-serif-display text-lg text-[var(--ink-primary)]">
            No weekly insight generated yet
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            {weekCheckins.length === 0
              ? 'Add morning or evening check-ins for this week to unlock a reflection.'
              : 'Click "Generate weekly insight" above when you are ready.'}
          </p>
        </div>
      ) : savedSummary.dismissed ? (
        <div className="notebook-card rounded-xl p-6 flex items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-muted)]">
            Summary for {weekStart} — {weekEnd} is dismissed.
          </p>
          <button
            type="button"
            onClick={() => void handleToggleDismiss(false)}
            className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer"
          >
            Show again
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-olive)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[var(--accent-olive)] font-medium">
                  Recorded facts
                </p>
                <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                  From your {savedSummary.recordCount} saved check-ins
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleDismiss(true)}
                className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                title="Dismiss summary"
                aria-label="Dismiss summary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedSummary.facts.frequentEmotions?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Most recorded emotions</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5">
                  {savedSummary.facts.frequentEmotions.join(', ')}
                </p>
              </div>
            )}

            {savedSummary.facts.moodPatterns && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Mood patterns</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5 leading-relaxed">
                  {savedSummary.facts.moodPatterns}
                </p>
              </div>
            )}

            {savedSummary.facts.energyTrend && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Energy trends</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5 leading-relaxed">
                  {savedSummary.facts.energyTrend}
                </p>
              </div>
            )}

            {savedSummary.facts.morningVsEvening && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Morning vs evening</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5 leading-relaxed">
                  {savedSummary.facts.morningVsEvening}
                </p>
              </div>
            )}

            {savedSummary.facts.commonTriggers?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">User-recorded triggers</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5">
                  {savedSummary.facts.commonTriggers.join(', ')}
                </p>
              </div>
            )}
          </section>

          <section className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-coffee)]">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--accent-coffee)] font-medium">
                AI interpretations
              </p>
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Gentle observations
              </h3>
            </div>

            {savedSummary.interpretations.positivePatterns && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Positive patterns</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5 leading-relaxed">
                  {savedSummary.interpretations.positivePatterns}
                </p>
              </div>
            )}

            {savedSummary.interpretations.gentleObservations && (
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Notes to consider</p>
                <p className="text-sm text-[var(--ink-primary)] mt-0.5 leading-relaxed">
                  {savedSummary.interpretations.gentleObservations}
                </p>
              </div>
            )}

            <p className="text-[11px] text-[var(--ink-muted)] pt-2 border-t border-[var(--border-subtle)]">
              These notes are automated interpretations based strictly on your structured emotion logs — never a diagnosis or medical advice.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
