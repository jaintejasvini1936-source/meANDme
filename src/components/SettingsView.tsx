import { useEffect, useState, type FormEvent } from 'react';
import { Bell, BellOff, Database, LogOut, Moon, SlidersHorizontal, Smartphone, Sun, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { COMMON_TIMEZONES, formatDateByPref, formatTimeByPref, getBrowserTimezone } from '../lib/dateUtils';
import { DEFAULT_EMOTION_CHECKIN_TIMES, DEFAULT_ROUTINE_TIMES } from '../lib/reminders';
import {
  clearSampleNotebookEntries,
  loadSampleNotebookEntries,
  updateProfilePreferences,
  updateProfileReminderPreferences,
} from '../services/notebookService';
import {
  DEFAULT_REMINDER_PREFERENCES,
  LIMITS,
  type DailyCheckin,
  type DateFormatOption,
  type DefaultCalendarViewOption,
  type ReminderPreferences,
  type TaskItem,
  type TextScaleOption,
  type ThemeMode,
  type TimeFormatOption,
} from '../types/notebook';
import { PWAInstallButton } from './pwa/PWAInstallButton';
import { BackupDataTab } from './settings/BackupDataTab';

type SettingsTabId = 'preferences' | 'reminders' | 'backup' | 'app';

interface SettingsViewProps {
  todayKey: string;
  tasks: TaskItem[];
  todayCheckin: DailyCheckin | null;
  browserNotifEnabled: boolean;
  onToggleBrowserNotif: (enabled: boolean) => void;
}

const DATE_FORMAT_OPTIONS: readonly DateFormatOption[] = [
  'MMM D, YYYY',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
];

const REMINDER_CATEGORIES: readonly {
  key: Exclude<keyof ReminderPreferences, 'browserEnabled'>;
  label: string;
  description: string;
}[] = [
  {
    key: 'tasks',
    label: 'My Day tasks',
    description: 'Fires at each task’s saved reminder time on its due date.',
  },
  {
    key: 'medications',
    label: 'Medications',
    description: 'Fires at each scheduled or snoozed dose time.',
  },
  {
    key: 'calendarEvents',
    label: 'Personal calendar events',
    description: 'Respects each event’s lead-time setting (e.g., 15 minutes before).',
  },
  {
    key: 'routines',
    label: 'Skincare AM / PM routines',
    description: `Optional gentle nudge at ${DEFAULT_ROUTINE_TIMES.am} and ${DEFAULT_ROUTINE_TIMES.pm} if steps remain pending.`,
  },
  {
    key: 'emotions',
    label: 'Emotion check-ins',
    description: `Optional quiet nudge at ${DEFAULT_EMOTION_CHECKIN_TIMES.morning} and ${DEFAULT_EMOTION_CHECKIN_TIMES.evening} if not logged yet.`,
  },
];

export function SettingsView({
  todayKey,
  tasks,
  todayCheckin,
  browserNotifEnabled,
  onToggleBrowserNotif,
}: SettingsViewProps) {
  const { user, profile, theme, setTheme, signOutUser } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('preferences');

  // Preferences state
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [waterTarget, setWaterTarget] = useState(String(profile?.waterTargetGlasses ?? 8));
  const [glassSizeMl, setGlassSizeMl] = useState(String(profile?.glassSizeMl ?? 200));
  const [stepGoal, setStepGoal] = useState(profile?.stepGoal ? String(profile.stepGoal) : '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? getBrowserTimezone());
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(profile?.dateFormat ?? 'MMM D, YYYY');
  const [timeFormat, setTimeFormat] = useState<TimeFormatOption>(profile?.timeFormat ?? '12h');
  const [defaultCalendarView, setDefaultCalendarView] = useState<DefaultCalendarViewOption>(
    profile?.defaultCalendarView ?? 'month'
  );
  const [textScale, setTextScale] = useState<TextScaleOption>(
    profile?.accessibilityTextScale ?? 'normal'
  );
  const [reducedMotion, setReducedMotion] = useState(Boolean(profile?.accessibilityReducedMotion));
  const [highContrast, setHighContrast] = useState(Boolean(profile?.accessibilityHighContrast));

  // Central reminder preferences state
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(() => ({
    ...DEFAULT_REMINDER_PREFERENCES,
    ...(profile?.reminderPreferences ?? {}),
    browserEnabled: profile?.reminderPreferences?.browserEnabled ?? browserNotifEnabled,
  }));
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [saving, setSaving] = useState(false);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setWaterTarget(String(profile.waterTargetGlasses));
    setGlassSizeMl(String(profile.glassSizeMl));
    setStepGoal(profile.stepGoal ? String(profile.stepGoal) : '');
    setTimezone(profile.timezone);
    setDateFormat(profile.dateFormat ?? 'MMM D, YYYY');
    setTimeFormat(profile.timeFormat ?? '12h');
    setDefaultCalendarView(profile.defaultCalendarView ?? 'month');
    setTextScale(profile.accessibilityTextScale ?? 'normal');
    setReducedMotion(Boolean(profile.accessibilityReducedMotion));
    setHighContrast(Boolean(profile.accessibilityHighContrast));
    if (profile.reminderPreferences) {
      setReminderPrefs({
        ...DEFAULT_REMINDER_PREFERENCES,
        ...profile.reminderPreferences,
      });
    }
  }, [profile]);

  const timezoneOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setStatusMessage(null);

    const parsedTarget = Number.parseInt(waterTarget, 10);
    const parsedGlass = Number.parseInt(glassSizeMl, 10);
    const parsedStepGoal = stepGoal.trim() === '' ? 0 : Number.parseInt(stepGoal, 10);

    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    if (Number.isNaN(parsedTarget) || parsedTarget < LIMITS.WATER_TARGET_MIN || parsedTarget > LIMITS.WATER_TARGET_MAX) {
      setError(`Daily water target must be between ${LIMITS.WATER_TARGET_MIN} and ${LIMITS.WATER_TARGET_MAX} glasses.`);
      return;
    }
    if (Number.isNaN(parsedGlass) || parsedGlass < LIMITS.GLASS_SIZE_MIN || parsedGlass > LIMITS.GLASS_SIZE_MAX) {
      setError(`Glass size must be between ${LIMITS.GLASS_SIZE_MIN} and ${LIMITS.GLASS_SIZE_MAX} ml.`);
      return;
    }
    if (Number.isNaN(parsedStepGoal) || parsedStepGoal < 0 || parsedStepGoal > LIMITS.STEP_GOAL_MAX) {
      setError(`Daily step goal must be between 0 and ${LIMITS.STEP_GOAL_MAX.toLocaleString()}.`);
      return;
    }

    setSaving(true);
    try {
      await updateProfilePreferences(user.uid, {
        displayName: displayName.trim(),
        theme,
        waterTargetGlasses: parsedTarget,
        glassSizeMl: parsedGlass,
        stepGoal: parsedStepGoal,
        timezone,
        dateFormat,
        timeFormat,
        defaultCalendarView,
        accessibilityTextScale: textScale,
        accessibilityReducedMotion: reducedMotion,
        accessibilityHighContrast: highContrast,
        reminderPreferences: reminderPrefs,
      });
      setStatusMessage('Preferences saved and applied across your notebook.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMasterBrowserNotifications = async () => {
    if (!user) return;
    setError(null);
    setStatusMessage(null);

    if (notifPermission === 'unsupported') {
      setError('This browser does not support desktop/web notifications.');
      return;
    }

    const nextEnabled = !reminderPrefs.browserEnabled;
    if (nextEnabled && Notification.permission === 'default') {
      // Request permission strictly in response to explicit user click
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm !== 'granted') {
        setError('Notification permission was declined. You can still view all reminders inside the app.');
        return;
      }
    } else if (nextEnabled && Notification.permission === 'denied') {
      setError('Notifications are blocked in your browser settings. Enable them there to receive browser alerts.');
      return;
    }

    const nextPrefs: ReminderPreferences = { ...reminderPrefs, browserEnabled: nextEnabled };
    setReminderPrefs(nextPrefs);
    onToggleBrowserNotif(nextEnabled);
    setReminderSaving(true);
    try {
      await updateProfileReminderPreferences(user.uid, nextPrefs);
      setStatusMessage(
        nextEnabled
          ? 'Browser reminders enabled for open tabs.'
          : 'Browser reminders paused.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update reminder preference.');
    } finally {
      setReminderSaving(false);
    }
  };

  const handleToggleReminderCategory = async (
    key: Exclude<keyof ReminderPreferences, 'browserEnabled'>
  ) => {
    if (!user) return;
    const nextPrefs: ReminderPreferences = {
      ...reminderPrefs,
      [key]: !reminderPrefs[key],
    };
    setReminderPrefs(nextPrefs);
    setReminderSaving(true);
    setError(null);
    try {
      await updateProfileReminderPreferences(user.uid, nextPrefs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reminder category.');
    } finally {
      setReminderSaving(false);
    }
  };

  const handleThemePick = async (next: ThemeMode) => {
    setError(null);
    await setTheme(next);
  };

  const handleLoadSamples = async () => {
    if (!user) return;
    setSampleBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      await loadSampleNotebookEntries(user.uid, todayKey);
      setStatusMessage('Sample entries added. You can remove them anytime below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample entries.');
    } finally {
      setSampleBusy(false);
    }
  };

  const handleClearSamples = async () => {
    if (!user) return;
    setSampleBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const removed = await clearSampleNotebookEntries(user.uid);
      setStatusMessage(removed > 0 ? `Removed ${removed} sample notebook entries.` : 'No sample entries found.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove sample entries.');
    } finally {
      setSampleBusy(false);
    }
  };

  const sampleCount = tasks.filter((t) => t.isSample).length + (todayCheckin?.isSample ? 1 : 0);
  const previewTotalMl =
    (Number.parseInt(waterTarget, 10) || 0) * (Number.parseInt(glassSizeMl, 10) || 0);

  const tabs: readonly { id: SettingsTabId; label: string; icon: typeof SlidersHorizontal }[] = [
    { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'backup', label: 'Backup & Data', icon: Database },
    { id: 'app', label: 'App & Account', icon: Smartphone },
  ];

  return (
    <div className="max-w-4xl space-y-6 pb-12">
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          back cover
        </p>
        <h1 className="font-serif-display text-3xl font-medium text-[var(--ink-primary)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Personalize your notebook, manage unified reminders, export or restore backups, and install the app.
        </p>
      </div>

      {/* Notebook index tab strip */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-2 border-b border-[var(--border-beige)] pb-3"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setStatusMessage(null);
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--accent-coffee-soft)] text-[var(--ink-primary)] font-medium border border-[var(--accent-coffee)]/40'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {statusMessage && activeTab !== 'backup' && (
        <div role="status" className="p-3.5 rounded-lg bg-[var(--accent-olive-soft)] text-sm text-[var(--accent-olive)]">
          {statusMessage}
        </div>
      )}
      {error && activeTab !== 'backup' && (
        <div role="alert" className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
          {error}
        </div>
      )}

      {/* TAB 1: Preferences */}
      {activeTab === 'preferences' && (
        <div className="space-y-6">
          <form onSubmit={handleSavePreferences} className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="pb-4 border-b border-[var(--border-subtle)]">
              <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                Profile, formatting &amp; daily targets
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="pref-name" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Preferred name
                </label>
                <input
                  id="pref-name"
                  type="text"
                  value={displayName}
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label htmlFor="pref-email" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Google account email
                </label>
                <input
                  id="pref-email"
                  type="text"
                  value={profile?.email ?? user?.email ?? ''}
                  readOnly
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-subtle)] border border-[var(--border-subtle)] text-[var(--ink-muted)]"
                />
              </div>

              <div>
                <label htmlFor="pref-timezone" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Local timezone
                </label>
                <select
                  id="pref-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pref-cal-view" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Default calendar view
                </label>
                <select
                  id="pref-cal-view"
                  value={defaultCalendarView}
                  onChange={(e) => setDefaultCalendarView(e.target.value as DefaultCalendarViewOption)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                >
                  <option value="month">Monthly</option>
                  <option value="week">Weekly</option>
                  <option value="day">Daily agenda</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-date-format" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Date format
                </label>
                <select
                  id="pref-date-format"
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                >
                  {DATE_FORMAT_OPTIONS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt} — e.g. {formatDateByPref(todayKey, fmt)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pref-time-format" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Time format
                </label>
                <select
                  id="pref-time-format"
                  value={timeFormat}
                  onChange={(e) => setTimeFormat(e.target.value as TimeFormatOption)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                >
                  <option value="12h">12-hour — e.g. {formatTimeByPref('18:30', '12h')}</option>
                  <option value="24h">24-hour — e.g. {formatTimeByPref('18:30', '24h')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-water-target" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Daily water target (glasses)
                </label>
                <input
                  id="pref-water-target"
                  type="number"
                  min={LIMITS.WATER_TARGET_MIN}
                  max={LIMITS.WATER_TARGET_MAX}
                  value={waterTarget}
                  onChange={(e) => setWaterTarget(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label htmlFor="pref-glass-size" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Glass size (ml)
                </label>
                <input
                  id="pref-glass-size"
                  type="number"
                  min={LIMITS.GLASS_SIZE_MIN}
                  max={LIMITS.GLASS_SIZE_MAX}
                  value={glassSizeMl}
                  onChange={(e) => setGlassSizeMl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
                <p className="text-[11px] text-[var(--ink-muted)] mt-1.5 font-mono-data tabular-nums">
                  Daily hydration target: {previewTotalMl.toLocaleString()} ml
                </p>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="pref-step-goal" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                  Daily step goal (optional)
                </label>
                <input
                  id="pref-step-goal"
                  type="number"
                  min={0}
                  max={LIMITS.STEP_GOAL_MAX}
                  step={100}
                  placeholder="Leave blank for no goal"
                  value={stepGoal}
                  onChange={(e) => setStepGoal(e.target.value)}
                  className="w-full sm:max-w-xs px-3.5 py-2.5 rounded-lg text-sm font-mono-data tabular-nums bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)]"
                />
              </div>
            </div>

            {/* Accessibility section inside Preferences */}
            <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Reading &amp; accessibility
              </h3>
              <label className="flex items-start gap-2.5 text-sm text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={textScale === 'large'}
                  onChange={(e) => setTextScale(e.target.checked ? 'large' : 'normal')}
                  className="mt-1 accent-[var(--accent-coffee)]"
                />
                <span>
                  <strong className="text-[var(--ink-primary)] font-medium">Larger text</strong> — softly scales interface typography up for comfortable reading.
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-sm text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={(e) => setReducedMotion(e.target.checked)}
                  className="mt-1 accent-[var(--accent-coffee)]"
                />
                <span>
                  <strong className="text-[var(--ink-primary)] font-medium">Reduce motion</strong> — minimizes transitions and animations throughout the app.
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-sm text-[var(--ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={(e) => setHighContrast(e.target.checked)}
                  className="mt-1 accent-[var(--accent-coffee)]"
                />
                <span>
                  <strong className="text-[var(--ink-primary)] font-medium">Stronger ink &amp; borders</strong> — increases contrast on secondary text and card outlines.
                </span>
              </label>
            </div>

            <div className="pt-2 flex justify-end border-t border-[var(--border-subtle)]">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save preferences'}
              </button>
            </div>
          </form>

          {/* Theme Selection */}
          <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Paper appearance
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => void handleThemePick('light')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)]'
                    : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] hover:bg-[var(--bg-paper-subtle)]'
                }`}
              >
                <div className="flex items-center gap-2 font-medium text-sm text-[var(--ink-primary)] mb-1">
                  <Sun className="w-4 h-4 text-[var(--accent-coffee)]" />
                  Vintage paper (default)
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Warm parchment, aged cream pages, espresso ink.
                </p>
              </button>

              <button
                type="button"
                onClick={() => void handleThemePick('dark')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[var(--accent-coffee-soft)] border-[var(--accent-coffee)]'
                    : 'bg-[var(--bg-paper-elevated)] border-[var(--border-beige)] hover:bg-[var(--bg-paper-subtle)]'
                }`}
              >
                <div className="flex items-center gap-2 font-medium text-sm text-[var(--ink-primary)] mb-1">
                  <Moon className="w-4 h-4 text-[var(--accent-coffee)]" />
                  Espresso leather
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Deep roasted cocoa surfaces with soft cream ink.
                </p>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Central Reminders */}
      {activeTab === 'reminders' && (
        <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                Central reminder manager
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-1">
                One unified scheduler for tasks, medications, calendar events, routines, and check-ins. No duplicate alerts.
              </p>
            </div>
            <button
              type="button"
              disabled={reminderSaving || notifPermission === 'unsupported'}
              onClick={() => void handleToggleMasterBrowserNotifications()}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                reminderPrefs.browserEnabled && notifPermission === 'granted'
                  ? 'bg-[var(--accent-olive-soft)] text-[var(--accent-olive)] border border-[var(--accent-olive)]/30'
                  : 'bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)]'
              }`}
            >
              {reminderPrefs.browserEnabled && notifPermission === 'granted' ? (
                <>
                  <Bell className="w-4 h-4" />
                  Browser alerts active
                </>
              ) : (
                <>
                  <BellOff className="w-4 h-4" />
                  Enable browser alerts
                </>
              )}
            </button>
          </div>

          <div className="text-xs p-3.5 rounded-lg bg-[var(--bg-paper-subtle)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] space-y-1 leading-relaxed">
            <p>
              <strong>Browser permission:</strong>{' '}
              <span className="font-mono-data uppercase">{notifPermission}</span>
            </p>
            <p>
              <strong>Important limitation:</strong> Reminders run inside this app using your browser’s Notification API while a <strong>meandme.</strong> tab is open. Background push notifications when the app or browser is fully closed are not enabled because no push server is configured.
            </p>
            <p>
              Diary reminder content is never included in notifications.
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {REMINDER_CATEGORIES.map((cat) => {
              const checked = reminderPrefs[cat.key];
              return (
                <label
                  key={cat.key}
                  className="py-3.5 flex items-start justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--ink-primary)]">{cat.label}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{cat.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={reminderSaving}
                    onChange={() => void handleToggleReminderCategory(cat.key)}
                    className="mt-1 w-4 h-4 accent-[var(--accent-coffee)] shrink-0 cursor-pointer"
                  />
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: Backup & Data */}
      {activeTab === 'backup' && user && (
        <BackupDataTab uid={user.uid} profile={profile} />
      )}

      {/* TAB 4: App & Account */}
      {activeTab === 'app' && (
        <div className="space-y-6">
          <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Install as an app (PWA)
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Install <strong>meandme.</strong> on your phone or desktop for a clean, standalone notebook window. The service worker caches static app shell assets only — <strong>never</strong> API responses, Firestore records, auth tokens, or decrypted diary entries.
            </p>
            <PWAInstallButton />
            <p className="text-xs text-[var(--ink-muted)]">
              Offline note: When disconnected, the notebook shell opens normally, while saving/syncing records to Firebase and calling Gemini features require an active internet connection.
            </p>
          </section>

          <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                  Optional sample entries
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
                  {sampleCount > 0
                    ? `${sampleCount} clearly labeled sample entries currently in your notebook.`
                    : 'No sample entries are currently loaded.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={() => void handleLoadSamples()}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Load samples
                </button>
                <button
                  type="button"
                  disabled={sampleBusy || sampleCount === 0}
                  onClick={() => void handleClearSamples()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[var(--accent-rust)] border border-[var(--accent-rust)]/30 hover:bg-[var(--accent-rust-soft)] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove samples
                </button>
              </div>
            </div>
          </section>

          <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
              Privacy &amp; session security
            </h2>
            <ul className="text-sm text-[var(--ink-secondary)] space-y-2 list-disc list-inside leading-relaxed">
              <li>All notebook data is strictly isolated to your authenticated Google account via Firestore Security Rules.</li>
              <li>Your Private Diary uses client-side Web Crypto AES-256-GCM encryption. Plaintext entries are never stored on servers or sent to Gemini.</li>
              <li>Uploaded product, progress, and encrypted diary images are stored safely as bounded Firestore records (Firebase Cloud Storage is not configured).</li>
            </ul>
            <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
              <p className="text-xs text-[var(--ink-muted)] truncate">
                Signed in as <span className="text-[var(--ink-primary)] font-medium">{profile?.email ?? user?.email}</span>
              </p>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
