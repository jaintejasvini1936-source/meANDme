import { useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import {
  deleteMilestone,
  loadSuggestedMilestones,
  saveMilestone,
  toggleMilestoneCompleted,
} from '../../services/gsocService';
import type { GsocMilestone } from '../../types/gsoc';

interface GsocMilestonesTabProps {
  uid: string;
  milestones: GsocMilestone[];
}

export function GsocMilestonesTab({ uid, milestones }: GsocMilestonesTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GsocMilestone | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Custom');
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...milestones].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)),
    [milestones]
  );

  const completedCount = milestones.filter((m) => m.completed).length;

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory('Custom');
    setTargetDate('');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (m: GsocMilestone) => {
    setEditing(m);
    setTitle(m.title);
    setCategory(m.category);
    setTargetDate(m.targetDate);
    setNotes(m.notes);
    setFormOpen(true);
  };

  const handleLoadSuggested = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const added = await loadSuggestedMilestones(uid);
      setNotice(added > 0 ? `Loaded ${added} suggested milestones. Edit or remove any of them freely.` : 'Suggested milestones are already present.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await saveMilestone(
        uid,
        { title, category, targetDate, notes, sortOrder: editing ? editing.sortOrder : milestones.length + 10 },
        editing?.id
      );
      setFormOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Milestone tracker
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {completedCount} of {milestones.length} completed
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLoadSuggested()}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            Load 10 suggested milestones
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add milestone
          </button>
        </div>
      </div>

      {notice && (
        <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
          {notice}
        </div>
      )}

      {formOpen && (
        <form onSubmit={handleSubmit} className="notebook-card rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone title" className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} aria-label="Target date" className="px-3 py-2 rounded-lg text-sm font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-xs text-[var(--ink-secondary)] cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] cursor-pointer">{busy ? 'Saving…' : 'Save milestone'}</button>
          </div>
        </form>
      )}

      <section className="notebook-paper-sheet rounded-2xl overflow-hidden">
        {sorted.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[var(--ink-muted)]">
              No milestones saved yet. Click “Load 10 suggested milestones” above or create a custom milestone.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {sorted.map((m) => (
              <li key={m.id} className="px-6 py-4 flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => void toggleMilestoneCompleted(uid, m.id, !m.completed)}
                  aria-label={m.completed ? 'Mark milestone pending' : 'Complete milestone'}
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                    m.completed
                      ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                      : 'border-[var(--border-beige)] hover:border-[var(--accent-coffee)]'
                  }`}
                >
                  {m.completed && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${m.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'}`}>
                    {m.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--ink-muted)] mt-0.5">
                    <span>{m.category}</span>
                    {m.isSuggested && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Suggested</span>
                      </>
                    )}
                    {m.targetDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-data tabular-nums">Target {formatShortDate(m.targetDate)}</span>
                      </>
                    )}
                  </div>
                  {m.notes && <p className="text-xs text-[var(--ink-secondary)] mt-1">{m.notes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => openEdit(m)} aria-label="Edit milestone" className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => void deleteMilestone(uid, m.id)} aria-label="Delete milestone" className="p-2 text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
