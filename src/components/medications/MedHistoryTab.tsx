import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { formatShortDate, formatTime12Hour } from '../../lib/dateUtils';
import {
  DOSE_STATUS_LABEL,
  getLocalTimeHHMM,
  MED_LIMITS,
  type DoseStatus,
  type Medication,
  type MedicationDose,
} from '../../types/medications';

interface MedHistoryTabProps {
  medications: Medication[];
  persistedDoses: MedicationDose[];
  timeZone?: string;
  onDoseAction: (
    dose: MedicationDose,
    update: {
      status: DoseStatus;
      actualTakenTime?: string;
      reminderTime?: string;
      skipReason?: string;
      notes?: string;
    }
  ) => Promise<void>;
}

export function MedHistoryTab({
  medications,
  persistedDoses,
  timeZone,
  onDoseAction,
}: MedHistoryTabProps) {
  const [medFilter, setMedFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<DoseStatus | 'ALL'>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<DoseStatus>('taken');
  const [editActualTime, setEditActualTime] = useState('');
  const [editReminderTime, setEditReminderTime] = useState('');
  const [editSkipReason, setEditSkipReason] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const uniqueMedOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of medications) map.set(m.id, m.name);
    for (const d of persistedDoses) {
      if (!map.has(d.medicationId)) map.set(d.medicationId, d.medicationName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [medications, persistedDoses]);

  const filtered = useMemo(() => {
    return persistedDoses
      .filter((d) => {
        if (medFilter !== 'ALL' && d.medicationId !== medFilter) return false;
        if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
        if (fromDate && d.dateKey < fromDate) return false;
        if (toDate && d.dateKey > toDate) return false;
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.scheduledTime.localeCompare(a.scheduledTime));
  }, [persistedDoses, medFilter, statusFilter, fromDate, toDate]);

  const openEdit = (d: MedicationDose) => {
    setEditingId(d.id);
    setEditStatus(d.status);
    setEditActualTime(d.actualTakenTime || getLocalTimeHHMM(new Date(), timeZone));
    setEditReminderTime(d.reminderTime || '');
    setEditSkipReason(d.skipReason || '');
    setEditNotes(d.notes || '');
  };

  const handleSaveEdit = async (dose: MedicationDose) => {
    setSaving(true);
    try {
      await onDoseAction(dose, {
        status: editStatus,
        actualTakenTime: editStatus === 'taken' ? editActualTime : '',
        reminderTime: editStatus === 'postponed' ? editReminderTime : '',
        skipReason: editStatus === 'skipped' ? editSkipReason : '',
        notes: editNotes,
      });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="notebook-paper-sheet rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Medication history
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Personal record of logged doses. Corrections preserve update timestamps. No medical advice is inferred from this log.
          </p>
        </div>

        {/* Filter bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <label htmlFor="hist-med" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
              Medication
            </label>
            <select
              id="hist-med"
              value={medFilter}
              onChange={(e) => setMedFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            >
              <option value="ALL">All medications</option>
              {uniqueMedOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hist-status" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
              Dose status
            </label>
            <select
              id="hist-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DoseStatus | 'ALL')}
              className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            >
              <option value="ALL">All statuses</option>
              <option value="taken">Taken</option>
              <option value="skipped">Skipped</option>
              <option value="postponed">Reminder postponed</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <div>
            <label htmlFor="hist-from" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
              From date
            </label>
            <input
              id="hist-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label htmlFor="hist-to" className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
              To date
            </label>
            <input
              id="hist-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>
        </div>

        {/* Records */}
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-[var(--ink-muted)]">
              {persistedDoses.length === 0
                ? 'No doses have been logged yet. Mark a dose as Taken, Skipped, or Remind me later on the schedule page.'
                : 'No dose records match your current filters.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((d) => {
              const isEditing = editingId === d.id;
              return (
                <li key={d.id} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-[var(--ink-primary)]">
                        {d.medicationName}
                        <span className="ml-2 text-xs font-normal text-[var(--ink-muted)]">
                          {d.dosageLabel}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-secondary)]">
                        <span className="font-mono-data tabular-nums">
                          Scheduled: {formatShortDate(d.dateKey)} · {formatTime12Hour(d.scheduledTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${
                            d.status === 'taken'
                              ? 'text-[var(--accent-olive)]'
                              : d.status === 'postponed'
                              ? 'text-[var(--accent-coffee)]'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {DOSE_STATUS_LABEL[d.status]}
                        </span>
                        {d.status === 'taken' && d.actualTakenTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-data tabular-nums">
                              Actual taken: {formatTime12Hour(d.actualTakenTime)}
                            </span>
                          </>
                        )}
                        {d.status === 'postponed' && d.reminderTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-data tabular-nums">
                              Reminder: {formatTime12Hour(d.reminderTime)}
                            </span>
                          </>
                        )}
                      </div>
                      {d.skipReason && (
                        <p className="text-xs text-[var(--ink-secondary)]">Skip reason: {d.skipReason}</p>
                      )}
                      {d.notes && (
                        <p className="text-xs text-[var(--ink-muted)] italic">Personal note: {d.notes}</p>
                      )}
                      {d.updatedAt?.toDate && (
                        <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                          Last updated: {d.updatedAt.toDate().toLocaleString()}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : openEdit(d))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer shrink-0 self-start"
                    >
                      <Pencil className="w-3 h-3" />
                      {isEditing ? 'Close' : 'Correct'}
                    </button>
                  </div>

                  {isEditing && (
                    <div className="p-4 rounded-xl bg-[var(--bg-paper-subtle)]/80 border border-[var(--border-subtle)] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as DoseStatus)}
                            className="w-full px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                          >
                            <option value="pending">Pending</option>
                            <option value="taken">Taken</option>
                            <option value="skipped">Skipped</option>
                            <option value="postponed">Reminder postponed</option>
                          </select>
                        </div>

                        {editStatus === 'taken' && (
                          <div>
                            <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Actual time</label>
                            <input
                              type="time"
                              value={editActualTime}
                              onChange={(e) => setEditActualTime(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                            />
                          </div>
                        )}

                        {editStatus === 'postponed' && (
                          <div>
                            <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Reminder time</label>
                            <input
                              type="time"
                              value={editReminderTime}
                              onChange={(e) => setEditReminderTime(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg text-xs font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                            />
                          </div>
                        )}

                        {editStatus === 'skipped' && (
                          <div>
                            <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Skip reason</label>
                            <input
                              type="text"
                              maxLength={MED_LIMITS.SKIP_REASON_MAX}
                              value={editSkipReason}
                              onChange={(e) => setEditSkipReason(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                            />
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Personal notes</label>
                        <input
                          type="text"
                          maxLength={MED_LIMITS.DOSE_NOTES_MAX}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-elevated)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveEdit(d)}
                          className="px-4 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer disabled:opacity-50"
                        >
                          {saving ? 'Saving…' : 'Save correction'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
