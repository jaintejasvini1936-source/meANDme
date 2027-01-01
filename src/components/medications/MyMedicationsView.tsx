import { useState } from 'react';
import type { DoseStatus, Medication, MedicationDose, MedTabId } from '../../types/medications';
import { MedHistoryTab } from './MedHistoryTab';
import { MedListTab } from './MedListTab';
import { MedRemindersTab } from './MedRemindersTab';
import { MedScheduleTab } from './MedScheduleTab';

interface MyMedicationsViewProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  medications: Medication[];
  persistedDoses: MedicationDose[];
  loading: boolean;
  browserNotifEnabled: boolean;
  onToggleBrowserNotif: (enabled: boolean) => void;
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
}

const TABS: readonly { id: MedTabId; label: string }[] = [
  { id: 'schedule', label: 'Today & Schedule' },
  { id: 'medications', label: 'Medications' },
  { id: 'history', label: 'History' },
  { id: 'reminders', label: 'Reminders' },
];

export function MyMedicationsView({
  uid,
  todayKey,
  timeZone,
  medications,
  persistedDoses,
  loading,
  browserNotifEnabled,
  onToggleBrowserNotif,
  onDoseAction,
}: MyMedicationsViewProps) {
  const [activeTab, setActiveTab] = useState<MedTabId>('schedule');
  const [openAddOnList, setOpenAddOnList] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDoseActionWrapped = async (
    dose: MedicationDose,
    update: {
      status: DoseStatus;
      actualTakenTime?: string;
      reminderTime?: string;
      skipReason?: string;
      notes?: string;
    }
  ) => {
    setErrorMsg(null);
    try {
      await onDoseAction(dose, update);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update dose record.');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          gentle organiser
        </p>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)]">
          My Medications
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          A calm personal medication organiser. Always follow directions from your prescribing doctor or pharmacist.
        </p>
      </div>

      {/* Sub-tab navigation */}
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] min-w-max"
          role="tablist"
          aria-label="My Medications sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab(tab.id);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-medium underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
            ))}
          </div>
          <div className="h-56 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
        </div>
      ) : (
        <>
          {activeTab === 'schedule' && (
            <MedScheduleTab
              uid={uid}
              todayKey={todayKey}
              timeZone={timeZone}
              medications={medications}
              persistedDoses={persistedDoses}
              onDoseAction={handleDoseActionWrapped}
              onOpenAddMedication={() => {
                setOpenAddOnList(true);
                setActiveTab('medications');
              }}
            />
          )}
          {activeTab === 'medications' && (
            <MedListTab
              uid={uid}
              todayKey={todayKey}
              medications={medications}
              onError={setErrorMsg}
              initialShowForm={openAddOnList}
              onFormOpened={() => setOpenAddOnList(false)}
            />
          )}
          {activeTab === 'history' && (
            <MedHistoryTab
              medications={medications}
              persistedDoses={persistedDoses}
              timeZone={timeZone}
              onDoseAction={handleDoseActionWrapped}
            />
          )}
          {activeTab === 'reminders' && (
            <MedRemindersTab
              uid={uid}
              todayKey={todayKey}
              timeZone={timeZone}
              medications={medications}
              persistedDoses={persistedDoses}
              browserNotifEnabled={browserNotifEnabled}
              onToggleBrowserNotif={onToggleBrowserNotif}
              onDoseAction={handleDoseActionWrapped}
            />
          )}
        </>
      )}
    </div>
  );
}
