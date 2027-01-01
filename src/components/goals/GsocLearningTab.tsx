import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatShortDate } from '../../lib/dateUtils';
import { isSafeHttpUrl } from '../../lib/gsocApi';
import { deleteLearningLog, saveLearningLog } from '../../services/gsocService';
import type { GsocLearningLog } from '../../types/gsoc';

interface GsocLearningTabProps {
  uid: string;
  todayKey: string;
  logs: GsocLearningLog[];
}

export function GsocLearningTab({ uid, todayKey, logs }: GsocLearningTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(todayKey);
  const [topic, setTopic] = useState('');
  const [skill, setSkill] = useState('');
  const [resource, setResource] = useState('');
  const [minutesSpent, setMinutesSpent] = useState(60);
  const [whatILearned, setWhatILearned] = useState('');
  const [practicalWork, setPracticalWork] = useState('');
  const [confidence, setConfidence] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditingId(null);
    setDate(todayKey);
    setTopic('');
    setSkill('');
    setResource('');
    setMinutesSpent(60);
    setWhatILearned('');
    setPracticalWork('');
    setConfidence(3);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (l: GsocLearningLog) => {
    setEditingId(l.id);
    setDate(l.date);
    setTopic(l.topic);
    setSkill(l.skill);
    setResource(l.resource);
    setMinutesSpent(l.minutesSpent);
    setWhatILearned(l.whatILearned);
    setPracticalWork(l.practicalWork);
    setConfidence(l.confidence);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !skill.trim()) {
      setError('Please enter both a topic and a skill/technology.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveLearningLog(
        uid,
        { date, topic, skill, resource, minutesSpent, whatILearned, practicalWork, confidence },
        editingId || undefined
      );
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save learning log.');
    } finally {
      setBusy(false);
    }
  };

  const sortedLogs = useMemo(() => [...logs].sort((a, b) => b.date.localeCompare(a.date)), [logs]);

  const bySkillData = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of logs) {
      map.set(l.skill, (map.get(l.skill) || 0) + l.minutesSpent);
    }
    return Array.from(map.entries())
      .map(([name, minutes]) => ({ name, hours: Number((minutes / 60).toFixed(1)) }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 8);
  }, [logs]);

  const totalMinutes = logs.reduce((acc, l) => acc + l.minutesSpent, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            Learning tracker
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {logs.length} session{logs.length === 1 ? '' : 's'} · {(totalMinutes / 60).toFixed(1)} hours logged
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer self-start sm:self-center whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Log study session
        </button>
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit} className="notebook-card rounded-xl p-6 space-y-4">
          {error && <p className="text-xs text-[var(--accent-rust)]">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic (e.g. Async/await error handling)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              required
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              placeholder="Skill / technology (e.g. JavaScript)"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <input
              type="text"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              placeholder="Learning resource or URL"
              className="px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Session date"
                className="px-2.5 py-2 rounded-lg text-xs font-mono-data bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <input
                type="number"
                min={1}
                max={1440}
                value={minutesSpent}
                onChange={(e) => setMinutesSpent(Number.parseInt(e.target.value, 10) || 30)}
                aria-label="Minutes spent"
                placeholder="Min"
                className="px-2.5 py-2 rounded-lg text-xs font-mono-data tabular-nums bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              />
              <select
                value={confidence}
                onChange={(e) => setConfidence(Number.parseInt(e.target.value, 10))}
                aria-label="Confidence level"
                className="px-2 py-2 rounded-lg text-xs bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
              >
                {[1, 2, 3, 4, 5].map((c) => (
                  <option key={c} value={c}>
                    Conf {c}/5
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={whatILearned}
              onChange={(e) => setWhatILearned(e.target.value)}
              placeholder="What I learned…"
              className="sm:col-span-2 px-3.5 py-2 rounded-lg text-sm bg-[var(--bg-paper)] border border-[var(--border-beige)] text-[var(--ink-primary)] resize-none"
            />
            <textarea
              rows={2}
              value={practicalWork}
              onChange={(e) => setPracticalWork(e.target.value)}
              placeholder="Practical work / code written…"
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
              {busy ? 'Saving…' : editingId ? 'Save changes' : 'Save session'}
            </button>
          </div>
        </form>
      )}

      {bySkillData.length > 0 && (
        <section className="notebook-card rounded-xl p-6">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)] mb-4">
            Hours by skill or technology
          </h3>
          <div className="w-full h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySkillData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-paper-elevated)',
                    border: '1px solid var(--border-beige)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--ink-primary)',
                  }}
                />
                <Bar dataKey="hours" name="Hours" fill="var(--accent-coffee)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="notebook-paper-sheet rounded-2xl overflow-hidden">
        {sortedLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
            No study sessions recorded yet. Log what you learned today to track hours and confidence over time.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {sortedLogs.map((l) => (
              <li key={l.id} className="px-6 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">{l.topic}</p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                    <span>{l.skill}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-data tabular-nums">{formatShortDate(l.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-data tabular-nums">{l.minutesSpent} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-data tabular-nums">Confidence {l.confidence}/5</span>
                  </div>
                  {l.whatILearned && (
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{l.whatILearned}</p>
                  )}
                  {l.practicalWork && (
                    <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                      Practical: {l.practicalWork}
                    </p>
                  )}
                  {l.resource && (
                    <p className="text-xs">
                      {isSafeHttpUrl(l.resource) ? (
                        <a
                          href={l.resource}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--accent-coffee)] hover:underline"
                        >
                          {l.resource}
                        </a>
                      ) : (
                        <span className="text-[var(--ink-muted)]">Resource: {l.resource}</span>
                      )}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(l)}
                    aria-label="Edit learning log"
                    className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteLearningLog(uid, l.id)}
                    aria-label="Delete learning log"
                    className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
