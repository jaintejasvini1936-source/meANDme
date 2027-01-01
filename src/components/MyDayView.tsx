import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookLock,
  Check,
  CircleDashed,
  Code2,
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
  formatRelativeDate,
  formatTimeByPref,
  getGreeting,
  getNextOccurrenceDate,
} from '../lib/dateUtils';
import type { GsocLearningLog, GsocTask } from '../types/gsoc';
import {
  buildEffectiveChecklistEntries,
  CATEGORY_LABEL,
  formatLitres,
  type ExerciseCompletionStatus,
  type ExerciseLog,
  type ExercisePlan,
} from '../types/health';
import {
  getLocalTimeHHMM,
  type DoseStatus,
  type MedicationDose,
} from '../types/medications';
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
import {
  getRoutineLogId,
  isStepDueOnDate,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepStatus,
} from '../types/skincare';
import { DoseActionRow } from './medications/DoseActionRow';
import { MotivationCorner } from './myday/MotivationCorner';
import {
  HandStarDoodle,
  LoopArrowDoodle,
  SparkleDots,
  SquiggleUnderline,
  StarburstGlyph,
} from './myday/ScrapbookDoodles';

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
  todayExercisePlan?: ExercisePlan;
  todayExerciseLog?: ExerciseLog;
  onUpdateTodayExerciseStatus?: (exerciseId: string, status: ExerciseCompletionStatus) => Promise<void>;
  todayMedicationDoses?: MedicationDose[];
  onMedicationDoseAction?: (
    dose: MedicationDose,
    update: {
      status: DoseStatus;
      actualTakenTime?: string;
      reminderTime?: string;
      skipReason?: string;
      notes?: string;
    }
  ) => Promise<void>;
  skincareRoutines?: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs?: SkincareRoutineLog[];
  onSkincareStepStatus?: (
    routineType: SkincareRoutineType,
    step: SkincareRoutineStep,
    status: SkincareStepStatus
  ) => Promise<void>;
  todayMorningEmotionDone?: boolean;
  todayEveningEmotionDone?: boolean;
  todayDiaryEntryDone?: boolean;
  gsocTasks?: GsocTask[];
  gsocLearningLogs?: GsocLearningLog[];
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: 'High priority',
  medium: 'Medium',
  low: 'Low',
};

const STICKY_SLOT_STYLES = [
  {
    bg: 'bg-[var(--scrap-butter)]',
    tilt: 'md:-rotate-[1.1deg] hover:rotate-0',
    washi: 'scrap-washi-lavender',
    numColor: 'text-[var(--scrap-cobalt-ink)]',
    checkRing: 'border-[var(--scrap-cobalt)]/70 hover:bg-[var(--scrap-white)]/60',
    checkDone: 'bg-[var(--scrap-cobalt)] border-[var(--scrap-cobalt)] text-[#FFFDF7]',
    pinColor: 'text-[var(--scrap-coral-ink)] fill-[var(--scrap-coral)]',
  },
  {
    bg: 'bg-[var(--scrap-lavender-soft)]',
    tilt: 'md:rotate-[0.9deg] hover:rotate-0',
    washi: 'scrap-washi-sage',
    numColor: 'text-[var(--scrap-lavender-ink)]',
    checkRing: 'border-[var(--scrap-lavender-ink)]/60 hover:bg-[var(--scrap-white)]/60',
    checkDone: 'bg-[var(--scrap-lavender-ink)] border-[var(--scrap-lavender-ink)] text-[#FFFDF7]',
    pinColor: 'text-[var(--scrap-lavender-ink)] fill-[var(--scrap-lavender)]',
  },
  {
    bg: 'bg-[var(--scrap-sage-soft)]',
    tilt: 'md:-rotate-[0.5deg] hover:rotate-0',
    washi: 'scrap-washi-coral',
    numColor: 'text-[var(--scrap-sage-ink)]',
    checkRing: 'border-[var(--scrap-sage-ink)]/60 hover:bg-[var(--scrap-white)]/60',
    checkDone: 'bg-[var(--scrap-sage-ink)] border-[var(--scrap-sage-ink)] text-[#FFFDF7]',
    pinColor: 'text-[var(--scrap-sage-ink)] fill-[var(--scrap-sage)]',
  },
] as const;

function parseCalendarSticker(dateKey: string): {
  month: string;
  day: string;
  weekday: string;
  year: string;
} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const now = new Date();
    return {
      month: now.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
      day: String(now.getDate()),
      weekday: now.toLocaleString('en-US', { weekday: 'long' }),
      year: String(now.getFullYear()),
    };
  }
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const localDate = new Date(y, m - 1, d);
  return {
    month: localDate.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
    day: String(d),
    weekday: localDate.toLocaleString('en-US', { weekday: 'long' }),
    year: String(y),
  };
}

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
  todayExercisePlan,
  todayExerciseLog,
  onUpdateTodayExerciseStatus,
  todayMedicationDoses = [],
  onMedicationDoseAction,
  skincareRoutines = {},
  skincareRoutineLogs = [],
  onSkincareStepStatus,
  todayMorningEmotionDone = false,
  todayEveningEmotionDone = false,
  todayDiaryEntryDone = false,
  gsocTasks = [],
  gsocLearningLogs = [],
}: MyDayViewProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [waterBusy, setWaterBusy] = useState(false);
  const [schedulingTaskId, setSchedulingTaskId] = useState<string | null>(null);
  const [exerciseBusyId, setExerciseBusyId] = useState<string | null>(null);
  const [poppingTaskId, setPoppingTaskId] = useState<string | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  const triggerTaskToggle = async (task: TaskItem) => {
    if (!task.completed) {
      setPoppingTaskId(task.id);
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
      popTimerRef.current = window.setTimeout(() => setPoppingTaskId(null), 340);
    }
    await onToggleComplete(task);
  };

  const scrollToTaskLedger = () => {
    document.getElementById('myday-task-ledger')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const timeZone = profile?.timezone;
  const timeFormat = profile?.timeFormat ?? '12h';
  const greeting = getGreeting(profile?.displayName || 'Friend', timeZone);
  const stickerDate = useMemo(() => parseCalendarSticker(todayKey), [todayKey]);

  const waterGlasses = todayCheckin?.waterGlasses ?? 0;
  const waterTarget = profile?.waterTargetGlasses ?? 8;
  const glassSizeMl = profile?.glassSizeMl ?? 200;
  const totalWaterMl = waterGlasses * glassSizeMl;
  const waterTargetMl = waterTarget * glassSizeMl;
  const waterPct = waterTargetMl > 0 ? Math.min(100, Math.round((totalWaterMl / waterTargetMl) * 100)) : 0;

  const steps = todayCheckin?.steps ?? 0;
  const stepGoal = profile?.stepGoal ?? 0;
  const stepPct = stepGoal > 0 ? Math.min(100, Math.round((steps / stepGoal) * 100)) : 0;

  const isTodayRestDay = todayExerciseLog
    ? todayExerciseLog.isRestDay
    : Boolean(todayExercisePlan?.isRestDay);
  const todayExerciseEntries = useMemo(
    () => buildEffectiveChecklistEntries(todayExercisePlan, todayExerciseLog),
    [todayExercisePlan, todayExerciseLog]
  );
  const exerciseDoneCount = todayExerciseEntries.filter((e) => e.status === 'completed').length;
  const exerciseTotalCount = todayExerciseEntries.length;
  const exercisePct =
    exerciseTotalCount > 0 ? Math.round((exerciseDoneCount / exerciseTotalCount) * 100) : 0;

  const nowHHMM = getLocalTimeHHMM(new Date(), timeZone);
  const medTakenCount = todayMedicationDoses.filter((d) => d.status === 'taken').length;
  const medPendingCount = todayMedicationDoses.filter(
    (d) => d.status === 'pending' || d.status === 'postponed'
  ).length;
  const medUpcomingCount = todayMedicationDoses.filter(
    (d) =>
      (d.status === 'pending' || d.status === 'postponed') &&
      (d.reminderTime || d.scheduledTime) >= nowHHMM
  ).length;

  // Live skincare progress across AM, PM & Haircare
  const skincareSections = useMemo(() => {
    return (
      [
        { type: 'am', label: 'AM routine' },
        { type: 'pm', label: 'PM routine' },
        { type: 'haircare', label: 'Haircare & scalp' },
      ] as const
    )
      .map((sec) => ({
        ...sec,
        steps: (skincareRoutines[sec.type]?.steps ?? []).filter((s) =>
          isStepDueOnDate(s, todayKey)
        ),
      }))
      .filter((sec) => sec.steps.length > 0);
  }, [skincareRoutines, todayKey]);

  const skincareStats = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const sec of skincareSections) {
      const log = skincareRoutineLogs.find(
        (l) => l.id === getRoutineLogId(sec.type, todayKey)
      );
      total += sec.steps.length;
      done += sec.steps.filter(
        (s) => log?.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
      ).length;
    }
    return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [skincareSections, skincareRoutineLogs, todayKey]);

  // Live GSoC summary from real saved records
  const gsocTotalCount = gsocTasks.length;
  const gsocDoneCount = gsocTasks.filter((t) => t.completed).length;
  const gsocPct = gsocTotalCount > 0 ? Math.round((gsocDoneCount / gsocTotalCount) * 100) : 0;
  const gsocLearningHours = useMemo(() => {
    const mins = gsocLearningLogs.reduce((sum, log) => sum + (log.minutesSpent || 0), 0);
    return Math.round((mins / 60) * 10) / 10;
  }, [gsocLearningLogs]);

  // Today's tasks for honest progress tracking
  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey || (t.isTopPriority && !t.completed)),
    [tasks, todayKey]
  );
  const todayCompletedCount = todayTasks.filter((t) => t.completed).length;
  const todayTotalCount = todayTasks.length;
  const progressPct =
    todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  // Top 3 priorities pinned by user
  const topPriorities = useMemo(
    () =>
      tasks
        .filter((t) => t.isTopPriority)
        .sort(
          (a, b) =>
            Number(a.completed) - Number(b.completed) ||
            PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
        )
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
        if (activeTab === 'upcoming' && (t.completed || !t.dueDate || t.dueDate <= todayKey)) {
          return false;
        }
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
  const emotionDoneCount = Number(todayMorningEmotionDone) + Number(todayEveningEmotionDone);

  return (
    <div className="myday-scrapbook space-y-8 pb-12 text-[var(--scrap-ink)]">
      {/* 1. Playful Scrapbook Header + Calendar-Sticker Date */}
      <section className="scrap-paper-hero rounded-3xl p-6 sm:p-8 lg:p-9 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          <div className="lg:col-span-8 flex flex-col justify-between">
            <div>
              <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--scrap-cobalt-ink)] mb-3">
                <SparkleDots className="w-6 h-5 text-[var(--scrap-cobalt)]" />
                <span>{greeting}</span>
              </p>

              <h1 className="font-serif-display text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--scrap-ink)] flex flex-wrap items-center gap-2.5 leading-[1.05]">
                <span>Hey, you!</span>
                <StarburstGlyph className="w-8 h-8 sm:w-10 sm:h-10 text-[var(--scrap-coral)] scrap-star-spin shrink-0" />
              </h1>

              <div className="mt-2.5 inline-flex flex-col">
                <p className="font-handwritten text-2xl sm:text-[26px] text-[var(--scrap-ink-muted)] leading-snug">
                  A little space to keep track of becoming.
                </p>
                <SquiggleUnderline className="w-40 h-3 text-[var(--scrap-coral)]/75 -mt-0.5" />
              </div>
            </div>

            <div className="mt-7 pt-5 border-t border-dashed border-[var(--scrap-border)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1 max-w-sm">
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <span className="text-xs font-medium text-[var(--scrap-ink-muted)]">
                    Today’s progress
                  </span>
                  <span className="font-mono-data text-xs font-medium text-[var(--scrap-ink)] tabular-nums">
                    {todayCompletedCount} of {todayTotalCount} done · {progressPct}%
                  </span>
                </div>
                <div
                  className="h-2.5 w-full rounded-full bg-[var(--scrap-butter)] overflow-hidden border border-[var(--scrap-border)]"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Daily task progress"
                >
                  <div
                    className="h-full rounded-full bg-[var(--scrap-cobalt)] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenNewTask()}
                className="scrap-sticker-btn inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--scrap-coral)] text-[#FFFDF7] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                Add a task
              </button>
            </div>
          </div>

          {/* Calendar-Sticker Widget */}
          <div className="lg:col-span-4 flex lg:justify-end">
            <div className="relative w-full max-w-[230px] rounded-2xl bg-[var(--scrap-white)] scrap-card sm:-rotate-2 hover:rotate-0 transition-transform">
              <div className="scrap-washi scrap-washi-butter" aria-hidden="true" />
              <div className="rounded-t-[14px] bg-[var(--scrap-coral)] text-[#FFFDF7] px-4 py-2.5 flex items-center justify-between">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF7]/60" aria-hidden="true" />
                <span className="font-mono-data text-xs font-semibold tracking-[0.18em]">
                  {stickerDate.month} {stickerDate.year}
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF7]/60" aria-hidden="true" />
              </div>
              <div className="px-5 py-4 text-center">
                <p className="font-serif-display text-6xl font-semibold leading-none text-[var(--scrap-ink)] tabular-nums">
                  {stickerDate.day}
                </p>
                <p className="font-handwritten text-2xl text-[var(--scrap-cobalt-ink)] mt-1">
                  {stickerDate.weekday}
                </p>
                <p className="mt-3 pt-2.5 border-t border-dashed border-[var(--scrap-border)] text-[11px] font-mono-data text-[var(--scrap-ink-muted)] tabular-nums">
                  {upcomingReminders.length === 0
                    ? 'no reminders queued'
                    : `${upcomingReminders.length} coming up`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Today's Priorities — Three Colourful Sticky-Note Cards */}
      <section aria-label="Today's priorities" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
              Today’s priorities
            </h2>
            <span className="inline-flex items-center gap-1 font-handwritten text-xl text-[var(--scrap-cobalt-ink)]">
              <LoopArrowDoodle className="w-7 h-4 text-[var(--scrap-coral)]" />
              pick your big three
            </span>
          </div>
          <span className="font-mono-data text-xs text-[var(--scrap-ink-muted)] tabular-nums">
            {topPriorityCount}/{LIMITS.TOP_PRIORITIES_MAX} pinned
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {[0, 1, 2].map((slotIdx) => {
            const item = topPriorities[slotIdx];
            const style = STICKY_SLOT_STYLES[slotIdx];
            const priorityNum = `#${slotIdx + 1}`;

            if (!item) {
              return (
                <div
                  key={`slot-${slotIdx}`}
                  className={`relative rounded-2xl p-5 min-h-[168px] flex flex-col justify-between border-2 border-dashed border-[var(--scrap-border)] bg-[var(--scrap-white)]/65 transition-transform ${style.tilt}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-handwritten text-2xl font-semibold ${style.numColor}`}>
                      {priorityNum}
                    </span>
                    <HandStarDoodle className="w-4 h-4 text-[var(--scrap-ink-muted)]/45" />
                  </div>
                  <p className="font-handwritten text-xl text-[var(--scrap-ink-muted)] my-3">
                    Open sticky spot — save room for what matters most.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenNewTask({ defaultTopPriority: true })}
                    className="scrap-sticker-btn self-start inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--scrap-white)] text-[var(--scrap-ink)] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--scrap-coral)]" />
                    Pin a task
                  </button>
                </div>
              );
            }

            const isPopping = poppingTaskId === item.id;
            return (
              <article
                key={item.id}
                className={`relative rounded-2xl p-5 min-h-[168px] flex flex-col justify-between scrap-card ${style.bg} ${style.tilt}`}
              >
                <div className={`scrap-washi ${style.washi}`} aria-hidden="true" />

                <div className="flex items-center justify-between gap-2">
                  <span className={`font-handwritten text-2xl font-bold leading-none ${style.numColor}`}>
                    {priorityNum}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onToggleTopPriority(item)}
                    aria-label="Remove from top priorities"
                    title="Unpin priority"
                    className="w-9 h-9 -mr-1.5 inline-flex items-center justify-center rounded-full hover:bg-[var(--scrap-white)]/55 transition-colors cursor-pointer shrink-0"
                  >
                    <Star className={`w-4 h-4 ${style.pinColor}`} />
                  </button>
                </div>

                <div className="flex items-start gap-3 my-3">
                  <button
                    type="button"
                    onClick={() => void triggerTaskToggle(item)}
                    aria-label={
                      item.completed
                        ? `Mark "${item.title}" incomplete`
                        : `Complete "${item.title}"`
                    }
                    className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      item.completed ? style.checkDone : style.checkRing
                    } ${isPopping ? 'animate-sticker-pop' : ''}`}
                  >
                    {item.completed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditTask(item)}
                    className="min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <p
                      className={`text-[15px] leading-snug font-semibold ${
                        item.completed
                          ? 'line-through text-[var(--scrap-ink-muted)]'
                          : 'text-[var(--scrap-ink)]'
                      }`}
                    >
                      {item.title}
                    </p>
                  </button>
                </div>

                <div className="pt-2.5 border-t border-[var(--scrap-ink)]/10 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--scrap-ink-muted)]">
                  <span>{item.category}</span>
                  {item.dueDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatRelativeDate(item.dueDate, todayKey)}
                      </span>
                    </>
                  )}
                  {item.reminderTime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-data tabular-nums">
                        {formatTimeByPref(item.reminderTime, timeFormat)}
                      </span>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Playful Sticker Quick Actions */}
      <section aria-label="Quick actions" className="space-y-3">
        <div className="flex items-center gap-2 px-1">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--scrap-ink-muted)]">
            Quick actions
          </h2>
          <HandStarDoodle className="w-3.5 h-3.5 text-[var(--scrap-coral)]" />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onOpenNewTask()}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-coral-soft)] text-[var(--scrap-coral-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            Add a task
          </button>

          <button
            type="button"
            onClick={() => void handleWaterClick(1)}
            disabled={waterBusy}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-cobalt-soft)] text-[var(--scrap-cobalt-ink)] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Droplets className="w-4 h-4" />
            Log water (+{glassSizeMl} ml)
          </button>

          <button
            type="button"
            onClick={onOpenStepsModal}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-sage-soft)] text-[var(--scrap-sage-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Footprints className="w-4 h-4" />
            Log steps
          </button>

          <button
            type="button"
            onClick={onOpenMoodModal}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-butter)] text-[var(--scrap-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Smile className="w-4 h-4 text-[var(--scrap-coral)]" />
            Record mood
          </button>

          <button
            type="button"
            onClick={() => onNavigate('my-diary')}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-lavender-soft)] text-[var(--scrap-lavender-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookLock className="w-4 h-4" />
            Open diary
          </button>

          <button
            type="button"
            onClick={() => onNavigate('my-skincare')}
            className="scrap-sticker-btn inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--scrap-white)] text-[var(--scrap-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[var(--scrap-sage-ink)]" />
            Check skincare
          </button>
        </div>
      </section>

      {/* 4. Daily Overview — Asymmetrical 8-Card Colourful Bento Grid */}
      <section aria-label="Daily overview" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
            Daily overview
          </h2>
          <span className="font-handwritten text-xl text-[var(--scrap-ink-muted)]">
            tap any card to open it
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
          {/* Card 1: Tasks Completed */}
          <button
            type="button"
            onClick={scrollToTaskLedger}
            className="lg:col-span-5 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-cobalt-soft)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--scrap-cobalt-ink)]">
                  Tasks completed
                </p>
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                  {todayCompletedCount}
                  <span className="text-lg font-normal text-[var(--scrap-ink-muted)]">
                    {' '}
                    / {todayTotalCount}
                  </span>
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-cobalt)] text-[#FFFDF7] inline-flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" strokeWidth={2.5} />
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 rounded-full bg-[var(--scrap-white)]/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--scrap-cobalt)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                {todayTotalCount === 0
                  ? 'Add a task to start your list'
                  : `${progressPct}% done · ${tabCounts.pending} pending overall`}
              </p>
            </div>
          </button>

          {/* Card 2: GSoC Progress */}
          <button
            type="button"
            onClick={() => onNavigate('my-goals')}
            className="lg:col-span-4 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-butter-soft)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--scrap-ink-muted)]">
                  GSoC progress
                </p>
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                  {gsocTotalCount > 0 ? `${gsocPct}%` : 'Start'}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-butter)] border border-[var(--scrap-border)] text-[var(--scrap-ink)] inline-flex items-center justify-center shrink-0">
                <Code2 className="w-5 h-5" />
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 rounded-full bg-[var(--scrap-white)]/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--scrap-coral)] transition-all duration-300"
                  style={{ width: `${gsocPct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                {gsocTotalCount > 0
                  ? `${gsocDoneCount}/${gsocTotalCount} tasks · ${gsocLearningHours} hrs logged`
                  : 'Open My Goals to upload your roadmap'}
              </p>
            </div>
          </button>

          {/* Card 3: Steps */}
          <button
            type="button"
            onClick={() => onNavigate('my-health')}
            className="lg:col-span-3 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-sage-soft)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[var(--scrap-sage-ink)]">Steps</p>
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                  {steps.toLocaleString()}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-sage)] text-[#24381E] inline-flex items-center justify-center shrink-0">
                <Footprints className="w-5 h-5" />
              </span>
            </div>
            <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
              {stepGoal > 0 ? `${stepPct}% of ${stepGoal.toLocaleString()}` : 'Manual entry'}
            </p>
          </button>

          {/* Card 4: Water Intake (with nested - / + controls) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('my-health')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('my-health');
              }
            }}
            className="lg:col-span-5 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-white)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--scrap-cobalt-ink)]">
                  Water intake
                </p>
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                  {waterGlasses}
                  <span className="text-lg font-normal text-[var(--scrap-ink-muted)]">
                    {' '}
                    / {waterTarget} glasses
                  </span>
                </p>
              </div>

              <div
                className="inline-flex items-center gap-1.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => void handleWaterClick(-1)}
                  disabled={waterBusy || waterGlasses <= 0}
                  aria-label="Remove one glass of water"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-[var(--scrap-border)] bg-[var(--scrap-white)] text-[var(--scrap-ink)] hover:bg-[var(--scrap-cobalt-soft)] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleWaterClick(1)}
                  disabled={waterBusy}
                  aria-label="Add one glass of water"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-[var(--scrap-cobalt)] text-[#FFFDF7] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2 rounded-full bg-[var(--scrap-cobalt-soft)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--scrap-cobalt)] transition-all duration-300"
                  style={{ width: `${waterPct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
                {formatLitres(totalWaterMl)} / {formatLitres(waterTargetMl)} · {waterPct}%
              </p>
            </div>
          </div>

          {/* Card 5: Exercise */}
          <button
            type="button"
            onClick={() => onNavigate('my-health')}
            className="lg:col-span-4 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-coral-soft)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--scrap-coral-ink)]">Exercise</p>
                <p className="font-serif-display text-3xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                  {isTodayRestDay
                    ? 'Rest day'
                    : exerciseTotalCount > 0
                    ? `${exerciseDoneCount} / ${exerciseTotalCount}`
                    : 'Unplanned'}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-coral)] text-[#FFFDF7] inline-flex items-center justify-center shrink-0">
                <Dumbbell className="w-5 h-5" />
              </span>
            </div>
            <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
              {isTodayRestDay
                ? 'Enjoy recovery today'
                : exerciseTotalCount > 0
                ? `${exercisePct}% of today’s plan done`
                : 'Open My Health to plan movement'}
            </p>
          </button>

          {/* Card 6: Mood Check-In */}
          <button
            type="button"
            onClick={() => onNavigate('my-emotions')}
            className="lg:col-span-3 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-butter)] flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--scrap-ink-muted)]">Mood check-in</p>
                <p className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)] truncate mt-1">
                  {todayCheckin?.mood || 'Check in'}
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[var(--scrap-white)] text-[var(--scrap-coral)] inline-flex items-center justify-center shrink-0 border border-[var(--scrap-border)]">
                <Smile className="w-5 h-5" />
              </span>
            </div>
            <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums">
              {todayCheckin?.energyLevel
                ? `Energy ${todayCheckin.energyLevel}/5 · ${emotionDoneCount}/2 emotion logs`
                : `${emotionDoneCount}/2 emotion logs today`}
            </p>
          </button>

          {/* Card 7: Medication Reminders */}
          <button
            type="button"
            onClick={() => onNavigate('my-medications')}
            className="lg:col-span-6 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-lavender-soft)] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--scrap-lavender-ink)]">
                Medication reminders
              </p>
              <p className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                {todayMedicationDoses.length === 0
                  ? 'No doses scheduled'
                  : `${medTakenCount} of ${todayMedicationDoses.length} taken`}
              </p>
              <p className="text-xs text-[var(--scrap-ink-muted)] tabular-nums mt-1">
                {todayMedicationDoses.length === 0
                  ? 'Active schedules sync here automatically'
                  : `${medPendingCount} pending · ${medUpcomingCount} upcoming today`}
              </p>
            </div>
            <span className="w-12 h-12 rounded-2xl bg-[var(--scrap-lavender)] text-[#2D1F44] inline-flex items-center justify-center shrink-0">
              <Pill className="w-6 h-6" />
            </span>
          </button>

          {/* Card 8: Skincare Routine */}
          <button
            type="button"
            onClick={() => onNavigate('my-skincare')}
            className="lg:col-span-6 text-left rounded-2xl p-5 scrap-card bg-[var(--scrap-white)] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--scrap-sage-ink)]">
                Skincare routine
              </p>
              <p className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)] tabular-nums mt-1">
                {skincareStats.total === 0
                  ? 'Ready to set up'
                  : `${skincareStats.done} of ${skincareStats.total} steps done`}
              </p>
              <div className="mt-2 h-1.5 max-w-[220px] rounded-full bg-[var(--scrap-sage-soft)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--scrap-sage)] transition-all duration-300"
                  style={{ width: `${skincareStats.pct}%` }}
                />
              </div>
            </div>
            <span className="w-12 h-12 rounded-2xl bg-[var(--scrap-sage-soft)] text-[var(--scrap-sage-ink)] inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" />
            </span>
          </button>
        </div>
      </section>

      {/* 5. Motivation Corner + Reminders & Private Check-In Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 flex">
          <div className="w-full flex [&>section]:w-full">
            <MotivationCorner todayKey={todayKey} />
          </div>
        </div>

        <section
          aria-label="Reminders and check-in status"
          className="lg:col-span-7 scrap-card rounded-2xl bg-[var(--scrap-white)] p-6 flex flex-col justify-between gap-5"
        >
          {/* Upcoming in-app reminders */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[var(--scrap-border)]">
              <h2 className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--scrap-coral)]" />
                Upcoming reminders
              </h2>
              <span className="text-[11px] text-[var(--scrap-ink-muted)]">
                Visible while app is open
              </span>
            </div>

            {upcomingReminders.length === 0 ? (
              <p className="text-sm text-[var(--scrap-ink-muted)] py-4">
                No pending deadlines or reminder times scheduled yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--scrap-border)]/50 mt-1">
                {upcomingReminders.map((t) => (
                  <li
                    key={t.id}
                    className="py-2.5 flex items-baseline justify-between gap-3 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(t)}
                      className="text-[var(--scrap-ink)] hover:text-[var(--scrap-cobalt-ink)] truncate text-left cursor-pointer font-medium"
                    >
                      {t.title}
                    </button>
                    <span className="font-mono-data text-xs text-[var(--scrap-ink-muted)] tabular-nums whitespace-nowrap shrink-0">
                      {t.dueDate ? formatRelativeDate(t.dueDate, todayKey) : ''}
                      {t.dueDate && t.reminderTime ? ' · ' : ''}
                      {t.reminderTime ? formatTimeByPref(t.reminderTime, timeFormat) : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Emotions & Sealed Diary Boolean Status ONLY */}
          <div className="pt-4 border-t border-dashed border-[var(--scrap-border)] space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--scrap-ink-muted)]">
                Check-ins &amp; sealed diary
              </h3>
              <span className="text-[11px] text-[var(--scrap-ink-muted)]">
                Completion status only
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('my-emotions')}
                className="rounded-xl px-3.5 py-3 text-left bg-[var(--scrap-butter-soft)] hover:bg-[var(--scrap-butter)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--scrap-ink)]">Morning mood</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      todayMorningEmotionDone
                        ? 'text-[var(--scrap-sage-ink)] font-medium'
                        : 'text-[var(--scrap-ink-muted)]'
                    }`}
                  >
                    {todayMorningEmotionDone ? 'Done today' : 'Pending'}
                  </p>
                </div>
                <Smile
                  className={`w-4 h-4 shrink-0 ${
                    todayMorningEmotionDone
                      ? 'text-[var(--scrap-sage-ink)]'
                      : 'text-[var(--scrap-ink-muted)]'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('my-emotions')}
                className="rounded-xl px-3.5 py-3 text-left bg-[var(--scrap-cobalt-soft)]/75 hover:bg-[var(--scrap-cobalt-soft)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--scrap-ink)]">Evening mood</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      todayEveningEmotionDone
                        ? 'text-[var(--scrap-sage-ink)] font-medium'
                        : 'text-[var(--scrap-ink-muted)]'
                    }`}
                  >
                    {todayEveningEmotionDone ? 'Done today' : 'Pending'}
                  </p>
                </div>
                <Smile
                  className={`w-4 h-4 shrink-0 ${
                    todayEveningEmotionDone
                      ? 'text-[var(--scrap-sage-ink)]'
                      : 'text-[var(--scrap-ink-muted)]'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('my-diary')}
                className="rounded-xl px-3.5 py-3 text-left bg-[var(--scrap-lavender-soft)]/80 hover:bg-[var(--scrap-lavender-soft)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--scrap-ink)]">Private diary</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      todayDiaryEntryDone
                        ? 'text-[var(--scrap-sage-ink)] font-medium'
                        : 'text-[var(--scrap-ink-muted)]'
                    }`}
                  >
                    {todayDiaryEntryDone ? 'Written today' : 'Sealed · optional'}
                  </p>
                </div>
                <BookLock
                  className={`w-4 h-4 shrink-0 ${
                    todayDiaryEntryDone
                      ? 'text-[var(--scrap-sage-ink)]'
                      : 'text-[var(--scrap-lavender-ink)]'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 6. Live Synced Daily Checklists (Exercise, Medications, Skincare) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Today's Movement Checklist */}
        <section
          className="scrap-card rounded-2xl bg-[var(--scrap-white)] p-6 space-y-4"
          aria-label="Today's health and movement"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
            <div>
              <h2 className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)]">
                Today’s movement
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                Water {formatLitres(totalWaterMl)} / {formatLitres(waterTargetMl)} · Steps{' '}
                {steps.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('my-health')}
              className="text-xs font-semibold text-[var(--scrap-cobalt-ink)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open My Health
            </button>
          </div>

          {isTodayRestDay ? (
            <p className="text-sm text-[var(--scrap-ink-muted)]">
              Today is planned as a{' '}
              <strong className="font-semibold text-[var(--scrap-sage-ink)]">rest day</strong> —
              enjoy recovery.
            </p>
          ) : todayExerciseEntries.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-sm text-[var(--scrap-ink-muted)]">
                No exercises scheduled for today yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('my-health')}
                className="scrap-sticker-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--scrap-sage-soft)] text-[var(--scrap-sage-ink)] cursor-pointer"
              >
                Build exercise plan
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--scrap-border)]/60">
              {todayExerciseEntries.map((entry) => {
                const busy = exerciseBusyId === entry.exerciseId;
                const setStatus = async (status: ExerciseCompletionStatus) => {
                  if (!onUpdateTodayExerciseStatus || busy) return;
                  setExerciseBusyId(entry.exerciseId);
                  try {
                    await onUpdateTodayExerciseStatus(entry.exerciseId, status);
                  } finally {
                    setExerciseBusyId(null);
                  }
                };
                return (
                  <li
                    key={entry.exerciseId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          entry.status === 'completed'
                            ? 'line-through text-[var(--scrap-ink-muted)]'
                            : 'text-[var(--scrap-ink)] font-semibold'
                        }`}
                      >
                        {entry.name}
                      </p>
                      <p className="text-[11px] text-[var(--scrap-ink-muted)] tabular-nums">
                        {CATEGORY_LABEL[entry.category]}
                        {entry.plannedMinutes > 0 && ` · ${entry.plannedMinutes} min`}
                        {entry.plannedSets > 0 && ` · ${entry.plannedSets} sets`}
                        {entry.plannedReps && ` · ${entry.plannedReps}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus('completed')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          entry.status === 'completed'
                            ? 'bg-[var(--scrap-sage-ink)] border-[var(--scrap-sage-ink)] text-[#FFFDF7]'
                            : 'border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-sage-soft)]'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        Done
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus('partial')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          entry.status === 'partial'
                            ? 'bg-[var(--scrap-cobalt)] border-[var(--scrap-cobalt)] text-[#FFFDF7]'
                            : 'border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-cobalt-soft)]'
                        }`}
                      >
                        <CircleDashed className="w-3 h-3" />
                        Partial
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus('skipped')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          entry.status === 'skipped'
                            ? 'bg-[var(--scrap-butter)] border-[var(--scrap-border)] text-[var(--scrap-ink)]'
                            : 'border-[var(--scrap-border)] text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)]'
                        }`}
                      >
                        <Minus className="w-3 h-3" />
                        Skip
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Today's Medications */}
        <section
          className="scrap-card rounded-2xl bg-[var(--scrap-white)] p-6 space-y-4"
          aria-label="Today's medications"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
            <div>
              <h2 className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)]">
                Today’s medications
              </h2>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5 tabular-nums">
                {todayMedicationDoses.length === 0
                  ? 'No doses scheduled today'
                  : `${medPendingCount} pending (${medUpcomingCount} upcoming) · ${medTakenCount} taken`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('my-medications')}
              className="text-xs font-semibold text-[var(--scrap-lavender-ink)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open My Medications
            </button>
          </div>

          {todayMedicationDoses.length === 0 ? (
            <p className="text-sm text-[var(--scrap-ink-muted)] py-2">
              Active medication reminders appear here automatically without creating duplicate tasks.
            </p>
          ) : (
            <div className="divide-y divide-[var(--scrap-border)]/60">
              {todayMedicationDoses.map((dose) => (
                <DoseActionRow
                  key={dose.id}
                  dose={dose}
                  timeZone={timeZone}
                  compact
                  onAction={onMedicationDoseAction ?? (async () => {})}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Today's Skincare & Haircare Checklist */}
      <section
        className="scrap-card rounded-2xl bg-[var(--scrap-white)] p-6 space-y-4"
        aria-label="Today's skincare and haircare"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-3 border-b border-dashed border-[var(--scrap-border)]">
          <div>
            <h2 className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)]">
              Today’s skincare &amp; haircare
            </h2>
            <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5">
              Synced directly with your AM, PM, and haircare routines
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('my-skincare')}
            className="text-xs font-semibold text-[var(--scrap-sage-ink)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Open My Skincare
          </button>
        </div>

        {skincareSections.length === 0 ? (
          <p className="text-sm text-[var(--scrap-ink-muted)]">
            Scheduled AM, PM, and haircare steps will appear here automatically without duplicating tasks.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {skincareSections.map((sec, idx) => {
              const log = skincareRoutineLogs.find(
                (l) => l.id === getRoutineLogId(sec.type, todayKey)
              );
              const doneCount = sec.steps.filter(
                (s) => log?.stepResults.find((r) => r.stepId === s.id)?.status === 'completed'
              ).length;
              const tint =
                idx === 0
                  ? 'bg-[var(--scrap-butter-soft)]'
                  : idx === 1
                  ? 'bg-[var(--scrap-lavender-soft)]/70'
                  : 'bg-[var(--scrap-sage-soft)]/75';

              return (
                <div
                  key={sec.type}
                  className={`rounded-xl border border-[var(--scrap-border)] p-4 space-y-2.5 ${tint}`}
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--scrap-border)]/70">
                    <span className="text-xs font-semibold text-[var(--scrap-ink)]">
                      {sec.label}
                    </span>
                    <span className="text-[11px] font-mono-data text-[var(--scrap-ink-muted)] tabular-nums">
                      {doneCount}/{sec.steps.length}
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {sec.steps.map((step) => {
                      const status =
                        log?.stepResults.find((r) => r.stepId === step.id)?.status ?? 'pending';
                      const isDone = status === 'completed';
                      return (
                        <li key={step.id} className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              void onSkincareStepStatus?.(
                                sec.type,
                                step,
                                isDone ? 'pending' : 'completed'
                              )
                            }
                            aria-label={
                              isDone
                                ? `Mark ${step.productName || step.stepType} pending`
                                : `Complete ${step.productName || step.stepType}`
                            }
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                              isDone
                                ? 'bg-[var(--scrap-sage-ink)] border-[var(--scrap-sage-ink)] text-[#FFFDF7]'
                                : 'bg-[var(--scrap-white)] border-[var(--scrap-border)] hover:border-[var(--scrap-cobalt)]'
                            }`}
                          >
                            {isDone && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </button>
                          <span
                            className={`text-xs truncate ${
                              isDone
                                ? 'line-through text-[var(--scrap-ink-muted)]'
                                : 'text-[var(--scrap-ink)] font-medium'
                            }`}
                          >
                            {step.productName || step.stepType}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 7. Complete Task Ledger */}
      <section
        id="myday-task-ledger"
        className="scrap-card rounded-3xl bg-[var(--scrap-white)] overflow-hidden scroll-mt-20"
      >
        <div className="px-6 py-5 border-b border-dashed border-[var(--scrap-border)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2 className="font-serif-display text-2xl font-semibold text-[var(--scrap-ink)]">
                  Task ledger
                </h2>
                <span className="font-handwritten text-xl text-[var(--scrap-coral-ink)]">
                  little checkboxes, big calm
                </span>
              </div>
              <p className="text-xs text-[var(--scrap-ink-muted)] mt-0.5">
                Incomplete tasks stay pending until you mark them done.
                {hasSampleTasks &&
                  ' Sample entries are clearly marked and can be removed in Settings.'}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[var(--scrap-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks or notes…"
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm bg-[var(--scrap-butter-soft)]/50 border border-[var(--scrap-border)] text-[var(--scrap-ink)] placeholder:text-[var(--scrap-ink-muted)]/75"
              />
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--scrap-butter-soft)] w-fit border border-[var(--scrap-border)]/70"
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-[var(--scrap-white)] text-[var(--scrap-ink)] shadow-sm'
                      : 'text-[var(--scrap-ink-muted)] hover:text-[var(--scrap-ink)]'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 font-mono-data text-[11px] opacity-75 tabular-nums">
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
                className="px-3 py-2 rounded-xl text-xs bg-[var(--scrap-white)] border border-[var(--scrap-border)] text-[var(--scrap-ink)]"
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
                className="px-3 py-2 rounded-xl text-xs bg-[var(--scrap-white)] border border-[var(--scrap-border)] text-[var(--scrap-ink)]"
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
                className="px-3 py-2 rounded-xl text-xs bg-[var(--scrap-white)] border border-[var(--scrap-border)] text-[var(--scrap-ink)]"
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
              <div
                key={n}
                className="h-14 rounded-xl bg-[var(--scrap-butter-soft)]/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="px-6 py-14 text-center max-w-md mx-auto">
            <p className="font-handwritten text-2xl text-[var(--scrap-coral-ink)] mb-1">
              a blank page waiting for ink
            </p>
            <h3 className="font-serif-display text-xl font-semibold text-[var(--scrap-ink)] mb-2">
              {tasks.length === 0 ? 'No tasks written down yet' : 'No tasks match this view'}
            </h3>
            <p className="text-sm text-[var(--scrap-ink-muted)] leading-relaxed mb-6">
              {tasks.length === 0
                ? 'Start with one small priority for today, or load clearly labeled sample entries to explore the notebook layout.'
                : 'Try switching tabs, clearing your search, or adding a new task for this view.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenNewTask()}
                className="scrap-sticker-btn min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--scrap-coral)] text-[#FFFDF7] cursor-pointer"
              >
                Add first task
              </button>
              {tasks.length === 0 && (
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={() => void onLoadSampleData()}
                  className="scrap-sticker-btn min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold bg-[var(--scrap-butter-soft)] text-[var(--scrap-ink)] disabled:opacity-60 cursor-pointer"
                >
                  {sampleBusy ? 'Loading samples…' : 'Load sample entries'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--scrap-border)]/60">
            {filteredTasks.map((task) => {
              const isOverdue = !task.completed && Boolean(task.dueDate) && task.dueDate < todayKey;
              const isConfirmingDelete = confirmDeleteId === task.id;
              const canPin = task.isTopPriority || topPriorityCount < LIMITS.TOP_PRIORITIES_MAX;
              const isPopping = poppingTaskId === task.id;

              return (
                <li
                  key={task.id}
                  className="px-6 py-4 flex items-start gap-3.5 hover:bg-[var(--scrap-butter-soft)]/35 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void triggerTaskToggle(task)}
                    aria-label={
                      task.completed
                        ? `Mark "${task.title}" pending`
                        : `Complete "${task.title}"`
                    }
                    className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      task.completed
                        ? 'bg-[var(--scrap-cobalt)] border-[var(--scrap-cobalt)] text-[#FFFDF7]'
                        : 'border-[var(--scrap-border)] hover:border-[var(--scrap-cobalt)]'
                    } ${isPopping ? 'animate-sticker-pop' : ''}`}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] leading-snug ${
                        task.completed
                          ? 'line-through text-[var(--scrap-ink-muted)]'
                          : 'text-[var(--scrap-ink)] font-semibold'
                      }`}
                    >
                      {task.title}
                    </p>

                    {task.notes && (
                      <p className="text-xs text-[var(--scrap-ink-muted)] mt-1 leading-relaxed">
                        {task.notes}
                      </p>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--scrap-ink-muted)]">
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.priority === 'high' && !task.completed
                            ? 'text-[var(--scrap-coral-ink)] font-semibold'
                            : ''
                        }
                      >
                        {PRIORITY_LABEL[task.priority]}
                      </span>
                      {task.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`tabular-nums ${
                              isOverdue ? 'text-[var(--scrap-coral-ink)] font-semibold' : ''
                            }`}
                          >
                            {formatRelativeDate(task.dueDate, todayKey)}
                          </span>
                        </>
                      )}
                      {task.reminderTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-data tabular-nums">
                            {formatTimeByPref(task.reminderTime, timeFormat)}
                          </span>
                        </>
                      )}
                      {task.recurrence !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">Repeats {task.recurrence}</span>
                        </>
                      )}
                      {task.gsocTaskId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--scrap-cobalt-ink)] font-medium">
                            Synced with GSoC
                          </span>
                        </>
                      )}
                      {typeof task.estimatedMinutes === 'number' && task.estimatedMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-data tabular-nums">
                            {task.estimatedMinutes} min
                          </span>
                        </>
                      )}
                    </div>

                    {task.completed && task.recurrence !== 'none' && (
                      <button
                        type="button"
                        disabled={schedulingTaskId === task.id}
                        onClick={() => void handleScheduleNext(task)}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--scrap-cobalt-ink)] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        {schedulingTaskId === task.id
                          ? 'Scheduling…'
                          : `Schedule next (${formatRelativeDate(
                              getNextOccurrenceDate(task.dueDate || todayKey, task.recurrence),
                              todayKey
                            )})`}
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
                      aria-label={
                        task.isTopPriority ? 'Remove from top priorities' : 'Pin to top priorities'
                      }
                      className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        task.isTopPriority
                          ? 'text-[var(--scrap-coral-ink)] hover:bg-[var(--scrap-butter-soft)]'
                          : 'text-[var(--scrap-ink-muted)] hover:text-[var(--scrap-ink)] hover:bg-[var(--scrap-butter-soft)]'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${
                          task.isTopPriority ? 'fill-[var(--scrap-coral)] text-[var(--scrap-coral)]' : ''
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      aria-label={`Edit "${task.title}"`}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--scrap-ink-muted)] hover:text-[var(--scrap-ink)] hover:bg-[var(--scrap-butter-soft)] transition-colors cursor-pointer"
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
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--scrap-coral)] text-[#FFFDF7] cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg text-xs text-[var(--scrap-ink-muted)] hover:bg-[var(--scrap-butter-soft)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(task.id)}
                        aria-label={`Delete "${task.title}"`}
                        className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--scrap-ink-muted)] hover:text-[var(--scrap-coral-ink)] hover:bg-[var(--scrap-coral-soft)] transition-colors cursor-pointer"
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
