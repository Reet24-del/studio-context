import { describe, expect, it } from 'vitest';
import { describeReason, findStalled, stallReasons } from '../src/lib/stall';
import { milestoneHealth, riskFor, teamRollup, teamsOf } from '../src/lib/health';
import { issue, NOW } from './fixtures';

describe('stallReasons', () => {
  it('flags idle in-progress work after staleDays', () => {
    const r = stallReasons(issue({ updated: '2026-12-08T09:00:00Z' }), NOW, 5);
    expect(r).toEqual([{ kind: 'no-update', days: 7 }]);
  });

  it('does not flag idle to-do work as no-update', () => {
    expect(stallReasons(issue({ statusCategory: 'new', updated: '2026-11-01T00:00:00Z' }), NOW, 5)).toEqual([]);
  });

  it('combines overdue, blocked, flagged and unassigned', () => {
    const r = stallReasons(issue({ dueDate: '2026-12-12', labels: ['blocked'], flagged: true, assigneeId: null }), NOW, 5);
    expect(r.map((x) => x.kind)).toEqual(['overdue', 'blocked-label', 'flagged', 'unassigned-in-progress']);
    expect(describeReason(r[0])).toBe('Overdue by 3 days');
  });

  it('never flags done work', () => {
    expect(stallReasons(issue({ statusCategory: 'done', dueDate: '2026-01-01', labels: ['blocked'] }), NOW, 5)).toEqual([]);
  });

  it('due today is not overdue', () => {
    expect(stallReasons(issue({ dueDate: '2026-12-15' }), NOW, 5)).toEqual([]);
  });
});

describe('findStalled', () => {
  it('sorts by severity', () => {
    const s = findStalled(
      [issue({ key: 'CSE-1', assigneeId: null }), issue({ key: 'CSE-2', labels: ['help-needed'], dueDate: '2026-12-01' }), issue({ key: 'CSE-3' })],
      NOW,
      5,
    );
    expect(s.map((x) => x.issue.key)).toEqual(['CSE-2', 'CSE-1']);
  });
});

describe('milestones', () => {
  const versions = [
    { id: '2', name: 'M2 MVP', releaseDate: '2026-12-18', released: false },
    { id: '1', name: 'M1 Proposal', releaseDate: '2026-12-01', released: false },
    { id: '3', name: 'M3 Final', releaseDate: null, released: false },
  ];
  const issues = [
    issue({ key: 'A', fixVersions: ['M1 Proposal'], statusCategory: 'done' }),
    issue({ key: 'B', fixVersions: ['M1 Proposal'], statusCategory: 'done' }),
    issue({ key: 'C', fixVersions: ['M2 MVP'], statusCategory: 'indeterminate' }),
    issue({ key: 'D', fixVersions: ['M2 MVP'], statusCategory: 'new' }),
    issue({ key: 'E', fixVersions: ['M2 MVP'], statusCategory: 'done' }),
  ];

  it('computes progress, days left and risk, sorted by date', () => {
    const h = milestoneHealth(versions, issues, NOW);
    expect(h.map((m) => m.name)).toEqual(['M1 Proposal', 'M2 MVP', 'M3 Final']);
    expect(h[0]).toMatchObject({ percentDone: 100, risk: 'done' });
    expect(h[1]).toMatchObject({ total: 3, done: 1, inProgress: 1, percentDone: 33, daysLeft: 3, risk: 'off-track' });
    expect(h[2]).toMatchObject({ total: 0, risk: 'on-track', daysLeft: null });
  });

  it('riskFor thresholds', () => {
    expect(riskFor({ released: false }, 4, 40, 6)).toBe('at-risk');
    expect(riskFor({ released: false }, 4, 60, 6)).toBe('on-track');
    expect(riskFor({ released: false }, 4, 90, -1)).toBe('off-track');
    expect(riskFor({ released: true }, 4, 0, -10)).toBe('done');
    expect(riskFor({ released: false }, 4, 10, 12)).toBe('at-risk');
  });
});

describe('teams', () => {
  it('uses components, then team- labels', () => {
    expect(teamsOf({ components: ['Team Neem'], labels: [] })).toEqual(['Team Neem']);
    expect(teamsOf({ components: [], labels: ['team-peepal', 'api'] })).toEqual(['Team Peepal']);
    expect(teamsOf({ components: [], labels: [] })).toEqual(['No team']);
  });

  it('rolls up open, stalled and done', () => {
    const issues = [issue({ key: 'A' }), issue({ key: 'B', statusCategory: 'done' }), issue({ key: 'C', components: ['Team Banyan'] })];
    const stalled = [{ issue: issues[2], reasons: [{ kind: 'flagged' as const }], severity: 4 }];
    expect(teamRollup(issues, stalled)).toEqual([
      { team: 'Team Banyan', open: 1, stalled: 1, done: 0 },
      { team: 'Team Neem', open: 1, stalled: 0, done: 1 },
    ]);
  });
});
