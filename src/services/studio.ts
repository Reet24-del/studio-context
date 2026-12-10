// Orchestration: assemble issue context and studio health from Jira + Confluence.
// Every Atlassian call is optional-tolerant: if Confluence is not connected or a
// page is missing, the panel still works and shows a warning instead of failing.
import { CourseConfig, IssueContext, PageSummary, RubricCriterion, StudioHealth } from '../lib/types';
import { matchCriteria, parseRubric } from '../lib/rubric';
import { findStalled, stallReasons } from '../lib/stall';
import { milestoneHealth, teamRollup } from '../lib/health';
import { issueText, rankSimilar } from '../lib/similarity';
import { findUnlinkedDeliverables, rankPages } from '../lib/deliverables';
import { buildNextSteps } from '../lib/nextSteps';
import { tokenize, uniq } from '../lib/text';
import { AdfNode, bulletList, doc, link, mention, p, strong, t } from '../lib/adf';
import { JiraService } from './jira';
import { ConfluenceService } from './confluence';
import { ConfigService } from './config';

export interface Deps {
  jira: JiraService;
  confluence: ConfluenceService;
  config: ConfigService;
  now: () => Date;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function loadRubric(deps: Deps, cfg: CourseConfig): Promise<{ criteria: RubricCriterion[]; url: string | null; warning?: string }> {
  try {
    let id = cfg.rubricPageId;
    if (!id && cfg.spaceKey) id = (await deps.confluence.findByTitle(cfg.spaceKey, 'Rubric'))?.id ?? '';
    if (!id) return { criteria: [], url: null, warning: 'No rubric page set. Add one in Studio settings.' };
    const page = await deps.confluence.getPageStorage(id);
    const criteria = parseRubric(page.storage);
    return { criteria, url: page.url || null, warning: criteria.length ? undefined : `Could not find criteria on "${page.title}".` };
  } catch (e) {
    return { criteria: [], url: null, warning: `Rubric unavailable (${errMsg(e)}). Is Confluence connected to the app?` };
  }
}

export async function buildIssueContext(deps: Deps, issueKey: string, siteHint = ''): Promise<IssueContext> {
  const warnings: string[] = [];
  const { issue, site } = await deps.jira.getIssue(issueKey);
  const siteUrl = site || siteHint;
  const projectKey = issueKey.split('-')[0];
  const cfg = await deps.config.get(projectKey);
  const now = deps.now();
  const text = issueText(issue);
  const tokens = new Set(tokenize(text));

  const [rubric, comments, resolved, pages] = await Promise.all([
    loadRubric(deps, cfg),
    deps.jira.getComments(issueKey).catch((e) => (warnings.push(`Comments unavailable: ${errMsg(e)}`), [])),
    deps.jira
      .search(`project = "${projectKey}" AND statusCategory = Done AND key != "${issueKey}" ORDER BY updated DESC`, 60)
      .then((r) => r.issues)
      .catch((e) => (warnings.push(`Search unavailable: ${errMsg(e)}`), [])),
    cfg.spaceKey
      ? deps.confluence
          .searchSpace(cfg.spaceKey, uniq(tokenize(issue.summary)).slice(0, 6))
          .catch((e) => (warnings.push(`Confluence search unavailable: ${errMsg(e)}`), [] as PageSummary[]))
      : Promise.resolve([] as PageSummary[]),
  ]);
  if (rubric.warning) warnings.push(rubric.warning);
  if (!cfg.spaceKey) warnings.push('No Confluence space set for this course yet.');

  const mentorIds = new Set(cfg.mentorAccountIds);
  const lastMentorComment =
    comments.find((c) => mentorIds.has(c.authorId)) ?? comments.find((c) => /^\s*(mentor|feedback|faculty)\s*:/i.test(c.text)) ?? null;
  const matchedCriteria = matchCriteria(rubric.criteria, text, issue.labels);
  const relatedPages = rankPages(pages.filter((pg) => !/^rubric$/i.test(pg.title)), tokens, tokenize, 3);
  const similarResolved = rankSimilar(issue, resolved, 3);
  const stall = stallReasons(issue, now, cfg.staleDays);
  const nextSteps = buildNextSteps({
    issue, matched: matchedCriteria, pages: relatedPages, similar: similarResolved,
    mentor: lastMentorComment, stall, rubricUrl: rubric.url, siteUrl,
  });

  return {
    issue, criteria: rubric.criteria, matchedCriteria, relatedPages, similarResolved,
    lastMentorComment, stall, nextSteps, rubricUrl: rubric.url, warnings,
  };
}

export async function buildStudioHealth(deps: Deps, projectKey: string): Promise<StudioHealth> {
  const warnings: string[] = [];
  const cfg = await deps.config.get(projectKey);
  const now = deps.now();
  const [{ issues, urls }, versions, deliverables] = await Promise.all([
    deps.jira.search(`project = "${projectKey}" AND issuetype not in subTaskIssueTypes() ORDER BY updated DESC`, 300),
    deps.jira.getVersions(projectKey).catch((e) => (warnings.push(`Milestones unavailable: ${errMsg(e)}`), [])),
    deps.confluence
      .pagesWithLabel(cfg.spaceKey, cfg.deliverableLabel)
      .catch((e) => (warnings.push(`Deliverable pages unavailable: ${errMsg(e)}`), [] as PageSummary[])),
  ]);
  if (!cfg.spaceKey) warnings.push('Set the course Confluence space in Settings to track required deliverables.');
  const stalled = findStalled(issues, now, cfg.staleDays);
  const unlinked = findUnlinkedDeliverables(deliverables, issues.map((i) => `${i.summary}\n${i.descriptionText}`), urls);
  return {
    projectKey,
    generatedAt: now.toISOString(),
    milestones: milestoneHealth(versions, issues, now),
    stalled: stalled.slice(0, 25),
    teams: teamRollup(issues, stalled),
    unlinkedDeliverables: unlinked,
    totals: { issues: issues.length, done: issues.filter((i) => i.statusCategory === 'done').length, stalled: stalled.length },
    warnings,
  };
}

// ---------- write actions (all run as the current user) ----------

export function planCommentAdf(steps: string[], author: 'Course Coach' | 'Studio Context' = 'Course Coach', rubricUrl?: string | null): AdfNode {
  const content: AdfNode[] = [p(strong(`Next-step plan (${author})`)), bulletList(steps.map((s) => [t(s)]))];
  if (rubricUrl) content.push(p(t('Checked against the '), link('course rubric', rubricUrl), t('.')));
  return doc(content);
}

export async function postPlan(deps: Deps, issueKey: string, steps: string[]): Promise<{ commentId: string; steps: number }> {
  if (!steps.length) throw new Error('A plan needs at least one step.');
  const cfg = await deps.config.get(issueKey.split('-')[0]);
  const rubric = await loadRubric(deps, cfg);
  const commentId = await deps.jira.addComment(issueKey, planCommentAdf(steps, 'Course Coach', rubric.url));
  return { commentId, steps: steps.length };
}

export async function createSubtask(deps: Deps, parentKey: string, summary: string, description: string): Promise<string> {
  const projectKey = parentKey.split('-')[0];
  const types = await deps.jira.issueTypes(projectKey);
  const sub = types.find((x) => x.subtask);
  if (!sub) throw new Error(`Project ${projectKey} has no sub-task issue type.`);
  return deps.jira.createIssue({
    project: { key: projectKey },
    parent: { key: parentKey },
    issuetype: { id: sub.id },
    summary: summary.slice(0, 250),
    ...(description ? { description: doc([p(t(description.slice(0, 2000)))]) } : {}),
    labels: ['course-coach'],
  });
}

export async function flagMentor(deps: Deps, issueKey: string, reason: string): Promise<{ notified: number }> {
  const cfg = await deps.config.get(issueKey.split('-')[0]);
  const mentors = cfg.mentorAccountIds;
  const intro: AdfNode[] = mentors.length ? mentors.flatMap((id) => [mention(id), t(' ')]) : [t('Mentor ')];
  await deps.jira.addComment(issueKey, doc([p(...intro, t('a student asked for help here.')), p(strong('Why: '), t(reason || 'Stuck and needs a quick review.'))]));
  await deps.jira.addLabels(issueKey, ['help-needed']);
  return { notified: mentors.length };
}
