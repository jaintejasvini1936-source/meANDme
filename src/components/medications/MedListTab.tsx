import { useState, type FormEvent } from 'react';
import { Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { formatShortDate, formatTime12Hour } from '../../lib/dateUtils';
import {
  deleteMedication,
  saveMedication,
  setMedicationStatus,
  type MedicationDraft,
} from '../../services/medicationService';
import { DAYS_OF_WEEK, type DayOfWeekKey } from '../../types/health';
import {
  DOSAGE_UNIT_PRESETS,
  formatFrequencySummary,
  FREQUENCY_OPTIONS,
  MED_LIMITS,
  type Medication,
  type MedicationFrequency,
  type MedicationStatus,
} from '../../types/medications';

interface MedListTabProps {
  uid: string;
  todayKey: string;
  medications: Medication[];
  onError: (msg: string) => void;
  initialShowForm?: boolean;
  onFormOpened?: () => void;
}

function emptyDraft(todayKey: string): MedicationDraft {
  return {
    name: '',
    dosage: '',
    dosageUnit: 'mg',
    instructions: '',
    frequency: 'daily',
    daysOfWeek: ['mon'],
    intervalDays: 2,
    scheduledTimes: ['08:00'],
    startDate: todayKey,
    endDate: '',
    prescribingDoctor: '',
    notes: '',
    status: 'active',
  };
}

export function MedListTab({
  uid,
  todayKey,
  medications,
  onError,
  initialShowForm = false,
  onFormOpened,
}: MedListTabProps) {
  const [formOpen, setFormOpen] = useState(initialShowForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MedicationDraft>(() => emptyDraft(todayKey));
  const [newTime, setNewTime] = useState('08:00');
  const [customUnit, setCustomUnit] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (initialShowForm && !formOpen) {
    setFormOpen(true);
    onFormOpened?.();
  }

  const openNew = () => {
    setEditingId(null);
    setDraft(emptyDraft(todayKey));
    setCustomUnit('');
    setNewTime('08:00');
    setFeedback(null);
    setFormOpen(true);
  };

  const openEdit = (med: Medication) => {
    setEditingId(med.id);
    const isPreset = DOSAGE_UNIT_PRESETS.includes(med.dosageUnit);
    setCustomUnit(isPreset ? '' : med.dosageUnit);
    setDraft({
      name: med.name,
      dosage: med.dosage,
      dosageUnit: isPreset ? med.dosageUnit : '__custom__',
      instructions: med.instructions,
      frequency: med.frequency,
      daysOfWeek: med.daysOfWeek.length > 0 ? [...med.daysOfWeek] : ['mon'],
      intervalDays: med.intervalDays || 2,
      scheduledTimes: [...med.scheduledTimes],
      startDate: med.startDate,
      endDate: med.endDate,
      prescribingDoctor: med.prescribingDoctor,
      notes: med.notes,
      status: med.status,
    });
    setFeedback(null);
    setFormOpen(true);
  };

  const addScheduledTime = () => {
    if (!/^\d{2}:\d{2}$/.test(newTime)) return;
    if (draft.scheduledTimes.includes(newTime)) return;
    if (draft.scheduledTimes.length >= MED_LIMITS.TIMES_PER_MED_MAX) {
      onError(`Maximum ${MED_LIMITS.TIMES_PER_MED_MAX} times per medication.`);
      return;
    }
    setDraft((d) => ({
      ...d,
      scheduledTimes: [...d.scheduledTimes, newTime].sort(),
    }));
  };

  const removeScheduledTime = (t: string) => {
    setDraft((d) => ({
      ...d,
      scheduledTimes: d.scheduledTimes.filter((x) => x !== t),
    }));
  };

  const toggleDay = (day: DayOfWeekKey) => {
    setDraft((d) => {
      if (d.frequency === 'weekly') {
        return { ...d, daysOfWeek: [day] };
      }
      const exists = d.daysOfWeek.includes(day);
      return {
        ...d,
        daysOfWeek: exists ? d.daysOfWeek.filter((x) => x !== day) : [...d.daysOfWeek, day],
      };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const resolvedUnit = draft.dosageUnit === '__custom__' ? customUnit.trim() : draft.dosageUnit;
    setSaving(true);
    try {
      await saveMedication(
        uid,
        {
          ...draft,
          dosageUnit: resolvedUnit,
        },
        editingId || undefined
      );
      setFeedback(editingId ? `Updated “${draft.name.trim()}”.` : `Added “${draft.name.trim()}”.`);
      setFormOpen(false);
      setEditingId(null);
      setDraft(emptyDraft(todayKey));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save medication.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (med: Medication) => {
    const next: MedicationStatus = med.status === 'active' ? 'paused' : 'active';
    try {
      await setMedicationStatus(uid, med.id, next);
      setFeedback(
        next === 'paused' ? `Paused “${med.name}”. Historical logs remain preserved.` : `Resumed “${med.name}”.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleDelete = async (med: Medication) => {
    try {
      await deleteMedication(uid, med.id);
      setConfirmDeleteId(null);
      setFeedback(`Deleted “${med.name}”. Past dose logs remain in History.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete medication.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Medication list
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Personal organiser only — enter details exactly as directed by your doctor or pharmacist.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add medication
        </button>
      </div>

      {feedback && (
        <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
          {feedback}
        </div>
      )}

      {formOpen && (
        <form onSubmit={handleSubmit} className="notebook-paper-sheet rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              {editingId ? 'Edit medication' : 'New medication'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close form"
              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6">
              <label htmlFor="med-name" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Medication name
              </label>
              <input
                id="med-name"
                type="text"
                required
                maxLength={MED_LIMITS.NAME_MAX}
                placeholder="Enter name exactly as labeled"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="med-dosage" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Dosage
              </label>
              <input
                id="med-dosage"
                type="text"
                required
                maxLength={MED_LIMITS.DOSAGE_MAX}
                placeholder="e.g. 500 or 1"
                value={draft.dosage}
                onChange={(e) => setDraft((d) => ({ ...d, dosage: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="med-unit" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Dosage unit
              </label>
              <select
                id="med-unit"
                value={draft.dosageUnit}
                onChange={(e) => setDraft((d) => ({ ...d, dosageUnit: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {DOSAGE_UNIT_PRESETS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
                <option value="__custom__">Custom unit…</option>
              </select>
            </div>

            {draft.dosageUnit === '__custom__' && (
              <div className="sm:col-span-4">
                <label htmlFor="med-custom-unit" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Custom unit
                </label>
                <input
                  id="med-custom-unit"
                  type="text"
                  required
                  maxLength={MED_LIMITS.UNIT_MAX}
                  placeholder="e.g. sachet"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            )}
          </div>

          {/* Medical Instructions (distinct from personal notes) */}
          <div>
            <label htmlFor="med-instructions" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Medical instructions (as prescribed / labeled)
            </label>
            <input
              id="med-instructions"
              type="text"
              maxLength={MED_LIMITS.INSTRUCTIONS_MAX}
              placeholder="e.g. Take with food, avoid lying down for 30 minutes"
              value={draft.instructions}
              onChange={(e) => setDraft((d) => ({ ...d, instructions: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          {/* Frequency & Recurrence */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-freq" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Frequency
              </label>
              <select
                id="med-freq"
                value={draft.frequency}
                onChange={(e) => setDraft((d) => ({ ...d, frequency: e.target.value as MedicationFrequency }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {FREQUENCY_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label} — {f.hint}
                  </option>
                ))}
              </select>
            </div>

            {draft.frequency === 'custom' && (
              <div>
                <label htmlFor="med-interval" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Repeat every N days
                </label>
                <input
                  id="med-interval"
                  type="number"
                  min={MED_LIMITS.INTERVAL_MIN}
                  max={MED_LIMITS.INTERVAL_MAX}
                  value={draft.intervalDays}
                  onChange={(e) => setDraft((d) => ({ ...d, intervalDays: Number.parseInt(e.target.value, 10) || 1 }))}
                  className="w-full px-3.5 py-2 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            )}

            {(draft.frequency === 'specific-days' || draft.frequency === 'weekly') && (
              <div>
                <span className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  {draft.frequency === 'weekly' ? 'Day of week' : 'Days of week'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = draft.daysOfWeek.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => toggleDay(d.key)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-coffee)] border-[var(--accent-coffee)] text-[#FFFDF8]'
                            : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
                        }`}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scheduled times */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">Scheduled times</span>
            <div className="flex flex-wrap items-center gap-2">
              {draft.scheduledTimes.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[var(--bg-paper-subtle)] text-xs font-mono-data text-[var(--ink-primary)]"
                >
                  {formatTime12Hour(t)}
                  <button
                    type="button"
                    onClick={() => removeScheduledTime(t)}
                    aria-label={`Remove time ${t}`}
                    className="text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="time"
                aria-label="New scheduled time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="px-2.5 py-1 rounded-md text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <button
                type="button"
                onClick={addScheduledTime}
                className="px-3 py-1 rounded-md text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                Add time
              </button>
            </div>
          </div>

          {/* Dates, Doctor, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="med-start" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Start date
              </label>
              <input
                id="med-start"
                type="date"
                required
                value={draft.startDate}
                onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label htmlFor="med-end" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                End date (optional)
              </label>
              <input
                id="med-end"
                type="date"
                value={draft.endDate}
                onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label htmlFor="med-doctor" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Prescribing doctor (opt.)
              </label>
              <input
                id="med-doctor"
                type="text"
                maxLength={MED_LIMITS.DOCTOR_MAX}
                placeholder="Name / clinic"
                value={draft.prescribingDoctor}
                onChange={(e) => setDraft((d) => ({ ...d, prescribingDoctor: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label htmlFor="med-status" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Status
              </label>
              <select
                id="med-status"
                value={draft.status}
                onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value as MedicationStatus }))}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
              </select>
            </div>
          </div>

          {/* Personal notes (distinct from medical instructions) */}
          <div>
            <label htmlFor="med-notes" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Personal notes (separate from medical instructions)
            </label>
            <textarea
              id="med-notes"
              rows={2}
              maxLength={MED_LIMITS.NOTES_MAX}
              placeholder="Refill dates, pharmacy location, or personal observations"
              value={draft.notes}
              onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg text-sm text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Save medication'}
            </button>
          </div>
        </form>
      )}

      {/* List of saved medications */}
      {medications.length === 0 ? (
        <div className="notebook-card rounded-xl p-10 text-center">
          <p className="text-sm text-[var(--ink-muted)]">
            No medications saved yet. Click “Add medication” to organise your schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {medications.map((med) => (
            <article key={med.id} className="notebook-paper-sheet rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                    {med.name}
                  </h3>
                  <span className="font-mono-data text-xs text-[var(--ink-secondary)] tabular-nums">
                    {med.dosage} {med.dosageUnit}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      med.status === 'active' ? 'text-[var(--accent-olive)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    · {med.status === 'active' ? 'Active' : 'Paused'}
                  </span>
                </div>

                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {formatFrequencySummary(med)} · {med.scheduledTimes.map(formatTime12Hour).join(', ')}
                  {' · '}From {formatShortDate(med.startDate)}
                  {med.endDate && ` to ${formatShortDate(med.endDate)}`}
                </p>

                {med.instructions && (
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    <span className="text-[var(--ink-muted)] font-medium">Instructions:</span> {med.instructions}
                  </p>
                )}
                {med.prescribingDoctor && (
                  <p className="text-xs text-[var(--ink-muted)]">
                    Prescribed by: {med.prescribingDoctor}
                  </p>
                )}
                {med.notes && (
                  <p className="text-xs text-[var(--ink-muted)] italic leading-relaxed">
                    Personal note: {med.notes}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleStatus(med)}
                  title={med.status === 'active' ? 'Pause medication' : 'Resume medication'}
                  aria-label={med.status === 'active' ? `Pause ${med.name}` : `Resume ${med.name}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                >
                  {med.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {med.status === 'active' ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(med)}
                  aria-label={`Edit ${med.name}`}
                  className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                {confirmDeleteId === med.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDelete(med)}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--accent-rust)] text-[#FFFDF8] cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(med.id)}
                    aria-label={`Delete ${med.name}`}
                    className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
