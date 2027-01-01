import { useEffect, useState } from 'react';
import { limit, onSnapshot, query, where } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firebase';
import { checkServerAiHealth } from '../../lib/gsocApi';
import {
  gsocContributionsCol,
  gsocLearningLogsCol,
  gsocMilestonesCol,
  gsocOrganisationsCol,
  gsocProposalsCol,
  gsocRoadmapsCol,
  gsocTasksCol,
} from '../../services/gsocService';
import type {
  GsocContribution,
  GsocLearningLog,
  GsocMilestone,
  GsocOrganisation,
  GsocProposal,
  GsocRoadmap,
  GsocSectionTab,
  GsocTask,
} from '../../types/gsoc';
import { GsocAssistantTab } from './GsocAssistantTab';
import { GsocGithubTab } from './GsocGithubTab';
import { GsocLearningTab } from './GsocLearningTab';
import { GsocMilestonesTab } from './GsocMilestonesTab';
import { GsocOrgsTab } from './GsocOrgsTab';
import { GsocOverviewTab } from './GsocOverviewTab';
import { GsocPlannerTab } from './GsocPlannerTab';
import { GsocProposalsTab } from './GsocProposalsTab';
import { GsocRoadmapTab } from './GsocRoadmapTab';

interface GsocCommandCentreProps {
  uid: string;
  todayKey: string;
}

const TABS: readonly { id: GsocSectionTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'roadmap', label: 'PDF Roadmap' },
  { id: 'planner', label: 'Planner' },
  { id: 'learning', label: 'Learning' },
  { id: 'github', label: 'GitHub' },
  { id: 'organisations', label: 'Organisations' },
  { id: 'proposals', label: 'Proposals' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'assistant', label: 'Assistant' },
];

export function GsocCommandCentre({ uid, todayKey }: GsocCommandCentreProps) {
  const [activeTab, setActiveTab] = useState<GsocSectionTab>('overview');
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  const [roadmaps, setRoadmaps] = useState<GsocRoadmap[]>([]);
  const [tasks, setTasks] = useState<GsocTask[]>([]);
  const [learningLogs, setLearningLogs] = useState<GsocLearningLog[]>([]);
  const [contributions, setContributions] = useState<GsocContribution[]>([]);
  const [organisations, setOrganisations] = useState<GsocOrganisation[]>([]);
  const [proposals, setProposals] = useState<GsocProposal[]>([]);
  const [milestones, setMilestones] = useState<GsocMilestone[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void checkServerAiHealth().then((info) => setGeminiConfigured(info.geminiConfigured));
  }, []);

  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 7) setLoading(false);
    };

    const unsubs = [
      onSnapshot(
        query(gsocRoadmapsCol(uid), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          setRoadmaps(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocRoadmap, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocRoadmaps`)
      ),
      onSnapshot(
        query(gsocTasksCol(uid), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocTask, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocTasks`)
      ),
      onSnapshot(
        query(gsocLearningLogsCol(uid), where('ownerId', '==', uid), limit(200)),
        (snap) => {
          setLearningLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocLearningLog, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocLearningLogs`)
      ),
      onSnapshot(
        query(gsocContributionsCol(uid), where('ownerId', '==', uid), limit(150)),
        (snap) => {
          setContributions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocContribution, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocContributions`)
      ),
      onSnapshot(
        query(gsocOrganisationsCol(uid), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setOrganisations(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocOrganisation, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocOrganisations`)
      ),
      onSnapshot(
        query(gsocProposalsCol(uid), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          setProposals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocProposal, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocProposals`)
      ),
      onSnapshot(
        query(gsocMilestonesCol(uid), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          setMilestones(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GsocMilestone, 'id'>) })));
          markReady();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gsocMilestones`)
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [uid]);

  return (
    <div className="space-y-6">
      {/* Notebook sub-tab navigation */}
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-paper-subtle)] min-w-max"
          role="tablist"
          aria-label="GSoC Command Centre sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-paper-elevated)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
          <div className="h-64 rounded-xl bg-[var(--bg-paper-subtle)]/60 animate-pulse" />
        </div>
      ) : (
        <>
          {activeTab === 'overview' && (
            <GsocOverviewTab
              todayKey={todayKey}
              roadmaps={roadmaps}
              tasks={tasks}
              learningLogs={learningLogs}
              contributions={contributions}
              organisations={organisations}
              proposals={proposals}
              milestones={milestones}
              onSwitchTab={setActiveTab}
            />
          )}
          {activeTab === 'roadmap' && (
            <GsocRoadmapTab
              uid={uid}
              roadmaps={roadmaps}
              geminiConfigured={geminiConfigured}
              onSaved={() => setActiveTab('planner')}
            />
          )}
          {activeTab === 'planner' && (
            <GsocPlannerTab
              uid={uid}
              todayKey={todayKey}
              tasks={tasks}
              geminiConfigured={geminiConfigured}
            />
          )}
          {activeTab === 'learning' && (
            <GsocLearningTab uid={uid} todayKey={todayKey} logs={learningLogs} />
          )}
          {activeTab === 'github' && (
            <GsocGithubTab uid={uid} todayKey={todayKey} contributions={contributions} />
          )}
          {activeTab === 'organisations' && (
            <GsocOrgsTab uid={uid} organisations={organisations} />
          )}
          {activeTab === 'proposals' && (
            <GsocProposalsTab uid={uid} proposals={proposals} />
          )}
          {activeTab === 'milestones' && (
            <GsocMilestonesTab uid={uid} milestones={milestones} />
          )}
          {activeTab === 'assistant' && (
            <GsocAssistantTab
              tasks={tasks}
              learningLogs={learningLogs}
              contributions={contributions}
              organisations={organisations}
              proposals={proposals}
              milestones={milestones}
              geminiConfigured={geminiConfigured}
            />
          )}
        </>
      )}
    </div>
  );
}
