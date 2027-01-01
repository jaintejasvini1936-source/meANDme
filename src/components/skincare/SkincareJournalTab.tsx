import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createSkincareIntroduction,
  createSkincareJournalEntry,
  deleteSkincareIntroduction,
  deleteSkincareJournalEntry,
  updateSkincareIntroduction,
  updateSkincareJournalEntry,
} from '../../services/skincareService';
import {
  SKINCARE_JOURNAL_TAGS,
  type SkincareIntroduction,
  type SkincareIntroOutcome,
  type SkincareJournalEntry,
  type SkincareProduct,
  type SkincareProgressPhoto,
} from '../../types/skincare';

interface SkincareJournalTabProps {
  uid: string;
  todayKey: string;
  products: SkincareProduct[];
  journalEntries: SkincareJournalEntry[];
  introductions: SkincareIntroduction[];
  progressPhotos: SkincareProgressPhoto[];
  onError: (msg: string) => void;
}

function dayDiffAbs(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map((n) => Number.parseInt(n, 10));
  const [by, bm, bd] = b.split('-').map((n) => Number.parseInt(n, 10));
  const ms = Math.abs(new Date(ay, am - 1, ad).getTime() - new Date(by, bm - 1, bd).getTime());
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

export function SkincareJournalTab({
  uid,
  todayKey,
  products,
  journalEntries,
  introductions,
  progressPhotos,
  onError,
}: SkincareJournalTabProps) {
  // Journal form state
  const [editingEntry, setEditingEntry] = useState<SkincareJournalEntry | null>(null);
  const [dateKey, setDateKey] = useState(todayKey);
  const [skinObservations, setSkinObservations] = useState('');
  const [scalpObservations, setScalpObservations] = useState('');
  const [dryness, setDryness] = useState(0);
  const [oiliness, setOiliness] = useState(0);
  const [texture, setTexture] = useState(0);
  const [irritation, setIrritation] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [showJournalForm, setShowJournalForm] = useState(false);

  // Introduction tracker state
  const [showIntroForm, setShowIntroForm] = useState(false);
  const [editingIntro, setEditingIntro] = useState<SkincareIntroduction | null>(null);
  const [introProductId, setIntroProductId] = useState('');
  const [introDate, setIntroDate] = useState(todayKey);
  const [plannedFrequency, setPlannedFrequency] = useState('2x weekly');
  const [initialObservations, setInitialObservations] = useState('');
  const [followUpObservations, setFollowUpObservations] = useState('');
  const [outcome, setOutcome] = useState<SkincareIntroOutcome>('testing');

  const sortedEntries = useMemo(
    () => [...journalEntries].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [journalEntries]
  );

  const sortedIntros = useMemo(
    () => [...introductions].sort((a, b) => b.introductionDate.localeCompare(a.introductionDate)),
    [introductions]
  );

  const resetJournalForm = () => {
    setEditingEntry(null);
    setDateKey(todayKey);
    setSkinObservations('');
    setScalpObservations('');
    setDryness(0);
    setOiliness(0);
    setTexture(0);
    setIrritation(0);
    setTags([]);
    setNotes('');
    setPhotoIds([]);
  };

  const openEditJournal = (j: SkincareJournalEntry) => {
    setEditingEntry(j);
    setDateKey(j.dateKey);
    setSkinObservations(j.skinObservations);
    setScalpObservations(j.scalpObservations);
    setDryness(j.dryness);
    setOiliness(j.oiliness);
    setTexture(j.texture);
    setIrritation(j.irritation);
    setTags(j.tags);
    setNotes(j.notes);
    setPhotoIds(j.photoIds);
    setShowJournalForm(true);
  };

  const handleSaveJournal = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        dateKey,
        skinObservations,
        scalpObservations,
        dryness,
        oiliness,
        texture,
        irritation,
        tags,
        notes,
        photoIds,
      };
      if (editingEntry) {
        await updateSkincareJournalEntry(uid, editingEntry.id, payload);
      } else {
        await createSkincareJournalEntry(uid, payload);
      }
      resetJournalForm();
      setShowJournalForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save journal entry.');
    }
  };

  const handleSaveIntro = async (e: FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === introProductId);
    if (!product && !editingIntro) {
      onError('Select a product to track its introduction.');
      return;
    }
    try {
      const payload = {
        productId: product?.id ?? editingIntro!.productId,
        productName: product?.name ?? editingIntro!.productName,
        introductionDate: introDate,
        plannedFrequency,
        initialObservations,
        followUpObservations,
        outcome,
      };
      if (editingIntro) {
        await updateSkincareIntroduction(uid, editingIntro.id, payload);
      } else {
        await createSkincareIntroduction(uid, payload);
      }
      setEditingIntro(null);
      setIntroProductId('');
      setInitialObservations('');
      setFollowUpObservations('');
      setOutcome('testing');
      setShowIntroForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save product introduction.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Skin & Scalp Journal */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Skin &amp; scalp journal
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Separate from your private personal diary. Records observations without automated diagnosis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetJournalForm();
              setShowJournalForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] cursor-pointer w-fit"
          >
            <Plus className="w-3.5 h-3.5" />
            New observation
          </button>
        </div>

        {showJournalForm && (
          <form
            onSubmit={(e) => void handleSaveJournal(e)}
            className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-coffee)]"
          >
            <div className="flex items-center gap-3">
              <label className="text-xs text-[var(--ink-secondary)]">Date</label>
              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                  Skin observations
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={skinObservations}
                  onChange={(e) => setSkinObservations(e.target.value)}
                  placeholder="Dry patches, oiliness, breakouts, texture…"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">
                  Scalp observations
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={scalpObservations}
                  onChange={(e) => setScalpObservations(e.target.value)}
                  placeholder="Comfort, flaking, buildup, oiliness…"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Dryness (0–10)', value: dryness, setter: setDryness },
                { label: 'Oiliness (0–10)', value: oiliness, setter: setOiliness },
                { label: 'Texture (0–10)', value: texture, setter: setTexture },
                { label: 'Irritation (0–10)', value: irritation, setter: setIrritation },
              ].map((s) => (
                <div key={s.label}>
                  <label className="block text-[var(--ink-secondary)] mb-1">
                    {s.label}: <span className="font-mono-data">{s.value === 0 ? '—' : s.value}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={s.value}
                    onChange={(e) => s.setter(Number.parseInt(e.target.value, 10) || 0)}
                    className="w-full accent-[var(--accent-coffee)]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SKINCARE_JOURNAL_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    setTags((prev) =>
                      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t].slice(0, 12)
                    )
                  }
                  className={`px-2.5 py-1 rounded text-xs cursor-pointer border transition-colors ${
                    tags.includes(t)
                      ? 'bg-[var(--accent-olive)] text-white border-[var(--accent-olive)]'
                      : 'border-[var(--border-beige)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              maxLength={1500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any weather, travel, sleep, or routine notes…"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />

            {progressPhotos.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--ink-secondary)]">
                  Link up to 4 saved progress photos (optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  {progressPhotos.slice(0, 8).map((ph) => {
                    const picked = photoIds.includes(ph.id);
                    return (
                      <button
                        key={ph.id}
                        type="button"
                        onClick={() =>
                          setPhotoIds((prev) =>
                            prev.includes(ph.id)
                              ? prev.filter((x) => x !== ph.id)
                              : prev.length < 4
                              ? [...prev, ph.id]
                              : prev
                          )
                        }
                        className={`rounded-md overflow-hidden border-2 cursor-pointer ${
                          picked ? 'border-[var(--accent-coffee)]' : 'border-transparent opacity-70'
                        }`}
                      >
                        <img src={ph.dataUrl} alt={ph.dateKey} className="w-12 h-12 object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowJournalForm(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium cursor-pointer"
              >
                {editingEntry ? 'Save changes' : 'Save entry'}
              </button>
            </div>
          </form>
        )}

        {sortedEntries.length === 0 ? (
          <div className="notebook-card rounded-xl p-6 text-center text-xs text-[var(--ink-muted)]">
            No journal entries yet. Record how your skin and scalp feel in your own words.
          </div>
        ) : (
          <div className="space-y-3">
            {sortedEntries.map((j) => {
              const nearbyIntros = sortedIntros.filter(
                (intro) => dayDiffAbs(intro.introductionDate, j.dateKey) <= 14
              );
              const linked = progressPhotos.filter((ph) => j.photoIds.includes(ph.id));
              return (
                <article key={j.id} className="notebook-card rounded-xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-data text-xs text-[var(--ink-muted)]">{j.dateKey}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {j.tags.map((t) => (
                          <span
                            key={t}
                            className="text-[11px] px-2 py-0.5 rounded bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditJournal(j)}
                        className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteSkincareJournalEntry(uid, j.id).catch((e) => onError(String(e)))
                        }
                        className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {j.skinObservations && (
                    <p className="text-sm text-[var(--ink-primary)]">
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">Skin: </span>
                      {j.skinObservations}
                    </p>
                  )}
                  {j.scalpObservations && (
                    <p className="text-sm text-[var(--ink-primary)]">
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">Scalp: </span>
                      {j.scalpObservations}
                    </p>
                  )}
                  {(j.dryness > 0 || j.oiliness > 0 || j.texture > 0 || j.irritation > 0) && (
                    <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                      {j.dryness > 0 ? `Dryness ${j.dryness}/10 · ` : ''}
                      {j.oiliness > 0 ? `Oiliness ${j.oiliness}/10 · ` : ''}
                      {j.texture > 0 ? `Texture ${j.texture}/10 · ` : ''}
                      {j.irritation > 0 ? `Irritation ${j.irritation}/10` : ''}
                    </p>
                  )}
                  {j.notes && <p className="text-xs text-[var(--ink-secondary)]">{j.notes}</p>}

                  {linked.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {linked.map((ph) => (
                        <img
                          key={ph.id}
                          src={ph.dataUrl}
                          alt={`${ph.area} on ${ph.dateKey}`}
                          className="w-16 h-16 rounded-md object-cover border border-[var(--border-beige)]"
                        />
                      ))}
                    </div>
                  )}

                  {nearbyIntros.length > 0 && (
                    <p className="text-[11px] text-[var(--ink-muted)] pt-1 border-t border-[var(--border-subtle)]">
                      Note: Products introduced around this period (co-occurrence only, not proof of cause):{' '}
                      {nearbyIntros.map((n) => `${n.productName} (${n.introductionDate})`).join(', ')}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Product Introduction Tracker */}
      <section className="space-y-4 pt-4 border-t border-[var(--border-beige)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Product introduction tracker
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Keep notes when introducing a new product so you can review timelines calmly over time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingIntro(null);
              setIntroProductId('');
              setIntroDate(todayKey);
              setPlannedFrequency('2x weekly');
              setInitialObservations('');
              setFollowUpObservations('');
              setOutcome('testing');
              setShowIntroForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer w-fit"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Track introduction
          </button>
        </div>

        {showIntroForm && (
          <form
            onSubmit={(e) => void handleSaveIntro(e)}
            className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-olive)]"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                required={!editingIntro}
                value={introProductId}
                onChange={(e) => setIntroProductId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              >
                <option value="">{editingIntro ? editingIntro.productName : 'Choose product…'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={introDate}
                onChange={(e) => setIntroDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm font-mono-data text-[var(--ink-primary)]"
              />
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as SkincareIntroOutcome)}
                className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              >
                <option value="testing">Testing</option>
                <option value="continued">Continued</option>
                <option value="paused">Paused</option>
                <option value="stopped">Stopped</option>
              </select>
            </div>
            <input
              type="text"
              maxLength={120}
              value={plannedFrequency}
              onChange={(e) => setPlannedFrequency(e.target.value)}
              placeholder="Planned frequency (e.g. twice weekly PM)"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={2}
                maxLength={1000}
                value={initialObservations}
                onChange={(e) => setInitialObservations(e.target.value)}
                placeholder="Initial observations"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              />
              <textarea
                rows={2}
                maxLength={1500}
                value={followUpObservations}
                onChange={(e) => setFollowUpObservations(e.target.value)}
                placeholder="Follow-up observations"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIntroForm(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--accent-olive)] text-white text-xs font-medium cursor-pointer"
              >
                Save record
              </button>
            </div>
          </form>
        )}

        {sortedIntros.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No product introductions tracked yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sortedIntros.map((intro) => (
              <article key={intro.id} className="notebook-card rounded-xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
                      {intro.productName}
                    </h3>
                    <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                      Started {intro.introductionDate} · {intro.outcome}
                      {intro.plannedFrequency ? ` · ${intro.plannedFrequency}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIntro(intro);
                        setIntroProductId(intro.productId);
                        setIntroDate(intro.introductionDate);
                        setPlannedFrequency(intro.plannedFrequency);
                        setInitialObservations(intro.initialObservations);
                        setFollowUpObservations(intro.followUpObservations);
                        setOutcome(intro.outcome);
                        setShowIntroForm(true);
                      }}
                      className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteSkincareIntroduction(uid, intro.id).catch((e) => onError(String(e)))
                      }
                      className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {intro.initialObservations && (
                  <p className="text-xs text-[var(--ink-primary)]">
                    <span className="font-medium text-[var(--ink-secondary)]">Initial: </span>
                    {intro.initialObservations}
                  </p>
                )}
                {intro.followUpObservations && (
                  <p className="text-xs text-[var(--ink-primary)]">
                    <span className="font-medium text-[var(--ink-secondary)]">Follow-up: </span>
                    {intro.followUpObservations}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
