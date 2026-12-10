import { describe, expect, it } from 'vitest';
import { FakeAtlassian, textToAdf } from './fakeAtlassian';
import { buildIssueContext, buildStudioHealth, createSubtask, flagMentor, postPlan } from '../src/services/studio';
import { runSeedStep, SEED_STEPS } from '../src/seed/seed';
import { ISSUES, RUBRIC_HTML } from '../src/seed/course';
import { adfToText } from '../src/lib/adf';
import { mapIssue } from '../src/services/jira';
import { normaliseConfig } from '../src/services/config';

function course() {
  const f = new FakeAtlassian();
  const rubricId = f.addPage('Rubric', RUBRIC_HTML, ['rubric']);
  f.addPage('Lab 3: REST API design', '<p>Design the REST API: endpoints, JSON examples, error codes.</p>', ['lab']);
  f.addPage('Test Plan', '<p>Required test plan</p>', ['required-deliverable']);
  f.addPage('Project Charter', '<p>Charter</p>', ['required-deliverable']);
  f.versions.push({ id: '1', name: 'M2 MVP', releaseDate: '2026-12-18', released: false });
  f.addIssue({ summary: 'Design REST API endpoints for complaints service', description: textToAdf('Endpoints, JSON examples, error codes. Project Charter linked.'), status: 'Done', components: ['Team Peepal'], fixVersions: ['M2 MVP'] });
  const target = f.addIssue({
    summary: 'Design API for bus-pass renewal service', description: textToAdf('Need endpoints and error handling.'),
    status: 'In Progress', labels: ['blocked'], components: ['Team Banyan'], fixVersions: ['M2 MVP'], duedate: '2026-12-13', assignee: 'stu1',
  });
  f.issues[1].comments.push({ id: '1', author: 'stu1', body: textToAdf('I am stuck'), created: '2026-12-14T00:00:00Z' });
  f.issues[1].comments.push({ id: '2', author: 'mentor1', body: textToAdf('Start from Lab 3 and list resources first.'), created: '2026-12-12T00:00:00Z' });
  return { f, target, rubricId };
}

describe('buildIssueContext', () => {
  it('assembles rubric, pages, similar work, mentor feedback and next steps', async () => {
    const { f, target } = course();
    const ctx = await buildIssueContext(f.deps({ spaceKey: 'CSE401', mentorAccountIds: ['mentor1'] }), target);
    expect(ctx.matchedCriteria[0].criterion.id).toBe('R2');
    expect(ctx.relatedPages[0].title).toBe('Lab 3: REST API design');
    expect(ctx.relatedPages.find((p) => p.title === 'Rubric')).toBeUndefined();
    expect(ctx.similarResolved[0].issue.key).toBe('CSE-1');
    expect(ctx.lastMentorComment?.authorName).toBe('Dr Rao');
    expect(ctx.stall.map((s) => s.kind)).toEqual(['overdue', 'blocked-label']);
    expect(ctx.rubricUrl).toBe('https://uni.atlassian.net/wiki/spaces/CSE401/pages/100');
    expect(ctx.nextSteps.length).toBeGreaterThanOrEqual(4);
    expect(ctx.warnings).toEqual([]);
  });

  it('degrades gracefully when Confluence is not connected', async () => {
    const { f, target } = course();
    f.confluenceDown = true;
    const ctx = await buildIssueContext(f.deps({ spaceKey: 'CSE401' }), target);
    expect(ctx.criteria).toEqual([]);
    expect(ctx.warnings.join(' ')).toMatch(/Rubric unavailable/);
    expect(ctx.nextSteps.length).toBeGreaterThan(0);
  });

  it('warns when no space is configured', async () => {
    const { f, target } = course();
    const ctx = await buildIssueContext(f.deps(), target);
    expect(ctx.warnings).toContain('No Confluence space set for this course yet.');
  });

  it('uses "Mentor:" comments when no mentors are configured', async () => {
    const { f, target } = course();
    f.issues[1].comments = [{ id: '9', author: 'ta', body: textToAdf('Mentor: show error states'), created: '2026-12-14T00:00:00Z' }];
    const ctx = await buildIssueContext(f.deps({ spaceKey: 'CSE401' }), target);
    expect(ctx.lastMentorComment?.text).toMatch(/show error states/);
  });

  it('throws a clear error for a missing issue', async () => {
    const { f } = course();
    await expect(buildIssueContext(f.deps(), 'CSE-999')).rejects.toThrow(/jira 404/);
  });
});

describe('buildStudioHealth', () => {
  it('reports milestones, stalled work, teams and unlinked deliverables', async () => {
    const { f } = course();
    const h = await buildStudioHealth(f.deps({ spaceKey: 'CSE401' }), 'CSE');
    expect(h.totals).toEqual({ issues: 2, done: 1, stalled: 1 });
    expect(h.milestones[0]).toMatchObject({ name: 'M2 MVP', percentDone: 50, daysLeft: 3 });
    expect(h.stalled[0].issue.key).toBe('CSE-2');
    expect(h.teams[0]).toMatchObject({ team: 'Team Banyan', stalled: 1 });
    expect(h.unlinkedDeliverables.map((p) => p.title)).toEqual(['Test Plan']);
  });

  it('paginates large projects', async () => {
    const f = new FakeAtlassian();
    for (let i = 0; i < 230; i++) f.addIssue({ summary: `Issue ${i}` });
    const h = await buildStudioHealth(f.deps(), 'CSE');
    expect(h.totals.issues).toBe(230);
    expect(f.calls.filter((c) => c.includes('search/jql')).length).toBe(3);
  });
});

describe('write actions', () => {
  it('posts a plan comment that cites the rubric', async () => {
    const { f, target } = course();
    await postPlan(f.deps({ spaceKey: 'CSE401' }), target, ['Read Lab 3', 'List resources']);
    const text = adfToText(f.issues[1].comments[0].body);
    expect(text).toContain('Next-step plan (Course Coach)');
    expect(text).toContain('List resources');
    expect(text).toContain('course rubric');
  });

  it('rejects an empty plan', async () => {
    const { f, target } = course();
    await expect(postPlan(f.deps(), target, [])).rejects.toThrow(/at least one step/);
  });

  it('creates a sub-task with the sub-task issue type', async () => {
    const { f, target } = course();
    const key = await createSubtask(f.deps(), target, 'List API resources', 'Nouns first');
    const sub = f.issues.find((i) => i.key === key)!;
    expect(sub.parent).toBe(target);
    expect(sub.labels).toContain('course-coach');
  });

  it('flags mentors with a mention and help-needed label', async () => {
    const { f, target } = course();
    const r = await flagMentor(f.deps({ mentorAccountIds: ['mentor1'] }), target, 'Not sure how to model payments');
    expect(r.notified).toBe(1);
    const c = f.issues[1].comments[0].body;
    expect(JSON.stringify(c)).toContain('"type":"mention"');
    expect(adfToText(c)).toContain('Not sure how to model payments');
    expect(f.issues[1].labels).toContain('help-needed');
  });
});

describe('seeder', () => {
  it('builds the full sample course and the studio lights up', async () => {
    const f = new FakeAtlassian();
    const deps = f.deps({ spaceKey: 'CSE401' });
    for (const step of SEED_STEPS) await runSeedStep(deps, 'CSE', step);
    expect(f.pages.map((p) => p.title)).toContain('Rubric');
    expect(f.versions.map((v) => v.name)).toEqual(['M1 Proposal', 'M2 MVP', 'M3 Final Demo']);
    expect(f.components).toEqual(['Team Neem', 'Team Peepal', 'Team Banyan']);
    expect(f.issues).toHaveLength(ISSUES.length);
    expect(f.issues.filter((i) => i.status === 'Done')).toHaveLength(ISSUES.filter((i) => i.state === 'done').length);
    expect((await deps.config.get('CSE')).rubricPageId).toBe(f.pages.find((p) => p.title === 'Rubric')!.id);

    const h = await buildStudioHealth(deps, 'CSE');
    expect(h.stalled.length).toBeGreaterThanOrEqual(3);
    expect(h.unlinkedDeliverables.map((p) => p.title).sort()).toEqual(['Demo Day Checklist', 'Test Plan']);
    expect(h.milestones.find((m) => m.name === 'M1 Proposal')?.risk).toBe('done');
    expect(h.milestones.find((m) => m.name === 'M2 MVP')?.risk).toBe('at-risk');

    const busPass = f.issues.find((i) => i.summary.startsWith('Design API for bus-pass'))!;
    const ctx = await buildIssueContext(deps, busPass.key);
    expect(ctx.matchedCriteria[0].criterion.id).toBe('R2');
    expect(ctx.similarResolved[0].issue.summary).toMatch(/REST API endpoints/);
    expect(ctx.relatedPages[0].title).toBe('Lab 3: REST API design');
    expect(ctx.lastMentorComment?.text).toMatch(/Lab 3/);
  });

  it('is idempotent', async () => {
    const f = new FakeAtlassian();
    const deps = f.deps({ spaceKey: 'CSE401' });
    for (const step of SEED_STEPS) await runSeedStep(deps, 'CSE', step);
    const counts = [f.pages.length, f.versions.length, f.issues.length];
    for (const step of SEED_STEPS) await runSeedStep(deps, 'CSE', step);
    expect([f.pages.length, f.versions.length, f.issues.length]).toEqual(counts);
  });

  it('falls back to team- labels when components are unsupported', async () => {
    const f = new FakeAtlassian();
    f.componentsSupported = false;
    const deps = f.deps({ spaceKey: 'CSE401' });
    for (const step of SEED_STEPS) await runSeedStep(deps, 'CSE', step);
    expect(f.issues[0].labels).toContain('team-neem');
    const h = await buildStudioHealth(deps, 'CSE');
    expect(h.teams.map((t) => t.team).sort()).toEqual(['Team Banyan', 'Team Neem', 'Team Peepal']);
  });

  it('needs a space before creating pages', async () => {
    const f = new FakeAtlassian();
    await expect(runSeedStep(f.deps(), 'CSE', 'pages')).rejects.toThrow(/space key/);
  });
});

describe('mapping and config', () => {
  it('maps a Jira issue including the Flagged impediment field', () => {
    const i = mapIssue({ key: 'X-1', fields: { summary: 's', status: { name: 'Doing', statusCategory: { key: 'indeterminate' } }, customfield_10021: [{ value: 'Impediment' }] } });
    expect(i).toMatchObject({ key: 'X-1', statusCategory: 'indeterminate', flagged: true, labels: [], assigneeId: null });
  });

  it('normalises and sanitises config', () => {
    const c = normaliseConfig('CSE', { spaceKey: ' cse401; drop ', staleDays: 999 as any, rubricPageId: '12a3', deliverableLabel: 'Required Deliverable', mentorAccountIds: ['712020:abc-def', 'x', '<script>'] });
    expect(c).toEqual({ projectKey: 'CSE', spaceKey: 'CSE401DROP', rubricPageId: '123', deliverableLabel: 'required-deliverable', staleDays: 5, mentorAccountIds: ['712020:abc-def'] });
  });
});
