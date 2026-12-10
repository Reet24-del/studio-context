// Deterministic next-step suggestions shown in the issue panel and returned to Rovo.
// Rovo turns these into natural language; the facts and citations come from here.
import { CommentSummary, IssueSummary, NextStep, PageSummary, RubricCriterion, StallReason } from './types';
import { describeReason } from './stall';
import { truncate } from './text';

export interface NextStepInput {
  issue: IssueSummary;
  matched: Array<{ criterion: RubricCriterion; score: number }>;
  pages: PageSummary[];
  similar: Array<{ issue: IssueSummary; score: number }>;
  mentor: CommentSummary | null;
  stall: StallReason[];
  rubricUrl: string | null;
  siteUrl: string;
}

export function buildNextSteps(x: NextStepInput): NextStep[] {
  const steps: NextStep[] = [];
  const add = (s: NextStep) => steps.length < 5 && steps.push(s);

  if (x.issue.statusCategory === 'done') {
    add({ id: 'done', text: 'This is done. Link the evidence (demo, PR or doc) so the grader can find it.', why: 'Graders mark what they can see.' });
    return steps;
  }

  if (x.mentor && x.mentor.created >= x.issue.updated.slice(0, 10)) {
    add({
      id: 'mentor',
      text: `Reply to ${x.mentor.authorName}'s feedback: "${truncate(x.mentor.text.replace(/\s+/g, ' '), 90)}"`,
      why: 'The latest mentor comment has not been answered with new work yet.',
    });
  } else if (x.mentor) {
    add({ id: 'mentor', text: `Check you addressed ${x.mentor.authorName}'s last comment before moving on.`, why: 'Mentor feedback is the fastest signal of what graders want.' });
  }

  for (const r of x.stall) {
    if (r.kind === 'blocked-label' || r.kind === 'flagged') {
      add({ id: 'unblock', text: 'Write what is blocking you in one sentence and flag your mentor.', why: describeReason(r) });
    } else if (r.kind === 'overdue') {
      add({ id: 'overdue', text: 'Agree a new date with your team, or split this into a smaller piece you can finish today.', why: describeReason(r) });
    } else if (r.kind === 'no-update') {
      add({ id: 'idle', text: 'Post a short progress update (done / next / blocked).', why: describeReason(r) });
    } else if (r.kind === 'unassigned-in-progress') {
      add({ id: 'owner', text: 'Pick one owner for this issue.', why: describeReason(r) });
    }
  }

  const top = x.matched[0];
  if (top) {
    add({
      id: `rubric-${top.criterion.id}`,
      text: `Check it against ${top.criterion.id} "${top.criterion.title}"${top.criterion.weight ? ` (${top.criterion.weight}% of the grade)` : ''}${top.criterion.description ? `: ${truncate(top.criterion.description, 110)}` : ''}`,
      why: 'This issue maps to that rubric line.',
      source: { label: 'Rubric', url: x.rubricUrl ?? undefined },
    });
  } else if (x.rubricUrl) {
    add({ id: 'rubric-none', text: 'Add a rubric-rN label so it is clear which grade line this work earns.', why: 'No rubric criterion matched this issue.', source: { label: 'Rubric', url: x.rubricUrl } });
  }

  if (x.pages[0]) {
    add({ id: 'page', text: `Read "${x.pages[0].title}" before you start.`, why: 'Closest lab or guide page in the course space.', source: { label: x.pages[0].title, url: x.pages[0].url } });
  }

  if (x.similar[0]) {
    const s = x.similar[0].issue;
    add({ id: 'similar', text: `See how ${s.key} "${truncate(s.summary, 60)}" was solved.`, why: 'A resolved issue in this course looks similar.', source: { label: s.key, url: `${x.siteUrl}/browse/${s.key}` } });
  }

  if (!steps.length) add({ id: 'start', text: 'Write the acceptance criteria for this issue in two or three bullets.', why: 'Clear criteria make it easy to finish and to grade.' });
  return steps;
}
