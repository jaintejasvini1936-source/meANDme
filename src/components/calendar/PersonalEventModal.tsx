import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Calendar, Trash2, X } from 'lucide-react';
import {
  CALENDAR_LIMITS,
  EVENT_RECURRENCES,
  PERSONAL_EVENT_CATEGORIES,
  REMINDER_OFFSET_OPTIONS,
  type CalendarEventRecurrence,
  type PersonalCalendarEvent,
  type PersonalCalendarEventDraft,
  type PersonalEventCategory,
} from '../../types/calendar';

interface PersonalEventModalProps {
  open: boolean;
  defaultDateKey: string;
  editingEvent: PersonalCalendarEvent | null;
  onClose: () => void;
  onSave: (draft: PersonalCalendarEventDraft, editingId?: string) => Promise<void>;
  onDelete?: (eventId: string) => Promise<void>;
}

export function PersonalEventModal({
  open,
  defaultDateKey,
  editingEvent,
  onClose,
  onSave,
  onDelete,
}: PersonalEventModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [category, setCategory] = useState<PersonalEventCategory>('Personal');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(15);
  const [recurrence, setRecurrence] = useState<CalendarEventRecurrence>('none');
  const [notes, setNotes] = useState('');
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmDelete(false);
    if (editingEvent) {
      setTitle(editingEvent.title);
      setDescription(editingEvent.description);
      setDateKey(editingEvent.dateKey);
      setStartTime(editingEvent.startTime);
      setEndTime(editingEvent.endTime);
      setCategory(editingEvent.category);
      setReminderEnabled(editingEvent.reminderEnabled);
      setReminderMinutesBefore(editingEvent.reminderMinutesBefore);
      setRecurrence(editingEvent.recurrence);
      setNotes(editingEvent.notes);
      setCompleted(editingEvent.completed);
    } else {
      setTitle('');
      setDescription('');
      setDateKey(defaultDateKey);
      setStartTime('');
      setEndTime('');
      setCategory('Personal');
      setReminderEnabled(false);
      setReminderMinutesBefore(15);
      setRecurrence('none');
      setNotes('');
      setCompleted(false);
    }
  }, [open, editingEvent, defaultDateKey]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please enter an event title.');
      return;
    }
    if (!dateKey) {
      setErrorMsg('Please choose a date.');
      return;
    }
    if (startTime && endTime && endTime < startTime) {
      setErrorMsg('End time cannot be earlier than start time.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onSave(
        {
          title,
          description,
          dateKey,
          startTime,
          endTime,
          category,
          reminderEnabled: Boolean(reminderEnabled && startTime),
          reminderMinutesBefore,
          recurrence,
          notes,
          completed,
        },
        editingEvent?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save event.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!editingEvent || !onDelete) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onDelete(editingEvent.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete event.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2E2118]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={editingEvent ? 'Edit personal event' : 'Add personal event'}
    >
      <div className="notebook-paper-sheet w-full max-w-lg rounded-2xl shadow-xl border border-[var(--border-beige)] max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-[var(--accent-coffee)]" />
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              {editingEvent ? 'Edit personal event' : 'New personal event'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-xs text-[var(--accent-rust)]">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="cal-ev-title" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Event title
            </label>
            <input
              id="cal-ev-title"
              type="text"
              required
              maxLength={CALENDAR_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dentist appointment, Proposal review call"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal-ev-category" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Category
              </label>
              <select
                id="cal-ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as PersonalEventCategory)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {PERSONAL_EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cal-ev-date" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Date
              </label>
              <input
                id="cal-ev-date"
                type="date"
                required
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal-ev-start" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Start time (optional)
              </label>
              <input
                id="cal-ev-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
            <div>
              <label htmlFor="cal-ev-end" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                End time (optional)
              </label>
              <input
                id="cal-ev-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal-ev-rec" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Recurrence
              </label>
              <select
                id="cal-ev-rec"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as CalendarEventRecurrence)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {EVENT_RECURRENCES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end pb-1.5">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reminderEnabled && Boolean(startTime)}
                  disabled={!startTime}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="rounded border-[var(--border-beige)] accent-[var(--accent-coffee)]"
                />
                <Bell className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                <span>Remind me {startTime ? '' : '(set start time)'}</span>
              </label>
            </div>
          </div>

          {reminderEnabled && startTime && (
            <div>
              <label htmlFor="cal-ev-offset" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Reminder timing
              </label>
              <select
                id="cal-ev-offset"
                value={reminderMinutesBefore}
                onChange={(e) => setReminderMinutesBefore(Number.parseInt(e.target.value, 10) || 0)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {REMINDER_OFFSET_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="cal-ev-desc" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Description (optional)
            </label>
            <input
              id="cal-ev-desc"
              type="text"
              maxLength={CALENDAR_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary visible in the calendar"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>

          <div>
            <label htmlFor="cal-ev-notes" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Personal notes (optional)
            </label>
            <textarea
              id="cal-ev-notes"
              rows={3}
              maxLength={CALENDAR_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Location, prep details, or anything helpful to remember…"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-y"
            />
          </div>

          {editingEvent && (
            <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => setCompleted(e.target.checked)}
                className="rounded border-[var(--border-beige)] accent-[var(--accent-olive)]"
              />
              <span>Mark this event completed</span>
            </label>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            {editingEvent && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-rust)] text-[#FFFDF8] cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-xs text-[var(--ink-muted)] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-rust)] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete event
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving…' : editingEvent ? 'Save changes' : 'Add event'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
