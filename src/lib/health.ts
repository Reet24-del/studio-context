// Milestone (Jira fix version) health and per-team rollups. Pure functions.
import { IssueSummary, MilestoneHealth, Risk, StalledIssue, VersionSummary } from './types';
import { calendarDaysUntil } from './text';

export function milestoneHealth(versions: VersionSummary[], issues: IssueSummary[], now: Date): MilestoneHealth[] {
  return versions
    .map((v) => {
      const inV = issues.filter((i) => i.fixVersions.includes(v.name));
      const done = inV.filter((i) => i.statusCategory === 'done').length;
      const inProgress = inV.filter((i) => i.statusCategory === 'indeterminate').length;
      const total = inV.length;
      const percentDone = total ? Math.round((done / total) * 100) : 0;
      const daysLeft = v.releaseDate ? calendarDaysUntil(v.releaseDate, now) : null;
      return { name: v.name, releaseDate: v.releaseDate, daysLeft, total, done, inProgress, percentDone, risk: riskFor(v, total, percentDone, daysLeft) };
    })
    .sort((a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999'));
}

/**
 * Risk compares completion with time remaining. A milestone due within 3 days
 * that is under 70% done is off track; within 7 days and under 50% is at risk.
 */
export function riskFor(v: Pick<VersionSummary, 'released'>, total: number, percentDone: number, daysLeft: number | null): Risk {
  if (v.released || (total > 0 && percentDone === 100)) return 'done';
  if (total === 0 || daysLeft === null) return 'on-track';
  if (daysLeft < 0) return 'off-track';
  if (daysLeft <= 3 && percentDone < 70) return 'off-track';
  if (daysLeft <= 7 && percentDone < 50) return 'at-risk';
  if (daysLeft <= 14 && percentDone < 20) return 'at-risk';
  return 'on-track';
}

export function teamRollup(issues: IssueSummary[], stalled: StalledIssue[]) {
  const stalledKeys = new Set(stalled.map((s) => s.issue.key));
  const map = new Map<string, { team: string; open: number; stalled: number; done: number }>();
  for (const i of issues) {
    const teams = teamsOf(i);
    for (const team of teams) {
      const row = map.get(team) ?? { team, open: 0, stalled: 0, done: 0 };
      if (i.statusCategory === 'done') row.done++;
      else row.open++;
      if (stalledKeys.has(i.key)) row.stalled++;
      map.set(team, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.stalled - a.stalled || a.team.localeCompare(b.team));
}

/** Teams are Jira components; projects without components can use "team-<name>" labels. */
export function teamsOf(i: Pick<IssueSummary, 'components' | 'labels'>): string[] {
  if (i.components.length) return i.components;
  const fromLabels = i.labels
    .filter((l) => /^team[-_]/i.test(l))
    .map((l) => 'Team ' + l.replace(/^team[-_]/i, '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  return fromLabels.length ? fromLabels : ['No team'];
}
