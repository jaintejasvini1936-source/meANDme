import { useEffect, useState, type FormEvent } from 'react';
import { Download, LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { COMMON_TIMEZONES, getBrowserTimezone } from '../lib/dateUtils';
import {
  clearSampleNotebookEntries,
  downloadNotebookJson,
  downloadTasksCsv,
  loadSampleNotebookEntries,
  updateProfilePreferences,
} from '../services/notebookService';
import { LIMITS, type DailyCheckin, type TaskItem, type ThemeMode } from '../types/notebook';

interface SettingsViewProps {
  todayKey: string;
  tasks: TaskItem[];
  todayCheckin: DailyCheckin | null;
}

export function SettingsView({ todayKey, tasks, todayCheckin }: SettingsViewProps) {
  const { user, profile, theme, setTheme, signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [waterTarget, setWaterTarget] = useState(String(profile?.waterTargetGlasses ?? 8));
  const [glassSizeMl, setGlassSizeMl] = useState(String(profile?.glassSizeMl ?? 200));
  const [timezone, setTimezone] = useState(profile?.timezone ?? getBrowserTimezone());
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setWaterTarget(String(profile.waterTargetGlasses));
    setGlassSizeMl(String(profile.glassSizeMl));
    setTimezone(profile.timezone);
  }, [profile]);

  const timezoneOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setStatusMessage(null);
    const parsedTarget = Number.parseInt(waterTarget, 10);
    const parsedGlass = Number.parseInt(glassSizeMl, 10);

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

    setSaving(true);
    try {
      await updateProfilePreferences(user.uid, {
        displayName: displayName.trim(),
        theme,
        waterTargetGlasses: parsedTarget,
        glassSizeMl: parsedGlass,
        timezone,
      });
      setStatusMessage('Preferences saved to your notebook.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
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
      setStatusMessage('Sample entries added. You can clear them anytime below.');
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

  return (
    <div className="max-w-3xl space-y-8 pb-12">
      <div>
        <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
          back cover
        </p>
        <h1 className="font-serif-display text-3xl font-medium text-[var(--ink-primary)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Manage your profile, paper theme, hydration defaults, exports, and sample data.
        </p>
      </div>

      {statusMessage && (
        <div role="status" className="p-3.5 rounded-lg bg-[var(--accent-olive-soft)] text-sm text-[var(--accent-olive)]">
          {statusMessage}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] text-sm text-[var(--accent-rust)]">
          {error}
        </div>
      )}

      {/* Profile & Hydration Defaults */}
      <form onSubmit={handleSave} className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="pb-4 border-b border-[var(--border-subtle)]">
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Profile &amp; daily defaults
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
          </div>

          <div className="sm:col-span-2">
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
            <p className="text-xs text-[var(--ink-muted)] mt-2 font-mono-data tabular-nums">
              Daily hydration target: {previewTotalMl.toLocaleString()} ml
            </p>
          </div>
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
          Appearance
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

      {/* Export & Sample Entries */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Data export &amp; sample entries
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            Export your tasks and daily preferences anytime. When the encrypted Diary arrives in Phase 6, plain exports will exclude diary text by default.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => downloadTasksCsv(tasks)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export tasks CSV
          </button>
          <button
            type="button"
            onClick={() => downloadNotebookJson(profile, tasks, todayCheckin)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Backup JSON
          </button>
        </div>

        <div className="pt-5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              Optional sample notebook entries
            </p>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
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

      {/* Reminders, Privacy & Account */}
      <section className="notebook-paper-sheet rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Reminders, privacy &amp; account
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] mt-2 leading-relaxed">
            Task reminder times shown in Phase 1 are <strong>in-app reminders</strong> visible while meandme. is open. Background notifications delivered while the app is closed will arrive alongside PWA support in a later phase.
          </p>
          <p className="text-sm text-[var(--ink-secondary)] mt-2 leading-relaxed">
            Every record is strictly isolated to your authenticated account ID. Diary PIN setup and client-side AES-GCM encryption will be configured in Phase 6.
          </p>
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
