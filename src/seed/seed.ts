// "Load sample course": creates the sample pages, milestones, teams and issues.
// Split into small steps so each call stays well inside Forge's function timeout.
import { Deps } from '../services/studio';
import { textToAdf } from '../lib/adf';
import { addDays, ISSUES, MILESTONES, PAGES, RUBRIC_HTML, TEAMS } from './course';

export const SEED_STEPS = ['pages', 'structure', 'issues-1', 'issues-2'] as const;
export type SeedStep = (typeof SEED_STEPS)[number];

export interface SeedResult {
  step: SeedStep;
  done: string[];
  skipped: string[];
}

async function ensurePage(deps: Deps, spaceId: string, spaceKey: string, title: string, html: string, labels: string[]) {
  const existing = await deps.confluence.findByTitle(spaceKey, title);
  if (existing) return { id: existing.id, created: false };
  const page = await deps.confluence.createPage(spaceId, title, html);
  await deps.confluence.addLabels(page.id, labels).catch(() => undefined);
  return { id: page.id, created: true };
}

export async function runSeedStep(deps: Deps, projectKey: string, step: SeedStep): Promise<SeedResult> {
  const res: SeedResult = { step, done: [], skipped: [] };
  const cfg = await deps.config.get(projectKey);
  const today = deps.now();

  if (step === 'pages') {
    if (!cfg.spaceKey) throw new Error('Set the course Confluence space key in Settings first.');
    const spaceId = await deps.confluence.spaceId(cfg.spaceKey);
    if (!spaceId) throw new Error(`Confluence space ${cfg.spaceKey} not found or not visible to you.`);
    const rubric = await ensurePage(deps, spaceId, cfg.spaceKey, 'Rubric', RUBRIC_HTML, ['rubric']);
    (rubric.created ? res.done : res.skipped).push('Rubric');
    for (const pg of PAGES) {
      const r = await ensurePage(deps, spaceId, cfg.spaceKey, pg.title, pg.html, pg.labels);
      (r.created ? res.done : res.skipped).push(pg.title);
    }
    await deps.config.save(projectKey, { ...cfg, rubricPageId: rubric.id, deliverableLabel: 'required-deliverable' });
    return res;
  }

  if (step === 'structure') {
    const project = await deps.jira.getProject(projectKey);
    const existingVersions = new Set((await deps.jira.getVersions(projectKey)).map((v) => v.name));
    for (const m of MILESTONES) {
      if (existingVersions.has(m.name)) { res.skipped.push(m.name); continue; }
      await deps.jira.createVersion(project.id, m.name, addDays(today, m.offsetDays));
      res.done.push(m.name);
    }
    const existingComponents = new Set(await deps.jira.components(projectKey).catch(() => [] as string[]));
    for (const team of TEAMS) {
      if (existingComponents.has(team)) { res.skipped.push(team); continue; }
      try {
        await deps.jira.createComponent(projectKey, team);
        res.done.push(team);
      } catch {
        res.skipped.push(`${team} (components unsupported, using team- labels)`);
      }
    }
    return res;
  }

  // issues-1 / issues-2
  const half = Math.ceil(ISSUES.length / 2);
  const batch = step === 'issues-1' ? ISSUES.slice(0, half) : ISSUES.slice(half);
  const types = await deps.jira.issueTypes(projectKey);
  const type = types.find((x) => !x.subtask && /^task$/i.test(x.name)) ?? types.find((x) => !x.subtask && /story/i.test(x.name)) ?? types.find((x) => !x.subtask && !/epic/i.test(x.name));
  if (!type) throw new Error('No standard issue type found in this project.');
  const components = new Set(await deps.jira.components(projectKey).catch(() => [] as string[]));
  const existing = new Set(
    (await deps.jira.search(`project = "${projectKey}" AND labels = "studio-sample"`, 100)).issues.map((i) => i.summary),
  );

  for (const s of batch) {
    if (existing.has(s.summary)) { res.skipped.push(s.summary); continue; }
    const teamLabel = `team-${s.team.replace(/^Team\s+/i, '').toLowerCase()}`;
    const fields: Record<string, unknown> = {
      project: { key: projectKey },
      issuetype: { id: type.id },
      summary: s.summary,
      description: textToAdf(s.description),
      labels: ['studio-sample', ...(components.has(s.team) ? [] : [teamLabel]), ...(s.labels ?? [])],
      fixVersions: [{ name: s.milestone }],
      ...(components.has(s.team) ? { components: [{ name: s.team }] } : {}),
      ...(s.dueOffsetDays !== undefined ? { duedate: addDays(today, s.dueOffsetDays) } : {}),
    };
    let key: string;
    try {
      key = await deps.jira.createIssue(fields);
    } catch {
      // Some project types reject fixVersions/duedate on create; retry with the core fields.
      delete fields.fixVersions;
      delete fields.duedate;
      key = await deps.jira.createIssue(fields);
    }
    if (s.state !== 'todo') {
      if (s.state === 'done') await deps.jira.transitionTo(key, 'indeterminate').catch(() => false);
      await deps.jira.transitionTo(key, s.state === 'done' ? 'done' : 'indeterminate').catch(() => false);
    }
    for (const c of s.comments ?? []) await deps.jira.addComment(key, textToAdf(c));
    res.done.push(`${key} ${s.summary}`);
  }
  return res;
}
