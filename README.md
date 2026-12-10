# Studio Context

**A course coach inside Jira for university project courses.** Built on Atlassian Forge with Jira, Confluence and Rovo for Codegeist 2026, in the *Apps for Specialized Industries* category (education).

In a capstone or studio course, the work lives in Jira, while the rubric, lab notes and required deliverables live in Confluence. Mentor feedback ends up scattered across comments. Students don't know what to do next, and faculty can't tell which teams are stuck without opening every ticket.

Studio Context links those pieces together:

| Who | Where | What they get |
| --- | --- | --- |
| Student | **Issue panel** on every Jira issue | Up to 5 next steps with the reason for each, the matching rubric line and its weight, the closest lab page, a similar issue already solved in this course, and the latest mentor comment. One click posts the plan as a comment. |
| Faculty / mentor | **Studio** project page | Milestone progress and risk, a "needs attention" list with reasons (overdue, blocked, idle, no owner, flagged), per-team rollup, and required Confluence deliverables that no issue links to yet. |
| Both | **Course Coach** Rovo agent | Ask "What should I do next?", "Does this meet the rubric?" or "Which teams need me this week?". The agent answers with citations and can post a plan, split work into a sub-task, or flag a mentor, but only after the user says yes. |

Course Coach coaches; it does not do students' graded work. The prompt tells it to give steps and pointers, not answers.

## How it works

```
Jira issue / project ──► Forge resolvers & Rovo actions (TypeScript, run as the user)
                              │
          ┌───────────────────┼──────────────────────────┐
          ▼                   ▼                          ▼
   Jira REST v3         Confluence (CQL + v2)      Forge KVS (course settings)
   issues, comments,    rubric page, lab pages,
   versions, search     deliverable labels
          └──────────► pure logic in src/lib ◄───────────┘
                rubric parser · stall detection · milestone risk
                TF-IDF similar issues · deliverable linking · next steps
```

- **Runs on Atlassian.** No external servers, no paid LLM. The AI part is Rovo, and the facts it uses come from deterministic, tested code.
- **Permission-aware.** Every Jira and Confluence call uses `asUser()`, so a student only sees what they can already see. Settings and the sample-course loader require project admin.
- **LLM inputs are never trusted.** Rovo action inputs are validated, and the issue in context always wins over an issue key the model suggests.
- **Degrades gracefully.** If Confluence isn't connected, or the course has no rubric yet, the panel still works and shows a setup note.

### Rubric format
Put a page titled **Rubric** in the course space (or set its page id in Settings). Studio Context understands:
- a table: `Criterion | Weight | What good looks like`, for example `R2. Architecture and API design | 20% | Documented REST endpoints…`
- or a list: `R2. Architecture and API design (20%) - documented REST endpoints…`

Issues are matched to rubric lines by keyword. A label such as `rubric-r2` pins the match.

### Conventions
- **Milestones** = Jira versions (releases) with a release date.
- **Teams** = Jira components (or `team-<name>` labels on team-managed projects).
- **Required deliverables** = Confluence pages with the label `required-deliverable`. A page counts as linked when any issue mentions its title or links to it.
- **Mentor feedback** = comments by the configured mentor accounts, or any comment starting with `Mentor:`.
- **Stalled** = in progress and idle for N days (default 5), overdue, labelled `blocked`/`help-needed`, flagged, or in progress with no owner.

## Try it in 2 minutes (judges)

1. Install the app with the installation link from the Devpost page. Approve Jira, and connect Confluence when asked.
2. Use a **company-managed** Jira project (Scrum or Kanban) and any Confluence space you can edit.
3. In the project sidebar open **Studio → Settings**, enter the Confluence space key, click **Save**, then **Load sample course**. This creates a rubric, lab and guide pages, three required deliverables, three milestones, three teams and 14 student issues. It skips anything that already exists.
4. Open the **Studio** tab to see the faculty view.
5. Open the issue **"Design API for bus-pass renewal service"** to see the **Studio Context** panel, then click **Ask Course Coach**.
6. In Rovo chat, try: *"Which teams need me this week?"* and *"Post this plan on the issue."*

## Develop

Requirements: Node.js 22 or 24 LTS, the Forge CLI (`npm i -g @forge/cli`), and a free Atlassian developer site (`forge site provision`).

```bash
npm install
npm test            # 50 unit + integration tests (in-memory fake Jira/Confluence)
npm run typecheck
forge register      # once: gives the app its own id in manifest.yml
forge deploy
forge install --demo-site   # pick Jira; then connect Confluence from the app's settings
forge tunnel        # optional hot reload while developing
```

Project layout:

```
manifest.yml               Forge modules: issue panel, project page, Rovo agent, 6 actions, rovo:mcp
prompts/course-coach.txt   Rovo agent instructions
src/lib/                   pure, tested logic (no Forge imports)
src/services/              Jira, Confluence, config (KVS) and orchestration
src/actions/               Rovo action handlers
src/resolvers/             UI resolvers
src/frontend/              UI Kit (React) issue panel and Studio page
src/seed/                  sample course data and loader
test/                      Vitest tests and an in-memory fake Atlassian site
```

## Cost

Everything runs on Forge's free tier and the free Codegeist developer site. The app does not call Forge LLM APIs, so it has no LLM charges.

## License

MIT © 2026 Reet Singh
