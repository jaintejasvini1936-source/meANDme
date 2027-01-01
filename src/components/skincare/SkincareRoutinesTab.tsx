import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Droplets,
  Moon,
  Plus,
  SkipForward,
  Sun,
  Trash2,
} from 'lucide-react';
import { getLocalDateKey } from '../../lib/dateUtils';
import { createSkincareUsageLog, saveSkincareRoutine, saveSkincareRoutineLog } from '../../services/skincareService';
import {
  describeStepSchedule,
  getRoutineLogId,
  HAIRCARE_STEP_TYPES,
  isStepDueOnDate,
  SKINCARE_WEEKDAYS,
  type SkincareFrequency,
  type SkincareProduct,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepResult,
  type SkincareStepStatus,
  type WeekdayCode,
} from '../../types/skincare';

interface SkincareRoutinesTabProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  products: SkincareProduct[];
  routines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  routineLogs: SkincareRoutineLog[];
  onError: (msg: string) => void;
}

const ROUTINE_TABS: readonly { id: SkincareRoutineType; label: string; icon: typeof Sun }[] = [
  { id: 'am', label: 'AM Routine', icon: Sun },
  { id: 'pm', label: 'PM Routine', icon: Moon },
  { id: 'haircare', label: 'Haircare & Scalp', icon: Droplets },
];

export function SkincareRoutinesTab({
  uid,
  todayKey,
  timeZone,
  products,
  routines,
  routineLogs,
  onError,
}: SkincareRoutinesTabProps) {
  const [activeRoutine, setActiveRoutine] = useState<SkincareRoutineType>('am');
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [showBuilder, setShowBuilder] = useState(false);

  const [productId, setProductId] = useState('');
  const [stepType, setStepType] = useState('Cleanser');
  const [frequency, setFrequency] = useState<SkincareFrequency>('daily');
  const [daysOfWeek, setDaysOfWeek] = useState<WeekdayCode[]>(['mon', 'wed', 'fri']);
  const [intervalDays, setIntervalDays] = useState(3);
  const [instructions, setInstructions] = useState('');
  const [waitNotes, setWaitNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const currentRoutine = routines[activeRoutine];
  const steps = currentRoutine?.steps ?? [];
  const logId = getRoutineLogId(activeRoutine, selectedDate);
  const currentLog = useMemo(
    () => routineLogs.find((l) => l.id === logId) ?? null,
    [routineLogs, logId]
  );

  const dueSteps = useMemo(
    () => steps.filter((s) => isStepDueOnDate(s, selectedDate)),
    [steps, selectedDate]
  );

  const recentWashDays = useMemo(
    () =>
      routineLogs
        .filter((l) => l.routineType === 'haircare' && l.washDay)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
        .slice(0, 6),
    [routineLogs]
  );

  const toggleDay = (code: WeekdayCode) => {
    setDaysOfWeek((prev) =>
      prev.includes(code) ? prev.filter((d) => d !== code) : [...prev, code]
    );
  };

  const handleAddStep = async () => {
    const prod = products.find((p) => p.id === productId);
    if (!prod && !stepType.trim()) {
      onError('Select an owned product or enter a step name.');
      return;
    }
    setSaving(true);
    try {
      const newStep: SkincareRoutineStep = {
        id: `step_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        productId: prod?.id ?? '',
        productName: prod?.name ?? stepType.trim(),
        stepType: stepType.trim() || prod?.category || 'Step',
        frequency,
        daysOfWeek: frequency === 'specific-days' || frequency === 'weekly' ? daysOfWeek : [],
        intervalDays: Math.max(1, intervalDays || 1),
        instructions: instructions.trim(),
        waitNotes: waitNotes.trim(),
        startDate: todayKey,
      };
      await saveSkincareRoutine(uid, activeRoutine, [...steps, newStep], currentRoutine?.notes ?? '');
      setProductId('');
      setInstructions('');
      setWaitNotes('');
      setShowBuilder(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to add step.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveStep = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= steps.length) return;
    const copy = [...steps];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    try {
      await saveSkincareRoutine(uid, activeRoutine, copy, currentRoutine?.notes ?? '');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not reorder step.');
    }
  };

  const handleRemoveStep = async (stepId: string) => {
    try {
      await saveSkincareRoutine(
        uid,
        activeRoutine,
        steps.filter((s) => s.id !== stepId),
        currentRoutine?.notes ?? ''
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not remove step.');
    }
  };

  const upsertStepResult = async (
    step: SkincareRoutineStep,
    patch: Partial<SkincareStepResult>
  ) => {
    const existingResults = currentLog?.stepResults ?? [];
    const idx = existingResults.findIndex((r) => r.stepId === step.id);
    const base: SkincareStepResult =
      idx >= 0
        ? existingResults[idx]
        : {
            stepId: step.id,
            productId: step.productId,
            productName: step.productName,
            status: 'pending',
            usedProduct: false,
            notes: '',
          };
    const nextItem: SkincareStepResult = { ...base, ...patch };
    const nextList =
      idx >= 0
        ? existingResults.map((r, i) => (i === idx ? nextItem : r))
        : [...existingResults, nextItem];

    try {
      await saveSkincareRoutineLog(
        uid,
        activeRoutine,
        selectedDate,
        nextList,
        currentLog?.washDay ?? false,
        currentLog?.observations ?? ''
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update routine log.');
    }
  };

  const handleLogActualProductUse = async (step: SkincareRoutineStep) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const existing = currentLog?.stepResults.find((r) => r.stepId === step.id);
    const nextUsed = !(existing?.usedProduct ?? false);

    await upsertStepResult(step, { usedProduct: nextUsed });
    if (nextUsed && step.productId) {
      try {
        await createSkincareUsageLog(uid, {
          productId: step.productId,
          productName: step.productName,
          dateKey: selectedDate || getLocalDateKey(now, timeZone),
          timeHHMM: `${hh}:${mm}`,
          routineType: activeRoutine,
          completed: true,
          notes: `Logged from ${activeRoutine.toUpperCase()} routine`,
          observations: '',
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Marked step, but could not record usage log.');
      }
    }
  };

  const handleToggleWashDay = async () => {
    try {
      await saveSkincareRoutineLog(
        uid,
        'haircare',
        selectedDate,
        currentLog?.stepResults ?? [],
        !(currentLog?.washDay ?? false),
        currentLog?.observations ?? ''
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update wash day.');
    }
  };

  const handleSaveRoutineObservations = async (observations: string) => {
    try {
      await saveSkincareRoutineLog(
        uid,
        activeRoutine,
        selectedDate,
        currentLog?.stepResults ?? [],
        currentLog?.washDay ?? false,
        observations
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save observations.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-routine switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] w-fit">
          {ROUTINE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveRoutine(id);
                setStepType(id === 'haircare' ? 'Shampoo' : 'Cleanser');
                setShowBuilder(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeRoutine === id
                  ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add step
          </button>
        </div>
      </div>

      {/* Add step panel */}
      {showBuilder && (
        <section className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-coffee)]">
          <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
            Add step to {activeRoutine === 'haircare' ? 'Haircare & Scalp' : activeRoutine.toUpperCase()} routine
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Choose only the products you want in this routine — owning a product does not mean you need to schedule it.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                Product from inventory
              </label>
              <select
                value={productId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProductId(nextId);
                  const found = products.find((p) => p.id === nextId);
                  if (found && activeRoutine !== 'haircare') setStepType(found.category);
                }}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              >
                <option value="">Custom step (no linked product)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.brand ? `(${p.brand})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                Step type
              </label>
              {activeRoutine === 'haircare' ? (
                <select
                  value={stepType}
                  onChange={(e) => setStepType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                >
                  {HAIRCARE_STEP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  maxLength={60}
                  value={stepType}
                  onChange={(e) => setStepType(e.target.value)}
                  placeholder="e.g. Cleanser, Serum, Moisturiser"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              )}
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as SkincareFrequency)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              >
                <option value="daily">Daily</option>
                <option value="specific-days">Specific days of week</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Every N days</option>
              </select>
            </div>
          </div>

          {(frequency === 'specific-days' || frequency === 'weekly') && (
            <div className="flex flex-wrap gap-1.5">
              {SKINCARE_WEEKDAYS.map((d) => (
                <button
                  key={d.code}
                  type="button"
                  onClick={() => toggleDay(d.code)}
                  className={`px-2.5 py-1 rounded text-xs cursor-pointer border transition-colors ${
                    daysOfWeek.includes(d.code)
                      ? 'bg-[var(--accent-coffee)] text-white border-[var(--accent-coffee)]'
                      : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                  }`}
                >
                  {d.short}
                </button>
              ))}
            </div>
          )}

          {frequency === 'custom' && (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <span>Repeat every</span>
              <input
                type="number"
                min={1}
                max={90}
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number.parseInt(e.target.value, 10) || 1)}
                className="w-20 px-2 py-1 rounded border border-[var(--border-beige)] bg-[var(--bg-paper)] font-mono-data text-[var(--ink-primary)]"
              />
              <span>days</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              maxLength={500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Application notes (e.g. damp skin, pea-sized amount)"
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
            <input
              type="text"
              maxLength={240}
              value={waitNotes}
              onChange={(e) => setWaitNotes(e.target.value)}
              placeholder="Waiting time note (e.g. wait 5 min before moisturiser)"
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddStep()}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium cursor-pointer"
            >
              Save step
            </button>
          </div>
        </section>
      )}

      {/* Haircare wash-day banner */}
      {activeRoutine === 'haircare' && (
        <div className="notebook-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              Hair wash day ({selectedDate})
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {recentWashDays.length > 0
                ? `Recent wash days: ${recentWashDays.map((w) => w.dateKey).join(', ')}`
                : 'No wash days logged yet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleWashDay()}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              currentLog?.washDay
                ? 'bg-[var(--accent-olive)] text-white'
                : 'border border-[var(--border-beige)] bg-[var(--bg-paper)] text-[var(--ink-primary)]'
            }`}
          >
            {currentLog?.washDay ? 'Wash day marked' : 'Mark today as wash day'}
          </button>
        </div>
      )}

      {/* Daily checklist for selected date */}
      <section className="notebook-card rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
              Scheduled for {selectedDate}
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Completing a step is tracked separately from recording actual product application.
            </p>
          </div>
        </div>

        {dueSteps.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] py-5 text-center border border-dashed border-[var(--border-beige)] rounded-lg">
            No {activeRoutine === 'haircare' ? 'haircare' : activeRoutine.toUpperCase()} steps scheduled for this date.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {dueSteps.map((step) => {
              const res = currentLog?.stepResults.find((r) => r.stepId === step.id);
              const status: SkincareStepStatus = res?.status ?? 'pending';
              const used = Boolean(res?.usedProduct);

              return (
                <li key={step.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        status === 'completed'
                          ? 'line-through text-[var(--ink-muted)]'
                          : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {step.productName || step.stepType}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {step.stepType}
                      {step.instructions ? ` · ${step.instructions}` : ''}
                      {step.waitNotes ? ` · Wait: ${step.waitNotes}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void upsertStepResult(step, {
                          status: status === 'completed' ? 'pending' : 'completed',
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                        status === 'completed'
                          ? 'bg-[var(--accent-olive-soft)] text-[var(--accent-olive)] font-medium'
                          : 'border border-[var(--border-beige)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {status === 'completed' ? 'Done' : 'Complete'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void upsertStepResult(step, {
                          status: status === 'skipped' ? 'pending' : 'skipped',
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                        status === 'skipped'
                          ? 'bg-[var(--accent-rust-soft)] text-[var(--accent-rust)] font-medium'
                          : 'border border-[var(--border-beige)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      {status === 'skipped' ? 'Skipped' : 'Skip'}
                    </button>
                    {step.productId && (
                      <button
                        type="button"
                        onClick={() => void handleLogActualProductUse(step)}
                        className={`px-2.5 py-1 rounded-md text-xs cursor-pointer border transition-colors ${
                          used
                            ? 'bg-[var(--accent-coffee)] text-white border-[var(--accent-coffee)]'
                            : 'border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)]'
                        }`}
                      >
                        {used ? 'Product used' : 'Log product used'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="pt-2 border-t border-[var(--border-subtle)]">
          <label className="block text-xs text-[var(--ink-muted)] mb-1">
            Routine observations for {selectedDate}
          </label>
          <textarea
            rows={2}
            key={`${activeRoutine}_${selectedDate}_${currentLog?.updatedAt?.seconds ?? 0}`}
            defaultValue={currentLog?.observations ?? ''}
            onBlur={(e) => void handleSaveRoutineObservations(e.target.value)}
            placeholder="How did your skin or scalp feel during/after this routine?"
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
          />
        </div>
      </section>

      {/* Full editable routine plan order */}
      <section className="notebook-card rounded-xl p-5 space-y-3">
        <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
          Saved {activeRoutine === 'haircare' ? 'haircare & scalp' : activeRoutine.toUpperCase()} sequence ({steps.length})
        </h3>
        {steps.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">
            Use &ldquo;Add step&rdquo; above to arrange your routine order.
          </p>
        ) : (
          <ol className="divide-y divide-[var(--border-subtle)]">
            {steps.map((step, idx) => (
              <li key={step.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-[var(--ink-primary)]">
                    <span className="font-mono-data text-xs text-[var(--ink-muted)] mr-2">
                      {idx + 1}.
                    </span>
                    {step.productName || step.stepType}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] ml-5">
                    {step.stepType} · {describeStepSchedule(step)}
                    {step.waitNotes ? ` · Wait: ${step.waitNotes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMoveStep(idx, -1)}
                    className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-30 cursor-pointer"
                    aria-label="Move step up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === steps.length - 1}
                    onClick={() => void handleMoveStep(idx, 1)}
                    className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-30 cursor-pointer"
                    aria-label="Move step down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveStep(step.id)}
                    className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                    aria-label="Remove step"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
