import type { Timestamp } from 'firebase/firestore';
import type { TaskPriority } from './notebook';

export type GsocSectionTab =
  | 'overview'
  | 'roadmap'
  | 'planner'
  | 'learning'
  | 'github'
  | 'organisations'
  | 'proposals'
  | 'milestones'
  | 'assistant';

export type GsocTaskSource = 'pdf' | 'ai-suggested' | 'manual';

export type GsocContributionStatus =
  | 'exploring'
  | 'in-progress'
  | 'submitted'
  | 'changes-requested'
  | 'merged'
  | 'closed';

export type GsocOrgStatus =
  | 'researching'
  | 'shortlisted'
  | 'contributing'
  | 'selected'
  | 'archived';

export type GsocProposalStatus = 'drafting' | 'review' | 'ready' | 'submitted';

export const GSOC_PREP_START = '2027-01-07';
export const GSOC_PREP_END = '2027-03-30';

export const CONTRIBUTION_STATUSES: readonly { value: GsocContributionStatus; label: string }[] = [
  { value: 'exploring', label: 'Exploring' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'changes-requested', label: 'Changes requested' },
  { value: 'merged', label: 'Merged' },
  { value: 'closed', label: 'Closed' },
];

export const ORG_STATUSES: readonly { value: GsocOrgStatus; label: string }[] = [
  { value: 'researching', label: 'Researching' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'contributing', label: 'Contributing' },
  { value: 'selected', label: 'Selected' },
  { value: 'archived', label: 'Archived' },
];

export const PROPOSAL_CHECKLIST_ITEMS: readonly string[] = [
  'Clear problem statement grounded in organisation issues',
  'Concrete technical approach and architecture notes',
  'Measurable deliverables for each milestone',
  'Realistic week-by-week coding timeline',
  'Previous open-source contributions or PR links included',
  'Feedback collected from potential mentors',
  'Proofread formatting and exported final PDF',
];

export const SUGGESTED_MILESTONES: readonly { title: string; category: string }[] = [
  { title: 'HTML and CSS foundations', category: 'Foundations' },
  { title: 'JavaScript foundations', category: 'Foundations' },
  { title: 'React foundations', category: 'Foundations' },
  { title: 'Git and GitHub proficiency', category: 'Open Source' },
  { title: 'Accessibility', category: 'Foundations' },
  { title: 'First open-source issue explored', category: 'Open Source' },
  { title: 'First meaningful contribution', category: 'Open Source' },
  { title: 'First pull request', category: 'Open Source' },
  { title: 'Organisation selected', category: 'Selection' },
  { title: 'Proposal completed', category: 'Proposal' },
];

export interface RoadmapExtractedTask {
  title: string;
  topic: string;
  notes: string;
  priority: TaskPriority;
  dueDate: string;
  estimatedMinutes: number;
}

export interface RoadmapWeek {
  weekNumber: number;
  title: string;
  startDate: string;
  endDate: string;
  topics: string[];
  deliverables: string[];
  milestones: string[];
  tasks: RoadmapExtractedTask[];
}

export interface RoadmapAiSuggestion {
  weekNumber: number;
  suggestion: string;
  rationale: string;
}

export interface GsocRoadmapDraft {
  fileName: string;
  prepStart: string;
  prepEnd: string;
  documentSummary: string;
  warnings: string[];
  originalWeeks: RoadmapWeek[];
  aiSuggestions: RoadmapAiSuggestion[];
}

export interface GsocRoadmap extends GsocRoadmapDraft {
  id: string;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocTask {
  id: string;
  ownerId: string;
  roadmapId: string;
  weekNumber: number;
  weekTitle: string;
  title: string;
  topic: string;
  notes: string;
  priority: TaskPriority;
  dueDate: string;
  estimatedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  completedAt: Timestamp | null;
  source: GsocTaskSource;
  syncedToMyDay: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocLearningLog {
  id: string;
  ownerId: string;
  date: string;
  topic: string;
  skill: string;
  resource: string;
  minutesSpent: number;
  whatILearned: string;
  practicalWork: string;
  confidence: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocContribution {
  id: string;
  ownerId: string;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocOrganisation {
  id: string;
  ownerId: string;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocProposal {
  id: string;
  ownerId: string;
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
  status: GsocProposalStatus;
  submittedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GsocMilestone {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  targetDate: string;
  completed: boolean;
  completedAt: Timestamp | null;
  notes: string;
  isSuggested: boolean;
  sortOrder: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ScheduleAssignment {
  taskId: string;
  proposedDate: string;
  proposedMinutes: number;
  reason: string;
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}
