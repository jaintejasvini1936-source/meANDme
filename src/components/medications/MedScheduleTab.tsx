import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { addDaysToDateKey, formatShortDate, formatTime12Hour } from '../../lib/dateUtils';
import {
  buildScheduledDosesForDate,
  DAY_PERIODS,
  DOSE_STATUS_LABEL,
  getDayPeriod,
  getLocalTimeHHMM,
  type DayPeriodKey,
  type DoseStatus,
  type Medication,
  type MedicationDose,
} from '../../types/medications';
import { DoseActionRow } from './DoseActionRow';

interface MedScheduleTabProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  medications: Medication[];
  persistedDoses: MedicationDose[];
  onDoseAction: (
    dose: MedicationDose,
    update: {
      status: DoseStatus;
      actualTakenTime?: string;
      reminderTime?: string;
      skipReason?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onOpenAddMedication: () => void;
}

export function MedScheduleTab({
  uid,
  todayKey,
  timeZone,
  medications,
  persistedDoses,
  onDoseAction,
  onOpenAddMedication,
}: MedScheduleTabProps) {
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const nowHHMM = getLocalTimeHHMM(new Date(), timeZone);

  const dayDoses = useMemo(
    () => buildScheduledDosesForDate(uid, medications, persistedDoses, selectedDate),
    [uid, medications, persistedDoses, selectedDate]
  );

  const activeMeds = useMemo(() => medications.filter((m) => m.status === 'active'), [medications]);

  const counts = useMemo(() => {
    const taken = dayDoses.filter((d) => d.status === 'taken').length;
    const skipped = dayDoses.filter((d) => d.status === 'skipped').length;
    const postponed = dayDoses.filter((d) => d.status === 'postponed').length;
    const pending = dayDoses.filter((d) => d.status === 'pending').length;
    const upcoming =
      selectedDate === todayKey
        ? dayDoses.filter(
            (d) => (d.status === 'pending' || d.status === 'postponed') && (d.reminderTime || d.scheduledTime) >= nowHHMM
          ).length
        : selectedDate > todayKey
        ? pending + postponed
        : 0;
    return { total: dayDoses.length, taken, skipped, postponed, pending, upcoming };
  }, [dayDoses, selectedDate, todayKey, nowHHMM]);

  const groupedByPeriod = useMemo(() => {
    const groups: Record<DayPeriodKey, MedicationDose[]> = {
      morning: [],
      afternoon: [],
      evening: [],
      night: [],
    };
    for (const d of dayDoses) {
      const effectiveTime = d.reminderTime || d.scheduledTime;
      groups[getDayPeriod(effectiveTime)].push(d);
    }
    return groups;
  }, [dayDoses]);

  const recentHistory = useMemo(
    () =>
      [...persistedDoses]
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.scheduledTime.localeCompare(a.scheduledTime))
        .slice(0, 6),
    [persistedDoses]
  );

  return (
    <div className="space-y-6">
      {/* KPI strip derived strictly from saved records */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Scheduled</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {counts.total}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {counts.upcoming} upcoming · {activeMeds.length} active med{activeMeds.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Taken</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--accent-olive)] tabular-nums">
            {counts.taken}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">Recorded by you</p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Pending</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
            {counts.pending + counts.postponed}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
            {counts.postponed > 0 ? `${counts.postponed} postponed` : 'Never auto-completed'}
          </p>
        </div>

        <div className="notebook-card rounded-xl p-5">
          <span className="block text-xs text-[var(--ink-muted)] mb-1">Skipped</span>
          <p className="font-mono-data text-2xl font-medium text-[var(--ink-secondary)] tabular-nums">
            {counts.skipped}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">With optional reason</p>
        </div>
      </div>

      {/* Date switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-0.5">
            daily schedule
          </p>
          <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
            {selectedDate === todayKey ? `Today · ${formatShortDate(selectedDate)}` : formatShortDate(selectedDate)}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, -1))}
            aria-label="Previous day"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayKey)}
            disabled={selectedDate === todayKey}
            className="px-3.5 h-9 rounded-lg text-xs font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-45 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, 1))}
            aria-label="Next day"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chronological groupings */}
      {dayDoses.length === 0 ? (
        <section className="notebook-paper-sheet rounded-2xl px-6 py-14 text-center space-y-4">
          <p className="font-handwritten text-2xl text-[var(--accent-coffee)]">
            a quiet page
          </p>
          <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            {medications.length === 0 ? 'No medications added yet' : 'No doses scheduled for this date'}
          </h3>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            {medications.length === 0
              ? 'Add your prescribed medications and times to generate your calm daily schedule automatically without duplicates.'
              : 'No active medication schedule matches this date.'}
          </p>
          {medications.length === 0 && (
            <button
              type="button"
              onClick={onOpenAddMedication}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add first medication
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-5">
          {DAY_PERIODS.map((period) => {
            const list = groupedByPeriod[period.key];
            if (list.length === 0) return null;
            return (
              <section key={period.key} className="notebook-paper-sheet rounded-2xl px-6 py-5">
                <div className="flex items-baseline justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                  <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                    {period.label}
                  </h3>
                  <span className="font-mono-data text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {period.range}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {list.map((dose) => (
                    <DoseActionRow
                      key={dose.id}
                      dose={dose}
                      timeZone={timeZone}
                      onAction={onDoseAction}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Active Medications snapshot + Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="notebook-card rounded-xl p-6 space-y-3">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Active medications
          </h3>
          {activeMeds.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No active medications saved.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {activeMeds.slice(0, 6).map((m) => (
                <li key={m.id} className="py-2.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium text-[var(--ink-primary)] truncate">{m.name}</span>
                  <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
                    {m.dosage} {m.dosageUnit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="notebook-card rounded-xl p-6 space-y-3">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Recent dose history
          </h3>
          {recentHistory.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No dose actions logged yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentHistory.map((d) => (
                <li key={d.id} className="py-2.5 flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-[var(--ink-primary)] truncate">
                    {d.medicationName}
                    <span className="ml-1.5 text-[var(--ink-muted)] font-mono-data tabular-nums">
                      {formatShortDate(d.dateKey)} · {formatTime12Hour(d.scheduledTime)}
                    </span>
                  </span>
                  <span className="text-[var(--ink-secondary)] shrink-0">
                    {DOSE_STATUS_LABEL[d.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
