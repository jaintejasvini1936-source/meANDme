import { useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Check, Link2, Link2Off, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { requestScheduleProposal } from '../../lib/gsocApi';
import {
  applyScheduleProposal,
  createGsocTask,
  deleteGsocTask,
  setGsocTaskSyncToMyDay,
  toggleGsocTaskCompleted,
  updateGsocTask,
} from '../../services/gsocService';
import {
  GSOC_PREP_END,
  GSOC_PREP_START,
  type GsocTask,
  type ScheduleAssignment,
} from '../../types/gsoc';
import type { TaskPriority } from '../../types/notebook';

interface GsocPlannerTabProps {
  uid: string;
  todayKey: string;
  tasks: GsocTask[];
  geminiConfigured: boolean | null;
}

const SOURCE_LABEL: Record<GsocTask['source'], string> = {
  pdf: 'From PDF',
  'ai-suggested': 'AI suggested',
  manual: 'Manual',
};

export function GsocPlannerTab({ uid, todayKey, tasks, geminiConfigured }: GsocPlannerTabProps) {
  const [viewMode, setViewMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedWeek, setSelectedWeek] = useState<number | 'ALL'>('ALL');
  const [editingTask, setEditingTask] = useState<GsocTask | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // Task form fields
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [weekNumber, setWeekNumber] = useState(1);
  const [weekTitle, setWeekTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState(todayKey);
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [actualMinutes, setActualMinutes] = useState(0);
  const [notes, setNotes] = useState('');
  const [syncToMyDay, setSyncToMyDay] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // AI schedule proposal preview (never overwrites without user confirmation!)
  const [proposalOpen, setProposalOpen] = useState(false);
  const [propStart, setPropStart] = useState(todayKey < GSOC_PREP_START ? GSOC_PREP_START : todayKey);
  const [propEnd, setPropEnd] = useState(GSOC_PREP_END);
  const [dailyCap, setDailyCap] = useState(120);
  const [proposalSummary, setProposalSummary] = useState('');
  const [proposedAssignments, setProposedAssignments] = useState<ScheduleAssignment[]>([]);

  const weekOptions = useMemo(() => {
    const set = new Set<number>();
    tasks.forEach((t) => set.add(t.weekNumber || 0));
    return Array.from(set).sort((a, b) => a - b);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => (selectedWeek === 'ALL' ? true : (t.weekNumber || 0) === selectedWeek))
      .sort((a, b) => {
        if (viewMode === 'daily') {
          return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99') || Number(a.completed) - Number(b.completed);
        }
        return a.weekNumber - b.weekNumber || (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });
  }, [tasks, selectedWeek, viewMode]);

  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const openNewForm = () => {
    setEditingTask(null);
    setTitle('');
    setTopic('');
    setWeekNumber(selectedWeek === 'ALL' ? 1 : selectedWeek);
    setWeekTitle('');
    setPriority('medium');
    setDueDate(todayKey);
    setEstimatedMinutes(60);
    setActualMinutes(0);
    setNotes('');
    setSyncToMyDay(true);
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (t: GsocTask) => {
    setEditingTask(t);
    setTitle(t.title);
    setTopic(t.topic);
    setWeekNumber(t.weekNumber);
    setWeekTitle(t.weekTitle);
    setPriority(t.priority);
    setDueDate(t.dueDate);
    setEstimatedMinutes(t.estimatedMinutes);
    setActualMinutes(t.actualMinutes);
    setNotes(t.notes);
    setSyncToMyDay(t.syncedToMyDay);
    setError(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (editingTask) {
        await updateGsocTask(uid, editingTask, {
          weekNumber,
          weekTitle,
          title,
          topic,
          notes,
          priority,
          dueDate,
          estimatedMinutes,
          actualMinutes,
        });
        setNotice('GSoC task updated' + (editingTask.syncedToMyDay ? ' and synced with My Day.' : '.'));
      } else {
        await createGsocTask(uid, {
          weekNumber,
          weekTitle,
          title,
          topic,
          notes,
          priority,
          dueDate,
          estimatedMinutes,
          actualMinutes,
          source: 'manual',
          syncToMyDay,
        });
        setNotice('GSoC task added' + (syncToMyDay ? ' and synced to My Day.' : '.'));
      }
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSchedule = async () => {
    const candidates = filteredTasks.filter((t) => !t.completed);
    if (candidates.length === 0) {
      setError('There are no pending tasks in the current view to reschedule.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await requestScheduleProposal({
        weekTitle: selectedWeek === 'ALL' ? 'GSoC Preparation' : `Week ${selectedWeek}`,
        startDate: propStart,
        endDate: propEnd,
        dailyCapacityMinutes: dailyCap,
        tasks: candidates.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          estimatedMinutes: t.estimatedMinutes || 60,
          dueDate: t.dueDate,
        })),
      });
      setProposalSummary(res.summary);
      setProposedAssignments(res.assignments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate schedule proposal.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmProposal = async () => {
    if (proposedAssignments.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const count = await applyScheduleProposal(uid, tasksById, proposedAssignments);
      setNotice(`Applied schedule updates to ${count} task${count === 1 ? '' : 's'}.`);
      setProposedAssignments([]);
      setProposalSummary('');
      setProposalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply schedule.');
    } finally {
      setBusy(false);
    }
  };

  // Grouping for Weekly / Daily display
  const grouped = useMemo(() => {
    const map = new Map<string, GsocTask[]>();
    for (const t of filteredTasks) {
      const key =
        viewMode === 'daily'
          ? t.dueDate || 'Unscheduled'
          : t.weekNumber > 0
          ? `Week ${t.weekNumber}${t.weekTitle ? ` — ${t.weekTitle}` : ''}`
          : 'Unassigned week';
      const arr = map.get(key) || [];
      arr.push(t);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filteredTasks, viewMode]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="notebook-paper-sheet rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)]">
            {(['weekly', 'daily'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                  viewMode === m
                    ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {m} view
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by week"
            value={selectedWeek === 'ALL' ? 'ALL' : String(selectedWeek)}
            onChange={(e) => setSelectedWeek(e.target.value === 'ALL' ? 'ALL' : Number.parseInt(e.target.value, 10))}
            className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)]"
          >
            <option value="ALL">All weeks</option>
            {weekOptions.map((w) => (
              <option key={w} value={String(w)}>
                {w === 0 ? 'Unassigned' : `Week ${w}`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setProposedAssignments([]);
              setProposalSummary('');
              setProposalOpen((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Propose daily schedule
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add task
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="p-3.5 rounded-lg bg-[var(--accent-olive-soft)] text-sm text-[var(--accent-olive)]">
          {notice}
        </div>
      )}

      {/* AI Schedule Proposal Drawer (Preview + Explicit Confirmation) */}
      {proposalOpen && (
        <section className="notebook-card rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
              Propose balanced daily schedule
            </h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Gemini proposes new dates for pending tasks below. Your existing schedule is never overwritten until you click Confirm.
            </p>
          </div>
          {geminiConfigured === false && (
            <p className="text-xs text-[var(--accent-rust)]">
              Requires GEMINI_API_KEY configured in Settings &gt; Secrets on the server.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
            <input
              type="date"
              value={propStart}
              onChange={(e) => setPropStart(e.target.value)}
              aria-label="Schedule start date"
              className="px-3 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="date"
              value={propEnd}
              onChange={(e) => setPropEnd(e.target.value)}
              aria-label="Schedule end date"
              className="px-3 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="number"
              min={30}
              max={600}
              value={dailyCap}
              onChange={(e) => setDailyCap(Number.parseInt(e.target.value, 10) || 120)}
              aria-label="Daily minutes capacity"
              placeholder="Min/day"
              className="px-3 py-2 rounded-lg text-xs font-mono-data tabular-nums bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerateSchedule()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              {busy ? 'Thinking…' : 'Generate proposal'}
            </button>
            <button
              type="button"
              onClick={() => setProposalOpen(false)}
              className="px-3 py-2 rounded-lg text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Close
            </button>
          </div>

          {proposedAssignments.length > 0 && (
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              {proposalSummary && <p className="text-xs text-[var(--ink-secondary)]">{proposalSummary}</p>}
              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {proposedAssignments.map((a) => {
                  const orig = tasksById.get(a.taskId);
                  if (!orig) return null;
                  return (
                    <li key={a.taskId} className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <span className="text-[var(--ink-primary)] font-medium">{orig.title}</span>
                      <span className="font-mono-data text-[var(--ink-muted)] tabular-nums shrink-0">
                        {orig.dueDate || 'Unscheduled'} → <strong className="text-[var(--accent-coffee)]">{a.proposedDate}</strong> ({a.proposedMinutes} min)
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProposedAssignments([])}
                  className="px-3 py-2 rounded-lg text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmProposal()}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-olive)] text-[#FFFDF8] disabled:opacity-60 cursor-pointer"
                >
                  Confirm &amp; apply changes
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Task Add/Edit Form */}
      {formOpen && (
        <form onSubmit={handleSaveForm} className="notebook-card rounded-xl p-6 space-y-4">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            {editingTask ? 'Edit GSoC task' : 'Add GSoC task'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="sm:col-span-2 px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic / skill (e.g. React hooks)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                max={52}
                value={weekNumber}
                onChange={(e) => setWeekNumber(Number.parseInt(e.target.value, 10) || 0)}
                placeholder="Week #"
                aria-label="Week number"
                className="px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                aria-label="Priority"
                className="px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Due date"
              className="px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                max={1440}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number.parseInt(e.target.value, 10) || 0)}
                placeholder="Est min"
                aria-label="Estimated minutes"
                className="px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <input
                type="number"
                min={0}
                max={1440}
                value={actualMinutes}
                onChange={(e) => setActualMinutes(Number.parseInt(e.target.value, 10) || 0)}
                placeholder="Actual min"
                aria-label="Actual minutes spent"
                className="px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personal notes or links…"
              className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none"
            />
          </div>
          {!editingTask && (
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncToMyDay}
                onChange={(e) => setSyncToMyDay(e.target.checked)}
              />
              Sync this task to My Day (keeps completion and edits synchronized)
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingTask ? 'Save changes' : 'Add task'}
            </button>
          </div>
        </form>
      )}

      {/* Grouped Task Ledger */}
      {grouped.length === 0 ? (
        <div className="notebook-paper-sheet rounded-2xl p-10 text-center">
          <p className="font-handwritten text-2xl text-[var(--accent-coffee)] mb-1">
            no study tasks scheduled yet
          </p>
          <p className="text-sm text-[var(--ink-secondary)]">
            Import tasks from your PDF roadmap or click Add task to plan your week manually.
          </p>
        </div>
      ) : (
        grouped.map(([groupTitle, items]) => (
          <section key={groupTitle} className="notebook-paper-sheet rounded-2xl overflow-hidden">
            <div className="px-6 py-3.5 border-b border-[var(--border-subtle)] flex items-baseline justify-between gap-2">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                {groupTitle === 'Unscheduled' ? 'Unscheduled' : viewMode === 'daily' ? formatShortDate(groupTitle) : groupTitle}
              </h3>
              <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums">
                {items.filter((i) => i.completed).length}/{items.length} done
              </span>
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {items.map((t) => (
                <li key={t.id} className="px-6 py-4 flex items-start gap-3.5 hover:bg-[var(--bg-paper-elevated)]/60">
                  <button
                    type="button"
                    onClick={() => void toggleGsocTaskCompleted(uid, t, !t.completed)}
                    aria-label={t.completed ? 'Mark incomplete' : 'Mark complete'}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                      t.completed
                        ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                        : 'border-[var(--border-beige)] hover:border-[var(--accent-coffee)]'
                    }`}
                  >
                    {t.completed && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${t.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'}`}>
                      {t.title}
                    </p>
                    {t.notes && <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{t.notes}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                      <span>{SOURCE_LABEL[t.source]}</span>
                      {t.topic && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t.topic}</span>
                        </>
                      )}
                      {t.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-data tabular-nums">{formatShortDate(t.dueDate)}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-data tabular-nums">
                        {t.actualMinutes}/{t.estimatedMinutes} min
                      </span>
                      {t.syncedToMyDay && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--accent-olive)]">In My Day</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void setGsocTaskSyncToMyDay(uid, t, !t.syncedToMyDay)}
                      title={t.syncedToMyDay ? 'Remove from My Day' : 'Sync to My Day'}
                      aria-label={t.syncedToMyDay ? 'Unsync from My Day' : 'Sync to My Day'}
                      className={`p-2 rounded-md cursor-pointer ${
                        t.syncedToMyDay
                          ? 'text-[var(--accent-olive)] hover:bg-[var(--accent-olive-soft)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)]'
                      }`}
                    >
                      {t.syncedToMyDay ? <Link2 className="w-4 h-4" /> : <Link2Off className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(t)}
                      aria-label={`Edit ${t.title}`}
                      className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteGsocTask(uid, t)}
                      aria-label={`Delete ${t.title}`}
                      className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
