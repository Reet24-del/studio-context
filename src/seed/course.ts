// Sample course used by "Load sample course". Realistic data for a university
// capstone studio, so judges can try the app in seconds on any Jira site.

export const RUBRIC_HTML = `<p>CSE-401 Capstone Studio grading rubric. Each team is graded on these criteria.</p>
<table><tbody>
<tr><th>Criterion</th><th>Weight</th><th>What good looks like</th></tr>
<tr><td>R1. Problem definition</td><td>15%</td><td>Clear target user, a real need backed by interviews or a user study, measurable success criteria.</td></tr>
<tr><td>R2. Architecture and API design</td><td>20%</td><td>Documented REST API endpoints, data model diagram, justified technology choices.</td></tr>
<tr><td>R3. Implementation quality</td><td>20%</td><td>Working features, readable code, code review on every pull request, no secrets in the repository.</td></tr>
<tr><td>R4. Testing and reliability</td><td>15%</td><td>Automated unit tests and integration tests, a test plan, continuous integration that runs on every push.</td></tr>
<tr><td>R5. User evaluation</td><td>15%</td><td>Usability testing with at least five users, findings recorded, changes made from feedback.</td></tr>
<tr><td>R6. Demo and documentation</td><td>15%</td><td>Five-minute live demo, README with setup steps, final report and demo day checklist completed.</td></tr>
</tbody></table>`;

export interface SeedPage {
  title: string;
  html: string;
  labels: string[];
}

export const PAGES: SeedPage[] = [
  {
    title: 'Lab 3: REST API design',
    labels: ['lab'],
    html: `<h2>Goal</h2><p>Design the REST API for your capstone before writing code.</p>
<ul><li>List resources and endpoints (GET, POST, PATCH, DELETE).</li><li>Write request and response examples in JSON.</li>
<li>Agree error codes: 400 for validation, 401 for auth, 404 for missing resources.</li><li>Draw the data model diagram and link it from your Jira epic.</li></ul>
<p>Common mistake: designing the database first and the API second. Start from what the user needs to do.</p>`,
  },
  {
    title: 'Lab 5: Testing with Vitest and CI',
    labels: ['lab'],
    html: `<h2>Goal</h2><p>Add automated unit tests and run them in continuous integration on every push.</p>
<ul><li>Install Vitest and write tests for pure functions first.</li><li>Mock network calls in integration tests.</li>
<li>Add a GitHub Actions workflow that runs npm test.</li><li>Record coverage in your test plan.</li></ul>`,
  },
  {
    title: 'Guide: Running a user study',
    labels: ['guide'],
    html: `<p>Usability testing with five users finds most problems. Prepare three tasks, observe without helping, record where users get stuck, then make changes from the feedback.</p>
<p>Consent: tell participants what you record and get a yes before starting.</p>`,
  },
  {
    title: 'Project Charter',
    labels: ['required-deliverable'],
    html: `<p>Every team submits a project charter: problem statement, target user, success criteria, team roles and risks.</p>`,
  },
  {
    title: 'Test Plan',
    labels: ['required-deliverable'],
    html: `<p>Every team submits a test plan: what is tested, how (unit, integration, usability), who owns it and the CI link.</p>`,
  },
  {
    title: 'Demo Day Checklist',
    labels: ['required-deliverable'],
    html: `<p>Before demo day: rehearsed five-minute demo, backup video, README setup steps verified on a clean machine, final report uploaded.</p>`,
  },
];

export const TEAMS = ['Team Neem', 'Team Peepal', 'Team Banyan'];

/** Milestones relative to the seeding day. */
export const MILESTONES = [
  { name: 'M1 Proposal', offsetDays: -12 },
  { name: 'M2 MVP', offsetDays: 5 },
  { name: 'M3 Final Demo', offsetDays: 21 },
];

export interface SeedIssue {
  summary: string;
  description: string;
  team: string;
  milestone: string;
  state: 'todo' | 'doing' | 'done';
  labels?: string[];
  dueOffsetDays?: number;
  comments?: string[];
}

export const ISSUES: SeedIssue[] = [
  // ---- done work (history the coach can learn from) ----
  { summary: 'Write project charter and success criteria', description: 'Drafted the Project Charter with target user (first-year hostel students), problem statement and three measurable success criteria. Reviewed with mentor.', team: 'Team Neem', milestone: 'M1 Proposal', state: 'done', labels: ['rubric-r1'] },
  { summary: 'Interview five hostel students about mess food complaints', description: 'Ran five 15-minute interviews. Biggest pain: no way to report bad food quickly. Notes summarised as user needs for the problem definition.', team: 'Team Neem', milestone: 'M1 Proposal', state: 'done' },
  { summary: 'Design REST API endpoints for complaints service', description: 'Followed Lab 3. Endpoints: POST /complaints, GET /complaints?hostel=, PATCH /complaints/:id/status. JSON examples and 400/401/404 error codes documented. Data model diagram linked.', team: 'Team Peepal', milestone: 'M1 Proposal', state: 'done', labels: ['api'] },
  { summary: 'Set up GitHub Actions to run unit tests on push', description: 'Added a workflow that installs dependencies and runs npm test with Vitest on every push and pull request. Fixed a flaky date test by mocking the clock.', team: 'Team Banyan', milestone: 'M2 MVP', state: 'done', labels: ['testing', 'ci'] },
  { summary: 'Remove API key accidentally committed to repo', description: 'Rotated the leaked key, moved secrets to environment variables, added .env to .gitignore and a pre-commit secret scan.', team: 'Team Peepal', milestone: 'M2 MVP', state: 'done', labels: ['security'] },

  // ---- in progress / stuck (what the dashboard should surface) ----
  { summary: 'Design API for bus-pass renewal service', description: 'Need endpoints for renewing a bus pass and checking status. Not sure how to model payments and errors.', team: 'Team Banyan', milestone: 'M2 MVP', state: 'doing', labels: ['api', 'blocked'], dueOffsetDays: -2, comments: ['Mentor: Start from Lab 3. List the resources first, then the error codes. Peepal solved a very similar API last month.'] },
  { summary: 'Add integration tests for complaint status updates', description: 'PATCH status endpoint has no tests yet. Want integration tests with mocked database before MVP.', team: 'Team Peepal', milestone: 'M2 MVP', state: 'doing', labels: ['testing'], dueOffsetDays: 3 },
  { summary: 'Build complaint submission form (mobile first)', description: 'React form with photo upload and hostel picker. Validation errors should be friendly.', team: 'Team Neem', milestone: 'M2 MVP', state: 'doing', dueOffsetDays: -1, comments: ['Mentor: Show the empty and error states in your demo, graders look for them.'] },
  { summary: 'Usability test MVP with five users', description: 'Plan three tasks and recruit five students for usability testing of the MVP.', team: 'Team Neem', milestone: 'M2 MVP', state: 'todo', dueOffsetDays: 4 },
  { summary: 'Data model for bus routes and stops', description: 'Tables for routes, stops and timings. Needs a diagram for the architecture review.', team: 'Team Banyan', milestone: 'M2 MVP', state: 'doing', labels: ['help-needed'] },
  { summary: 'Code review checklist for pull requests', description: 'Agree a checklist so every pull request gets a review before merge.', team: 'Team Peepal', milestone: 'M2 MVP', state: 'todo' },

  // ---- final milestone ----
  { summary: 'Write final report and README setup steps', description: 'Final report with results, README with setup steps tested on a clean machine.', team: 'Team Neem', milestone: 'M3 Final Demo', state: 'todo' },
  { summary: 'Rehearse five-minute demo and record backup video', description: 'Two rehearsals with a timer and a backup recording in case the live demo fails.', team: 'Team Banyan', milestone: 'M3 Final Demo', state: 'todo' },
  { summary: 'Accessibility pass on complaint form', description: 'Labels, contrast and keyboard navigation for the form.', team: 'Team Peepal', milestone: 'M3 Final Demo', state: 'todo' },
];

export function addDays(base: Date, days: number): string {
  const d = new Date(base.getTime() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}
