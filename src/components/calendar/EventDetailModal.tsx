import { useState } from 'react';
import { ArrowRight, Calendar, Check, Clock, Pencil, Trash2, X } from 'lucide-react';
import { formatShortDate, formatTime12Hour } from '../../lib/dateUtils';
import { getCategoryMeta, type CalendarEventItem, type PersonalCalendarEvent } from '../../types/calendar';
import type { NavSectionId } from '../../types/notebook';

interface EventDetailModalProps {
  event: CalendarEventItem | null;
  onClose: () => void;
  onNavigate: (section: NavSectionId) => void;
  onEditPersonal: (ev: PersonalCalendarEvent) => void;
  onTogglePersonalComplete: (ev: PersonalCalendarEvent) => Promise<void>;
  onReschedulePersonal: (ev: PersonalCalendarEvent, nextDateKey: string) => Promise<void>;
  onDeletePersonal: (ev: PersonalCalendarEvent) => Promise<void>;
}

export function EventDetailModal({
  event,
  onClose,
  onNavigate,
  onEditPersonal,
  onTogglePersonalComplete,
  onReschedulePersonal,
  onDeletePersonal,
}: EventDetailModalProps) {
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [showReschedule, setShowReschedule] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!event) return null;

  const meta = getCategoryMeta(event.category);
  const timeRange = event.startTime
    ? event.endTime
      ? `${formatTime12Hour(event.startTime)} – ${formatTime12Hour(event.endTime)}`
      : formatTime12Hour(event.startTime)
    : 'All day';

  const handleToggleDone = async () => {
    if (!event.personalEvent) return;
    setBusy(true);
    try {
      await onTogglePersonalComplete(event.personalEvent);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleQuickReschedule = async () => {
    if (!event.personalEvent || !/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate)) return;
    setBusy(true);
    try {
      await onReschedulePersonal(event.personalEvent, rescheduleDate);
      setShowReschedule(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!event.personalEvent) return;
    setBusy(true);
    try {
      await onDeletePersonal(event.personalEvent);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2E2118]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Event details"
    >
      <div className="notebook-paper-sheet w-full max-w-md rounded-2xl shadow-xl border border-[var(--border-beige)] overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-medium mb-1">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: meta.accentVar }}
                aria-hidden="true"
              />
              <span className="text-[var(--ink-muted)]">{event.categoryLabel}</span>
              <span aria-hidden="true" className="text-[var(--border-beige)]">·</span>
              <span
                className={
                  event.isOverdue
                    ? 'text-[var(--accent-rust)]'
                    : event.status === 'completed'
                      ? 'text-[var(--accent-olive)]'
                      : 'text-[var(--ink-secondary)]'
                }
              >
                {event.statusLabel}
              </span>
            </div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)] leading-snug">
              {event.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
              {formatShortDate(event.dateKey)} ({event.dateKey})
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
              {timeRange}
            </span>
          </div>

          {event.description && (
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              {event.description}
            </p>
          )}

          {event.personalEvent?.notes && (
            <div className="p-3.5 rounded-lg bg-[var(--bg-paper)] border border-[var(--border-subtle)]">
              <p className="text-[11px] font-medium text-[var(--ink-muted)] mb-1">Notes</p>
              <p className="text-xs text-[var(--ink-secondary)] whitespace-pre-wrap leading-relaxed">
                {event.personalEvent.notes}
              </p>
            </div>
          )}

          {event.personalEvent && event.personalEvent.recurrence !== 'none' && (
            <p className="text-xs text-[var(--ink-muted)]">
              Repeats: <span className="text-[var(--ink-secondary)] capitalize">{event.personalEvent.recurrence}</span>
              {event.personalEvent.reminderEnabled && event.personalEvent.startTime
                ? ` · Reminder ${event.personalEvent.reminderMinutesBefore === 0 ? 'at event time' : `${event.personalEvent.reminderMinutesBefore} min before`}`
                : ''}
            </p>
          )}

          {!event.isEditableDirectly && (
            <p className="text-xs text-[var(--ink-muted)] italic">
              Synced directly from its original module. To edit or reschedule, open the original record below.
            </p>
          )}

          {showReschedule && event.personalEvent && (
            <div className="p-3 rounded-lg bg-[var(--bg-paper)] border border-[var(--border-beige)] flex items-center gap-2">
              <input
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-md text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <button
                type="button"
                disabled={busy || !rescheduleDate}
                onClick={() => void handleQuickReschedule()}
                className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer disabled:opacity-50"
              >
                Move
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            {event.isEditableDirectly && event.personalEvent ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleDone()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {event.personalEvent.completed ? 'Mark pending' : 'Complete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ev = event.personalEvent!;
                      onClose();
                      onEditPersonal(ev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleDate(event.personalEvent!.dateKey);
                      setShowReschedule((s) => !s);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                  >
                    Reschedule
                  </button>
                </div>

                {confirmDelete ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-rust)] text-[#FFFDF8] cursor-pointer"
                  >
                    Confirm delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete personal event"
                    className="p-1.5 rounded-lg text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sec = event.targetSection;
                    onClose();
                    onNavigate(sec);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
                >
                  <span>{event.targetLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
