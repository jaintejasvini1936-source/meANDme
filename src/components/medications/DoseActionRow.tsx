import { useState } from 'react';
import { Bell, Check, Clock, Minus, Pencil } from 'lucide-react';
import { formatTime12Hour } from '../../lib/dateUtils';
import {
  DOSE_STATUS_LABEL,
  getLocalTimeHHMM,
  MED_LIMITS,
  type DoseStatus,
  type MedicationDose,
} from '../../types/medications';

interface DoseActionRowProps {
  dose: MedicationDose;
  timeZone?: string;
  compact?: boolean;
  onAction: (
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

export function DoseActionRow({ dose, timeZone, compact = false, onAction }: DoseActionRowProps) {
  const [panel, setPanel] = useState<null | 'taken' | 'skip' | 'remind' | 'edit'>(null);
  const [busy, setBusy] = useState(false);

  const [takenTime, setTakenTime] = useState(dose.actualTakenTime || getLocalTimeHHMM(new Date(), timeZone));
  const [reminderTime, setReminderTime] = useState(dose.reminderTime || getLocalTimeHHMM(new Date(), timeZone));
  const [skipReason, setSkipReason] = useState(dose.skipReason || '');
  const [notes, setNotes] = useState(dose.notes || '');
  const [editStatus, setEditStatus] = useState<DoseStatus>(dose.status);

  const runAction = async (update: {
    status: DoseStatus;
    actualTakenTime?: string;
    reminderTime?: string;
    skipReason?: string;
    notes?: string;
  }) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(dose, update);
      setPanel(null);
    } finally {
      setBusy(false);
    }
  };

  const openPanel = (next: 'taken' | 'skip' | 'remind' | 'edit') => {
    if (panel === next) {
      setPanel(null);
      return;
    }
    const nowHHMM = getLocalTimeHHMM(new Date(), timeZone);
    setTakenTime(dose.actualTakenTime || nowHHMM);
    setReminderTime(dose.reminderTime || nowHHMM);
    setSkipReason(dose.skipReason || '');
    setNotes(dose.notes || '');
    setEditStatus(dose.status);
    setPanel(next);
  };

  const statusTone =
    dose.status === 'taken'
      ? 'text-[var(--accent-olive)]'
      : dose.status === 'postponed'
      ? 'text-[var(--accent-coffee)]'
      : dose.status === 'skipped'
      ? 'text-[var(--ink-muted)]'
      : 'text-[var(--ink-secondary)]';

  return (
    <div className={compact ? 'py-3 space-y-2.5' : 'py-4 space-y-3'}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
              {formatTime12Hour(dose.scheduledTime)}
            </span>
            <p
              className={`text-[15px] leading-snug ${
                dose.status === 'taken'
                  ? 'text-[var(--ink-muted)] line-through'
                  : 'text-[var(--ink-primary)] font-medium'
              }`}
            >
              {dose.medicationName}
            </p>
            <span className="text-xs text-[var(--ink-secondary)]">{dose.dosageLabel}</span>
          </div>

          {/* Clearly distinguish scheduled time, postponed reminder time, and actual taken time */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
            <span className={`font-medium ${statusTone}`}>{DOSE_STATUS_LABEL[dose.status]}</span>
            {dose.status === 'taken' && dose.actualTakenTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-data tabular-nums text-[var(--accent-olive)]">
                  Taken at {formatTime12Hour(dose.actualTakenTime)}
                </span>
              </>
            )}
            {dose.status === 'postponed' && dose.reminderTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-data tabular-nums text-[var(--accent-coffee)]">
                  Remind at {formatTime12Hour(dose.reminderTime)}
                </span>
              </>
            )}
            {dose.status === 'skipped' && dose.skipReason && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-xs">Reason: {dose.skipReason}</span>
              </>
            )}
          </div>

          {!compact && dose.instructionsSnapshot && (
            <p className="mt-1.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
              <span className="text-[var(--ink-muted)]">Instructions:</span> {dose.instructionsSnapshot}
            </p>
          )}
          {!compact && dose.notes && (
            <p className="mt-1 text-xs text-[var(--ink-muted)] italic leading-relaxed">
              Note: {dose.notes}
            </p>
          )}
        </div>

        {/* Three core actions + correction */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction({ status: 'taken', actualTakenTime: getLocalTimeHHMM(new Date(), timeZone) })}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
              dose.status === 'taken'
                ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                : 'border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--accent-olive-soft)]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            Taken
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => openPanel('skip')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
              dose.status === 'skipped'
                ? 'bg-[var(--bg-paper-subtle)] border-[var(--ink-muted)] text-[var(--ink-primary)]'
                : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
            Skip
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => openPanel('remind')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
              dose.status === 'postponed'
                ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)]'
                : 'border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--accent-coffee-soft)]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            Later
          </button>

          {dose.isPersisted && (
            <button
              type="button"
              disabled={busy}
              onClick={() => openPanel('edit')}
              aria-label={`Edit dose log for ${dose.medicationName}`}
              title="Correct entry"
              className="p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Skip panel */}
      {panel === 'skip' && (
        <div className="p-3.5 rounded-lg bg-[var(--bg-paper-subtle)]/80 border border-[var(--border-subtle)] space-y-2.5">
          <label className="block text-xs font-medium text-[var(--ink-secondary)]">
            Skip reason (optional)
          </label>
          <input
            type="text"
            maxLength={MED_LIMITS.SKIP_REASON_MAX}
            placeholder="e.g. Missed window, advised to hold today"
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="px-3 py-1.5 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-elevated)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction({ status: 'skipped', skipReason, notes })}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer disabled:opacity-50"
            >
              Confirm skip
            </button>
          </div>
        </div>
      )}

      {/* Inline Remind Me Later panel (updates existing dose record, no duplicate!) */}
      {panel === 'remind' && (
        <div className="p-3.5 rounded-lg bg-[var(--bg-paper-subtle)]/80 border border-[var(--border-subtle)] space-y-2.5">
          <p className="text-xs text-[var(--ink-secondary)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Choose a new reminder time. Scheduled time ({formatTime12Hour(dose.scheduledTime)}) stays preserved.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="px-3 py-1.5 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-elevated)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !reminderTime}
              onClick={() => void runAction({ status: 'postponed', reminderTime })}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer disabled:opacity-50"
            >
              Set reminder
            </button>
          </div>
        </div>
      )}

      {/* Inline Edit / Correct entry panel */}
      {panel === 'edit' && (
        <div className="p-3.5 rounded-lg bg-[var(--bg-paper-subtle)]/80 border border-[var(--border-subtle)] space-y-3">
          <p className="text-xs font-medium text-[var(--ink-primary)]">
            Correct dose entry (preserves updated timestamp)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as DoseStatus)}
                className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                <option value="pending">Pending</option>
                <option value="taken">Taken</option>
                <option value="skipped">Skipped</option>
                <option value="postponed">Reminder postponed</option>
              </select>
            </div>
            {editStatus === 'taken' && (
              <div>
                <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Actual taken time</label>
                <input
                  type="time"
                  value={takenTime}
                  onChange={(e) => setTakenTime(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            )}
            {editStatus === 'postponed' && (
              <div>
                <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">New reminder time</label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-sm font-mono-data bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            )}
            {editStatus === 'skipped' && (
              <div>
                <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Skip reason</label>
                <input
                  type="text"
                  maxLength={MED_LIMITS.SKIP_REASON_MAX}
                  value={skipReason}
                  onChange={(e) => setSkipReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] text-[var(--ink-secondary)] mb-1">Personal notes</label>
            <input
              type="text"
              maxLength={MED_LIMITS.DOSE_NOTES_MAX}
              placeholder="Personal observation (separate from medical instructions)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="px-3 py-1.5 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-elevated)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction({
                  status: editStatus,
                  actualTakenTime: editStatus === 'taken' ? takenTime : '',
                  reminderTime: editStatus === 'postponed' ? reminderTime : '',
                  skipReason: editStatus === 'skipped' ? skipReason : '',
                  notes,
                })
              }
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer disabled:opacity-50"
            >
              Save correction
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
