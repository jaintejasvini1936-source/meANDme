import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { BookLock, CalendarDays, HeartPulse, Menu, NotebookPen, Target } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MyCalendarView } from './components/calendar/MyCalendarView';
import { MyDiaryView } from './components/diary/MyDiaryView';
import { MyEmotionsView } from './components/emotions/MyEmotionsView';
import { MyGoalsView } from './components/goals/MyGoalsView';
import { MyHealthView } from './components/health/MyHealthView';
import { MyMedicationsView } from './components/medications/MyMedicationsView';
import { MyProgressView } from './components/progress/MyProgressView';
import { MySkincareView } from './components/skincare/MySkincareView';
import { MonthColoursView } from './components/monthColours/MonthColoursView';
import { MoodModal } from './components/MoodModal';
import { MyDayView } from './components/MyDayView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SignInCover } from './components/SignInCover';
import { StepsModal } from './components/StepsModal';
import { TaskModal } from './components/TaskModal';
import { UpcomingModuleView } from './components/UpcomingModuleView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { getLocalDateKey } from './lib/dateUtils';
import { db, getFriendlyErrorMessage, handleFirestoreError, OperationType } from './lib/firebase';
import { evaluateDueReminders } from './lib/reminders';
import {
  deleteMyDayTaskWithGsocUnlink,
  toggleMyDayTaskWithGsocSync,
  updateMyDayTaskWithGsocSync,
} from './services/gsocService';
import {
  exerciseLogsCol,
  exercisePlansCol,
  saveExerciseLogForDate,
} from './services/healthService';
import {
  medicationDosesCol,
  medicationsCol,
  recordDoseAction,
} from './services/medicationService';
import {
  checkinDocRef,
  checkinsCollectionRef,
  createTask,
  deleteTask,
  loadSampleNotebookEntries,
  saveDailySteps,
  saveDailyWater,
  saveMorningMood,
  tasksCollectionRef,
  toggleTaskCompleted,
  toggleTaskTopPriority,
  updateProfileMoodColors,
  updateProfileReminderPreferences,
  updateTaskDetails,
} from './services/notebookService';
import {
  buildEffectiveChecklistEntries,
  dateKeyToDayOfWeek,
  type ExerciseCompletionStatus,
  type ExerciseLog,
  type ExercisePlan,
} from './types/health';
import {
  buildScheduledDosesForDate,
  getLocalTimeHHMM,
  type DoseStatus,
  type Medication,
  type MedicationDose,
} from './types/medications';
import { saveSkincareRoutineLog } from './services/skincareService';
import {
  getRoutineLogId,
  type SkincareRoutine,
  type SkincareRoutineLog,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepResult,
  type SkincareStepStatus,
} from './types/skincare';
import type { PersonalCalendarEvent } from './types/calendar';
import type { EmotionCheckin } from './types/emotions';
import type {
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocProposal,
  GsocTask,
} from './types/gsoc';
import {
  DEFAULT_REMINDER_PREFERENCES,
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
  const [checkins, setCheckins] = useState<DailyCheckin[]>([]);
  const [exercisePlans, setExercisePlans] = useState<ExercisePlan[]>([]);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>([]);
  const [healthLoading, setHealthLoading] = useState(true);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [medicationDoses, setMedicationDoses] = useState<MedicationDose[]>([]);
  const [medsLoading, setMedsLoading] = useState(true);
  const [skincareRoutines, setSkincareRoutines] = useState<
    Partial<Record<SkincareRoutineType, SkincareRoutine>>
  >({});
  const [skincareRoutineLogs, setSkincareRoutineLogs] = useState<SkincareRoutineLog[]>([]);
  const [emotionCheckins, setEmotionCheckins] = useState<EmotionCheckin[]>([]);
  // Privacy boundary: App.tsx tracks ONLY dateKey existence strings for My Day, never ciphertext or content.
  const [diaryDateKeys, setDiaryDateKeys] = useState<Set<string>>(() => new Set());
  const [calendarEvents, setCalendarEvents] = useState<PersonalCalendarEvent[]>([]);
  // Lazy shared GSoC records loaded only once when user visits My Calendar or My Progress
  const [needsGsocSummary, setNeedsGsocSummary] = useState(false);
  const [gsocSummaryLoading, setGsocSummaryLoading] = useState(false);
  const [gsocTasks, setGsocTasks] = useState<GsocTask[]>([]);
  const [gsocMilestones, setGsocMilestones] = useState<GsocMilestone[]>([]);
  const [gsocLearningLogs, setGsocLearningLogs] = useState<GsocLearningLog[]>([]);
  const [gsocContributions, setGsocContributions] = useState<GsocContribution[]>([]);
  const [gsocProposals, setGsocProposals] = useState<GsocProposal[]>([]);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('meandme_med_browser_notif') === 'true';
    } catch {
      return false;
    }
  });
  const notifiedDoseKeysRef = useRef<Set<string>>(new Set());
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

  // Live bounded listeners for Phase 3 My Health (shared with My Day)
  useEffect(() => {
    if (!authReady || !uid) {
      setCheckins([]);
      setExercisePlans([]);
      setExerciseLogs([]);
      setHealthLoading(false);
      return;
    }
    setHealthLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 3) setHealthLoading(false);
    };

    const unsubs = [
      onSnapshot(
        query(checkinsCollectionRef(uid), where('ownerId', '==', uid), limit(366)),
        (snap) => {
          setCheckins(snap.docs.map((d) => d.data() as DailyCheckin));
          markReady();
        },
        (error) => {
          setHealthLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/dailyCheckins`);
        }
      ),
      onSnapshot(
        query(exercisePlansCol(uid), where('ownerId', '==', uid), limit(10)),
        (snap) => {
          setExercisePlans(snap.docs.map((d) => d.data() as ExercisePlan));
          markReady();
        },
        (error) => {
          setHealthLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/exercisePlans`);
        }
      ),
      onSnapshot(
        query(exerciseLogsCol(uid), where('ownerId', '==', uid), limit(366)),
        (snap) => {
          setExerciseLogs(snap.docs.map((d) => d.data() as ExerciseLog));
          markReady();
        },
        (error) => {
          setHealthLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/exerciseLogs`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  // Live bounded listeners for Phase 4 My Medications (shared with My Day)
  useEffect(() => {
    if (!authReady || !uid) {
      setMedications([]);
      setMedicationDoses([]);
      setMedsLoading(false);
      return;
    }
    setMedsLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 2) setMedsLoading(false);
    };

    const unsubs = [
      onSnapshot(
        query(medicationsCol(uid), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setMedications(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Medication, 'id'>) }))
          );
          markReady();
        },
        (error) => {
          setMedsLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/medications`);
        }
      ),
      onSnapshot(
        query(medicationDosesCol(uid), where('ownerId', '==', uid), limit(600)),
        (snap) => {
          setMedicationDoses(
            snap.docs.map((d) => ({
              id: d.id,
              isPersisted: true,
              ...(d.data() as Omit<MedicationDose, 'id' | 'isPersisted'>),
            }))
          );
          markReady();
        },
        (error) => {
          setMedsLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/medicationDoses`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  // Live bounded listeners for Phase 5 My Skincare routines & logs (shared with My Day)
  useEffect(() => {
    if (!authReady || !uid) {
      setSkincareRoutines({});
      setSkincareRoutineLogs([]);
      return;
    }

    const unsubs = [
      onSnapshot(
        query(collection(db, 'users', uid, 'skincareRoutines'), where('ownerId', '==', uid), limit(10)),
        (snap) => {
          const map: Partial<Record<SkincareRoutineType, SkincareRoutine>> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as Omit<SkincareRoutine, 'id'>;
            map[data.routineType] = { id: data.routineType, ...data };
          });
          setSkincareRoutines(map);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/skincareRoutines`);
        }
      ),
      onSnapshot(
        query(
          collection(db, 'users', uid, 'skincareRoutineLogs'),
          where('ownerId', '==', uid),
          limit(366)
        ),
        (snap) => {
          setSkincareRoutineLogs(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SkincareRoutineLog, 'id'>),
            }))
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/skincareRoutineLogs`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  // Live bounded listeners for Phase 6 My Emotions & date-only existence check for My Diary
  useEffect(() => {
    if (!authReady || !uid) {
      setEmotionCheckins([]);
      setDiaryDateKeys(new Set());
      return;
    }

    const unsubs = [
      onSnapshot(
        query(collection(db, 'users', uid, 'emotionCheckins'), where('ownerId', '==', uid), limit(740)),
        (snap) => {
          setEmotionCheckins(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<EmotionCheckin, 'id'>),
            }))
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/emotionCheckins`);
        }
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'diaryEntries'), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          const keys = new Set<string>();
          snap.docs.forEach((d) => {
            const rawDateKey = d.get('dateKey');
            if (typeof rawDateKey === 'string' && rawDateKey.length > 0) {
              keys.add(rawDateKey);
            }
          });
          setDiaryDateKeys(keys);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/diaryEntries`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  // Phase 7: Personal calendar events listener (reused by My Calendar & unified reminder loop)
  useEffect(() => {
    if (!authReady || !uid) {
      setCalendarEvents([]);
      return;
    }
    const q = query(
      collection(db, 'users', uid, 'calendarEvents'),
      where('ownerId', '==', uid),
      limit(200)
    );
    return onSnapshot(
      q,
      (snap) => {
        setCalendarEvents(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PersonalCalendarEvent, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/calendarEvents`);
      }
    );
  }, [authReady, uid]);

  // Activate shared GSoC listeners only once when visiting My Day, My Calendar, or My Progress
  useEffect(() => {
    if (
      activeSection === 'my-day' ||
      activeSection === 'my-calendar' ||
      activeSection === 'my-progress'
    ) {
      setNeedsGsocSummary(true);
    }
  }, [activeSection]);

  useEffect(() => {
    if (!authReady || !uid || !needsGsocSummary) {
      if (!uid) {
        setGsocTasks([]);
        setGsocMilestones([]);
        setGsocLearningLogs([]);
        setGsocContributions([]);
        setGsocProposals([]);
      }
      return;
    }
    setGsocSummaryLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 5) setGsocSummaryLoading(false);
    };

    const unsubs = [
      onSnapshot(
        query(collection(db, 'users', uid, 'gsocTasks'), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          setGsocTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocTask, 'id'>) })));
          markReady();
        },
        (error) => {
          setGsocSummaryLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/gsocTasks`);
        }
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'gsocMilestones'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setGsocMilestones(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocMilestone, 'id'>) }))
          );
          markReady();
        },
        (error) => {
          setGsocSummaryLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/gsocMilestones`);
        }
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'gsocLearningLogs'), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          setGsocLearningLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocLearningLog, 'id'>) }))
          );
          markReady();
        },
        (error) => {
          setGsocSummaryLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/gsocLearningLogs`);
        }
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'gsocContributions'), where('ownerId', '==', uid), limit(150)),
        (snap) => {
          setGsocContributions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocContribution, 'id'>) }))
          );
          markReady();
        },
        (error) => {
          setGsocSummaryLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/gsocContributions`);
        }
      ),
      onSnapshot(
        query(collection(db, 'users', uid, 'gsocProposals'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          setGsocProposals(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocProposal, 'id'>) }))
          );
          markReady();
        },
        (error) => {
          setGsocSummaryLoading(false);
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/gsocProposals`);
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, needsGsocSummary]);

  const effectiveReminderPrefs = useMemo(
    () => ({
      ...DEFAULT_REMINDER_PREFERENCES,
      ...(profile?.reminderPreferences ?? {}),
      browserEnabled:
        profile?.reminderPreferences?.browserEnabled ?? browserNotifEnabled,
    }),
    [profile?.reminderPreferences, browserNotifEnabled]
  );

  // Keep local state in sync when profile preference changes remotely
  useEffect(() => {
    if (typeof profile?.reminderPreferences?.browserEnabled === 'boolean') {
      setBrowserNotifEnabled(profile.reminderPreferences.browserEnabled);
      try {
        window.localStorage.setItem(
          'meandme_med_browser_notif',
          String(profile.reminderPreferences.browserEnabled)
        );
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [profile?.reminderPreferences?.browserEnabled]);

  const handleToggleBrowserNotif = useCallback(
    (enabled: boolean) => {
      setBrowserNotifEnabled(enabled);
      try {
        window.localStorage.setItem('meandme_med_browser_notif', String(enabled));
      } catch {
        // Ignore storage restrictions
      }
      if (uid) {
        void updateProfileReminderPreferences(uid, {
          ...effectiveReminderPrefs,
          browserEnabled: enabled,
        }).catch(() => {
          // Non-fatal; Settings view surfaces save errors directly
        });
      }
    },
    [uid, effectiveReminderPrefs]
  );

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
        const existing = tasks.find((t) => t.id === editingId);
        if (existing?.gsocTaskId) {
          await updateMyDayTaskWithGsocSync(uid, existing, draft);
        } else {
          await updateTaskDetails(uid, editingId, draft);
        }
      } else {
        await createTask(uid, draft);
      }
    },
    [uid, tasks]
  );

  const handleToggleComplete = useCallback(
    async (task: TaskItem) => {
      if (!uid) return;
      setActionError(null);
      try {
        if (task.gsocTaskId) {
          await toggleMyDayTaskWithGsocSync(uid, task, !task.completed);
        } else {
          await toggleTaskCompleted(uid, task.id, !task.completed);
        }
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
        if (task.gsocTaskId) {
          await deleteMyDayTaskWithGsocUnlink(uid, task);
        } else {
          await deleteTask(uid, task.id);
        }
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

  const todayDow = useMemo(() => dateKeyToDayOfWeek(todayKey), [todayKey]);
  const todayExercisePlan = useMemo(
    () => exercisePlans.find((p) => p.dayOfWeek === todayDow),
    [exercisePlans, todayDow]
  );
  const todayExerciseLog = useMemo(
    () => exerciseLogs.find((l) => l.dateKey === todayKey),
    [exerciseLogs, todayKey]
  );

  const handleUpdateTodayExerciseStatus = useCallback(
    async (exerciseId: string, status: ExerciseCompletionStatus) => {
      if (!uid) return;
      setActionError(null);
      const entries = buildEffectiveChecklistEntries(todayExercisePlan, todayExerciseLog);
      const next = entries.map((en) => {
        if (en.exerciseId !== exerciseId) return en;
        return {
          ...en,
          status,
          actualMinutes:
            status === 'completed' && en.actualMinutes === 0 ? en.plannedMinutes : en.actualMinutes,
          completedSets:
            status === 'completed' && en.completedSets === 0 ? en.plannedSets : en.completedSets,
          completedReps:
            status === 'completed' && !en.completedReps ? en.plannedReps : en.completedReps,
        };
      });
      try {
        await saveExerciseLogForDate(uid, todayKey, {
          isRestDay: todayExerciseLog ? todayExerciseLog.isRestDay : Boolean(todayExercisePlan?.isRestDay),
          entries: next,
          dayNotes: todayExerciseLog?.dayNotes ?? '',
        });
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid, todayKey, todayExercisePlan, todayExerciseLog]
  );

  const todayMedicationDoses = useMemo(
    () => (uid ? buildScheduledDosesForDate(uid, medications, medicationDoses, todayKey) : []),
    [uid, medications, medicationDoses, todayKey]
  );

  const handleMedicationDoseAction = useCallback(
    async (
      dose: MedicationDose,
      update: {
        status: DoseStatus;
        actualTakenTime?: string;
        reminderTime?: string;
        skipReason?: string;
        notes?: string;
      }
    ) => {
      if (!uid) return;
      setActionError(null);
      await recordDoseAction(uid, dose, update);
    },
    [uid]
  );

  const handleSkincareStepStatus = useCallback(
    async (
      routineType: SkincareRoutineType,
      step: SkincareRoutineStep,
      status: SkincareStepStatus
    ) => {
      if (!uid) return;
      setActionError(null);
      const log = skincareRoutineLogs.find((l) => l.id === getRoutineLogId(routineType, todayKey));
      const existing = log?.stepResults ?? [];
      const idx = existing.findIndex((r) => r.stepId === step.id);
      const base: SkincareStepResult =
        idx >= 0
          ? existing[idx]
          : {
              stepId: step.id,
              productId: step.productId,
              productName: step.productName,
              status: 'pending',
              usedProduct: false,
              notes: '',
            };
      const nextItem: SkincareStepResult = { ...base, status };
      const nextList =
        idx >= 0 ? existing.map((r, i) => (i === idx ? nextItem : r)) : [...existing, nextItem];
      try {
        await saveSkincareRoutineLog(
          uid,
          routineType,
          todayKey,
          nextList,
          log?.washDay ?? false,
          log?.observations ?? ''
        );
      } catch (err) {
        setActionError(getFriendlyErrorMessage(err));
      }
    },
    [uid, todayKey, skincareRoutineLogs]
  );

  // Unified central open-tab browser reminder loop (tasks, medications, calendar events, routines, emotions)
  useEffect(() => {
    if (
      !effectiveReminderPrefs.browserEnabled ||
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      return;
    }
    if (Notification.permission !== 'granted') return;

    const checkDue = () => {
      if (Notification.permission !== 'granted') return;
      const nowHHMM = getLocalTimeHHMM(new Date(), profile?.timezone);
      const dueItems = evaluateDueReminders(
        {
          todayKey,
          nowHHMM,
          prefs: effectiveReminderPrefs,
          tasks,
          todayMedicationDoses,
          calendarEvents,
          skincareRoutines,
          skincareRoutineLogs,
          emotionCheckins,
        },
        notifiedDoseKeysRef.current
      );

      for (const item of dueItems) {
        notifiedDoseKeysRef.current.add(item.dedupeKey);
        try {
          new Notification(item.title, { body: item.body });
        } catch {
          // Gracefully ignore browser notification dispatch failures
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(timer);
  }, [
    effectiveReminderPrefs,
    tasks,
    todayMedicationDoses,
    calendarEvents,
    skincareRoutines,
    skincareRoutineLogs,
    emotionCheckins,
    todayKey,
    profile?.timezone,
  ]);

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
  const todayMorningEmotionDone = useMemo(
    () => emotionCheckins.some((c) => c.dateKey === todayKey && c.slot === 'morning'),
    [emotionCheckins, todayKey]
  );
  const todayEveningEmotionDone = useMemo(
    () => emotionCheckins.some((c) => c.dateKey === todayKey && c.slot === 'evening'),
    [emotionCheckins, todayKey]
  );
  const todayDiaryEntryDone = diaryDateKeys.has(todayKey);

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
        <OfflineIndicator />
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-6 pb-24 lg:py-10">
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
              todayExercisePlan={todayExercisePlan}
              todayExerciseLog={todayExerciseLog}
              onUpdateTodayExerciseStatus={handleUpdateTodayExerciseStatus}
              todayMedicationDoses={todayMedicationDoses}
              onMedicationDoseAction={handleMedicationDoseAction}
              skincareRoutines={skincareRoutines}
              skincareRoutineLogs={skincareRoutineLogs}
              onSkincareStepStatus={handleSkincareStepStatus}
              todayMorningEmotionDone={todayMorningEmotionDone}
              todayEveningEmotionDone={todayEveningEmotionDone}
              todayDiaryEntryDone={todayDiaryEntryDone}
              gsocTasks={gsocTasks}
              gsocLearningLogs={gsocLearningLogs}
            />
          )}

          {activeSection === 'my-goals' && (
            <MyGoalsView uid={uid!} todayKey={todayKey} />
          )}

          {activeSection === 'my-health' && (
            <MyHealthView
              uid={uid!}
              todayKey={todayKey}
              profile={profile}
              checkins={checkins}
              exercisePlans={exercisePlans}
              exerciseLogs={exerciseLogs}
              healthLoading={healthLoading}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'my-medications' && (
            <MyMedicationsView
              uid={uid!}
              todayKey={todayKey}
              timeZone={profile?.timezone}
              medications={medications}
              persistedDoses={medicationDoses}
              loading={medsLoading}
              browserNotifEnabled={browserNotifEnabled}
              onToggleBrowserNotif={handleToggleBrowserNotif}
              onDoseAction={handleMedicationDoseAction}
            />
          )}

          {activeSection === 'my-skincare' && (
            <MySkincareView
              uid={uid!}
              todayKey={todayKey}
              timeZone={profile?.timezone}
              routines={skincareRoutines}
              routineLogs={skincareRoutineLogs}
            />
          )}

          {activeSection === 'my-emotions' && (
            <MyEmotionsView
              uid={uid!}
              todayKey={todayKey}
              timeZone={profile?.timezone}
              checkins={emotionCheckins}
            />
          )}

          {activeSection === 'my-diary' && (
            <MyDiaryView
              uid={uid!}
              todayKey={todayKey}
              timeZone={profile?.timezone}
            />
          )}

          {activeSection === 'my-calendar' && (
            <MyCalendarView
              uid={uid!}
              todayKey={todayKey}
              tasks={tasks}
              gsocTasks={gsocTasks}
              gsocMilestones={gsocMilestones}
              gsocLearningLogs={gsocLearningLogs}
              exercisePlans={exercisePlans}
              exerciseLogs={exerciseLogs}
              medications={medications}
              medicationDoses={medicationDoses}
              skincareRoutines={skincareRoutines}
              skincareRoutineLogs={skincareRoutineLogs}
              emotionCheckins={emotionCheckins}
              personalEvents={calendarEvents}
              loadingExtra={gsocSummaryLoading}
              browserNotifEnabled={effectiveReminderPrefs.browserEnabled}
              onToggleBrowserNotif={handleToggleBrowserNotif}
              onNavigate={setActiveSection}
              defaultViewMode={profile?.defaultCalendarView}
            />
          )}

          {activeSection === 'my-progress' && (
            <MyProgressView
              uid={uid!}
              todayKey={todayKey}
              profile={profile}
              tasks={tasks}
              checkins={checkins}
              exercisePlans={exercisePlans}
              exerciseLogs={exerciseLogs}
              medications={medications}
              medicationDoses={medicationDoses}
              skincareRoutines={skincareRoutines}
              skincareRoutineLogs={skincareRoutineLogs}
              emotionCheckins={emotionCheckins}
              gsocTasks={gsocTasks}
              gsocMilestones={gsocMilestones}
              gsocLearningLogs={gsocLearningLogs}
              gsocContributions={gsocContributions}
              gsocProposals={gsocProposals}
              diaryDateKeys={diaryDateKeys}
              loadingExtra={gsocSummaryLoading}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'month-in-colours' && (
            <MonthColoursView
              uid={uid!}
              todayKey={todayKey}
              profile={profile}
              checkins={checkins}
              emotionCheckins={emotionCheckins}
              exercisePlans={exercisePlans}
              exerciseLogs={exerciseLogs}
              medications={medications}
              medicationDoses={medicationDoses}
              skincareRoutines={skincareRoutines}
              skincareRoutineLogs={skincareRoutineLogs}
              onSaveMoodColors={async (nextColors) => {
                await updateProfileMoodColors(uid!, nextColors);
              }}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              todayKey={todayKey}
              tasks={tasks}
              todayCheckin={todayCheckin}
              browserNotifEnabled={effectiveReminderPrefs.browserEnabled}
              onToggleBrowserNotif={handleToggleBrowserNotif}
            />
          )}

          {activeSection !== 'my-day' &&
            activeSection !== 'my-goals' &&
            activeSection !== 'my-health' &&
            activeSection !== 'my-medications' &&
            activeSection !== 'my-skincare' &&
            activeSection !== 'my-emotions' &&
            activeSection !== 'my-diary' &&
            activeSection !== 'my-calendar' &&
            activeSection !== 'my-progress' &&
            activeSection !== 'month-in-colours' &&
            activeSection !== 'settings' && (
              <UpcomingModuleView
                sectionId={activeSection}
                onBackToMyDay={() => setActiveSection('my-day')}
                profile={profile}
                tasks={tasks}
                todayCheckin={todayCheckin}
              />
            )}
        </main>

        {/* Compact mobile bottom quick navigation */}
        <nav
          aria-label="Quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 px-2 bg-[var(--bg-paper)]/95 backdrop-blur-sm border-t border-[var(--border-beige)] grid grid-cols-5 items-center"
        >
          {(
            [
              { id: 'my-day', label: 'My Day', Icon: NotebookPen },
              { id: 'my-goals', label: 'Goals', Icon: Target },
              { id: 'my-health', label: 'Health', Icon: HeartPulse },
              { id: 'my-diary', label: 'Diary', Icon: BookLock },
              { id: 'my-calendar', label: 'Calendar', Icon: CalendarDays },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[var(--ink-primary)] bg-[var(--accent-coffee-soft)]/70'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.25 : 1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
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
