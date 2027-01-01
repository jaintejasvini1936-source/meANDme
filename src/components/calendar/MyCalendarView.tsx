import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
} from 'lucide-react';
import {
  formatMonthHeading,
  getMonthBounds,
  getMonthGridDateKeys,
  projectCalendarEvents,
  shiftMonthKey,
  type UnifiedCalendarSources,
} from '../../lib/calendarProjection';
import { addDaysToDateKey, formatShortDate, formatTime12Hour } from '../../lib/dateUtils';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  rescheduleCalendarEvent,
  toggleCalendarEventCompleted,
  updateCalendarEvent,
} from '../../services/calendarService';
import {
  CALENDAR_FILTER_CATEGORIES,
  getCategoryMeta,
  type CalendarEventItem,
  type CalendarFilterCategory,
  type CalendarViewMode,
  type PersonalCalendarEvent,
  type PersonalCalendarEventDraft,
} from '../../types/calendar';
import type { EmotionCheckin } from '../../types/emotions';
import type { GsocLearningLog, GsocMilestone, GsocTask } from '../../types/gsoc';
import { getWeekDateKeys, getWeekStartMonday, type ExerciseLog, type ExercisePlan } from '../../types/health';
import type { Medication, MedicationDose } from '../../types/medications';
import type { NavSectionId, TaskItem } from '../../types/notebook';
import type { SkincareRoutine, SkincareRoutineLog, SkincareRoutineType } from '../../types/skincare';
import { EventDetailModal } from './EventDetailModal';
import { PersonalEventModal } from './PersonalEventModal';

interface MyCalendarViewProps {
  uid: string;
  todayKey: string;
  tasks: TaskItem[];
  gsocTasks: GsocTask[];
  gsocMilestones: GsocMilestone[];
  gsocLearningLogs: GsocLearningLog[];
  exercisePlans: ExercisePlan[];
  exerciseLogs: ExerciseLog[];
  medications: Medication[];
  medicationDoses: MedicationDose[];
  skincareRoutines: Partial<Record<SkincareRoutineType, SkincareRoutine>>;
  skincareRoutineLogs: SkincareRoutineLog[];
  emotionCheckins: EmotionCheckin[];
  personalEvents: PersonalCalendarEvent[];
  loadingExtra: boolean;
  browserNotifEnabled: boolean;
  onToggleBrowserNotif: (enabled: boolean) => void;
  onNavigate: (section: NavSectionId) => void;
  defaultViewMode?: CalendarViewMode;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function MyCalendarView({
  uid,
  todayKey,
  tasks,
  gsocTasks,
  gsocMilestones,
  gsocLearningLogs,
  exercisePlans,
  exerciseLogs,
  medications,
  medicationDoses,
  skincareRoutines,
  skincareRoutineLogs,
  emotionCheckins,
  personalEvents,
  loadingExtra,
  browserNotifEnabled,
  onToggleBrowserNotif,
  onNavigate,
  defaultViewMode,
}: MyCalendarViewProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(defaultViewMode ?? 'month');
  const [anchorDateKey, setAnchorDateKey] = useState(todayKey);
  const [activeFilters, setActiveFilters] = useState<Set<CalendarFilterCategory>>(
    () => new Set(CALENDAR_FILTER_CATEGORIES.map((c) => c.id))
  );
  const [showDiaryReminder, setShowDiaryReminder] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('meandme_calendar_show_diary_reminder') === 'true';
    } catch {
      return false;
    }
  });
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingPersonal, setEditingPersonal] = useState<PersonalCalendarEvent | null>(null);
  const [defaultModalDate, setDefaultModalDate] = useState(todayKey);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const monthKey = anchorDateKey.slice(0, 7);
  const monthGridKeys = useMemo(() => getMonthGridDateKeys(monthKey), [monthKey]);
  const weekStart = useMemo(() => getWeekStartMonday(anchorDateKey), [anchorDateKey]);
  const weekKeys = useMemo(() => getWeekDateKeys(weekStart), [weekStart]);

  const { rangeStart, rangeEnd } = useMemo(() => {
    if (viewMode === 'month') {
      return { rangeStart: monthGridKeys[0], rangeEnd: monthGridKeys[monthGridKeys.length - 1] };
    }
    if (viewMode === 'week') {
      return { rangeStart: weekKeys[0], rangeEnd: weekKeys[6] };
    }
    return { rangeStart: anchorDateKey, rangeEnd: anchorDateKey };
  }, [viewMode, monthGridKeys, weekKeys, anchorDateKey]);

  const allEvents = useMemo(() => {
    const sources: UnifiedCalendarSources = {
      uid,
      todayKey,
      tasks,
      gsocTasks,
      gsocMilestones,
      gsocLearningLogs,
      exercisePlans,
      exerciseLogs,
      medications,
      medicationDoses,
      skincareRoutines,
      skincareRoutineLogs,
      emotionCheckins,
      personalEvents,
      showDiaryReminder,
    };
    return projectCalendarEvents(sources, rangeStart, rangeEnd, activeFilters);
  }, [
    uid,
    todayKey,
    tasks,
    gsocTasks,
    gsocMilestones,
    gsocLearningLogs,
    exercisePlans,
    exerciseLogs,
    medications,
    medicationDoses,
    skincareRoutines,
    skincareRoutineLogs,
    emotionCheckins,
    personalEvents,
    showDiaryReminder,
    rangeStart,
    rangeEnd,
    activeFilters,
  ]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of allEvents) {
      const list = map.get(ev.dateKey);
      if (list) list.push(ev);
      else map.set(ev.dateKey, [ev]);
    }
    return map;
  }, [allEvents]);

  const monthStats = useMemo(() => {
    const overdue = allEvents.filter((e) => e.isOverdue).length;
    const completed = allEvents.filter((e) => e.status === 'completed').length;
    const deadlines = allEvents.filter((e) => e.isDeadline).length;
    return { total: allEvents.length, overdue, completed, deadlines };
  }, [allEvents]);

  const toggleFilter = (id: CalendarFilterCategory) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDiaryReminderPref = () => {
    setShowDiaryReminder((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('meandme_calendar_show_diary_reminder', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleToggleBrowserNotifications = async () => {
    if (browserNotifEnabled) {
      onToggleBrowserNotif(false);
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setErrorMsg('Browser notifications are not supported in this browser.');
      return;
    }
    if (Notification.permission === 'granted') {
      onToggleBrowserNotif(true);
      return;
    }
    if (Notification.permission === 'denied') {
      setErrorMsg('Notifications are blocked in your browser settings. Enable them to receive reminders while this tab is open.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onToggleBrowserNotif(true);
      setErrorMsg(null);
    } else {
      setErrorMsg('Permission was not granted for browser notifications.');
    }
  };

  const handlePrev = () => {
    if (viewMode === 'month') {
      setAnchorDateKey(`${shiftMonthKey(monthKey, -1)}-01`);
    } else if (viewMode === 'week') {
      setAnchorDateKey(addDaysToDateKey(anchorDateKey, -7));
    } else {
      setAnchorDateKey(addDaysToDateKey(anchorDateKey, -1));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setAnchorDateKey(`${shiftMonthKey(monthKey, 1)}-01`);
    } else if (viewMode === 'week') {
      setAnchorDateKey(addDaysToDateKey(anchorDateKey, 7));
    } else {
      setAnchorDateKey(addDaysToDateKey(anchorDateKey, 1));
    }
  };

  const handleSavePersonal = async (draft: PersonalCalendarEventDraft, editingId?: string) => {
    setErrorMsg(null);
    if (editingId) {
      await updateCalendarEvent(uid, editingId, draft);
    } else {
      await createCalendarEvent(uid, draft);
    }
  };

  const handleDeletePersonalById = async (eventId: string) => {
    setErrorMsg(null);
    await deleteCalendarEvent(uid, eventId);
  };

  const headingText = useMemo(() => {
    if (viewMode === 'month') return formatMonthHeading(monthKey);
    if (viewMode === 'week') return `${formatShortDate(weekKeys[0])} – ${formatShortDate(weekKeys[6])}`;
    return `${formatShortDate(anchorDateKey)} · ${anchorDateKey}`;
  }, [viewMode, monthKey, weekKeys, anchorDateKey]);

  const openNewEventForDate = (dk: string) => {
    setEditingPersonal(null);
    setDefaultModalDate(dk);
    setEventModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-handwritten text-xl text-[var(--accent-coffee)] leading-none mb-1">
            one quiet page for every plan
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-medium text-[var(--ink-primary)] tracking-tight">
            My Calendar
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Unified schedule projected directly from your live modules. Private diary content is never displayed here.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewEventForDate(anchorDateKey)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] hover:bg-[var(--accent-coffee-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New personal event
        </button>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-xs text-[var(--accent-rust)] flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Compact Controls Bar */}
      <section className="notebook-card rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date navigation */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous period"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDateKey(todayKey)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next period"
              className="w-8 h-8 rounded-lg border border-[var(--border-beige)] flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <h2 className="font-serif-display text-lg sm:text-xl font-medium text-[var(--ink-primary)] ml-1 tabular-nums">
              {headingText}
            </h2>
          </div>

          {/* View mode switcher */}
          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)]"
            role="tablist"
            aria-label="Calendar view mode"
          >
            {(
              [
                { id: 'month', label: 'Month' },
                { id: 'week', label: 'Week' },
                { id: 'day', label: 'Agenda' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Multi-category filters */}
        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CALENDAR_FILTER_CATEGORIES.map((cat) => {
              const active = activeFilters.has(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleFilter(cat.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--border-beige)] text-[var(--ink-primary)] bg-[var(--bg-paper-elevated)]'
                      : 'border-transparent text-[var(--ink-muted)] opacity-55 hover:opacity-85'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.accentVar }}
                    aria-hidden="true"
                  />
                  <span>{cat.label}</span>
                  {active ? (
                    <Eye className="w-3 h-3 text-[var(--ink-muted)]" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-[var(--ink-muted)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() =>
                setActiveFilters(
                  activeFilters.size === CALENDAR_FILTER_CATEGORIES.length
                    ? new Set()
                    : new Set(CALENDAR_FILTER_CATEGORIES.map((c) => c.id))
                )
              }
              className="text-[var(--accent-coffee)] hover:underline cursor-pointer"
            >
              {activeFilters.size === CALENDAR_FILTER_CATEGORIES.length ? 'Hide all' : 'Show all'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDiaryReminder}
                onChange={toggleDiaryReminderPref}
                className="rounded border-[var(--border-beige)] accent-[var(--accent-coffee)]"
              />
              <span>Show optional diary reminder</span>
            </label>
          </div>
        </div>

        {/* Summary strip + Reminder toggle */}
        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span>{monthStats.total} items shown</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--accent-olive)]">{monthStats.completed} completed</span>
            {monthStats.deadlines > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--accent-coffee)]">{monthStats.deadlines} deadlines</span>
              </>
            )}
            {monthStats.overdue > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--accent-rust)]">{monthStats.overdue} overdue</span>
              </>
            )}
            {loadingExtra && <span>· Syncing GSoC schedule…</span>}
          </div>

          <button
            type="button"
            onClick={() => void handleToggleBrowserNotifications()}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            {browserNotifEnabled ? (
              <Bell className="w-3.5 h-3.5 text-[var(--accent-olive)]" />
            ) : (
              <BellOff className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            )}
            <span>{browserNotifEnabled ? 'Reminders active (open tab)' : 'Enable browser reminders'}</span>
          </button>
        </div>
      </section>

      {/* Main Calendar View */}
      {viewMode === 'month' && (
        <section className="notebook-paper-sheet rounded-2xl overflow-hidden border border-[var(--border-beige)]">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-paper-subtle)]/60">
            {WEEKDAY_HEADERS.map((d) => (
              <div
                key={d}
                className="py-2.5 text-center text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
            {monthGridKeys.map((dk) => {
              const isCurrentMonth = dk.startsWith(monthKey);
              const isToday = dk === todayKey;
              const dayEvents = eventsByDate.get(dk) ?? [];
              const hasRest = dayEvents.some((e) => e.isRestDay);
              const hasOverdue = dayEvents.some((e) => e.isOverdue);
              const hasDeadline = dayEvents.some((e) => e.isDeadline);
              const { startKey, endKey } = getMonthBounds(monthKey);
              const outside = dk < startKey || dk > endKey;

              return (
                <div
                  key={dk}
                  onClick={() => {
                    setAnchorDateKey(dk);
                    setViewMode('day');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setAnchorDateKey(dk);
                      setViewMode('day');
                    }
                  }}
                  className={`min-h-[92px] sm:min-h-[112px] p-1.5 sm:p-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-paper-elevated)]/70 ${
                    !isCurrentMonth || outside ? 'bg-[var(--bg-paper-subtle)]/35 opacity-60' : ''
                  } ${isToday ? 'ring-1 ring-inset ring-[var(--accent-coffee)] bg-[var(--accent-coffee)]/[0.04]' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs tabular-nums ${
                        isToday
                          ? 'bg-[var(--accent-coffee)] text-[#FFFDF8] font-medium'
                          : hasOverdue
                            ? 'text-[var(--accent-rust)] font-medium'
                            : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {Number.parseInt(dk.slice(8, 10), 10)}
                    </span>
                    <div className="flex items-center gap-1">
                      {hasRest && (
                        <span className="text-[9px] text-[var(--accent-olive)] hidden sm:inline">
                          Rest
                        </span>
                      )}
                      {hasDeadline && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[var(--accent-rust)]"
                          title="Deadline"
                          aria-label="Deadline"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => {
                      const meta = getCategoryMeta(ev.category);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEvent(ev);
                          }}
                          className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] leading-tight truncate cursor-pointer transition-opacity hover:opacity-80 ${
                            ev.status === 'completed' ? 'line-through opacity-65' : ''
                          }`}
                          style={{
                            backgroundColor: ev.isOverdue ? 'rgba(166, 75, 58, 0.14)' : meta.softBg,
                            color: ev.isOverdue ? 'var(--accent-rust)' : 'var(--ink-primary)',
                            borderLeft: `2px solid ${ev.isOverdue ? 'var(--accent-rust)' : meta.accentVar}`,
                          }}
                          title={ev.title}
                        >
                          {ev.startTime ? `${ev.startTime} ` : ''}
                          {ev.title}
                        </button>
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <p className="text-[10px] text-[var(--ink-muted)] pl-1">
                        +{dayEvents.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {viewMode === 'week' && (
        <section className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekKeys.map((dk, idx) => {
            const isToday = dk === todayKey;
            const dayEvents = eventsByDate.get(dk) ?? [];
            return (
              <div
                key={dk}
                className={`notebook-card rounded-xl p-3 flex flex-col gap-2 min-h-[200px] ${
                  isToday ? 'ring-1 ring-[var(--accent-coffee)]' : ''
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      {WEEKDAY_HEADERS[idx]}
                    </p>
                    <p
                      className={`text-sm font-medium tabular-nums ${
                        isToday ? 'text-[var(--accent-coffee)]' : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {formatShortDate(dk)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewEventForDate(dk)}
                    aria-label={`Add event for ${dk}`}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {dayEvents.length === 0 ? (
                  <p className="text-[11px] text-[var(--ink-muted)] italic pt-1">Open day</p>
                ) : (
                  <div className="space-y-1.5">
                    {dayEvents.map((ev) => {
                      const meta = getCategoryMeta(ev.category);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className={`w-full text-left p-2 rounded-lg text-[11px] cursor-pointer transition-opacity hover:opacity-85 ${
                            ev.status === 'completed' ? 'opacity-65' : ''
                          }`}
                          style={{
                            backgroundColor: ev.isOverdue ? 'rgba(166, 75, 58, 0.14)' : meta.softBg,
                            borderLeft: `2px solid ${ev.isOverdue ? 'var(--accent-rust)' : meta.accentVar}`,
                          }}
                        >
                          {ev.startTime && (
                            <span className="block text-[10px] font-mono-data text-[var(--ink-muted)] mb-0.5">
                              {formatTime12Hour(ev.startTime)}
                            </span>
                          )}
                          <span
                            className={`block font-medium text-[var(--ink-primary)] leading-snug ${
                              ev.status === 'completed' ? 'line-through' : ''
                            }`}
                          >
                            {ev.title}
                          </span>
                          <span className="block text-[10px] text-[var(--ink-muted)] mt-0.5">
                            {ev.statusLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {viewMode === 'day' && (
        <section className="notebook-paper-sheet rounded-2xl overflow-hidden border border-[var(--border-beige)]">
          <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div>
              <h3 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
                Daily agenda · {formatShortDate(anchorDateKey)}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {anchorDateKey === todayKey ? 'Today' : anchorDateKey} · {allEvents.length} item{allEvents.length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewEventForDate(anchorDateKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-beige)] text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add event
            </button>
          </div>

          {allEvents.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="font-handwritten text-2xl text-[var(--accent-coffee)]">
                a quiet page today
              </p>
              <p className="text-sm text-[var(--ink-secondary)]">
                No scheduled events match your active filters for this date.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {allEvents.map((ev) => {
                const meta = getCategoryMeta(ev.category);
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className="w-full text-left px-6 py-4 flex items-start gap-4 hover:bg-[var(--bg-paper-elevated)]/70 transition-colors cursor-pointer"
                    >
                      <div className="w-20 shrink-0 pt-0.5 text-xs font-mono-data text-[var(--ink-muted)] tabular-nums">
                        {ev.startTime ? formatTime12Hour(ev.startTime) : 'All day'}
                      </div>
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: ev.isOverdue ? 'var(--accent-rust)' : meta.accentVar }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${
                            ev.status === 'completed'
                              ? 'line-through text-[var(--ink-muted)]'
                              : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {ev.title}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                          {ev.categoryLabel} ·{' '}
                          <span
                            className={
                              ev.isOverdue
                                ? 'text-[var(--accent-rust)] font-medium'
                                : ev.status === 'completed'
                                  ? 'text-[var(--accent-olive)]'
                                  : ''
                            }
                          >
                            {ev.statusLabel}
                          </span>
                          {ev.description ? ` · ${ev.description}` : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Honest reminder limitations note */}
      <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
        <strong>Reminder note:</strong> Browser notifications are checked inside one shared loop for medications and personal calendar events (preventing duplicate alerts), and fire only while this notebook tab remains open with notification permission granted. Background push notifications require a server push service / native PWA setup, which is not configured in this build.
      </p>

      <PersonalEventModal
        open={eventModalOpen}
        defaultDateKey={defaultModalDate}
        editingEvent={editingPersonal}
        onClose={() => setEventModalOpen(false)}
        onSave={handleSavePersonal}
        onDelete={handleDeletePersonalById}
      />

      <EventDetailModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onNavigate={onNavigate}
        onEditPersonal={(ev) => {
          setEditingPersonal(ev);
          setDefaultModalDate(ev.dateKey);
          setEventModalOpen(true);
        }}
        onTogglePersonalComplete={(ev) =>
          toggleCalendarEventCompleted(uid, ev.id, !ev.completed)
        }
        onReschedulePersonal={(ev, nextDateKey) =>
          rescheduleCalendarEvent(uid, ev.id, nextDateKey, ev.startTime, ev.endTime)
        }
        onDeletePersonal={(ev) => deleteCalendarEvent(uid, ev.id)}
      />
    </div>
  );
}
