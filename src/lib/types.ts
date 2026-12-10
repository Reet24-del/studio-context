// Shared domain types for Studio Context.

export interface CourseConfig {
  /** Jira project key this course lives in. */
  projectKey: string;
  /** Confluence space key that holds the rubric, labs and deliverable pages. */
  spaceKey: string;
  /** Confluence page id of the grading rubric. Empty = auto-find page titled "Rubric". */
  rubricPageId: string;
  /** Confluence label that marks a page as a required deliverable. */
  deliverableLabel: string;
  /** Days without an update before an in-progress issue counts as stalled. */
  staleDays: number;
  /** Atlassian account ids of mentors / faculty. */
  mentorAccountIds: string[];
}

export const DEFAULT_CONFIG: Omit<CourseConfig, 'projectKey'> = {
  spaceKey: '',
  rubricPageId: '',
  deliverableLabel: 'required-deliverable',
  staleDays: 5,
  mentorAccountIds: [],
};

export interface RubricCriterion {
  id: string; // e.g. R1
  title: string;
  weight: number; // percentage points, 0 if unknown
  description: string;
  keywords: string[];
}

export type StatusCategory = 'new' | 'indeterminate' | 'done';

export interface IssueSummary {
  key: string;
  summary: string;
  descriptionText: string;
  status: string;
  statusCategory: StatusCategory;
  assigneeId: string | null;
  assigneeName: string | null;
  updated: string; // ISO
  created: string; // ISO
  dueDate: string | null; // YYYY-MM-DD
  labels: string[];
  components: string[];
  fixVersions: string[];
  issueType: string;
  flagged: boolean;
  parentKey: string | null;
}

export interface CommentSummary {
  id: string;
  authorId: string;
  authorName: string;
  created: string;
  text: string;
}

export interface PageSummary {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  labels: string[];
}

export interface VersionSummary {
  id: string;
  name: string;
  releaseDate: string | null;
  released: boolean;
}

export type StallReason =
  | { kind: 'no-update'; days: number }
  | { kind: 'overdue'; days: number }
  | { kind: 'blocked-label' }
  | { kind: 'flagged' }
  | { kind: 'unassigned-in-progress' };

export interface StalledIssue {
  issue: IssueSummary;
  reasons: StallReason[];
  severity: number;
}

export type Risk = 'on-track' | 'at-risk' | 'off-track' | 'done';

export interface MilestoneHealth {
  name: string;
  releaseDate: string | null;
  daysLeft: number | null;
  total: number;
  done: number;
  inProgress: number;
  percentDone: number;
  risk: Risk;
}

export interface NextStep {
  id: string;
  text: string;
  why: string;
  source?: { label: string; url?: string };
}

export interface IssueContext {
  issue: IssueSummary;
  criteria: RubricCriterion[];
  matchedCriteria: Array<{ criterion: RubricCriterion; score: number; matchedTerms: string[] }>;
  relatedPages: PageSummary[];
  similarResolved: Array<{ issue: IssueSummary; score: number }>;
  lastMentorComment: CommentSummary | null;
  stall: StallReason[];
  nextSteps: NextStep[];
  rubricUrl: string | null;
  warnings: string[];
}

export interface StudioHealth {
  projectKey: string;
  generatedAt: string;
  milestones: MilestoneHealth[];
  stalled: StalledIssue[];
  teams: Array<{ team: string; open: number; stalled: number; done: number }>;
  unlinkedDeliverables: PageSummary[];
  totals: { issues: number; done: number; stalled: number };
  warnings: string[];
}
