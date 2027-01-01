import { useMemo, useState, type ChangeEvent } from 'react';
import { Camera, Columns2, Lock, Pencil, Trash2 } from 'lucide-react';
import { compressImageForStorage } from '../../lib/imageUtils';
import {
  createSkincareProgressPhoto,
  deleteSkincareProgressPhoto,
  updateSkincareProgressPhoto,
} from '../../services/skincareService';
import type { SkincareProgressArea, SkincareProgressPhoto } from '../../types/skincare';

interface SkincarePhotosTabProps {
  uid: string;
  todayKey: string;
  photos: SkincareProgressPhoto[];
  onError: (msg: string) => void;
}

export function SkincarePhotosTab({
  uid,
  todayKey,
  photos,
  onError,
}: SkincarePhotosTabProps) {
  const [areaFilter, setAreaFilter] = useState<'ALL' | SkincareProgressArea>('ALL');
  const [uploadArea, setUploadArea] = useState<SkincareProgressArea>('skin');
  const [uploadDate, setUploadDate] = useState(todayKey);
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  const [compareLeft, setCompareLeft] = useState<string>('');
  const [compareRight, setCompareRight] = useState<string>('');
  const [showCompare, setShowCompare] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState('');

  const filtered = useMemo(() => {
    const list = areaFilter === 'ALL' ? photos : photos.filter((p) => p.area === areaFilter);
    return [...list].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [photos, areaFilter]);

  const leftPhoto = photos.find((p) => p.id === compareLeft) ?? null;
  const rightPhoto = photos.find((p) => p.id === compareRight) ?? null;

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageForStorage(file, 1080);
      await createSkincareProgressPhoto(uid, {
        area: uploadArea,
        dateKey: uploadDate,
        mimeType: compressed.mimeType,
        dataUrl: compressed.dataUrl,
        notes: uploadNotes,
      });
      setUploadNotes('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save progress photograph.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (ph: SkincareProgressPhoto) => {
    try {
      await updateSkincareProgressPhoto(uid, ph.id, {
        area: ph.area,
        dateKey: ph.dateKey,
        notes: editNotes,
      });
      setEditingId(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update photo note.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Progress photos
          </h2>
          <p className="text-xs text-[var(--ink-muted)] inline-flex items-center gap-1.5 mt-0.5">
            <Lock className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
            Stored privately in your personal account. No automated judgments or diagnoses.
          </p>
        </div>
        {photos.length >= 2 && (
          <button
            type="button"
            onClick={() => {
              setShowCompare((v) => !v);
              if (!compareLeft && filtered[1]) setCompareLeft(filtered[1].id);
              if (!compareRight && filtered[0]) setCompareRight(filtered[0].id);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer w-fit"
          >
            <Columns2 className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            {showCompare ? 'Hide comparison' : 'Compare side-by-side'}
          </button>
        )}
      </div>

      {/* Upload bar */}
      <section className="notebook-card rounded-xl p-4 space-y-3">
        <p className="text-xs font-medium text-[var(--ink-secondary)]">Add a dated photograph</p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center">
          <select
            value={uploadArea}
            onChange={(e) => setUploadArea(e.target.value as SkincareProgressArea)}
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
          >
            <option value="skin">Skin</option>
            <option value="hair">Hair</option>
            <option value="scalp">Scalp</option>
          </select>
          <input
            type="date"
            value={uploadDate}
            onChange={(e) => setUploadDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs font-mono-data text-[var(--ink-primary)]"
          />
          <input
            type="text"
            maxLength={1000}
            value={uploadNotes}
            onChange={(e) => setUploadNotes(e.target.value)}
            placeholder="Lighting or personal note…"
            className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
          />
          <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] cursor-pointer">
            <Camera className="w-3.5 h-3.5" />
            {uploading ? 'Saving…' : 'Choose photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              className="sr-only"
              onChange={(e) => void handleUpload(e)}
            />
          </label>
        </div>
      </section>

      {/* Side-by-side comparison */}
      {showCompare && photos.length >= 2 && (
        <section className="notebook-card rounded-xl p-5 space-y-4">
          <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
            Side-by-side comparison
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: 'Earlier photo', value: compareLeft, setter: setCompareLeft, photo: leftPhoto },
              { label: 'Later photo', value: compareRight, setter: setCompareRight, photo: rightPhoto },
            ].map((slot) => (
              <div key={slot.label} className="space-y-2">
                <select
                  value={slot.value}
                  onChange={(e) => slot.setter(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
                >
                  <option value="">Select {slot.label.toLowerCase()}…</option>
                  {photos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.dateKey} · {p.area} {p.notes ? `— ${p.notes.slice(0, 32)}` : ''}
                    </option>
                  ))}
                </select>
                {slot.photo ? (
                  <div className="rounded-lg overflow-hidden border border-[var(--border-beige)] bg-[var(--bg-paper)]">
                    <img
                      src={slot.photo.dataUrl}
                      alt={`${slot.photo.area} on ${slot.photo.dateKey}`}
                      className="w-full h-72 object-contain bg-[var(--bg-paper-subtle)]"
                    />
                    <div className="p-2.5 text-xs">
                      <p className="font-mono-data text-[var(--ink-muted)]">
                        {slot.photo.dateKey} · {slot.photo.area}
                      </p>
                      {slot.photo.notes && (
                        <p className="text-[var(--ink-primary)] mt-0.5">{slot.photo.notes}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="h-72 rounded-lg border border-dashed border-[var(--border-beige)] flex items-center justify-center text-xs text-[var(--ink-muted)]">
                    Choose a photo above
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter */}
      <div className="flex items-center gap-1.5">
        {(['ALL', 'skin', 'hair', 'scalp'] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAreaFilter(a)}
            className={`px-3 py-1.5 rounded-md text-xs capitalize cursor-pointer transition-colors ${
              areaFilter === a
                ? 'bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] font-medium'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {a === 'ALL' ? 'All photos' : a}
          </button>
        ))}
      </div>

      {/* Gallery */}
      {filtered.length === 0 ? (
        <div className="notebook-card rounded-xl p-10 text-center text-xs text-[var(--ink-muted)]">
          No progress photographs saved yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ph) => (
            <article key={ph.id} className="notebook-card rounded-xl overflow-hidden flex flex-col">
              <img
                src={ph.dataUrl}
                alt={`${ph.area} on ${ph.dateKey}`}
                className="w-full h-56 object-cover bg-[var(--bg-paper-subtle)]"
              />
              <div className="p-3.5 space-y-2 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-data text-xs text-[var(--ink-muted)]">
                    {ph.dateKey} · <span className="capitalize">{ph.area}</span>
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ph.id);
                        setEditNotes(ph.notes);
                      }}
                      className="p-1 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                      aria-label="Edit photo note"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteSkincareProgressPhoto(uid, ph.id).catch((e) => onError(String(e)))
                      }
                      className="p-1 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                      aria-label="Delete photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {editingId === ph.id ? (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2 py-1 text-[11px] text-[var(--ink-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(ph)}
                        className="px-2.5 py-1 rounded bg-[var(--accent-coffee)] text-white text-[11px] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {ph.notes || 'No note added.'}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
