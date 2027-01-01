import { useMemo, useState } from 'react';
import {
  Bell,
  BookLock,
  Check,
  Droplets,
  Dumbbell,
  Footprints,
  Minus,
  Pencil,
  Pill,
  Plus,
  Repeat,
  Search,
  Smile,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  formatLongDate,
  formatRelativeDate,
  formatTime12Hour,
  getGreeting,
  getNextOccurrenceDate,
} from '../lib/dateUtils';
import {
  LIMITS,
  TASK_CATEGORIES,
  type DailyCheckin,
  type NavSectionId,
  type TaskCategory,
  type TaskItem,
  type TaskPriority,
  type UserProfile,
} from '../types/notebook';

type FilterTab = 'all' | 'today' | 'pending' | 'completed' | 'upcoming' | 'recurring';
type SortOption = 'priority' | 'dueDate' | 'newest';

interface MyDayViewProps {
  profile: UserProfile | null;
  todayKey: string;
  tasks: TaskItem[];
  tasksLoading: boolean;
  todayCheckin: DailyCheckin | null;
  onOpenNewTask: (options?: { defaultTopPriority?: boolean }) => void;
  onEditTask: (task: TaskItem) => void;
  onToggleComplete: (task: TaskItem) => Promise<void>;
  onToggleTopPriority: (task: TaskItem) => Promise<void>;
  onDeleteTask: (task: TaskItem) => Promise<void>;
  onScheduleNextOccurrence: (task: TaskItem, nextDateKey: string) => Promise<void>;
  onOpenMoodModal: () => void;
  onOpenStepsModal: () => void;
  onAdjustWater: (delta: number) => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
  onLoadSampleData: () => Promise<void>;
  sampleBusy: boolean;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: 'High priority',
  medium: 'Medium',
  low: 'Low',
};

export function MyDayView({
  profile,
  todayKey,
  tasks,
  tasksLoading,
  todayCheckin,
  onOpenNewTask,
  onEditTask,
  onToggleComplete,
  onToggleTopPriority,
  onDeleteTask,
  onScheduleNextOccurrence,
  onOpenMoodModal,
  onOpenStepsModal,
  onAdjustWater,
  onNavigate,
  onLoadSampleData,
  sampleBusy,
}: MyDayViewProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [waterBusy, setWaterBusy] = useState(false);
  const [schedulingTaskId, setSchedulingTaskId] = useState<string | null>(null);

  const timeZone = profile?.timezone;
  const greeting = getGreeting(profile?.displayName || 'Friend', timeZone);
  const longDate = formatLongDate(new Date(), timeZone);
  const waterGlasses = todayCheckin?.waterGlasses ?? 0;
  const waterTarget = profile?.waterTargetGlasses ?? 8;
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const totalWaterMl = waterGlasses * glassSizeMl;
  const waterTargetMl = waterTarget * glassSizeMl;
  const steps = todayCheckin?.steps ?? 0;

  // Today's tasks for honest progress tracking (never auto-completes incomplete tasks)
  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey || (t.isTopPriority && !t.completed)),
    [tasks, todayKey]
  );
  const todayCompletedCount = todayTasks.filter((t) => t.completed).length;
  const todayTotalCount = todayTasks.length;
  const progressPct = todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  // Top 3 priorities pinned by user
  const topPriorities = useMemo(
    () =>
      tasks
        .filter((t) => t.isTopPriority)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
        .slice(0, LIMITS.TOP_PRIORITIES_MAX),
    [tasks]
  );
  const topPriorityCount = tasks.filter((t) => t.isTopPriority).length;

  // Upcoming in-app reminders / deadlines from pending tasks
  const upcomingReminders = useMemo(() => {
    return tasks
      .filter((t) => !t.completed && (t.reminderTime || (t.dueDate && t.dueDate >= todayKey)))
      .sort((a, b) => {
        const da = a.dueDate || '9999-99-99';
        const db = b.dueDate || '9999-99-99';
        if (da !== db) return da.localeCompare(db);
        const ta = a.reminderTime || '99:99';
        const tb = b.reminderTime || '99:99';
        return ta.localeCompare(tb);
      })
      .slice(0, 4);
  }, [tasks, todayKey]);

  const tabCounts = useMemo(
    () => ({
      all: tasks.length,
      today: tasks.filter((t) => t.dueDate === todayKey).length,
      pending: tasks.filter((t) => !t.completed).length,
      completed: tasks.filter((t) => t.completed).length,
      upcoming: tasks.filter((t) => !t.completed && t.dueDate > todayKey).length,
      recurring: tasks.filter((t) => t.recurrence !== 'none').length,
    }),
    [tasks, todayKey]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (activeTab === 'today' && t.dueDate !== todayKey) return false;
        if (activeTab === 'pending' && t.completed) return false;
        if (activeTab === 'completed' && !t.completed) return false;
        if (activeTab === 'upcoming' && (t.completed || !t.dueDate || t.dueDate <= todayKey)) return false;
        if (activeTab === 'recurring' && t.recurrence === 'none') return false;
        if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
        if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
        if (q) {
          const hay = `${t.title} ${t.notes} ${t.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
        if (sortBy === 'priority') {
          const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (pDiff !== 0) return pDiff;
          return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
        }
        if (sortBy === 'dueDate') {
          const dDiff = (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
          if (dDiff !== 0) return dDiff;
          return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        }
        const at = a.createdAt?.toMillis?.() ?? 0;
        const bt = b.createdAt?.toMillis?.() ?? 0;
        return bt - at;
      });
  }, [tasks, activeTab, todayKey, categoryFilter, priorityFilter, searchQuery, sortBy]);

  const handleWaterClick = async (delta: number) => {
    if (waterBusy) return;
    setWaterBusy(true);
    try {
      await onAdjustWater(delta);
    } finally {
      setWaterBusy(false);
    }
  };

  const handleScheduleNext = async (task: TaskItem) => {
    setSchedulingTaskId(task.id);
    try {
      const nextDate = getNextOccurrenceDate(task.dueDate || todayKey, task.recurrence);
      await onScheduleNextOccurrence(task, nextDate);
    } finally {
      setSchedulingTaskId(null);
    }
  };

  const hasSampleTasks = tasks.some((t) => t.isSample);

  return (
    <div className="space-y-8 pb-12">
      {/* Greeting & Daily Desk Header */}
      <section className="notebook-paper-sheet rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="font-mono-data text-xs text-[var(--ink-muted)] tracking-wide mb-2">
              {longDate}
            </p>
            <h1 className="font-serif-display text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink-primary)] text-balance mb-2">
              {greeting}.
            </h1>
            <p className="font-handwritten text-xl text-[var(--accent-coffee)]">
              A little space to keep track of becoming.
            </p>
          </div>

          <div className="mt-7 pt-5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex-1 max-w-sm">
              <div className="flex items-baseline justify-between gap-3 mb-2">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  Today’s progress
                </span>
                <span className="font-mono-data text-xs text-[var(--ink-primary)] tabular-nums">
                  {todayCompletedCount} of {todayTotalCount} done · {progressPct}%
                </span>
              </div>
              <div
                className="h-2 w-full rounded-full bg-[var(--bg-paper-subtle)] overflow-hidden"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Daily task progress"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent-olive)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenNewTask()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add task
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[160px] lg:min-h-[220px] bg-[var(--bg-paper-subtle)]">
          <img
            src="/src/assets/images/morning_journal_banner_1798791625656.jpg"
            alt="Morning sunlight falling across an open cream journal and espresso cup"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Quick Actions Bar */}
      <section aria-label="Quick actions" className="space-y-3">
        <h2 className="text-xs font-medium text-[var(--ink-muted)] tracking-wide">
          Quick actions
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenNewTask()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--accent-coffee-soft)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Add task
          </button>
          <button
            type="button"
            onClick={onOpenStepsModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--accent-coffee-soft)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Footprints className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
            Log steps
          </button>
          <button
            type="button"
            onClick={() => void handleWaterClick(1)}
            disabled={waterBusy}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--accent-coffee-soft)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Droplets className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Add water (+{glassSizeMl} ml)
          </button>
          <button
            type="button"
            onClick={onOpenMoodModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] hover:bg-[var(--accent-coffee-soft)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Smile className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
            Mood check-in
          </button>
          <button
            type="button"
            onClick={() => onNavigate('my-health')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            Exercise
          </button>
          <button
            type="button"
            onClick={() => onNavigate('my-medications')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pill className="w-3.5 h-3.5" />
            Medication
          </button>
          <button
            type="button"
            onClick={() => onNavigate('my-skincare')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Skincare
          </button>
          <button
            type="button"
            onClick={() => onNavigate('my-diary')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookLock className="w-3.5 h-3.5" />
            Open diary
          </button>
        </div>
      </section>

      {/* Top 3 Priorities + Morning Check-In & Daily Snapshot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Today's 3 Most Important Priorities */}
        <section className="xl:col-span-7 notebook-card rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                Today’s three priorities
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Pin up to three tasks that matter most today.
              </p>
            </div>
            <span className="font-mono-data text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
              {topPriorityCount}/{LIMITS.TOP_PRIORITIES_MAX} pinned
            </span>
          </div>

          <div className="flex-1 divide-y divide-[var(--border-subtle)] mt-1">
            {[0, 1, 2].map((slotIdx) => {
              const item = topPriorities[slotIdx];
              const indexLabel = `0${slotIdx + 1}.`;
              if (!item) {
                return (
                  <div key={`slot-${slotIdx}`} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="font-mono-data text-xs text-[var(--ink-muted)] shrink-0">
                        {indexLabel}
                      </span>
                      <span className="text-sm text-[var(--ink-muted)] italic">
                        Open priority slot
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenNewTask({ defaultTopPriority: true })}
                      className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Pin task
                    </button>
                  </div>
                );
              }

              return (
                <div key={item.id} className="py-4 flex items-start gap-3.5 group">
                  <button
                    type="button"
                    onClick={() => void onToggleComplete(item)}
                    aria-label={item.completed ? `Mark "${item.title}" incomplete` : `Complete "${item.title}"`}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      item.completed
                        ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                        : 'border-[var(--accent-coffee)] hover:bg-[var(--accent-coffee-soft)]'
                    }`}
                  >
                    {item.completed && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-data text-xs text-[var(--ink-muted)] shrink-0">
                        {indexLabel}
                      </span>
                      <p
                        className={`text-[15px] leading-snug ${
                          item.completed
                            ? 'line-through text-[var(--ink-muted)]'
                            : 'text-[var(--ink-primary)] font-medium'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>
                    <div className="mt-1 pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                      <span>{item.category}</span>
                      {item.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatRelativeDate(item.dueDate, todayKey)}</span>
                        </>
                      )}
                      {item.reminderTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatTime12Hour(item.reminderTime)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onToggleTopPriority(item)}
                    aria-label="Remove from top priorities"
                    title="Unpin priority"
                    className="p-1.5 rounded-md text-[var(--accent-coffee)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer shrink-0"
                  >
                    <Star className="w-4 h-4 fill-[var(--accent-coffee)]" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Morning Mood Check-In & Daily Vitals Snapshot */}
        <section className="xl:col-span-5 notebook-card rounded-xl p-6 flex flex-col justify-between gap-6">
          {/* Morning Mood */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                Morning mood check-in
              </h2>
              <button
                type="button"
                onClick={onOpenMoodModal}
                className="text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer whitespace-nowrap"
              >
                {todayCheckin?.mood ? 'Update' : 'Check in'}
              </button>
            </div>
            {todayCheckin?.mood ? (
              <div className="space-y-1">
                <p className="text-sm text-[var(--ink-primary)] font-medium">
                  {todayCheckin.mood}
                  {todayCheckin.energyLevel > 0 && (
                    <span className="font-normal text-[var(--ink-muted)] font-mono-data text-xs ml-2 tabular-nums">
                      · Energy {todayCheckin.energyLevel}/5
                    </span>
                  )}
                </p>
                {todayCheckin.moodNote && (
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed line-clamp-2">
                    {todayCheckin.moodNote}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">
                Take ten quiet seconds to note how your morning feels.
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-5 grid grid-cols-2 gap-5">
            {/* Water quick tracker */}
            <div>
              <span className="block text-xs text-[var(--ink-muted)] mb-1">Water intake</span>
              <p className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
                {waterGlasses} / {waterTarget}
              </p>
              <p className="font-mono-data text-[11px] text-[var(--ink-muted)] tabular-nums mb-2.5">
                {totalWaterMl.toLocaleString()} / {waterTargetMl.toLocaleString()} ml
              </p>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleWaterClick(-1)}
                  disabled={waterBusy || waterGlasses <= 0}
                  aria-label="Remove one glass of water"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleWaterClick(1)}
                  disabled={waterBusy}
                  aria-label="Add one glass of water"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-md bg-[var(--accent-coffee-soft)] border border-[var(--accent-coffee)]/40 text-[var(--ink-primary)] hover:bg-[var(--accent-coffee)] hover:text-[#FFFDF8] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Steps quick tracker */}
            <div>
              <span className="block text-xs text-[var(--ink-muted)] mb-1">Daily steps</span>
              <p className="font-mono-data text-lg font-medium text-[var(--ink-primary)] tabular-nums">
                {steps.toLocaleString()}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mb-2.5">Manual entry</p>
              <button
                type="button"
                onClick={onOpenStepsModal}
                className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Update steps
              </button>
            </div>
          </div>

          {/* Upcoming in-app reminders */}
          <div className="border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                Upcoming in-app reminders
              </h3>
              <span className="text-[11px] text-[var(--ink-muted)]">Visible while app is open</span>
            </div>
            {upcomingReminders.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No pending deadlines or reminder times scheduled yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {upcomingReminders.map((t) => (
                  <li key={t.id} className="flex items-baseline justify-between gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onEditTask(t)}
                      className="text-[var(--ink-primary)] hover:text-[var(--accent-coffee)] truncate text-left cursor-pointer"
                    >
                      {t.title}
                    </button>
                    <span className="font-mono-data text-[var(--ink-muted)] tabular-nums whitespace-nowrap shrink-0">
                      {t.dueDate ? formatRelativeDate(t.dueDate, todayKey) : ''}
                      {t.dueDate && t.reminderTime ? ' · ' : ''}
                      {t.reminderTime ? formatTime12Hour(t.reminderTime) : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Complete Task Ledger */}
      <section className="notebook-paper-sheet rounded-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--border-subtle)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-2xl font-medium text-[var(--ink-primary)]">
                Task ledger
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Incomplete tasks stay pending until you mark them done.
                {hasSampleTasks && ' Sample entries are clearly marked and can be removed in Settings.'}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks or notes…"
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70"
              />
            </div>
          </div>

          {/* Interactive filter tabs + dropdowns */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] w-fit"
              role="tablist"
              aria-label="Filter tasks"
            >
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'recurring', label: 'Recurring' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 font-mono-data text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {tabCounts[tab.id]}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'ALL')}
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)]"
              >
                <option value="ALL">All categories</option>
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'ALL')}
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)]"
              >
                <option value="ALL">All priorities</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                aria-label="Sort tasks"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-paper-elevated)] border border-[var(--border-beige)] text-[var(--ink-secondary)]"
              >
                <option value="priority">Sort: Priority</option>
                <option value="dueDate">Sort: Due date</option>
                <option value="newest">Sort: Newest</option>
              </select>
            </div>
          </div>
        </div>

        {/* Ledger Rows */}
        {tasksLoading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="px-6 py-14 text-center max-w-md mx-auto">
            <p className="font-handwritten text-2xl text-[var(--accent-coffee)] mb-1">
              a blank page waiting for ink
            </p>
            <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)] mb-2">
              {tasks.length === 0 ? 'No tasks written down yet' : 'No tasks match this view'}
            </h3>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-6">
              {tasks.length === 0
                ? 'Start with one small priority for today, or load clearly labeled sample entries to explore the notebook layout.'
                : 'Try switching tabs, clearing your search, or adding a new task for this view.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenNewTask()}
                className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] transition-colors cursor-pointer"
              >
                Add first task
              </button>
              {tasks.length === 0 && (
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={() => void onLoadSampleData()}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {sampleBusy ? 'Loading samples…' : 'Load sample entries'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredTasks.map((task) => {
              const isOverdue = !task.completed && Boolean(task.dueDate) && task.dueDate < todayKey;
              const isConfirmingDelete = confirmDeleteId === task.id;
              const canPin = task.isTopPriority || topPriorityCount < LIMITS.TOP_PRIORITIES_MAX;

              return (
                <li
                  key={task.id}
                  className="px-6 py-4 flex items-start gap-3.5 hover:bg-[var(--bg-paper-elevated)]/65 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void onToggleComplete(task)}
                    aria-label={task.completed ? `Mark "${task.title}" pending` : `Complete "${task.title}"`}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      task.completed
                        ? 'bg-[var(--accent-olive)] border-[var(--accent-olive)] text-[#FFFDF8]'
                        : 'border-[var(--border-beige)] hover:border-[var(--accent-coffee)]'
                    }`}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] leading-snug ${
                        task.completed
                          ? 'line-through text-[var(--ink-muted)]'
                          : 'text-[var(--ink-primary)] font-medium'
                      }`}
                    >
                      {task.title}
                    </p>

                    {task.notes && (
                      <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                        {task.notes}
                      </p>
                    )}

                    {/* Zero-pill unboxed metadata with typographic separators */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.priority === 'high' && !task.completed
                            ? 'text-[var(--accent-rust)] font-medium'
                            : ''
                        }
                      >
                        {PRIORITY_LABEL[task.priority]}
                      </span>
                      {task.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={`tabular-nums ${isOverdue ? 'text-[var(--accent-rust)] font-medium' : ''}`}>
                            {formatRelativeDate(task.dueDate, todayKey)}
                          </span>
                        </>
                      )}
                      {task.reminderTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatTime12Hour(task.reminderTime)}</span>
                        </>
                      )}
                      {task.recurrence !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">Repeats {task.recurrence}</span>
                        </>
                      )}
                    </div>

                    {task.completed && task.recurrence !== 'none' && (
                      <button
                        type="button"
                        disabled={schedulingTaskId === task.id}
                        onClick={() => void handleScheduleNext(task)}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        {schedulingTaskId === task.id
                          ? 'Scheduling…'
                          : `Schedule next (${formatRelativeDate(getNextOccurrenceDate(task.dueDate || todayKey, task.recurrence), todayKey)})`}
                      </button>
                    )}
                  </div>

                  {/* Row action affordances */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onToggleTopPriority(task)}
                      disabled={!canPin}
                      title={
                        task.isTopPriority
                          ? 'Remove from top three'
                          : canPin
                          ? 'Pin to top three'
                          : 'Three priorities are already pinned'
                      }
                      aria-label={task.isTopPriority ? 'Remove from top priorities' : 'Pin to top priorities'}
                      className={`p-2 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        task.isTopPriority
                          ? 'text-[var(--accent-coffee)] hover:bg-[var(--bg-paper-subtle)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${task.isTopPriority ? 'fill-[var(--accent-coffee)]' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      aria-label={`Edit "${task.title}"`}
                      className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1 pl-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteTask(task);
                          }}
                          className="px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--accent-rust)] text-[#FFFDF8] cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-md text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(task.id)}
                        aria-label={`Delete "${task.title}"`}
                        className="p-2 rounded-md text-[var(--ink-muted)] hover:text-[var(--accent-rust)] hover:bg-[var(--accent-rust-soft)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
