// Decide whether a student issue is stalled, and why. Pure functions.
import { IssueSummary, StallReason, StalledIssue } from './types';
import { calendarDaysUntil, daysBetween } from './text';

export function stallReasons(issue: IssueSummary, now: Date, staleDays: number): StallReason[] {
  if (issue.statusCategory === 'done') return [];
  const reasons: StallReason[] = [];
  const idle = daysBetween(issue.updated, now);
  if (issue.statusCategory === 'indeterminate' && idle >= staleDays) reasons.push({ kind: 'no-update', days: idle });
  if (issue.dueDate) {
    const overdue = -calendarDaysUntil(issue.dueDate, now);
    if (overdue > 0) reasons.push({ kind: 'overdue', days: overdue });
  }
  if (issue.labels.some((l) => /^(blocked|stuck|help-needed)$/i.test(l))) reasons.push({ kind: 'blocked-label' });
  if (issue.flagged) reasons.push({ kind: 'flagged' });
  if (issue.statusCategory === 'indeterminate' && !issue.assigneeId) reasons.push({ kind: 'unassigned-in-progress' });
  return reasons;
}

const WEIGHT: Record<StallReason['kind'], number> = {
  flagged: 4,
  'blocked-label': 4,
  overdue: 3,
  'no-update': 2,
  'unassigned-in-progress': 1,
};

export function severity(reasons: StallReason[]): number {
  return reasons.reduce((s, r) => {
    const extra = r.kind === 'overdue' || r.kind === 'no-update' ? Math.min(3, Math.floor(r.days / 3)) : 0;
    return s + WEIGHT[r.kind] + extra;
  }, 0);
}

export function findStalled(issues: IssueSummary[], now: Date, staleDays: number): StalledIssue[] {
  return issues
    .map((issue) => {
      const reasons = stallReasons(issue, now, staleDays);
      return { issue, reasons, severity: severity(reasons) };
    })
    .filter((s) => s.reasons.length > 0)
    .sort((a, b) => b.severity - a.severity || a.issue.key.localeCompare(b.issue.key));
}

export function describeReason(r: StallReason): string {
  switch (r.kind) {
    case 'no-update':
      return `No update for ${r.days} days`;
    case 'overdue':
      return `Overdue by ${r.days} day${r.days === 1 ? '' : 's'}`;
    case 'blocked-label':
      return 'Marked blocked by the team';
    case 'flagged':
      return 'Flagged in Jira';
    case 'unassigned-in-progress':
      return 'In progress but nobody is assigned';
  }
}
