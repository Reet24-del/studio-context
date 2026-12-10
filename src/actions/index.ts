// Rovo "Course Coach" actions. Inputs come from the LLM and are validated;
// the deterministic Jira context always wins over LLM-provided keys.
import { makeDeps } from '../services/deps';
import { buildIssueContext, buildStudioHealth, createSubtask, flagMentor, loadRubric, postPlan } from '../services/studio';
import { describeReason } from '../lib/stall';
import { cleanText, resolveIssueKey, resolveProjectKey, splitSteps } from '../lib/validate';

type Payload = Record<string, unknown> & { context?: { jira?: { issueKey?: string; projectKey?: string; url?: string } } };

const siteOf = (p: Payload) => {
  try {
    return p.context?.jira?.url ? new URL(p.context.jira.url).origin : '';
  } catch {
    return '';
  }
};

const fail = (message: string) => ({ ok: false, message });

export async function getIssueContextAction(payload: Payload) {
  const key = resolveIssueKey(payload.issueKey, payload.context?.jira?.issueKey);
  if (!key) return fail('I need a Jira issue key like CSE-12, or open me from an issue.');
  const site = siteOf(payload);
  const c = await buildIssueContext(makeDeps(site), key, site);
  return {
    ok: true,
    issue: { key: c.issue.key, summary: c.issue.summary, status: c.issue.status, assignee: c.issue.assigneeName, dueDate: c.issue.dueDate, team: c.issue.components[0] ?? null },
    description: c.issue.descriptionText.slice(0, 1500),
    rubricMatches: c.matchedCriteria.map((m) => ({ id: m.criterion.id, title: m.criterion.title, weight: m.criterion.weight, whatGoodLooksLike: m.criterion.description, confidence: m.score })),
    rubricUrl: c.rubricUrl,
    relatedPages: c.relatedPages.map((p) => ({ title: p.title, url: p.url, excerpt: p.excerpt })),
    similarResolvedIssues: c.similarResolved.map((s) => ({ key: s.issue.key, summary: s.issue.summary, howItWasDone: s.issue.descriptionText.slice(0, 400), similarity: s.score })),
    lastMentorComment: c.lastMentorComment ? { author: c.lastMentorComment.authorName, date: c.lastMentorComment.created.slice(0, 10), text: c.lastMentorComment.text.slice(0, 600) } : null,
    stallSignals: c.stall.map(describeReason),
    suggestedNextSteps: c.nextSteps.map((s) => ({ step: s.text, why: s.why, source: s.source?.url ?? s.source?.label ?? null })),
    warnings: c.warnings,
  };
}

export async function getStudioHealthAction(payload: Payload) {
  const issueKey = resolveIssueKey(undefined, payload.context?.jira?.issueKey);
  const project = resolveProjectKey(payload.projectKey, payload.context?.jira?.projectKey, issueKey);
  if (!project) return fail('Which course project? Give me the Jira project key, like CSE.');
  const site = siteOf(payload);
  const h = await buildStudioHealth(makeDeps(site), project);
  return {
    ok: true,
    project,
    totals: h.totals,
    milestones: h.milestones.map((m) => ({ name: m.name, due: m.releaseDate, daysLeft: m.daysLeft, percentDone: m.percentDone, risk: m.risk })),
    stalledIssues: h.stalled.slice(0, 10).map((s) => ({ key: s.issue.key, summary: s.issue.summary, team: s.issue.components[0] ?? null, assignee: s.issue.assigneeName, why: s.reasons.map(describeReason) })),
    teams: h.teams,
    missingDeliverables: h.unlinkedDeliverables.map((p) => ({ title: p.title, url: p.url })),
    warnings: h.warnings,
  };
}

export async function getRubricAction(payload: Payload) {
  const issueKey = resolveIssueKey(undefined, payload.context?.jira?.issueKey);
  const project = resolveProjectKey(payload.projectKey, payload.context?.jira?.projectKey, issueKey);
  if (!project) return fail('Which course project? Give me the Jira project key.');
  const deps = makeDeps(siteOf(payload));
  const r = await loadRubric(deps, await deps.config.get(project));
  return { ok: r.criteria.length > 0, rubricUrl: r.url, criteria: r.criteria.map(({ id, title, weight, description }) => ({ id, title, weight, description })), warning: r.warning };
}

export async function postPlanAction(payload: Payload) {
  const key = resolveIssueKey(payload.issueKey, payload.context?.jira?.issueKey);
  if (!key) return fail('I need the issue key to post the plan on.');
  const steps = splitSteps(payload.steps);
  if (!steps.length) return fail('The plan was empty. Give me the steps as a list.');
  const r = await postPlan(makeDeps(siteOf(payload)), key, steps);
  return { ok: true, message: `Posted a ${r.steps}-step plan as a comment on ${key}.` };
}

export async function createSubtaskAction(payload: Payload) {
  const key = resolveIssueKey(payload.parentIssueKey, payload.context?.jira?.issueKey);
  const summary = cleanText(payload.summary, 250);
  if (!key || !summary) return fail('I need the parent issue and a short summary for the sub-task.');
  const sub = await createSubtask(makeDeps(siteOf(payload)), key, summary, cleanText(payload.description, 2000));
  return { ok: true, message: `Created ${sub} under ${key}.`, key: sub };
}

export async function flagMentorAction(payload: Payload) {
  const key = resolveIssueKey(payload.issueKey, payload.context?.jira?.issueKey);
  if (!key) return fail('I need the issue key to flag.');
  const r = await flagMentor(makeDeps(siteOf(payload)), key, cleanText(payload.reason, 600));
  return {
    ok: true,
    message: r.notified ? `Flagged ${key} and notified ${r.notified} mentor(s).` : `Flagged ${key} with help-needed. No mentors are configured yet, so nobody was @mentioned.`,
  };
}
