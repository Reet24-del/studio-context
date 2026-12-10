// Resolvers for the UI Kit frontends (issue panel + Studio project page).
import Resolver from '@forge/resolver';
import { makeDeps } from '../services/deps';
import { buildIssueContext, buildStudioHealth, postPlan } from '../services/studio';
import { runSeedStep, SEED_STEPS, SeedStep } from '../seed/seed';
import { resolveIssueKey, resolveProjectKey, splitSteps } from '../lib/validate';

const resolver = new Resolver();

type Ctx = { extension?: any; siteUrl?: string };
const issueKeyFrom = (ctx: Ctx) => resolveIssueKey(undefined, ctx.extension?.issue?.key);
const projectKeyFrom = (ctx: Ctx) => resolveProjectKey(undefined, ctx.extension?.project?.key, issueKeyFrom(ctx));

async function requireAdmin(deps: ReturnType<typeof makeDeps>, projectKey: string) {
  if (!(await deps.jira.canAdminister(projectKey))) throw new Error('Only project admins (faculty) can change course settings.');
}

resolver.define('getIssueContext', async ({ context }) => {
  const key = issueKeyFrom(context as Ctx);
  if (!key) throw new Error('Open this panel from a Jira issue.');
  return buildIssueContext(makeDeps((context as Ctx).siteUrl), key, (context as Ctx).siteUrl ?? '');
});

resolver.define('postPlan', async ({ payload, context }) => {
  const key = issueKeyFrom(context as Ctx);
  if (!key) throw new Error('No issue in context.');
  const steps = Array.isArray(payload?.steps) ? payload.steps.map(String).slice(0, 8) : splitSteps(payload?.steps);
  return postPlan(makeDeps((context as Ctx).siteUrl), key, steps);
});

resolver.define('getStudioHealth', async ({ context }) => {
  const project = projectKeyFrom(context as Ctx);
  if (!project) throw new Error('Open Studio from a Jira project.');
  return buildStudioHealth(makeDeps((context as Ctx).siteUrl), project);
});

resolver.define('getConfig', async ({ context }) => {
  const project = projectKeyFrom(context as Ctx);
  if (!project) throw new Error('No project in context.');
  const deps = makeDeps();
  const [config, canEdit] = await Promise.all([deps.config.get(project), deps.jira.canAdminister(project).catch(() => false)]);
  return { config, canEdit };
});

resolver.define('saveConfig', async ({ payload, context }) => {
  const project = projectKeyFrom(context as Ctx);
  if (!project) throw new Error('No project in context.');
  const deps = makeDeps();
  await requireAdmin(deps, project);
  return deps.config.save(project, payload?.config ?? {});
});

resolver.define('seedStep', async ({ payload, context }) => {
  const project = projectKeyFrom(context as Ctx);
  if (!project) throw new Error('No project in context.');
  const step = payload?.step as SeedStep;
  if (!SEED_STEPS.includes(step)) throw new Error('Unknown seed step.');
  const deps = makeDeps((context as Ctx).siteUrl);
  await requireAdmin(deps, project);
  return runSeedStep(deps, project, step);
});

export const handler = resolver.getDefinitions();
