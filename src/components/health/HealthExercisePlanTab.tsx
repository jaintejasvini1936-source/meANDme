import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { generateExerciseId, saveExercisePlanDay } from '../../services/healthService';
import {
  CATEGORY_LABEL,
  DAYS_OF_WEEK,
  EXERCISE_CATEGORIES,
  getDayLabel,
  HEALTH_LIMITS,
  type DayOfWeekKey,
  type ExerciseCategory,
  type ExercisePlan,
  type PlannedExercise,
} from '../../types/health';

interface HealthExercisePlanTabProps {
  uid: string;
  plansByDay: Map<DayOfWeekKey, ExercisePlan>;
  initialDay?: DayOfWeekKey;
  onError: (msg: string) => void;
}

interface ExerciseFormState {
  name: string;
  category: ExerciseCategory;
  plannedMinutes: string;
  plannedSets: string;
  plannedReps: string;
  notes: string;
}

const EMPTY_FORM: ExerciseFormState = {
  name: '',
  category: 'strength',
  plannedMinutes: '30',
  plannedSets: '',
  plannedReps: '',
  notes: '',
};

export function HealthExercisePlanTab({
  uid,
  plansByDay,
  initialDay = 'mon',
  onError,
}: HealthExercisePlanTabProps) {
  const [selectedDay, setSelectedDay] = useState<DayOfWeekKey>(initialDay);
  const [isRestDay, setIsRestDay] = useState(false);
  const [dayNotes, setDayNotes] = useState('');
  const [exercises, setExercises] = useState<PlannedExercise[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ExerciseFormState>(EMPTY_FORM);

  useEffect(() => {
    const plan = plansByDay.get(selectedDay);
    setIsRestDay(Boolean(plan?.isRestDay));
    setDayNotes(plan?.dayNotes ?? '');
    setExercises(plan?.exercises ? [...plan.exercises] : []);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
  }, [selectedDay, plansByDay]);

  const persistDay = async (
    nextIsRest: boolean,
    nextNotes: string,
    nextExercises: PlannedExercise[],
    msg: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      await saveExercisePlanDay(uid, selectedDay, {
        isRestDay: nextIsRest,
        dayNotes: nextNotes,
        exercises: nextExercises,
      });
      setFeedback(msg);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save exercise plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRestDay = async () => {
    const next = !isRestDay;
    setIsRestDay(next);
    await persistDay(
      next,
      dayNotes,
      exercises,
      next
        ? `${getDayLabel(selectedDay)} marked as a rest day.`
        : `${getDayLabel(selectedDay)} set as an active exercise day.`
    );
  };

  const handleSaveDayNotes = async () => {
    await persistDay(isRestDay, dayNotes, exercises, `Saved notes for ${getDayLabel(selectedDay)}.`);
  };

  const handleSubmitExercise = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) {
      onError('Enter an exercise name.');
      return;
    }
    if (!editingId && exercises.length >= HEALTH_LIMITS.EXERCISES_PER_DAY_MAX) {
      onError(`You can plan up to ${HEALTH_LIMITS.EXERCISES_PER_DAY_MAX} exercises per day.`);
      return;
    }

    const plannedMinutes = Math.max(
      0,
      Math.min(HEALTH_LIMITS.PLANNED_MINUTES_MAX, Number.parseInt(form.plannedMinutes, 10) || 0)
    );
    const plannedSets = Math.max(
      0,
      Math.min(HEALTH_LIMITS.SETS_MAX, Number.parseInt(form.plannedSets, 10) || 0)
    );

    const entry: PlannedExercise = {
      id: editingId || generateExerciseId(),
      name: cleanName.slice(0, HEALTH_LIMITS.EXERCISE_NAME_MAX),
      category: form.category,
      plannedMinutes,
      plannedSets,
      plannedReps: form.plannedReps.trim().slice(0, HEALTH_LIMITS.REPS_MAX_LEN),
      notes: form.notes.trim().slice(0, HEALTH_LIMITS.EXERCISE_NOTES_MAX),
    };

    const nextList = editingId
      ? exercises.map((ex) => (ex.id === editingId ? entry : ex))
      : [...exercises, entry];

    setExercises(nextList);
    setEditingId(null);
    setForm(EMPTY_FORM);
    await persistDay(
      false,
      dayNotes,
      nextList,
      editingId ? `Updated “${entry.name}”.` : `Added “${entry.name}” to ${getDayLabel(selectedDay)}.`
    );
  };

  const handleEdit = (ex: PlannedExercise) => {
    setEditingId(ex.id);
    setForm({
      name: ex.name,
      category: ex.category,
      plannedMinutes: String(ex.plannedMinutes),
      plannedSets: ex.plannedSets > 0 ? String(ex.plannedSets) : '',
      plannedReps: ex.plannedReps,
      notes: ex.notes,
    });
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= exercises.length) return;
    const copy = [...exercises];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setExercises(copy);
    await persistDay(isRestDay, dayNotes, copy, `Reordered ${getDayLabel(selectedDay)} exercises.`);
  };

  const handleDelete = async (id: string, name: string) => {
    const nextList = exercises.filter((ex) => ex.id !== id);
    setExercises(nextList);
    if (editingId === id) {
      setEditingId(null);
      setForm(EMPTY_FORM);
    }
    await persistDay(isRestDay, dayNotes, nextList, `Removed “${name}” from ${getDayLabel(selectedDay)}.`);
  };

  return (
    <div className="space-y-6">
      {/* Weekday tab strip */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5 min-w-max" role="tablist" aria-label="Select weekday">
          {DAYS_OF_WEEK.map((d) => {
            const p = plansByDay.get(d.key);
            const active = selectedDay === d.key;
            const summary = p?.isRestDay
              ? 'Rest'
              : p && p.exercises.length > 0
              ? `${p.exercises.length}`
              : '—';
            return (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(d.key)}
                className={`px-4 py-2.5 rounded-xl border text-left transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)]'
                    : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                }`}
              >
                <span className="block text-xs font-medium">{d.short}</span>
                <span className="block font-mono-data text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                  {summary}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Selected day schedule list */}
        <section className="lg:col-span-7 notebook-paper-sheet rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
                weekly template
              </p>
              <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
                {getDayLabel(selectedDay)}
              </h2>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleRestDay()}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                isRestDay
                  ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                  : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
              }`}
            >
              {isRestDay ? 'Rest day (on)' : 'Mark as rest day'}
            </button>
          </div>

          {isRestDay ? (
            <div className="py-10 text-center space-y-2">
              <p className="font-handwritten text-2xl text-[var(--accent-olive)]">
                scheduled recovery
              </p>
              <p className="text-sm text-[var(--ink-secondary)] max-w-sm mx-auto">
                {getDayLabel(selectedDay)} is set as a rest day. Rest days appear gently in your checklist and weekly report instead of counting as missed workouts.
              </p>
            </div>
          ) : exercises.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[var(--ink-muted)]">
                No exercises planned for {getDayLabel(selectedDay)} yet. Add one using the form.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {exercises.map((ex, idx) => (
                <li key={ex.id} className="py-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium text-[var(--ink-primary)]">{ex.name}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                      {CATEGORY_LABEL[ex.category]}
                      {ex.plannedMinutes > 0 && ` · ${ex.plannedMinutes} min`}
                      {ex.plannedSets > 0 && ` · ${ex.plannedSets} sets`}
                      {ex.plannedReps && ` · ${ex.plannedReps} reps`}
                    </p>
                    {ex.notes && (
                      <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{ex.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={saving || idx === 0}
                      onClick={() => void handleMove(idx, -1)}
                      aria-label={`Move ${ex.name} up`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving || idx === exercises.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                      aria-label={`Move ${ex.name} down`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(ex)}
                      aria-label={`Edit ${ex.name}`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete(ex.id, ex.name)}
                      aria-label={`Delete ${ex.name}`}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Day notes */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <label htmlFor="plan-day-notes" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Notes for {getDayLabel(selectedDay)}
            </label>
            <div className="flex gap-2">
              <input
                id="plan-day-notes"
                type="text"
                maxLength={HEALTH_LIMITS.DAY_NOTES_MAX}
                placeholder="e.g. Light recovery walk, focus on shoulder mobility"
                value={dayNotes}
                onChange={(e) => setDayNotes(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveDayNotes()}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Save note
              </button>
            </div>
          </div>
        </section>

        {/* Add / Edit exercise form */}
        <form onSubmit={handleSubmitExercise} className="lg:col-span-5 notebook-card rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
              {editingId ? 'Edit exercise' : `Add to ${getDayLabel(selectedDay)}`}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                }}
                className="text-xs text-[var(--ink-muted)] hover:underline cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div>
            <label htmlFor="ex-name" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Exercise name
            </label>
            <input
              id="ex-name"
              type="text"
              required
              maxLength={HEALTH_LIMITS.EXERCISE_NAME_MAX}
              placeholder="e.g. Morning sun salutations, Goblet squats"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-cat" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Category
              </label>
              <select
                id="ex-cat"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ExerciseCategory }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {EXERCISE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ex-mins" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Planned minutes
              </label>
              <input
                id="ex-mins"
                type="number"
                min={0}
                max={HEALTH_LIMITS.PLANNED_MINUTES_MAX}
                value={form.plannedMinutes}
                onChange={(e) => setForm((f) => ({ ...f, plannedMinutes: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-sets" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Sets (optional)
              </label>
              <input
                id="ex-sets"
                type="number"
                min={0}
                max={HEALTH_LIMITS.SETS_MAX}
                placeholder="e.g. 3"
                value={form.plannedSets}
                onChange={(e) => setForm((f) => ({ ...f, plannedSets: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
            <div>
              <label htmlFor="ex-reps" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Reps (optional)
              </label>
              <input
                id="ex-reps"
                type="text"
                maxLength={HEALTH_LIMITS.REPS_MAX_LEN}
                placeholder="e.g. 10-12 or 30s"
                value={form.plannedReps}
                onChange={(e) => setForm((f) => ({ ...f, plannedReps: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ex-notes" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Notes (optional)
            </label>
            <textarea
              id="ex-notes"
              rows={2}
              maxLength={HEALTH_LIMITS.EXERCISE_NOTES_MAX}
              placeholder="Form cues, equipment, or pace notes"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'Save changes' : 'Add exercise'}
          </button>
        </form>
      </div>
    </div>
  );
}
