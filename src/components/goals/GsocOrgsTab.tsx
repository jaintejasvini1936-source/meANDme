import { useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { isSafeHttpUrl } from '../../lib/gsocApi';
import {
  deleteOrganisation,
  saveOrganisation,
  toggleOrganisationFavourite,
} from '../../services/gsocService';
import { ORG_STATUSES, type GsocOrganisation, type GsocOrgStatus } from '../../types/gsoc';

interface GsocOrgsTabProps {
  uid: string;
  organisations: GsocOrganisation[];
}

export function GsocOrgsTab({ uid, organisations }: GsocOrgsTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [favOnly, setFavOnly] = useState(false);

  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [languages, setLanguages] = useState('');
  const [projects, setProjects] = useState('');
  const [guidelines, setGuidelines] = useState('');
  const [channels, setChannels] = useState('');
  const [communityActivity, setCommunityActivity] = useState('');
  const [potentialMentors, setPotentialMentors] = useState('');
  const [observations, setObservations] = useState('');
  const [status, setStatus] = useState<GsocOrgStatus>('researching');
  const [isFavourite, setIsFavourite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditingId(null);
    setName('');
    setWebsite('');
    setGithubUrl('');
    setLanguages('');
    setProjects('');
    setGuidelines('');
    setChannels('');
    setCommunityActivity('');
    setPotentialMentors('');
    setObservations('');
    setStatus('researching');
    setIsFavourite(false);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (o: GsocOrganisation) => {
    setEditingId(o.id);
    setName(o.name);
    setWebsite(o.website);
    setGithubUrl(o.githubUrl);
    setLanguages(o.languages);
    setProjects(o.projects);
    setGuidelines(o.guidelines);
    setChannels(o.channels);
    setCommunityActivity(o.communityActivity);
    setPotentialMentors(o.potentialMentors);
    setObservations(o.observations);
    setStatus(o.status);
    setIsFavourite(o.isFavourite);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Organisation name is required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveOrganisation(
        uid,
        {
          name,
          website,
          githubUrl,
          languages,
          projects,
          guidelines,
          channels,
          communityActivity,
          potentialMentors,
          observations,
          status,
          isFavourite,
        },
        editingId || undefined
      );
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save organisation.');
    } finally {
      setBusy(false);
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const displayed = useMemo(
    () =>
      organisations
        .filter((o) => (!favOnly ? true : o.isFavourite))
        .sort((a, b) => Number(b.isFavourite) - Number(a.isFavourite) || a.name.localeCompare(b.name)),
    [organisations, favOnly]
  );

  const comparedOrgs = useMemo(
    () => organisations.filter((o) => compareIds.includes(o.id)),
    [organisations, compareIds]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Organisation research
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Save genuine notes about candidate organisations, mark favourites, and compare up to three side by side.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFavOnly((f) => !f)}
            className={`px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
              favOnly
                ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)] text-[var(--ink-primary)]'
                : 'border-[var(--border-beige)] text-[var(--ink-secondary)]'
            }`}
          >
            Favourites only
          </button>
          {compareIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompare((s) => !s)}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-[var(--accent-olive)] text-[var(--accent-olive)] cursor-pointer"
            >
              {showCompare ? 'Hide comparison' : `Compare (${compareIds.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add organisation
          </button>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit} className="notebook-card rounded-xl p-6 space-y-4">
          {error && <p className="text-xs text-[var(--accent-rust)]">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Organisation name" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <select value={status} onChange={(e) => setStatus(e.target.value as GsocOrgStatus)} aria-label="Research status" className="px-3 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]">
              {ORG_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website URL (https://...)" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="GitHub URL (https://github.com/...)" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="Programming languages" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={channels} onChange={(e) => setChannels(e.target.value)} placeholder="Communication channels (Discord, Matrix, Mail)" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={communityActivity} onChange={(e) => setCommunityActivity(e.target.value)} placeholder="Community activity notes" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <input type="text" value={potentialMentors} onChange={(e) => setPotentialMentors(e.target.value)} placeholder="Potential mentors" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]" />
            <textarea rows={2} value={projects} onChange={(e) => setProjects(e.target.value)} placeholder="Interesting projects…" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none" />
            <textarea rows={2} value={guidelines} onChange={(e) => setGuidelines(e.target.value)} placeholder="Contribution guidelines…" className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none" />
            <textarea rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Personal observations…" className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none" />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer">
            <input type="checkbox" checked={isFavourite} onChange={(e) => setIsFavourite(e.target.checked)} />
            Mark as favourite
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] disabled:opacity-60 cursor-pointer">{busy ? 'Saving…' : 'Save organisation'}</button>
          </div>
        </form>
      )}

      {showCompare && comparedOrgs.length >= 2 && (
        <section className="notebook-paper-sheet rounded-2xl p-6 overflow-x-auto">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] mb-4">
            Side-by-side comparison
          </h3>
          <table className="w-full text-xs text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-[var(--border-beige)]">
                <th className="py-2 pr-4 text-[var(--ink-muted)] font-medium w-32">Field</th>
                {comparedOrgs.map((o) => (
                  <th key={o.id} className="py-2 px-3 font-serif-display text-sm text-[var(--ink-primary)] font-medium">
                    {o.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(
                [
                  ['Status', (o: GsocOrganisation) => ORG_STATUSES.find((s) => s.value === o.status)?.label || o.status],
                  ['Languages', (o: GsocOrganisation) => o.languages || '—'],
                  ['Channels', (o: GsocOrganisation) => o.channels || '—'],
                  ['Activity', (o: GsocOrganisation) => o.communityActivity || '—'],
                  ['Mentors', (o: GsocOrganisation) => o.potentialMentors || '—'],
                  ['Projects', (o: GsocOrganisation) => o.projects || '—'],
                ] as const
              ).map(([label, getter]) => (
                <tr key={label}>
                  <td className="py-2.5 pr-4 text-[var(--ink-muted)] align-top">{label}</td>
                  {comparedOrgs.map((o) => (
                    <td key={o.id} className="py-2.5 px-3 text-[var(--ink-secondary)] align-top">
                      {getter(o)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {displayed.length === 0 ? (
        <div className="notebook-paper-sheet rounded-2xl p-10 text-center text-sm text-[var(--ink-muted)]">
          No organisations added yet. Research candidate organisations and record your own observations here.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayed.map((o) => {
            const label = ORG_STATUSES.find((s) => s.value === o.status)?.label || o.status;
            const isComparing = compareIds.includes(o.id);
            return (
              <div key={o.id} className="notebook-card rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] truncate">
                        {o.name}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {label}
                        {o.languages && ` · ${o.languages}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleOrganisationFavourite(uid, o.id, !o.isFavourite)}
                      aria-label={o.isFavourite ? 'Remove from favourites' : 'Mark as favourite'}
                      className="p-1.5 rounded-md text-[var(--accent-coffee)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer shrink-0"
                    >
                      <Star className={`w-4 h-4 ${o.isFavourite ? 'fill-[var(--accent-coffee)]' : ''}`} />
                    </button>
                  </div>

                  {o.projects && <p className="text-xs text-[var(--ink-secondary)] line-clamp-2">{o.projects}</p>}
                  {o.observations && <p className="text-xs text-[var(--ink-muted)] line-clamp-2">{o.observations}</p>}
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[var(--ink-secondary)] cursor-pointer">
                      <input type="checkbox" checked={isComparing} onChange={() => toggleCompare(o.id)} />
                      Compare
                    </label>
                    {isSafeHttpUrl(o.website) && (
                      <a href={o.website} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-coffee)] inline-flex items-center gap-0.5 hover:underline">
                        Site <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {isSafeHttpUrl(o.githubUrl) && (
                      <a href={o.githubUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-coffee)] inline-flex items-center gap-0.5 hover:underline">
                        GitHub <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(o)} aria-label={`Edit ${o.name}`} className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => void deleteOrganisation(uid, o.id)} aria-label={`Delete ${o.name}`} className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
