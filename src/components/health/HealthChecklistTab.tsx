import { useEffect, useMemo, useState } from 'react';
import { Check, CircleDashed, Minus } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { saveExerciseLogForDate } from '../../services/healthService';
import {
  buildEffectiveChecklistEntries,
  CATEGORY_LABEL,
  dateKeyToDayOfWeek,
  getDayLabel,
  HEALTH_LIMITS,
  STATUS_LABEL,
  type DayOfWeekKey,
  type ExerciseCompletionStatus,
  type ExerciseLog,
  type ExerciseLogEntry,
  type ExercisePlan,
} from '../../types/health';

interface HealthChecklistTabProps {
  uid: string;
  todayKey: string;
  plansByDay: Map<DayOfWeekKey, ExercisePlan>;
  logsByDate: Map<string, ExerciseLog>;
  onGoToPlan: () => void;
  onError: (msg: string) => void;
}

export function HealthChecklistTab({
  uid,
  todayKey,
  plansByDay,
  logsByDate,
  onGoToPlan,
  onError,
}: HealthChecklistTabProps) {
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [draftEntries, setDraftEntries] = useState<ExerciseLogEntry[]>([]);
  const [dayNotes, setDayNotes] = useState('');
  const [isRestDay, setIsRestDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const dow = dateKeyToDayOfWeek(selectedDate);
  const plan = plansByDay.get(dow);
  const savedLog = logsByDate.get(selectedDate);

  const effectiveEntries = useMemo(
    () => buildEffectiveChecklistEntries(plan, savedLog),
    [plan, savedLog]
  );

  useEffect(() => {
    setIsRestDay(savedLog ? savedLog.isRestDay : Boolean(plan?.isRestDay));
    setDayNotes(savedLog?.dayNotes ?? '');
    setDraftEntries(effectiveEntries);
    setFeedback(null);
  }, [selectedDate, plan, savedLog, effectiveEntries]);

  const persist = async (
    nextRest: boolean,
    nextEntries: ExerciseLogEntry[],
    nextNotes: string,
    msg?: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      await saveExerciseLogForDate(uid, selectedDate, {
        isRestDay: nextRest,
        entries: nextEntries,
        dayNotes: nextNotes,
      });
      if (msg) setFeedback(msg);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save exercise log.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (exerciseId: string, status: ExerciseCompletionStatus) => {
    const next = draftEntries.map((en) => {
      if (en.exerciseId !== exerciseId) return en;
      return {
        ...en,
        status,
        actualMinutes:
          status === 'completed' && en.actualMinutes === 0 ? en.plannedMinutes : en.actualMinutes,
        completedSets:
          status === 'completed' && en.completedSets === 0 ? en.plannedSets : en.completedSets,
        completedReps:
          status === 'completed' && !en.completedReps ? en.plannedReps : en.completedReps,
      };
    });
    setDraftEntries(next);
    await persist(isRestDay, next, dayNotes);
  };

  const handleEntryField = (
    exerciseId: string,
    field: 'actualMinutes' | 'completedSets' | 'completedReps' | 'notes',
    value: string
  ) => {
    setDraftEntries((prev) =>
      prev.map((en) => {
        if (en.exerciseId !== exerciseId) return en;
        if (field === 'actualMinutes') {
          return {
            ...en,
            actualMinutes: Math.max(0, Math.min(HEALTH_LIMITS.ACTUAL_MINUTES_MAX, Number.parseInt(value, 10) || 0)),
          };
        }
        if (field === 'completedSets') {
          return {
            ...en,
            completedSets: Math.max(0, Math.min(HEALTH_LIMITS.SETS_MAX, Number.parseInt(value, 10) || 0)),
          };
        }
        return { ...en, [field]: value };
      })
    );
  };

  const completedCount = draftEntries.filter((e) => e.status === 'completed').length;
  const partialCount = draftEntries.filter((e) => e.status === 'partial').length;
  const skippedCount = draftEntries.filter((e) => e.status === 'skipped').length;

  return (
    <div className="space-y-6">
      <section className="notebook-paper-sheet rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
              daily movement checklist
            </p>
            <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
              {selectedDate === todayKey ? 'Today' : formatShortDate(selectedDate)} · {getDayLabel(dow)}
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
              {isRestDay
                ? 'Rest day — recovery is part of the plan'
                : `${completedCount} completed · ${partialCount} partial · ${skippedCount} skipped · ${draftEntries.length} total`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Checklist date"
              type="date"
              max={todayKey}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayKey)}
              className="px-3 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                const next = !isRestDay;
                setIsRestDay(next);
                void persist(
                  next,
                  draftEntries,
                  dayNotes,
                  next ? 'Marked as a rest day.' : 'Switched back to active workout day.'
                );
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                isRestDay
                  ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                  : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
              }`}
            >
              {isRestDay ? 'Rest day (on)' : 'Mark rest day'}
            </button>
          </div>
        </div>

        {feedback && (
          <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
            {feedback}
          </div>
        )}

        {isRestDay ? (
          <div className="py-12 text-center max-w-md mx-auto space-y-2">
            <p className="font-handwritten text-3xl text-[var(--accent-olive)]">
              rest &amp; restore
            </p>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Today is recorded as a rest day rather than a missed workout. Feel free to jot a brief note below.
            </p>
          </div>
        ) : draftEntries.length === 0 ? (
          <div className="py-12 text-center max-w-md mx-auto space-y-4">
            <p className="font-serif-display text-xl text-[var(--ink-primary)]">
              No exercises planned for {getDayLabel(dow)}
            </p>
            <p className="text-sm text-[var(--ink-secondary)]">
              Your daily checklist automatically generates from your weekly exercise plan.
            </p>
            <button
              type="button"
              onClick={onGoToPlan}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
            >
              Build weekly exercise plan
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {draftEntries.map((entry) => {
              const isExpanded = expandedId === entry.exerciseId;
              return (
                <li key={entry.exerciseId} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-[var(--ink-primary)]">{entry.name}</p>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                        {CATEGORY_LABEL[entry.category]}
                        {entry.plannedMinutes > 0 && ` · Planned ${entry.plannedMinutes} min`}
                        {entry.plannedSets > 0 && ` · ${entry.plannedSets} sets`}
                        {entry.plannedReps && ` · ${entry.plannedReps} reps`}
                      </p>
                    </div>

                    {/* Three explicit completion states */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleStatusChange(entry.exerciseId, 'completed')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          entry.status === 'completed'
                            ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                            : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Completed
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleStatusChange(entry.exerciseId, 'partial')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          entry.status === 'partial'
                            ? 'bg-[var(--accent-coffee)] border-[var(--accent-coffee)] text-[#FFFDF8]'
                            : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                        }`}
                      >
                        <CircleDashed className="w-3.5 h-3.5" />
                        Partial
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleStatusChange(entry.exerciseId, 'skipped')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          entry.status === 'skipped'
                            ? 'bg-[var(--bg-paper-subtle)] border-[var(--ink-muted)] text-[var(--ink-primary)]'
                            : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                        }`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                        Skipped
                      </button>
                    </div>
                  </div>

                  {/* Summary of recorded actuals or toggle details */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                    <span className="tabular-nums">
                      Status: <strong className="font-medium text-[var(--ink-secondary)]">{STATUS_LABEL[entry.status]}</strong>
                      {entry.actualMinutes > 0 && ` · Actual ${entry.actualMinutes} min`}
                      {entry.completedSets > 0 && ` · ${entry.completedSets} sets done`}
                      {entry.completedReps && ` · ${entry.completedReps} reps`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.exerciseId)}
                      className="text-[var(--accent-coffee)] hover:underline cursor-pointer"
                    >
                      {isExpanded ? 'Hide details' : 'Record actuals & notes'}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="p-4 rounded-xl bg-[var(--bg-paper-subtle)]/70 border border-[var(--border-subtle)] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                            Actual minutes
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={HEALTH_LIMITS.ACTUAL_MINUTES_MAX}
                            value={entry.actualMinutes}
                            onChange={(e) => handleEntryField(entry.exerciseId, 'actualMinutes', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                            Sets completed
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={HEALTH_LIMITS.SETS_MAX}
                            value={entry.completedSets}
                            onChange={(e) => handleEntryField(entry.exerciseId, 'completedSets', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                            Reps completed
                          </label>
                          <input
                            type="text"
                            maxLength={HEALTH_LIMITS.REPS_MAX_LEN}
                            placeholder={entry.plannedReps || 'e.g. 10'}
                            value={entry.completedReps}
                            onChange={(e) => handleEntryField(entry.exerciseId, 'completedReps', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
                          Personal notes
                        </label>
                        <input
                          type="text"
                          maxLength={HEALTH_LIMITS.EXERCISE_NOTES_MAX}
                          placeholder="How did it feel?"
                          value={entry.notes}
                          onChange={(e) => handleEntryField(entry.exerciseId, 'notes', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void persist(isRestDay, draftEntries, dayNotes, `Saved details for “${entry.name}”.`)}
                          className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-50 cursor-pointer"
                        >
                          {saving ? 'Saving…' : 'Save details'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Daily reflection notes */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <label htmlFor="checklist-day-notes" className="block text-xs font-medium text-[var(--ink-secondary)]">
            Daily movement notes
          </label>
          <div className="flex gap-2">
            <input
              id="checklist-day-notes"
              type="text"
              maxLength={HEALTH_LIMITS.DAY_NOTES_MAX}
              placeholder="Optional note on energy, soreness, or recovery…"
              value={dayNotes}
              onChange={(e) => setDayNotes(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist(isRestDay, draftEntries, dayNotes, 'Saved daily note.')}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              Save note
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
