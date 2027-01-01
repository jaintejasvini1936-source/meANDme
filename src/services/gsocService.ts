import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { taskDocRef } from './notebookService';
import {
  SUGGESTED_MILESTONES,
  type GsocContribution,
  type GsocContributionStatus,
  type GsocLearningLog,
  type GsocMilestone,
  type GsocOrganisation,
  type GsocOrgStatus,
  type GsocProposal,
  type GsocProposalStatus,
  type GsocRoadmapDraft,
  type GsocTask,
  type GsocTaskSource,
  type ScheduleAssignment,
} from '../types/gsoc';
import type { TaskDraftInput, TaskItem, TaskPriority } from '../types/notebook';

function genId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
  return `${prefix}_${rand}`;
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

function cleanStr(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function cleanDate(val: string): string {
  const t = (val ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

export function syncedMyDayTaskId(gsocTaskId: string): string {
  // Deterministic doc ID guarantees zero duplicate synced tasks in My Day
  const stripped = gsocTaskId.replace(/^gsoc_/, '');
  return `gsoc_${stripped}`.slice(0, 128);
}

// Collection & Document Refs
export const gsocRoadmapsCol = (uid: string) => collection(db, 'users', uid, 'gsocRoadmaps');
export const gsocTasksCol = (uid: string) => collection(db, 'users', uid, 'gsocTasks');
export const gsocLearningLogsCol = (uid: string) => collection(db, 'users', uid, 'gsocLearningLogs');
export const gsocContributionsCol = (uid: string) => collection(db, 'users', uid, 'gsocContributions');
export const gsocOrganisationsCol = (uid: string) => collection(db, 'users', uid, 'gsocOrganisations');
export const gsocProposalsCol = (uid: string) => collection(db, 'users', uid, 'gsocProposals');
export const gsocMilestonesCol = (uid: string) => collection(db, 'users', uid, 'gsocMilestones');

export const gsocRoadmapRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocRoadmaps', id);
export const gsocTaskRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocTasks', id);
export const gsocLearningLogRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocLearningLogs', id);
export const gsocContributionRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocContributions', id);
export const gsocOrganisationRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocOrganisations', id);
export const gsocProposalRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocProposals', id);
export const gsocMilestoneRef = (uid: string, id: string) => doc(db, 'users', uid, 'gsocMilestones', id);

// ---------- 1. PDF Roadmaps ----------

export async function saveConfirmedRoadmap(
  uid: string,
  draft: GsocRoadmapDraft,
  importTasksToPlanner: boolean,
  syncImportedToMyDay: boolean
): Promise<{ roadmapId: string; tasksCreated: number }> {
  const roadmapId = genId('rmap');
  const path = `users/${uid}/gsocRoadmaps/${roadmapId}`;

  const safeWeeks = draft.originalWeeks.slice(0, 24).map((w, idx) => ({
    weekNumber: clampInt(w.weekNumber || idx + 1, 1, 52),
    title: cleanStr(w.title || `Week ${idx + 1}`, 160),
    startDate: cleanDate(w.startDate),
    endDate: cleanDate(w.endDate),
    topics: (w.topics || []).slice(0, 20).map((t) => cleanStr(t, 160)).filter(Boolean),
    deliverables: (w.deliverables || []).slice(0, 20).map((d) => cleanStr(d, 200)).filter(Boolean),
    milestones: (w.milestones || []).slice(0, 15).map((m) => cleanStr(m, 200)).filter(Boolean),
    tasks: (w.tasks || []).slice(0, 30).map((t) => ({
      title: cleanStr(t.title, 160),
      topic: cleanStr(t.topic, 120),
      notes: cleanStr(t.notes, 800),
      priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
      dueDate: cleanDate(t.dueDate),
      estimatedMinutes: clampInt(t.estimatedMinutes || 60, 0, 720),
    })).filter((t) => t.title.length > 0),
  }));

  const safeSuggestions = draft.aiSuggestions.slice(0, 30).map((s) => ({
    weekNumber: clampInt(s.weekNumber || 1, 1, 52),
    suggestion: cleanStr(s.suggestion, 400),
    rationale: cleanStr(s.rationale, 500),
  })).filter((s) => s.suggestion.length > 0);

  const safeWarnings = draft.warnings.slice(0, 20).map((w) => cleanStr(w, 400)).filter(Boolean);

  try {
    const batch = writeBatch(db);
    batch.set(gsocRoadmapRef(uid, roadmapId), {
      ownerId: uid,
      fileName: cleanStr(draft.fileName || 'gsoc-roadmap.pdf', 160),
      prepStart: cleanDate(draft.prepStart) || '2027-01-07',
      prepEnd: cleanDate(draft.prepEnd) || '2027-03-30',
      documentSummary: cleanStr(draft.documentSummary, 2000),
      warnings: safeWarnings,
      originalWeeks: safeWeeks,
      aiSuggestions: safeSuggestions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let tasksCreated = 0;
    if (importTasksToPlanner) {
      for (const week of safeWeeks) {
        for (const t of week.tasks) {
          const gTaskId = genId('gtask');
          const due = t.dueDate || week.startDate || '';
          const shouldSync = Boolean(syncImportedToMyDay && due);
          batch.set(gsocTaskRef(uid, gTaskId), {
            ownerId: uid,
            roadmapId,
            weekNumber: week.weekNumber,
            weekTitle: week.title,
            title: t.title,
            topic: t.topic,
            notes: t.notes,
            priority: t.priority,
            dueDate: due,
            estimatedMinutes: t.estimatedMinutes,
            actualMinutes: 0,
            completed: false,
            completedAt: null,
            source: 'pdf' as GsocTaskSource,
            syncedToMyDay: shouldSync,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (shouldSync) {
            const myDayId = syncedMyDayTaskId(gTaskId);
            batch.set(taskDocRef(uid, myDayId), {
              ownerId: uid,
              title: t.title,
              notes: cleanStr(t.notes || (t.topic ? `GSoC topic: ${t.topic}` : ''), 2000),
              priority: t.priority,
              isTopPriority: false,
              category: 'GSoC 2027',
              dueDate: due,
              reminderTime: '',
              recurrence: 'none',
              completed: false,
              completedAt: null,
              isSample: false,
              gsocTaskId: gTaskId,
              estimatedMinutes: t.estimatedMinutes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          tasksCreated += 1;
        }
      }
    }

    await batch.commit();
    return { roadmapId, tasksCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGsocRoadmap(uid: string, roadmapId: string): Promise<void> {
  const path = `users/${uid}/gsocRoadmaps/${roadmapId}`;
  try {
    await deleteDoc(gsocRoadmapRef(uid, roadmapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- 2. GSoC Planner Tasks & Two-Way My Day Sync ----------

export interface GsocTaskDraft {
  roadmapId?: string;
  weekNumber: number;
  weekTitle: string;
  title: string;
  topic: string;
  notes: string;
  priority: TaskPriority;
  dueDate: string;
  estimatedMinutes: number;
  actualMinutes: number;
  source?: GsocTaskSource;
  syncToMyDay?: boolean;
}

export async function createGsocTask(uid: string, draft: GsocTaskDraft): Promise<string> {
  const title = cleanStr(draft.title, 160);
  if (!title) throw new Error('Task title is required.');
  const taskId = genId('gtask');
  const path = `users/${uid}/gsocTasks/${taskId}`;
  const due = cleanDate(draft.dueDate);
  const est = clampInt(draft.estimatedMinutes, 0, 1440);
  const shouldSync = Boolean(draft.syncToMyDay);

  try {
    const batch = writeBatch(db);
    batch.set(gsocTaskRef(uid, taskId), {
      ownerId: uid,
      roadmapId: cleanStr(draft.roadmapId || '', 128),
      weekNumber: clampInt(draft.weekNumber, 0, 52),
      weekTitle: cleanStr(draft.weekTitle, 160),
      title,
      topic: cleanStr(draft.topic, 120),
      notes: cleanStr(draft.notes, 2000),
      priority: draft.priority,
      dueDate: due,
      estimatedMinutes: est,
      actualMinutes: clampInt(draft.actualMinutes, 0, 1440),
      completed: false,
      completedAt: null,
      source: draft.source || 'manual',
      syncedToMyDay: shouldSync,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (shouldSync) {
      batch.set(taskDocRef(uid, syncedMyDayTaskId(taskId)), {
        ownerId: uid,
        title,
        notes: cleanStr(draft.notes || (draft.topic ? `Topic: ${draft.topic}` : ''), 2000),
        priority: draft.priority,
        isTopPriority: false,
        category: 'GSoC 2027',
        dueDate: due,
        reminderTime: '',
        recurrence: 'none',
        completed: false,
        completedAt: null,
        isSample: false,
        gsocTaskId: taskId,
        estimatedMinutes: est,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGsocTask(uid: string, task: GsocTask, draft: GsocTaskDraft): Promise<void> {
  const title = cleanStr(draft.title, 160);
  if (!title) throw new Error('Task title is required.');
  const path = `users/${uid}/gsocTasks/${task.id}`;
  const due = cleanDate(draft.dueDate);
  const est = clampInt(draft.estimatedMinutes, 0, 1440);
  const notes = cleanStr(draft.notes, 2000);

  try {
    const batch = writeBatch(db);
    batch.update(gsocTaskRef(uid, task.id), {
      weekNumber: clampInt(draft.weekNumber, 0, 52),
      weekTitle: cleanStr(draft.weekTitle, 160),
      title,
      topic: cleanStr(draft.topic, 120),
      notes,
      priority: draft.priority,
      dueDate: due,
      estimatedMinutes: est,
      actualMinutes: clampInt(draft.actualMinutes, 0, 1440),
      updatedAt: serverTimestamp(),
    });

    if (task.syncedToMyDay) {
      const mdRef = taskDocRef(uid, syncedMyDayTaskId(task.id));
      const mdSnap = await getDoc(mdRef);
      if (mdSnap.exists()) {
        batch.update(mdRef, {
          title,
          notes,
          priority: draft.priority,
          dueDate: due,
          estimatedMinutes: est,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleGsocTaskCompleted(
  uid: string,
  task: GsocTask,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/gsocTasks/${task.id}`;
  try {
    const batch = writeBatch(db);
    const ts = completed ? serverTimestamp() : null;
    batch.update(gsocTaskRef(uid, task.id), {
      completed,
      completedAt: ts,
      updatedAt: serverTimestamp(),
    });

    if (task.syncedToMyDay) {
      const mdRef = taskDocRef(uid, syncedMyDayTaskId(task.id));
      const mdSnap = await getDoc(mdRef);
      if (mdSnap.exists()) {
        batch.update(mdRef, {
          completed,
          completedAt: ts,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setGsocTaskSyncToMyDay(
  uid: string,
  task: GsocTask,
  sync: boolean
): Promise<void> {
  const path = `users/${uid}/gsocTasks/${task.id}`;
  const mdRef = taskDocRef(uid, syncedMyDayTaskId(task.id));
  try {
    const batch = writeBatch(db);
    batch.update(gsocTaskRef(uid, task.id), {
      syncedToMyDay: sync,
      updatedAt: serverTimestamp(),
    });

    const mdSnap = await getDoc(mdRef);
    if (sync) {
      if (mdSnap.exists()) {
        batch.update(mdRef, {
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          dueDate: task.dueDate,
          estimatedMinutes: task.estimatedMinutes,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(mdRef, {
          ownerId: uid,
          title: task.title,
          notes: task.notes,
          priority: task.priority,
          isTopPriority: false,
          category: 'GSoC 2027',
          dueDate: task.dueDate,
          reminderTime: '',
          recurrence: 'none',
          completed: task.completed,
          completedAt: task.completed ? serverTimestamp() : null,
          isSample: false,
          gsocTaskId: task.id,
          estimatedMinutes: task.estimatedMinutes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (mdSnap.exists()) {
      batch.delete(mdRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function applyScheduleProposal(
  uid: string,
  tasksById: Map<string, GsocTask>,
  assignments: ScheduleAssignment[]
): Promise<number> {
  const batch = writeBatch(db);
  let updated = 0;

  try {
    for (const a of assignments) {
      const task = tasksById.get(a.taskId);
      if (!task) continue;
      const newDate = cleanDate(a.proposedDate);
      if (!newDate) continue;
      const newEst = clampInt(a.proposedMinutes, 0, 1440);

      batch.update(gsocTaskRef(uid, task.id), {
        dueDate: newDate,
        estimatedMinutes: newEst,
        updatedAt: serverTimestamp(),
      });

      if (task.syncedToMyDay) {
        const mdRef = taskDocRef(uid, syncedMyDayTaskId(task.id));
        const mdSnap = await getDoc(mdRef);
        if (mdSnap.exists()) {
          batch.update(mdRef, {
            dueDate: newDate,
            estimatedMinutes: newEst,
            updatedAt: serverTimestamp(),
          });
        }
      }
      updated += 1;
    }

    if (updated > 0) {
      await batch.commit();
    }
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/gsocTasks`);
  }
}

export async function deleteGsocTask(uid: string, task: GsocTask): Promise<void> {
  const path = `users/${uid}/gsocTasks/${task.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(gsocTaskRef(uid, task.id));
    if (task.syncedToMyDay) {
      const mdRef = taskDocRef(uid, syncedMyDayTaskId(task.id));
      const mdSnap = await getDoc(mdRef);
      if (mdSnap.exists()) {
        batch.delete(mdRef);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Reverse Sync helpers called from My Day ----------

export async function toggleMyDayTaskWithGsocSync(
  uid: string,
  task: TaskItem,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${task.id}`;
  try {
    const batch = writeBatch(db);
    const ts = completed ? serverTimestamp() : null;
    batch.update(taskDocRef(uid, task.id), {
      completed,
      completedAt: ts,
      updatedAt: serverTimestamp(),
    });
    if (task.gsocTaskId) {
      const gRef = gsocTaskRef(uid, task.gsocTaskId);
      const gSnap = await getDoc(gRef);
      if (gSnap.exists()) {
        batch.update(gRef, {
          completed,
          completedAt: ts,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMyDayTaskWithGsocSync(
  uid: string,
  task: TaskItem,
  draft: TaskDraftInput
): Promise<void> {
  const path = `users/${uid}/tasks/${task.id}`;
  const title = cleanStr(draft.title, 160);
  if (!title) throw new Error('Task title is required.');
  const notes = cleanStr(draft.notes, 2000);
  const due = cleanDate(draft.dueDate);
  try {
    const batch = writeBatch(db);
    batch.update(taskDocRef(uid, task.id), {
      title,
      notes,
      priority: draft.priority,
      isTopPriority: Boolean(draft.isTopPriority),
      category: draft.category,
      dueDate: due,
      reminderTime: /^\d{2}:\d{2}$/.test(draft.reminderTime.trim()) ? draft.reminderTime.trim() : '',
      recurrence: draft.recurrence,
      updatedAt: serverTimestamp(),
    });
    if (task.gsocTaskId) {
      const gRef = gsocTaskRef(uid, task.gsocTaskId);
      const gSnap = await getDoc(gRef);
      if (gSnap.exists()) {
        const gData = gSnap.data() as GsocTask;
        batch.update(gRef, {
          weekNumber: gData.weekNumber,
          weekTitle: gData.weekTitle,
          title,
          topic: gData.topic,
          notes,
          priority: draft.priority,
          dueDate: due,
          estimatedMinutes: gData.estimatedMinutes,
          actualMinutes: gData.actualMinutes,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMyDayTaskWithGsocUnlink(uid: string, task: TaskItem): Promise<void> {
  const path = `users/${uid}/tasks/${task.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(taskDocRef(uid, task.id));
    if (task.gsocTaskId) {
      const gRef = gsocTaskRef(uid, task.gsocTaskId);
      const gSnap = await getDoc(gRef);
      if (gSnap.exists()) {
        batch.update(gRef, {
          syncedToMyDay: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- 3. Learning Tracker ----------

export type LearningLogDraft = Omit<GsocLearningLog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function saveLearningLog(uid: string, draft: LearningLogDraft, editingId?: string): Promise<void> {
  const topic = cleanStr(draft.topic, 160);
  const skill = cleanStr(draft.skill, 80);
  if (!topic || !skill) throw new Error('Topic and skill/technology are required.');
  const id = editingId || genId('log');
  const path = `users/${uid}/gsocLearningLogs/${id}`;
  const payload = {
    date: cleanDate(draft.date) || new Date().toISOString().slice(0, 10),
    topic,
    skill,
    resource: cleanStr(draft.resource, 300),
    minutesSpent: clampInt(draft.minutesSpent, 1, 1440),
    whatILearned: cleanStr(draft.whatILearned, 2000),
    practicalWork: cleanStr(draft.practicalWork, 2000),
    confidence: clampInt(draft.confidence, 1, 5),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editingId) {
      await updateDoc(gsocLearningLogRef(uid, id), payload);
    } else {
      await setDoc(gsocLearningLogRef(uid, id), { ownerId: uid, ...payload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteLearningLog(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(gsocLearningLogRef(uid, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/gsocLearningLogs/${id}`);
  }
}

// ---------- 4. GitHub & Open-Source Contributions ----------

export type ContributionDraft = {
  githubUsername: string;
  repo: string;
  organisation: string;
  issuesExplored: string;
  issuesAssigned: string;
  pullRequestTitle: string;
  prUrl: string;
  status: GsocContributionStatus;
  notes: string;
  date: string;
};

export async function saveContribution(uid: string, draft: ContributionDraft, editingId?: string): Promise<void> {
  const repo = cleanStr(draft.repo, 160);
  const organisation = cleanStr(draft.organisation, 120);
  if (!repo || !organisation) throw new Error('Repository and organisation are required.');
  const id = editingId || genId('gh');
  const path = `users/${uid}/gsocContributions/${id}`;
  const payload = {
    githubUsername: cleanStr(draft.githubUsername, 80),
    repo,
    organisation,
    issuesExplored: cleanStr(draft.issuesExplored, 500),
    issuesAssigned: cleanStr(draft.issuesAssigned, 500),
    pullRequestTitle: cleanStr(draft.pullRequestTitle, 200),
    prUrl: cleanStr(draft.prUrl, 500),
    status: draft.status,
    notes: cleanStr(draft.notes, 2000),
    date: cleanDate(draft.date) || new Date().toISOString().slice(0, 10),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editingId) {
      await updateDoc(gsocContributionRef(uid, id), payload);
    } else {
      await setDoc(gsocContributionRef(uid, id), { ownerId: uid, ...payload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteContribution(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(gsocContributionRef(uid, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/gsocContributions/${id}`);
  }
}

// ---------- 5. Organisation Research ----------

export type OrganisationDraft = {
  name: string;
  website: string;
  githubUrl: string;
  languages: string;
  projects: string;
  guidelines: string;
  channels: string;
  communityActivity: string;
  potentialMentors: string;
  observations: string;
  status: GsocOrgStatus;
  isFavourite: boolean;
};

export async function saveOrganisation(uid: string, draft: OrganisationDraft, editingId?: string): Promise<void> {
  const name = cleanStr(draft.name, 120);
  if (!name) throw new Error('Organisation name is required.');
  const id = editingId || genId('org');
  const path = `users/${uid}/gsocOrganisations/${id}`;
  const payload = {
    name,
    website: cleanStr(draft.website, 400),
    githubUrl: cleanStr(draft.githubUrl, 400),
    languages: cleanStr(draft.languages, 300),
    projects: cleanStr(draft.projects, 1500),
    guidelines: cleanStr(draft.guidelines, 1500),
    channels: cleanStr(draft.channels, 400),
    communityActivity: cleanStr(draft.communityActivity, 500),
    potentialMentors: cleanStr(draft.potentialMentors, 500),
    observations: cleanStr(draft.observations, 2000),
    status: draft.status,
    isFavourite: Boolean(draft.isFavourite),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editingId) {
      await updateDoc(gsocOrganisationRef(uid, id), payload);
    } else {
      await setDoc(gsocOrganisationRef(uid, id), { ownerId: uid, ...payload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleOrganisationFavourite(uid: string, id: string, isFavourite: boolean): Promise<void> {
  try {
    await updateDoc(gsocOrganisationRef(uid, id), { isFavourite, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/gsocOrganisations/${id}`);
  }
}

export async function deleteOrganisation(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(gsocOrganisationRef(uid, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/gsocOrganisations/${id}`);
  }
}

// ---------- 6. Proposal Workspace ----------

export type ProposalDraft = {
  title: string;
  organisation: string;
  problemStatement: string;
  proposedSolution: string;
  technicalApproach: string;
  deliverables: string;
  timeline: string;
  skillsRequired: string;
  communicationNotes: string;
  feedback: string;
  draftProgress: number;
  checklistDone: string[];
  status: Exclude<GsocProposalStatus, 'submitted'>;
};

export async function saveProposal(uid: string, draft: ProposalDraft, editingId?: string): Promise<string> {
  const title = cleanStr(draft.title, 180);
  if (!title) throw new Error('Proposal title is required.');
  const id = editingId || genId('prop');
  const path = `users/${uid}/gsocProposals/${id}`;
  const payload = {
    title,
    organisation: cleanStr(draft.organisation, 120),
    problemStatement: cleanStr(draft.problemStatement, 4000),
    proposedSolution: cleanStr(draft.proposedSolution, 4000),
    technicalApproach: cleanStr(draft.technicalApproach, 5000),
    deliverables: cleanStr(draft.deliverables, 3000),
    timeline: cleanStr(draft.timeline, 4000),
    skillsRequired: cleanStr(draft.skillsRequired, 1000),
    communicationNotes: cleanStr(draft.communicationNotes, 2500),
    feedback: cleanStr(draft.feedback, 2500),
    draftProgress: clampInt(draft.draftProgress, 0, 100),
    checklistDone: draft.checklistDone.slice(0, 20).map((s) => cleanStr(s, 180)),
    status: draft.status,
    updatedAt: serverTimestamp(),
  };
  try {
    if (editingId) {
      await updateDoc(gsocProposalRef(uid, id), payload);
    } else {
      await setDoc(gsocProposalRef(uid, id), {
        ownerId: uid,
        ...payload,
        submittedAt: null,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setProposalSubmittedExplicitly(
  uid: string,
  proposalId: string,
  submitted: boolean
): Promise<void> {
  const path = `users/${uid}/gsocProposals/${proposalId}`;
  try {
    await updateDoc(gsocProposalRef(uid, proposalId), {
      status: submitted ? 'submitted' : 'ready',
      submittedAt: submitted ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProposal(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(gsocProposalRef(uid, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/gsocProposals/${id}`);
  }
}

// ---------- 7. Milestones ----------

export async function loadSuggestedMilestones(uid: string): Promise<number> {
  const batch = writeBatch(db);
  let added = 0;
  try {
    for (let i = 0; i < SUGGESTED_MILESTONES.length; i++) {
      const m = SUGGESTED_MILESTONES[i];
      const id = `ms_suggested_${i + 1}`;
      const snap = await getDoc(gsocMilestoneRef(uid, id));
      if (snap.exists()) continue;
      batch.set(gsocMilestoneRef(uid, id), {
        ownerId: uid,
        title: m.title,
        category: m.category,
        targetDate: '',
        completed: false,
        completedAt: null,
        notes: '',
        isSuggested: true,
        sortOrder: i,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      added += 1;
    }
    if (added > 0) await batch.commit();
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/gsocMilestones`);
  }
}

export async function saveMilestone(
  uid: string,
  draft: { title: string; category: string; targetDate: string; notes: string; sortOrder: number },
  editingId?: string
): Promise<void> {
  const title = cleanStr(draft.title, 160);
  if (!title) throw new Error('Milestone title is required.');
  const id = editingId || genId('ms');
  const path = `users/${uid}/gsocMilestones/${id}`;
  const payload = {
    title,
    category: cleanStr(draft.category, 60) || 'Custom',
    targetDate: cleanDate(draft.targetDate),
    notes: cleanStr(draft.notes, 1000),
    sortOrder: clampInt(draft.sortOrder, 0, 500),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editingId) {
      await updateDoc(gsocMilestoneRef(uid, id), payload);
    } else {
      await setDoc(gsocMilestoneRef(uid, id), {
        ownerId: uid,
        ...payload,
        completed: false,
        completedAt: null,
        isSuggested: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleMilestoneCompleted(uid: string, id: string, completed: boolean): Promise<void> {
  try {
    await updateDoc(gsocMilestoneRef(uid, id), {
      completed,
      completedAt: completed ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/gsocMilestones/${id}`);
  }
}

export async function deleteMilestone(uid: string, id: string): Promise<void> {
  try {
    await deleteDoc(gsocMilestoneRef(uid, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/gsocMilestones/${id}`);
  }
}

// Unused import guards for type re-exports
export type { GsocOrganisation, GsocProposal, GsocMilestone, GsocContribution };
