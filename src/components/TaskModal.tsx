import { useEffect, useState, type FormEvent } from 'react';
import { Star, X } from 'lucide-react';
import {
  LIMITS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  type TaskCategory,
  type TaskDraftInput,
  type TaskItem,
  type TaskPriority,
  type TaskRecurrence,
} from '../types/notebook';

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (draft: TaskDraftInput, editingId?: string) => Promise<void>;
  editingTask: TaskItem | null;
  defaultDueDate: string;
  defaultTopPriority?: boolean;
  currentTopCount: number;
}

export function TaskModal({
  open,
  onClose,
  onSave,
  editingTask,
  defaultDueDate,
  defaultTopPriority = false,
  currentTopCount,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [isTopPriority, setIsTopPriority] = useState(false);
  const [category, setCategory] = useState<TaskCategory>('Personal');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [reminderTime, setReminderTime] = useState('');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTask) {
      setTitle(editingTask.title);
      setNotes(editingTask.notes);
      setPriority(editingTask.priority);
      setIsTopPriority(editingTask.isTopPriority);
      setCategory(editingTask.category);
      setDueDate(editingTask.dueDate);
      setReminderTime(editingTask.reminderTime);
      setRecurrence(editingTask.recurrence);
    } else {
      setTitle('');
      setNotes('');
      setPriority(defaultTopPriority ? 'high' : 'medium');
      setIsTopPriority(defaultTopPriority && currentTopCount < LIMITS.TOP_PRIORITIES_MAX);
      setCategory('Personal');
      setDueDate(defaultDueDate);
      setReminderTime('');
      setRecurrence('none');
    }
  }, [open, editingTask, defaultDueDate, defaultTopPriority, currentTopCount]);

  if (!open) return null;

  const canPinMore = editingTask?.isTopPriority || currentTopCount < LIMITS.TOP_PRIORITIES_MAX;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please write a task title before saving.');
      return;
    }
    if (trimmed.length > LIMITS.TASK_TITLE_MAX) {
      setError(`Title must be ${LIMITS.TASK_TITLE_MAX} characters or fewer.`);
      return;
    }
    if (notes.length > LIMITS.TASK_NOTES_MAX) {
      setError(`Notes must be ${LIMITS.TASK_NOTES_MAX} characters or fewer.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          title: trimmed,
          notes,
          priority,
          isTopPriority,
          category,
          dueDate,
          reminderTime,
          recurrence,
        },
        editingTask?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1411]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="notebook-paper-sheet w-full max-w-lg rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="font-handwritten text-lg text-[var(--accent-coffee)] leading-none mb-0.5">
              {editingTask ? 'revise entry' : 'new entry'}
            </p>
            <h2 id="task-modal-title" className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              {editingTask ? 'Edit task' : 'Add a task'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Task title
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.TASK_TITLE_MAX}
              placeholder="Write down what needs your attention…"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-category" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Category
              </label>
              <select
                id="task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full px-3 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {TASK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Priority
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)]">
                {TASK_PRIORITIES.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      priority === level
                        ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="task-due" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Due date
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="task-reminder" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                In-app reminder
              </label>
              <input
                id="task-reminder"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="task-recurrence" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Repeats
              </label>
              <select
                id="task-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {TASK_RECURRENCES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!canPinMore && !isTopPriority}
            onClick={() => setIsTopPriority((prev) => !prev)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isTopPriority
                ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)]'
                : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Star className={`w-4 h-4 ${isTopPriority ? 'fill-[var(--accent-coffee)] text-[var(--accent-coffee)]' : ''}`} />
              <span>Pin to today’s top three priorities</span>
            </span>
            <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums">
              {currentTopCount}/{LIMITS.TOP_PRIORITIES_MAX}
            </span>
          </button>

          <div>
            <label htmlFor="task-notes" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
              Margin notes <span className="text-[var(--ink-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="task-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={LIMITS.TASK_NOTES_MAX}
              rows={3}
              placeholder="Links, steps, or gentle reminders for yourself…"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : editingTask ? 'Save changes' : 'Add task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
