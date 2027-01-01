import { ArrowUpRight, Droplets, Dumbbell, Footprints, Pill, Smile, Sparkles, X } from 'lucide-react';
import { formatDateByPref, formatTimeByPref } from '../../lib/dateUtils';
import { CATEGORY_LABEL, formatLitres, STATUS_LABEL } from '../../types/health';
import { DOSE_STATUS_LABEL } from '../../types/medications';
import type { MonthColoursInspectorPayload } from '../../types/monthInColours';
import type { DateFormatOption, NavSectionId, TimeFormatOption } from '../../types/notebook';

interface DayCellInspectorModalProps {
  payload: MonthColoursInspectorPayload | null;
  todayKey: string;
  onClose: () => void;
  onNavigate: (section: NavSectionId) => void;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
}

export function DayCellInspectorModal({
  payload,
  todayKey,
  onClose,
  onNavigate,
  dateFormat,
  timeFormat,
}: DayCellInspectorModalProps) {
  if (!payload) return null;

  const formattedDate = formatDateByPref(payload.dateKey, dateFormat);
  const [y, m, d] = payload.dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const weekday = new Date(y, (m || 1) - 1, d || 1).toLocaleString('en-US', {
    weekday: 'long',
  });

  const Icon =
    payload.kind === 'mood'
      ? Smile
      : payload.kind === 'exercise'
      ? Dumbbell
      : payload.kind === 'medication'
      ? Pill
      : payload.kind === 'skincare'
      ? Sparkles
      : payload.kind === 'water'
      ? Droplets
      : Footprints;

  const title =
    payload.kind === 'mood'
      ? 'Mood check-in'
      : payload.kind === 'exercise'
      ? 'Exercise log'
      : payload.kind === 'medication'
      ? payload.medicationName || 'Medication doses'
      : payload.kind === 'skincare'
      ? payload.skincareLabel || 'Skincare routine'
      : payload.kind === 'water'
      ? 'Water intake'
      : 'Daily steps';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="month-inspector-title"
      onClick={onClose}
    >
      <div
        className="myday-scrapbook w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--scrap-white)] border border-[var(--scrap-border)] shadow-xl p-6 space-y-5 text-[var(--scrap-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[var(--scrap-butter)] border border-[var(--scrap-border)] inline-flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-[var(--scrap-ink)]" />
            </span>
            <div className="min-w-0">
              <h3
                id="month-inspector-title"
                className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] leading-tight truncate"
              >
                {title}
              </h3>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {weekday}, {formattedDate} · {payload.sourceLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close day details"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-[var(--scrap-butter-soft)] text-[var(--scrap-ink-muted)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body by tracker type */}
        <div className="space-y-4">
          {payload.kind === 'mood' && payload.moodCell && (() => {
            const c = payload.moodCell;
            if (!c.hasEntry) {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No mood check-in recorded for this date.
                </p>
              );
            }

            if (c.morningEntry || c.eveningEntry) {
              const slots = [
                c.morningEntry ? { label: 'Morning check-in', entry: c.morningEntry } : null,
                c.eveningEntry ? { label: 'Evening check-in', entry: c.eveningEntry } : null,
              ].filter((x): x is NonNullable<typeof x> => x !== null);

              return (
                <div className="space-y-3">
                  {c.checkInCount === 2 && (
                    <p className="font-handwritten text-lg text-[var(--scrap-cobalt-ink)]">
                      Two check-ins recorded on this day
                    </p>
                  )}
                  {slots.map(({ label, entry }) => {
                    const swatch =
                      label.startsWith('Morning')
                        ? c.morningEntry
                          ? c.primaryColor
                          : c.secondaryColor
                        : c.checkInCount === 2
                        ? c.secondaryColor
                        : c.primaryColor;
                    return (
                      <div
                        key={entry.id}
                        className="rounded-2xl p-4 bg-[var(--scrap-butter-soft)] border border-[var(--scrap-border)] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--scrap-ink)]">
                            <span
                              className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                              style={{ backgroundColor: swatch }}
                            />
                            {entry.primaryMood}
                          </span>
                          <span className="font-mono-data text-[11px] text-[var(--scrap-ink-muted)] tabular-nums">
                            {label}
                            {entry.timeHHMM
                              ? ` · ${formatTimeByPref(entry.timeHHMM, timeFormat)}`
                              : ''}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                          Intensity {entry.intensity}/10 · Energy {entry.energyLevel}/10
                        </p>
                        {entry.emotions.length > 0 && (
                          <p className="text-xs text-[var(--scrap-ink)]">
                            Tags: {entry.emotions.join(', ')}
                          </p>
                        )}
                        {entry.triggers && (
                          <p className="text-xs text-[var(--scrap-ink-muted)]">
                            Triggers: {entry.triggers}
                          </p>
                        )}
                        {entry.notes && (
                          <p className="text-xs text-[var(--scrap-ink)] leading-relaxed pt-1 border-t border-dashed border-[var(--scrap-border)]">
                            {entry.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }

            return (
              <div className="rounded-2xl p-4 bg-[var(--scrap-butter-soft)] border border-[var(--scrap-border)] space-y-2">
                <div className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                    style={{ backgroundColor: c.primaryColor }}
                  />
                  <span className="text-sm font-semibold text-[var(--scrap-ink)]">
                    {c.legacyMood}
                  </span>
                  {c.legacyEnergy > 0 && (
                    <span className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                      · Energy {c.legacyEnergy}/5
                    </span>
                  )}
                </div>
                {c.legacyMoodNote && (
                  <p className="text-xs text-[var(--scrap-ink)] leading-relaxed">
                    {c.legacyMoodNote}
                  </p>
                )}
              </div>
            );
          })()}

          {payload.kind === 'exercise' && payload.exerciseCell && (() => {
            const c = payload.exerciseCell;
            if (c.status === 'rest') {
              return (
                <div className="rounded-2xl p-4 bg-[var(--scrap-butter-soft)] border border-[var(--scrap-border)]">
                  <p className="text-sm font-semibold text-[var(--scrap-ink)]">Rest day</p>
                  <p className="text-xs text-[var(--scrap-ink-muted)] mt-1">
                    {c.dayNotes || 'Scheduled for recovery — not counted as missed.'}
                  </p>
                </div>
              );
            }
            if (c.entries.length === 0) {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No exercise recorded or planned for this date.
                </p>
              );
            }
            return (
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                  {c.completedCount} completed · {c.partialCount} partial · {c.skippedCount} skipped
                  {c.totalCount > 0 ? ` of ${c.totalCount} exercises` : ''}
                </p>
                <ul className="divide-y divide-[var(--scrap-border)]/60 rounded-2xl border border-[var(--scrap-border)] overflow-hidden">
                  {c.entries.map((ex) => (
                    <li
                      key={ex.exerciseId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[var(--scrap-white)]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--scrap-ink)] truncate">
                          {ex.name}
                        </p>
                        <p className="text-[11px] text-[var(--scrap-ink-muted)] tabular-nums">
                          {CATEGORY_LABEL[ex.category]}
                          {ex.actualMinutes > 0
                            ? ` · ${ex.actualMinutes} min logged`
                            : ex.plannedMinutes > 0
                            ? ` · ${ex.plannedMinutes} min planned`
                            : ''}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[var(--scrap-ink-muted)] shrink-0">
                        {STATUS_LABEL[ex.status]}
                      </span>
                    </li>
                  ))}
                </ul>
                {c.dayNotes && (
                  <p className="text-xs text-[var(--scrap-ink-muted)]">{c.dayNotes}</p>
                )}
              </div>
            );
          })()}

          {payload.kind === 'medication' && payload.medicationCell && (() => {
            const c = payload.medicationCell;
            if (c.doses.length === 0) {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No scheduled dose for this date.
                </p>
              );
            }
            return (
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                  {c.takenCount} of {c.scheduledCount} taken
                  {c.skippedCount > 0 ? ` · ${c.skippedCount} skipped` : ''}
                  {c.missedCount > 0 ? ` · ${c.missedCount} missed` : ''}
                </p>
                <ul className="divide-y divide-[var(--scrap-border)]/60 rounded-2xl border border-[var(--scrap-border)] overflow-hidden">
                  {c.doses.map((dose) => (
                    <li
                      key={dose.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[var(--scrap-white)]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--scrap-ink)] tabular-nums">
                          {formatTimeByPref(dose.scheduledTime, timeFormat)}
                          {dose.dosageLabel ? ` · ${dose.dosageLabel}` : ''}
                        </p>
                        {dose.status === 'taken' && dose.actualTakenTime && (
                          <p className="text-[11px] text-[var(--scrap-sage-ink)] tabular-nums">
                            Taken at {formatTimeByPref(dose.actualTakenTime, timeFormat)}
                          </p>
                        )}
                        {dose.status === 'skipped' && dose.skipReason && (
                          <p className="text-[11px] text-[var(--scrap-ink-muted)]">
                            Reason: {dose.skipReason}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[var(--scrap-ink-muted)] shrink-0">
                        {dose.status === 'pending' && c.dateKey < todayKey
                          ? 'Missed'
                          : DOSE_STATUS_LABEL[dose.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          {payload.kind === 'skincare' && payload.skincareCell && (() => {
            const c = payload.skincareCell;
            if (c.status === 'unlogged') {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No routine steps logged for this date.
                </p>
              );
            }
            return (
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                  {c.completedCount} completed · {c.skippedCount} skipped
                  {c.dueCount > 0 ? ` of ${c.dueCount} due` : ''}
                  {c.washDay ? ' · Wash day' : ''}
                </p>
                {c.stepResults.length > 0 && (
                  <ul className="divide-y divide-[var(--scrap-border)]/60 rounded-2xl border border-[var(--scrap-border)] overflow-hidden">
                    {c.stepResults.map((step) => (
                      <li
                        key={step.stepId}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[var(--scrap-white)]"
                      >
                        <span className="text-sm text-[var(--scrap-ink)] truncate">
                          {step.productName || 'Routine step'}
                        </span>
                        <span className="text-xs font-semibold capitalize text-[var(--scrap-ink-muted)] shrink-0">
                          {step.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {c.observations && (
                  <p className="text-xs text-[var(--scrap-ink-muted)]">{c.observations}</p>
                )}
              </div>
            );
          })()}

          {payload.kind === 'water' && payload.waterCell && (() => {
            const c = payload.waterCell;
            if (!c.isLogged) {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No water intake recorded on this date.
                </p>
              );
            }
            return (
              <div className="rounded-2xl p-4 bg-[var(--scrap-cobalt-soft)] border border-[var(--scrap-border)] space-y-2">
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums">
                  {formatLitres(c.ml)}
                </p>
                <p className="text-xs text-[var(--scrap-cobalt-ink)] tabular-nums">
                  {c.glasses} glasses · {c.pct}% of {formatLitres(c.targetMl)} target
                </p>
                <div className="h-2 rounded-full bg-[var(--scrap-white)]/80 overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full bg-[var(--scrap-cobalt)]"
                    style={{ width: `${Math.min(100, c.pct)}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {payload.kind === 'steps' && payload.stepsCell && (() => {
            const c = payload.stepsCell;
            if (!c.isLogged) {
              return (
                <p className="text-sm text-[var(--scrap-ink-muted)]">
                  No steps recorded on this date.
                </p>
              );
            }
            return (
              <div className="rounded-2xl p-4 bg-[var(--scrap-sage-soft)] border border-[var(--scrap-border)] space-y-2">
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums">
                  {c.steps.toLocaleString()} steps
                </p>
                {c.goal > 0 && c.pct !== null ? (
                  <>
                    <p className="text-xs text-[var(--scrap-sage-ink)] tabular-nums">
                      {c.pct}% of {c.goal.toLocaleString()} daily step goal
                    </p>
                    <div className="h-2 rounded-full bg-[var(--scrap-white)]/80 overflow-hidden mt-1">
                      <div
                        className="h-full rounded-full bg-[var(--scrap-sage-ink)]"
                        style={{ width: `${Math.min(100, c.pct)}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--scrap-ink-muted)]">
                    No step goal configured yet — set one in Settings anytime.
                  </p>
                )}
              </div>
            );
          })()}
        </div>

        {/* Footer actions */}
        <div className="pt-3 border-t border-dashed border-[var(--scrap-border)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate(payload.sourceSection);
            }}
            className="scrap-sticker-btn inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--scrap-cobalt)] text-[#FFFDF7] cursor-pointer whitespace-nowrap"
          >
            Open {payload.sourceLabel}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
