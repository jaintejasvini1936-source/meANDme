import { ArrowLeft } from 'lucide-react';
import {
  NAV_ITEMS,
  type DailyCheckin,
  type NavSectionId,
  type TaskItem,
  type UserProfile,
} from '../types/notebook';

interface UpcomingModuleViewProps {
  sectionId: Exclude<NavSectionId, 'my-day' | 'settings'>;
  onBackToMyDay: () => void;
  profile: UserProfile | null;
  tasks: TaskItem[];
  todayCheckin: DailyCheckin | null;
}

const MODULE_PLANS: Record<
  Exclude<NavSectionId, 'my-day' | 'settings'>,
  { summary: string; plannedItems: string[] }
> = {
  'my-goals': {
    summary:
      'Your command centre for GSoC 2027, an intentionally empty DSA placeholder, and flexible Extra Learning records.',
    plannedItems: [
      'GSoC 2027 PDF upload with AI-assisted extraction separated from original roadmap content',
      'Weekly and daily study scheduling with manual editing and focused hour logs',
      'Dedicated trackers for GitHub repositories, Organisations, and Proposal drafts',
      'Empty DSA placeholder section reserved for future study plans',
      'Extra Learning tracker for courses, languages, certificates, and independent study',
    ],
  },
  'my-health': {
    summary:
      'Manual daily steps, hydration tracking (glasses × configurable ml), and a custom weekly exercise planner built by you.',
    plannedItems: [
      'Historical daily step logs with weekly and monthly charts',
      'Water intake history synced with your configured glass size and daily target',
      'Custom weekly exercise planner with weekday routines, rest days, and completion statuses',
    ],
  },
  'my-medications': {
    summary:
      'A calm schedule and history ledger for your medications with clear in-app reminder states — never offering medical advice.',
    plannedItems: [
      'Medicine name, dosage, instructions, frequency, start/end dates, and scheduled times',
      'Daily, weekly, and custom recurring dose schedules',
      'Taken, skipped, and remind-me-later dose logging with history',
    ],
  },
  'my-skincare': {
    summary:
      'Organise the skincare and haircare products you already own with optional label photo extraction and conflict checking.',
    plannedItems: [
      'Manual product inventory plus photograph-assisted label extraction for review',
      'Morning, Night, Weekly skincare, and Haircare routine builders',
      'Ingredient-based irritation and conflict notes without recommending purchases',
      'Daily AM/PM checklists, introduction dates, and skin or scalp observations',
    ],
  },
  'my-emotions': {
    summary:
      'Morning and evening emotional wellbeing check-ins with non-diagnostic weekly summaries derived strictly from your emotion logs.',
    plannedItems: [
      'Morning and evening check-ins with mood, tags, intensity (1–10), energy, and triggers',
      'Weekly summaries showing mood distributions and recurring user-reported patterns',
      'Strictly isolated from your encrypted private diary',
    ],
  },
  'my-diary': {
    summary:
      'A PIN-protected physical-journal writing space protected with true client-side AES-GCM encryption via the Web Crypto API.',
    plannedItems: [
      'PBKDF2 key derivation with unique salts — PIN is never stored in plaintext',
      'Client-side encryption before content or attachments reach Firestore or Storage',
      'Complete isolation from AI features and mood summaries',
      'Documented recovery credential flow for encrypted backups',
    ],
  },
  'my-calendar': {
    summary:
      'A unified monthly, weekly, and daily view linking back to tasks, GSoC milestones, health, medications, and routines.',
    plannedItems: [
      'Monthly, weekly, and daily views combining events across modules',
      'Direct links back to each underlying independent module record',
      'Upcoming deadlines panel synchronized with your local timezone',
    ],
  },
  'my-progress': {
    summary:
      'Automatic charts, historical comparisons, and a statistics-based nightly summary across every module you choose to track.',
    plannedItems: [
      'Task completion, GSoC study hours, steps, water, exercise, and mood trend charts',
      'Nightly summary built solely from structured numeric records',
      'Never includes AI-generated summaries of private diary text',
    ],
  },
  'month-in-colours': {
    summary:
      'Printable monthly colour-coded habit grids across mood, exercise, medications, skincare, water, and steps.',
    plannedItems: [
      'Month-by-month colour squares synced directly with existing module records',
      'Customisable mood colour palette persisted to your profile',
      'Interactive day details without exposing private diary content',
    ],
  },
};

export function UpcomingModuleView({
  sectionId,
  onBackToMyDay,
  profile,
  tasks,
  todayCheckin,
}: UpcomingModuleViewProps) {
  const navMeta = NAV_ITEMS.find((n) => n.id === sectionId)!;
  const plan = MODULE_PLANS[sectionId];

  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const gsocTasksCount = tasks.filter((t) => t.category === 'GSoC 2027').length;
  const healthTasksCount = tasks.filter((t) => t.category === 'Health').length;

  return (
    <div className="max-w-3xl space-y-6 pb-12">
      <button
        type="button"
        onClick={onBackToMyDay}
        className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to My Day
      </button>

      <div className="notebook-paper-sheet rounded-2xl p-8 sm:p-10 space-y-6">
        <div>
          <p className="font-mono-data text-xs text-[var(--ink-muted)] mb-2">
            Scheduled for Phase {navMeta.phase}
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-medium text-[var(--ink-primary)] mb-3">
            {navMeta.label}
          </h1>
          <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
            {plan.summary}
          </p>
        </div>

        {/* Live Phase 1 links where real data already exists */}
        {sectionId === 'my-health' && (
          <div className="p-4 rounded-xl bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] flex flex-wrap gap-x-8 gap-y-3">
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Logged today · Steps</span>
              <span className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
                {(todayCheckin?.steps ?? 0).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Logged today · Water</span>
              <span className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
                {((todayCheckin?.waterGlasses ?? 0) * glassSizeMl).toLocaleString()} ml
              </span>
            </div>
            <div>
              <span className="block text-xs text-[var(--ink-muted)]">Health tasks</span>
              <span className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
                {healthTasksCount}
              </span>
            </div>
          </div>
        )}

        {sectionId === 'my-emotions' && todayCheckin?.mood && (
          <div className="p-4 rounded-xl bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)]">
            <span className="block text-xs text-[var(--ink-muted)] mb-1">
              Latest morning check-in from My Day
            </span>
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              {todayCheckin.mood}
              {todayCheckin.energyLevel > 0 && (
                <span className="font-mono-data text-xs font-normal text-[var(--ink-muted)] ml-2 tabular-nums">
                  · Energy {todayCheckin.energyLevel}/5
                </span>
              )}
            </p>
          </div>
        )}

        {sectionId === 'my-goals' && gsocTasksCount > 0 && (
          <div className="p-4 rounded-xl bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)]">
            <span className="block text-xs text-[var(--ink-muted)] mb-1">
              Active GSoC 2027 tasks in your Task ledger
            </span>
            <p className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
              {gsocTasksCount} task{gsocTasksCount === 1 ? '' : 's'}
            </p>
          </div>
        )}

        <div className="pt-5 border-t border-[var(--border-subtle)]">
          <h2 className="text-xs font-medium text-[var(--ink-muted)] tracking-wide mb-3">
            Planned in Phase {navMeta.phase}
          </h2>
          <ul className="space-y-2.5 text-sm text-[var(--ink-secondary)] leading-relaxed">
            {plan.plannedItems.map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <span className="text-[var(--accent-coffee)] mt-0.5 shrink-0" aria-hidden="true">
                  —
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
