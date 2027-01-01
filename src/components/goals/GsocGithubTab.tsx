import { useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { isSafeHttpUrl } from '../../lib/gsocApi';
import { deleteContribution, saveContribution } from '../../services/gsocService';
import {
  CONTRIBUTION_STATUSES,
  type GsocContribution,
  type GsocContributionStatus,
} from '../../types/gsoc';

interface GsocGithubTabProps {
  uid: string;
  todayKey: string;
  contributions: GsocContribution[];
}

export function GsocGithubTab({ uid, todayKey, contributions }: GsocGithubTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<GsocContributionStatus | 'ALL'>('ALL');

  const [githubUsername, setGithubUsername] = useState('');
  const [repo, setRepo] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [issuesExplored, setIssuesExplored] = useState('');
  const [issuesAssigned, setIssuesAssigned] = useState('');
  const [pullRequestTitle, setPullRequestTitle] = useState('');
  const [prUrl, setPrUrl] = useState('');
  const [status, setStatus] = useState<GsocContributionStatus>('exploring');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(todayKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditingId(null);
    setRepo('');
    setOrganisation('');
    setIssuesExplored('');
    setIssuesAssigned('');
    setPullRequestTitle('');
    setPrUrl('');
    setStatus('exploring');
    setNotes('');
    setDate(todayKey);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (c: GsocContribution) => {
    setEditingId(c.id);
    setGithubUsername(c.githubUsername);
    setRepo(c.repo);
    setOrganisation(c.organisation);
    setIssuesExplored(c.issuesExplored);
    setIssuesAssigned(c.issuesAssigned);
    setPullRequestTitle(c.pullRequestTitle);
    setPrUrl(c.prUrl);
    setStatus(c.status);
    setNotes(c.notes);
    setDate(c.date);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!repo.trim() || !organisation.trim()) {
      setError('Repository and organisation are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveContribution(
        uid,
        { githubUsername, repo, organisation, issuesExplored, issuesAssigned, pullRequestTitle, prUrl, status, notes, date },
        editingId || undefined
      );
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contribution.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(
    () =>
      contributions
        .filter((c) => (statusFilter === 'ALL' ? true : c.status === statusFilter))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [contributions, statusFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            GitHub &amp; open-source tracker
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Track issues, branches, pull requests, and contribution notes manually without requiring a GitHub API token.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer whitespace-nowrap self-start sm:self-center"
        >
          <Plus className="w-3.5 h-3.5" />
          Add contribution
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit} className="notebook-card rounded-xl p-6 space-y-4">
          {error && <p className="text-xs text-[var(--accent-rust)]">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={organisation}
              onChange={(e) => setOrganisation(e.target.value)}
              placeholder="Organisation"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              required
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="Repository (e.g. org/repo)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={githubUsername}
              onChange={(e) => setGithubUsername(e.target.value)}
              placeholder="GitHub username"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GsocContributionStatus)}
                aria-label="Contribution status"
                className="px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {CONTRIBUTION_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Date"
                className="px-2.5 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
            </div>
            <input
              type="text"
              value={issuesExplored}
              onChange={(e) => setIssuesExplored(e.target.value)}
              placeholder="Issues explored (e.g. #104, #218)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={issuesAssigned}
              onChange={(e) => setIssuesAssigned(e.target.value)}
              placeholder="Issues assigned"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={pullRequestTitle}
              onChange={(e) => setPullRequestTitle(e.target.value)}
              placeholder="Pull request title"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="url"
              value={prUrl}
              onChange={(e) => setPrUrl(e.target.value)}
              placeholder="PR URL (https://github.com/...)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contribution notes, review feedback, or next steps…"
              className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingId ? 'Save changes' : 'Save entry'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
            statusFilter === 'ALL'
              ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)]'
              : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
          }`}
        >
          All ({contributions.length})
        </button>
        {CONTRIBUTION_STATUSES.map((s) => {
          const count = contributions.filter((c) => c.status === s.value).length;
          return (
            <button
              key={s.value}
              type="button"
              onClick={() => setStatusFilter(s.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                statusFilter === s.value
                  ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)]'
              }`}
            >
              {s.label} ({count})
            </button>
          );
        })}
      </div>

      <section className="notebook-paper-sheet rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            No contribution entries recorded for this filter. Add repositories and issues as you explore them.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((c) => {
              const label = CONTRIBUTION_STATUSES.find((s) => s.value === c.status)?.label || c.status;
              return (
                <li key={c.id} className="px-6 py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium text-[var(--ink-primary)]">
                      {c.organisation} <span className="text-[var(--ink-muted)] font-normal">/ {c.repo}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                      <span className="text-[var(--accent-coffee)] font-medium">{label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-data tabular-nums">{formatShortDate(c.date)}</span>
                      {c.githubUsername && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>@{c.githubUsername}</span>
                        </>
                      )}
                    </div>
                    {(c.issuesExplored || c.issuesAssigned) && (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {c.issuesExplored && `Explored: ${c.issuesExplored}`}
                        {c.issuesExplored && c.issuesAssigned && ' · '}
                        {c.issuesAssigned && `Assigned: ${c.issuesAssigned}`}
                      </p>
                    )}
                    {c.pullRequestTitle && (
                      <p className="text-xs text-[var(--ink-primary)] flex items-center gap-1.5">
                        <span>PR: {c.pullRequestTitle}</span>
                        {isSafeHttpUrl(c.prUrl) && (
                          <a
                            href={c.prUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[var(--accent-coffee)] inline-flex items-center gap-0.5 hover:underline"
                          >
                            Link <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </p>
                    )}
                    {c.notes && <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{c.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      aria-label="Edit contribution"
                      className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteContribution(uid, c.id)}
                      aria-label="Delete contribution"
                      className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
