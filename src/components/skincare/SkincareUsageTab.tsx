import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { createSkincareUsageLog, deleteSkincareUsageLog } from '../../services/skincareService';
import {
  getProductUsageFrequencyLabel,
  type SkincareProduct,
  type SkincareUsageLog,
  type SkincareUsageRoutineType,
} from '../../types/skincare';

interface SkincareUsageTabProps {
  uid: string;
  todayKey: string;
  products: SkincareProduct[];
  usageLogs: SkincareUsageLog[];
  onError: (msg: string) => void;
}

export function SkincareUsageTab({
  uid,
  todayKey,
  products,
  usageLogs,
  onError,
}: SkincareUsageTabProps) {
  const [productFilter, setProductFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);

  const [productId, setProductId] = useState('');
  const [dateKey, setDateKey] = useState(todayKey);
  const [timeHHMM, setTimeHHMM] = useState('');
  const [routineType, setRoutineType] = useState<SkincareUsageRoutineType>('standalone');
  const [completed, setCompleted] = useState(true);
  const [notes, setNotes] = useState('');
  const [observations, setObservations] = useState('');

  const filteredLogs = useMemo(() => {
    const list = productFilter === 'ALL' ? usageLogs : usageLogs.filter((l) => l.productId === productFilter);
    return [...list].sort((a, b) => (b.dateKey + b.timeHHMM).localeCompare(a.dateKey + a.timeHHMM));
  }, [usageLogs, productFilter]);

  const frequencyRows = useMemo(
    () =>
      products.map((p) => {
        const logs = usageLogs.filter((l) => l.productId === p.id && l.completed);
        const latest = logs.sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
        return {
          product: p,
          label: getProductUsageFrequencyLabel(p, usageLogs, todayKey),
          totalUses: logs.length,
          lastUsed: latest?.dateKey ?? '',
        };
      }),
    [products, usageLogs, todayKey]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === productId);
    if (!product) {
      onError('Select a product to log usage.');
      return;
    }
    try {
      await createSkincareUsageLog(uid, {
        productId: product.id,
        productName: product.name,
        dateKey,
        timeHHMM,
        routineType,
        completed,
        notes,
        observations,
      });
      setProductId('');
      setNotes('');
      setObservations('');
      setShowForm(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save product usage log.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Product usage tracker
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Actual product application history is kept distinct from general routine step completion.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] cursor-pointer w-fit"
        >
          <Plus className="w-3.5 h-3.5" />
          Log product use
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="notebook-card rounded-xl p-5 space-y-3 border-l-4 border-l-[var(--accent-coffee)]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            >
              <option value="">Choose product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm font-mono-data text-[var(--ink-primary)]"
            />
            <input
              type="time"
              value={timeHHMM}
              onChange={(e) => setTimeHHMM(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm font-mono-data text-[var(--ink-primary)]"
            />
            <select
              value={routineType}
              onChange={(e) => setRoutineType(e.target.value as SkincareUsageRoutineType)}
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            >
              <option value="standalone">Standalone</option>
              <option value="am">AM routine</option>
              <option value="pm">PM routine</option>
              <option value="haircare">Haircare</option>
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={completed}
              onChange={(e) => setCompleted(e.target.checked)}
              className="accent-[var(--accent-coffee)]"
            />
            Actually applied (uncheck if skipped)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Amount or application notes"
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
            <input
              type="text"
              maxLength={500}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Immediate observations"
              className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-beige)] text-xs text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium cursor-pointer"
            >
              Save usage entry
            </button>
          </div>
        </form>
      )}

      {/* Frequency summary table */}
      <section className="notebook-card rounded-xl p-5">
        <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)] mb-3">
          Usage frequency by product
        </h3>
        {frequencyRows.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">Add products to see frequency tracking.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Product</th>
                  <th className="py-2 px-3 font-medium">Pattern</th>
                  <th className="py-2 px-3 font-medium">Recorded uses</th>
                  <th className="py-2 pl-3 font-medium">Last used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {frequencyRows.map(({ product, label, totalUses, lastUsed }) => (
                  <tr key={product.id}>
                    <td className="py-2.5 pr-3 font-medium text-[var(--ink-primary)]">
                      {product.name}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--ink-secondary)]">{label}</td>
                    <td className="py-2.5 px-3 font-mono-data text-[var(--ink-primary)]">
                      {totalUses}
                    </td>
                    <td className="py-2.5 pl-3 font-mono-data text-[var(--ink-muted)]">
                      {lastUsed ? formatShortDate(lastUsed) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Usage history list */}
      <section className="notebook-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
            Application history
          </h3>
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-xs text-[var(--ink-primary)]"
          >
            <option value="ALL">All products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] py-4 text-center">
            No product application logs yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredLogs.map((l) => (
              <li key={l.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">
                    {l.productName}{' '}
                    <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                      · {l.routineType.toUpperCase()} · {l.completed ? 'Applied' : 'Skipped'}
                    </span>
                  </p>
                  <p className="text-xs font-mono-data text-[var(--ink-muted)]">
                    {l.dateKey}
                    {l.timeHHMM ? ` · ${l.timeHHMM}` : ''}
                  </p>
                  {(l.notes || l.observations) && (
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      {[l.notes, l.observations].filter(Boolean).join(' — ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void deleteSkincareUsageLog(uid, l.id).catch((e) => onError(String(e)))}
                  className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer shrink-0"
                  aria-label="Delete usage entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
