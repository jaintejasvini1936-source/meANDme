import { useCallback, useEffect, useMemo, useState } from 'react';
import { limit, onSnapshot, query, where } from 'firebase/firestore';
import { Menu } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MoodModal } from './components/MoodModal';
import { MyDayView } from './components/MyDayView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SignInCover } from './components/SignInCover';
import { StepsModal } from './components/StepsModal';
import { TaskModal } from './components/TaskModal';
import { UpcomingModuleView } from './components/UpcomingModuleView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { getLocalDateKey } from './lib/dateUtils';
import { getFriendlyErrorMessage, handleFirestoreError, OperationType } from './lib/firebase';
import {
  checkinDocRef,
  createTask,
  deleteTask,
  loadSampleNotebookEntries,
  saveDailySteps,
  saveDailyWater,
  saveMorningMood,
  tasksCollectionRef,
  toggleTaskCompleted,
  toggleTaskTopPriority,
  updateTaskDetails,
} from './services/notebookService';
import {
  NAV_ITEMS,
  type DailyCheckin,
  type MoodOption,
  type NavSectionId,
  type TaskDraftInput,
  type TaskItem,
} from './types/notebook';

function NotebookWorkspace() {
  const { user, profile, authReady } = useAuth();
  const [activeSection, setActiveSection] = useState<NavSectionId>('my-day');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [todayCheckin, setTodayCheckin] = useState<DailyCheckin | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [defaultTopPriority, setDefaultTopPriority] = useState(false);
  const [moodModalOpen, setMoodModalOpen] = useState(false);
  const [stepsModalOpen, setStepsModalOpen] = useState(false);

  const todayKey = useMemo(
    () => getLocalDateKey(new Date(), profile?.timezone),
    [profile?.timezone]
  );

  const uid = user?.uid ?? null;

  // Live tasks listener (bounded & owner-scoped to satisfy hardened rules)
  useEffect(() => {
    if (!authReady || !uid) {
      setTasks([]);
      setTasksLoading(false);
      return;
    }
    setTasksLoading(true);
    const path = `users/${uid}/tasks`;
    const q = query(tasksCollectionRef(uid), where('ownerId', '==', uid), limit(200));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items: TaskItem[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<TaskItem, 'id'>),
        }));
        setTasks(items);
        setTasksLoading(false);
      },
      (error) => {
        setTasksLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Live today's check-in listener (mood + water + steps)
  useEffect(() => {
    if (!authReady || !uid) {
      setTodayCheckin(null);
      return;
    }
    const path = `users/${uid}/dailyCheckins/${todayKey}`;
    const unsub = onSnapshot(
      checkinDocRef(uid, todayKey),
      (snap) => {
        setTodayCheckin(snap.exists() ? (snap.data() as DailyCheckin) : null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
    return unsub;
  }, [authReady, uid, todayKey]);

  const handleOpenNewTask = useCallback((options?: { defaultTopPriority?: boolean }) => {
    setEditingTask(null);
    setDefaultTopPriority(Boolean(options?.defaultTopPriority));
    setTaskModalOpen(true);
  }, []);

  const handleEditTask = useCallback((task: TaskItem) => {
    setEditingTask(task);
    setDefaultTopPriority(false);
    setTaskModalOpen(true);
  }, []);

  const handleSaveTask = useCallback(
    async (draft: TaskDraftInput, editingId?: string) => {
      if (!uid) return;
      setActionError(null);
      if (editingId) {
        await updateTaskDetails(uid, editingId, draft);
      } else {
        await createTask(uid, draft);
      }
    },
    [uid]
  );

  const handleToggleComplete = useCallback(
    async (task: TaskItem) => {
      if (!uid) return;
      setActionError(null);
      try {
        await toggleTaskCompleted(uid, task.id, !task.completed);
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid]
  );

  const handleToggleTopPriority = useCallback(
    async (task: TaskItem) => {
      if (!uid) return;
      setActionError(null);
      try {
        await toggleTaskTopPriority(uid, task.id, !task.isTopPriority);
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid]
  );

  const handleDeleteTask = useCallback(
    async (task: TaskItem) => {
      if (!uid) return;
      setActionError(null);
      try {
        await deleteTask(uid, task.id);
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid]
  );

  const handleScheduleNextOccurrence = useCallback(
    async (task: TaskItem, nextDateKey: string) => {
      if (!uid) return;
      setActionError(null);
      try {
        await createTask(uid, {
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          isTopPriority: false,
          category: task.category,
          dueDate: nextDateKey,
          reminderTime: task.reminderTime,
          recurrence: task.recurrence,
        });
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid]
  );

  const handleSaveMood = useCallback(
    async (data: { mood: MoodOption; moodNote: string; energyLevel: number }) => {
      if (!uid) return;
      setActionError(null);
      await saveMorningMood(uid, todayKey, todayCheckin, data);
    },
    [uid, todayKey, todayCheckin]
  );

  const handleAdjustWater = useCallback(
    async (delta: number) => {
      if (!uid) return;
      setActionError(null);
      const next = Math.max(0, (todayCheckin?.waterGlasses ?? 0) + delta);
      try {
        await saveDailyWater(uid, todayKey, todayCheckin, next);
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid, todayKey, todayCheckin]
  );

  const handleSaveSteps = useCallback(
    async (steps: number) => {
      if (!uid) return;
      setActionError(null);
      await saveDailySteps(uid, todayKey, todayCheckin, steps);
    },
    [uid, todayKey, todayCheckin]
  );

  const handleLoadSampleData = useCallback(async () => {
    if (!uid) return;
    setSampleBusy(true);
    setActionError(null);
    try {
      await loadSampleNotebookEntries(uid, todayKey);
    } catch (err) {
      setActionError(getFriendlyErrorMessage(err));
    } finally {
      setSampleBusy(false);
    }
  }, [uid, todayKey]);

  const pendingTodayCount = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey && !t.completed).length,
    [tasks, todayKey]
  );
  const currentTopCount = useMemo(
    () => tasks.filter((t) => t.isTopPriority).length,
    [tasks]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-parchment)] text-[var(--ink-secondary)]">
        <div className="text-center space-y-2">
          <p className="font-serif-display text-3xl text-[var(--ink-primary)]">meandme.</p>
          <p className="text-xs text-[var(--ink-muted)]">Opening your notebook…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInCover />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[var(--bg-parchment)] text-[var(--ink-primary)] relative">
      <div className="paper-grain-layer fixed inset-0 z-0" aria-hidden="true" />

      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingTodayCount={pendingTodayCount}
      />

      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Compact mobile top bar (single-line, well under 15% viewport height) */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-4 px-4 h-14 bg-[var(--bg-paper)]/95 backdrop-blur-sm border-b border-[var(--border-beige)]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="w-10 h-10 -ml-1 inline-flex items-center justify-center rounded-lg text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-serif-display text-lg font-medium text-[var(--ink-primary)] truncate whitespace-nowrap">
            {currentNav.label}
          </span>
          <button
            type="button"
            onClick={() => handleOpenNewTask()}
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-coffee)] text-[#FFFDF8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add task
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10">
          {actionError && (
            <div
              role="alert"
              className="mb-6 p-3.5 rounded-lg bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-sm text-[var(--accent-rust)] flex items-start justify-between gap-3"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-xs font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeSection === 'my-day' && (
            <MyDayView
              profile={profile}
              todayKey={todayKey}
              tasks={tasks}
              tasksLoading={tasksLoading}
              todayCheckin={todayCheckin}
              onOpenNewTask={handleOpenNewTask}
              onEditTask={handleEditTask}
              onToggleComplete={handleToggleComplete}
              onToggleTopPriority={handleToggleTopPriority}
              onDeleteTask={handleDeleteTask}
              onScheduleNextOccurrence={handleScheduleNextOccurrence}
              onOpenMoodModal={() => setMoodModalOpen(true)}
              onOpenStepsModal={() => setStepsModalOpen(true)}
              onAdjustWater={handleAdjustWater}
              onNavigate={setActiveSection}
              onLoadSampleData={handleLoadSampleData}
              sampleBusy={sampleBusy}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              todayKey={todayKey}
              tasks={tasks}
              todayCheckin={todayCheckin}
            />
          )}

          {activeSection !== 'my-day' && activeSection !== 'settings' && (
            <UpcomingModuleView
              sectionId={activeSection}
              onBackToMyDay={() => setActiveSection('my-day')}
              profile={profile}
              tasks={tasks}
              todayCheckin={todayCheckin}
            />
          )}
        </main>
      </div>

      {/* Phase 1 Modals */}
      <TaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
        editingTask={editingTask}
        defaultDueDate={todayKey}
        defaultTopPriority={defaultTopPriority}
        currentTopCount={currentTopCount}
      />
      <MoodModal
        open={moodModalOpen}
        onClose={() => setMoodModalOpen(false)}
        checkin={todayCheckin}
        onSave={handleSaveMood}
      />
      <StepsModal
        open={stepsModalOpen}
        onClose={() => setStepsModalOpen(false)}
        currentSteps={todayCheckin?.steps ?? 0}
        onSave={handleSaveSteps}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NotebookWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
