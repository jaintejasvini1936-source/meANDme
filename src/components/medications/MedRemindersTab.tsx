import { useMemo, useState } from 'react';
import { Bell, BellOff, Info } from 'lucide-react';
import {
  buildScheduledDosesForDate,
  type DoseStatus,
  type Medication,
  type MedicationDose,
} from '../../types/medications';
import { DoseActionRow } from './DoseActionRow';

interface MedRemindersTabProps {
  uid: string;
  todayKey: string;
  timeZone?: string;
  medications: Medication[];
  persistedDoses: MedicationDose[];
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

export function MedRemindersTab({
  uid,
  todayKey,
  timeZone,
  medications,
  persistedDoses,
  browserNotifEnabled,
  onToggleBrowserNotif,
  onDoseAction,
}: MedRemindersTabProps) {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<string>(
    supported ? Notification.permission : 'unsupported'
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const todayDoses = useMemo(
    () => buildScheduledDosesForDate(uid, medications, persistedDoses, todayKey),
    [uid, medications, persistedDoses, todayKey]
  );

  const activeReminders = useMemo(
    () => todayDoses.filter((d) => d.status === 'pending' || d.status === 'postponed'),
    [todayDoses]
  );

  const handleEnableBrowserNotifications = async () => {
    setStatusMsg(null);
    if (!supported) {
      setStatusMsg('Your browser does not support desktop notifications. In-app reminders remain active while meandme. is open.');
      return;
    }
    if (browserNotifEnabled) {
      onToggleBrowserNotif(false);
      setStatusMsg('Optional browser notifications paused. In-app reminders remain visible.');
      return;
    }
    try {
      let current = Notification.permission;
      if (current === 'default') {
        current = await Notification.requestPermission();
        setPermission(current);
      }
      if (current === 'granted') {
        onToggleBrowserNotif(true);
        setStatusMsg('Browser notifications enabled while this tab is open.');
      } else if (current === 'denied') {
        onToggleBrowserNotif(false);
        setStatusMsg('Notification permission is blocked in your browser settings. In-app reminders remain active.');
      }
    } catch {
      setStatusMsg('Could not update notification permission. In-app reminders remain active.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Notification setup card */}
      <section className="notebook-paper-sheet rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Reminder delivery
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              In-app reminders are always active while <strong>meandme.</strong> is open. Browser notifications are strictly optional.
            </p>
          </div>

          <button
            type="button"
            disabled={!supported}
            onClick={() => void handleEnableBrowserNotifications()}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              browserNotifEnabled && permission === 'granted'
                ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                : 'border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)]'
            }`}
          >
            {browserNotifEnabled && permission === 'granted' ? (
              <>
                <BellOff className="w-3.5 h-3.5" />
                Pause browser alerts
              </>
            ) : (
              <>
                <Bell className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                Enable browser alerts
              </>
            )}
          </button>
        </div>

        {statusMsg && (
          <div role="status" className="p-3 rounded-lg bg-[var(--accent-olive-soft)] text-xs text-[var(--accent-olive)]">
            {statusMsg}
          </div>
        )}

        <div className="p-3.5 rounded-lg bg-[var(--bg-paper-subtle)]/70 border border-[var(--border-subtle)] flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
          <Info className="w-4 h-4 text-[var(--accent-coffee)] shrink-0 mt-0.5" />
          <p>
            <strong>Important limitation:</strong> Browser notifications are only checked while this app tab is open. They will <strong>not</strong> fire reliably when your browser is closed because no background push server is configured. Please keep a separate reliable alarm for time-critical medications.
            {supported && (
              <span className="ml-1 font-mono-data text-[var(--ink-muted)]">
                (Permission: {permission})
              </span>
            )}
          </p>
        </div>
      </section>

      {/* Active in-app reminders for today */}
      <section className="notebook-paper-sheet rounded-2xl p-6 space-y-4">
        <div className="pb-3 border-b border-[var(--border-subtle)]">
          <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
            Active reminders today
          </h3>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Pending and postponed doses stay open until you record an action.
          </p>
        </div>

        {activeReminders.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
            No pending or postponed medication reminders for today.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {activeReminders.map((dose) => (
              <DoseActionRow
                key={dose.id}
                dose={dose}
                timeZone={timeZone}
                onAction={onDoseAction}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
