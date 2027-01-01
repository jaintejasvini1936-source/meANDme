import { useState, type FormEvent } from 'react';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import {
  deleteProposal,
  saveProposal,
  setProposalSubmittedExplicitly,
} from '../../services/gsocService';
import {
  PROPOSAL_CHECKLIST_ITEMS,
  type GsocProposal,
  type GsocProposalStatus,
} from '../../types/gsoc';

interface GsocProposalsTabProps {
  uid: string;
  proposals: GsocProposal[];
}

export function GsocProposalsTab({ uid, proposals }: GsocProposalsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const activeProposal = proposals.find((p) => p.id === selectedId) || null;

  const [title, setTitle] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [technicalApproach, setTechnicalApproach] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [timeline, setTimeline] = useState('');
  const [skillsRequired, setSkillsRequired] = useState('');
  const [communicationNotes, setCommunicationNotes] = useState('');
  const [feedback, setFeedback] = useState('');
  const [draftProgress, setDraftProgress] = useState(0);
  const [checklistDone, setChecklistDone] = useState<string[]>([]);
  const [status, setStatus] = useState<Exclude<GsocProposalStatus, 'submitted'>>('drafting');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProposalIntoEditor = (p: GsocProposal) => {
    setSelectedId(p.id);
    setIsCreating(false);
    setTitle(p.title);
    setOrganisation(p.organisation);
    setProblemStatement(p.problemStatement);
    setProposedSolution(p.proposedSolution);
    setTechnicalApproach(p.technicalApproach);
    setDeliverables(p.deliverables);
    setTimeline(p.timeline);
    setSkillsRequired(p.skillsRequired);
    setCommunicationNotes(p.communicationNotes);
    setFeedback(p.feedback);
    setDraftProgress(p.draftProgress);
    setChecklistDone(p.checklistDone || []);
    setStatus(p.status === 'submitted' ? 'ready' : p.status);
    setNotice(null);
    setError(null);
  };

  const startNewProposal = () => {
    setSelectedId(null);
    setIsCreating(true);
    setTitle('');
    setOrganisation('');
    setProblemStatement('');
    setProposedSolution('');
    setTechnicalApproach('');
    setDeliverables('');
    setTimeline('');
    setSkillsRequired('');
    setCommunicationNotes('');
    setFeedback('');
    setDraftProgress(0);
    setChecklistDone([]);
    setStatus('drafting');
    setNotice(null);
    setError(null);
  };

  const toggleChecklistItem = (item: string) => {
    setChecklistDone((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Proposal title is required.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const id = await saveProposal(
        uid,
        {
          title,
          organisation,
          problemStatement,
          proposedSolution,
          technicalApproach,
          deliverables,
          timeline,
          skillsRequired,
          communicationNotes,
          feedback,
          draftProgress,
          checklistDone,
          status,
        },
        isCreating ? undefined : activeProposal?.id
      );
      setSelectedId(id);
      setIsCreating(false);
      setNotice('Proposal draft saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save proposal.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSubmitted = async () => {
    if (!activeProposal) return;
    setBusy(true);
    setError(null);
    try {
      const next = activeProposal.status !== 'submitted';
      await setProposalSubmittedExplicitly(uid, activeProposal.id, next);
      setNotice(next ? 'Proposal explicitly marked as submitted.' : 'Proposal returned to Ready status.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update submission status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Proposal workspace
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Draft proposals carefully. Applications are never marked submitted unless you record it explicitly.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewProposal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer whitespace-nowrap self-start sm:self-center"
        >
          <Plus className="w-3.5 h-3.5" />
          New draft
        </button>
      </div>

      {/* Proposal List Strip */}
      {proposals.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {proposals.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => loadProposalIntoEditor(p)}
              className={`px-3.5 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                selectedId === p.id && !isCreating
                  ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)] font-medium'
                  : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] text-[var(--ink-secondary)]'
              }`}
            >
              {p.title} · <span className="capitalize">{p.status}</span> ({p.draftProgress}%)
            </button>
          ))}
        </div>
      )}

      {!isCreating && !activeProposal ? (
        <div className="notebook-paper-sheet rounded-2xl p-10 text-center text-sm text-[var(--ink-muted)]">
          {proposals.length === 0
            ? 'No proposal drafts yet. Start a new draft when you begin shaping a project idea.'
            : 'Select a proposal draft above to edit or review its checklist.'}
        </div>
      ) : (
        <form onSubmit={handleSave} className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
          {error && <div role="alert" className="p-3 rounded-lg bg-[var(--accent-rust-soft)] text-xs text-[var(--accent-rust)]">{error}</div>}
          {notice && <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">{notice}</div>}

          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <span className="font-mono-data text-xs text-[var(--ink-muted)]">
              Status: <strong className="text-[var(--ink-primary)] capitalize">{activeProposal?.status === 'submitted' ? 'submitted (recorded by you)' : status}</strong>
            </span>
            {activeProposal && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleSubmitted()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--accent-olive)] text-[var(--accent-olive)] hover:bg-[var(--accent-olive-soft)] cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  {activeProposal.status === 'submitted' ? 'Undo submitted mark' : 'Mark as submitted'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void deleteProposal(uid, activeProposal.id);
                    setSelectedId(null);
                  }}
                  aria-label="Delete proposal"
                  className="p-2 text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project title" className="px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="Target organisation" className="px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <div>
              <label className="block text-xs text-[var(--ink-muted)] mb-1">Draft stage</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as Exclude<GsocProposalStatus, 'submitted'>)} className="w-full px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]">
                <option value="drafting">Drafting</option>
                <option value="review">Mentor review</option>
                <option value="ready">Ready to submit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-muted)] mb-1 font-mono-data tabular-nums">
                Draft progress: {draftProgress}%
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={draftProgress}
                onChange={(e) => setDraftProgress(Number.parseInt(e.target.value, 10))}
                className="w-full accent-[var(--accent-coffee)] mt-2"
              />
            </div>
          </div>

          <div className="space-y-4">
            <textarea rows={3} value={problemStatement} onChange={(e) => setProblemStatement(e.target.value)} placeholder="Problem statement…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <textarea rows={3} value={proposedSolution} onChange={(e) => setProposedSolution(e.target.value)} placeholder="Proposed solution…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <textarea rows={4} value={technicalApproach} onChange={(e) => setTechnicalApproach(e.target.value)} placeholder="Technical approach & architecture…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <textarea rows={3} value={deliverables} onChange={(e) => setDeliverables(e.target.value)} placeholder="Deliverables…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
              <textarea rows={3} value={timeline} onChange={(e) => setTimeline(e.target.value)} placeholder="Week-by-week timeline…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            </div>
            <input type="text" value={skillsRequired} onChange={(e) => setSkillsRequired(e.target.value)} placeholder="Skills required" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <textarea rows={2} value={communicationNotes} onChange={(e) => setCommunicationNotes(e.target.value)} placeholder="Community communication notes…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
              <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Mentor feedback received…" className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <h3 className="text-xs font-medium text-[var(--ink-secondary)]">
              Final checklist ({checklistDone.length}/{PROPOSAL_CHECKLIST_ITEMS.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PROPOSAL_CHECKLIST_ITEMS.map((item) => (
                <label key={item} className="flex items-start gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklistDone.includes(item)}
                    onChange={() => toggleChecklistItem(item)}
                    className="mt-0.5"
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving draft…' : 'Save proposal draft'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
