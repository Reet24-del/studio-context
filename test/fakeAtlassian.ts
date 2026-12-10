// In-memory fake of the Jira + Confluence endpoints Studio Context uses.
// Lets us test orchestration and the seeder end-to-end without a real site.
import { Http, HttpResponse } from '../src/services/http';
import { JiraService } from '../src/services/jira';
import { ConfluenceService } from '../src/services/confluence';
import { ConfigService } from '../src/services/config';
import { Deps } from '../src/services/studio';
import { textToAdf } from '../src/lib/adf';

const SITE = 'https://uni.atlassian.net';

const res = (status: number, body: unknown): HttpResponse => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

interface FIssue {
  key: string; summary: string; description: any; status: 'To Do' | 'In Progress' | 'Done'; labels: string[];
  components: string[]; fixVersions: string[]; duedate: string | null; updated: string; created: string;
  assignee: string | null; parent: string | null; comments: Array<{ id: string; author: string; body: any; created: string }>;
}

const CAT = { 'To Do': 'new', 'In Progress': 'indeterminate', Done: 'done' } as const;

export class FakeAtlassian {
  issues: FIssue[] = [];
  versions: Array<{ id: string; name: string; releaseDate: string | null; released: boolean }> = [];
  components: string[] = [];
  pages: Array<{ id: string; title: string; storage: string; labels: string[]; spaceKey: string }> = [];
  spaces = [{ id: '900', key: 'CSE401' }];
  calls: string[] = [];
  isAdmin = true;
  componentsSupported = true;
  confluenceDown = false;
  private seq = 100;
  now = '2026-12-15T10:00:00.000Z';

  addIssue(i: Partial<FIssue> & { summary: string }): string {
    const key = `CSE-${this.issues.length + 1}`;
    this.issues.push({
      key, description: null, status: 'To Do', labels: [], components: [], fixVersions: [], duedate: null,
      updated: this.now, created: this.now, assignee: null, parent: null, comments: [], ...i,
    });
    return key;
  }

  addPage(title: string, storage: string, labels: string[] = []): string {
    const id = String(this.seq++);
    this.pages.push({ id, title, storage, labels, spaceKey: 'CSE401' });
    return id;
  }

  private rawIssue(i: FIssue) {
    return {
      key: i.key,
      self: `${SITE}/rest/api/3/issue/${i.key}`,
      fields: {
        summary: i.summary, description: i.description,
        status: { name: i.status, statusCategory: { key: CAT[i.status] } },
        assignee: i.assignee ? { accountId: i.assignee, displayName: i.assignee.toUpperCase() } : null,
        updated: i.updated, created: i.created, duedate: i.duedate, labels: i.labels,
        components: i.components.map((name) => ({ name })), fixVersions: i.fixVersions.map((name) => ({ name })),
        issuetype: { name: i.parent ? 'Sub-task' : 'Task' }, parent: i.parent ? { key: i.parent } : undefined,
      },
    };
  }

  /** Tiny JQL subset: project, statusCategory = Done, key != X, labels = "x", subtask exclusion. */
  private jql(jql: string): FIssue[] {
    let list = this.issues.slice();
    if (/statusCategory = Done/.test(jql)) list = list.filter((i) => i.status === 'Done');
    const notKey = jql.match(/key != "([^"]+)"/);
    if (notKey) list = list.filter((i) => i.key !== notKey[1]);
    const label = jql.match(/labels = "([^"]+)"/);
    if (label) list = list.filter((i) => i.labels.includes(label[1]));
    if (/subTaskIssueTypes/.test(jql)) list = list.filter((i) => !i.parent);
    return list;
  }

  http: Http = {
    jira: async (path, init) => {
      const method = init?.method ?? 'GET';
      this.calls.push(`jira ${method} ${path.split('?')[0]}`);
      const body: any = init?.body;
      let m: RegExpMatchArray | null;
      if (method === 'POST' && path === '/rest/api/3/search/jql') {
        const all = this.jql(body.jql);
        const start = body.nextPageToken ? Number(body.nextPageToken) : 0;
        const page = all.slice(start, start + body.maxResults);
        const next = start + body.maxResults < all.length ? String(start + body.maxResults) : undefined;
        return res(200, { issues: page.map((i) => this.rawIssue(i)), nextPageToken: next });
      }
      if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/comment/))) {
        const issue = this.issues.find((i) => i.key === m![1]);
        if (!issue) return res(404, { errorMessages: ['not found'] });
        if (method === 'POST') {
          const c = { id: String(this.seq++), author: 'me', body: body.body, created: this.now };
          issue.comments.unshift(c);
          return res(201, { id: c.id });
        }
        return res(200, {
          comments: issue.comments.map((c) => ({ id: c.id, author: { accountId: c.author, displayName: c.author === 'mentor1' ? 'Dr Rao' : 'Me' }, body: c.body, created: c.created })),
        });
      }
      if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/transitions/))) {
        const issue = this.issues.find((i) => i.key === m![1])!;
        const all = [{ id: '11', to: { statusCategory: { key: 'indeterminate' } }, name: 'In Progress' }, { id: '31', to: { statusCategory: { key: 'done' } }, name: 'Done' }];
        if (method === 'POST') {
          issue.status = body.transition.id === '31' ? 'Done' : 'In Progress';
          return res(204, {});
        }
        return res(200, { transitions: all });
      }
      if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/remotelink/))) return res(200, []);
      if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)/))) {
        const issue = this.issues.find((i) => i.key === m![1]);
        if (!issue) return res(404, { errorMessages: ['Issue does not exist'] });
        if (method === 'PUT') {
          body.update.labels.forEach((l: any) => !issue.labels.includes(l.add) && issue.labels.push(l.add));
          return res(204, {});
        }
        return res(200, this.rawIssue(issue));
      }
      if (method === 'POST' && path === '/rest/api/3/issue') {
        const f = body.fields;
        const key = this.addIssue({
          summary: f.summary, description: f.description, labels: f.labels ?? [],
          components: (f.components ?? []).map((c: any) => c.name), fixVersions: (f.fixVersions ?? []).map((v: any) => v.name),
          duedate: f.duedate ?? null, parent: f.parent?.key ?? null,
        });
        return res(201, { key });
      }
      if (path.startsWith('/rest/api/3/issue/createmeta/')) {
        return res(200, { issueTypes: [{ id: '1', name: 'Epic', subtask: false }, { id: '2', name: 'Task', subtask: false }, { id: '3', name: 'Subtask', subtask: true }] });
      }
      if (path.startsWith('/rest/api/3/mypermissions')) return res(200, { permissions: { ADMINISTER_PROJECTS: { havePermission: this.isAdmin } } });
      if (/\/project\/CSE\/versions$/.test(path)) return res(200, this.versions);
      if (/\/project\/CSE\/components$/.test(path)) return res(200, this.components.map((name) => ({ name })));
      if (/\/project\/CSE$/.test(path)) return res(200, { id: '10000', key: 'CSE', name: 'CSE-401 Capstone' });
      if (method === 'POST' && path === '/rest/api/3/version') {
        this.versions.push({ id: String(this.seq++), name: body.name, releaseDate: body.releaseDate, released: false });
        return res(201, {});
      }
      if (method === 'POST' && path === '/rest/api/3/component') {
        if (!this.componentsSupported) return res(400, { errorMessages: ['Components are not supported'] });
        this.components.push(body.name);
        return res(201, {});
      }
      return res(404, { errorMessages: [`fake: no route ${method} ${path}`] });
    },

    confluence: async (path, init) => {
      const method = init?.method ?? 'GET';
      this.calls.push(`confluence ${method} ${path.split('?')[0]}`);
      if (this.confluenceDown) return res(403, { message: 'Confluence is not connected' });
      const body: any = init?.body;
      const url = new URL(`https://x${path}`);
      let m: RegExpMatchArray | null;
      if (url.pathname === '/wiki/rest/api/search') {
        const cql = url.searchParams.get('cql') ?? '';
        let list = this.pages.slice();
        const title = cql.match(/title = "([^"]+)"/);
        if (title) list = list.filter((p) => p.title === title[1]);
        const label = cql.match(/label = "([^"]+)"/);
        if (label) list = list.filter((p) => p.labels.includes(label[1]));
        const text = cql.match(/text ~ "([^"]+)"/);
        if (text) {
          const words = text[1].toLowerCase().split(/\s+/);
          list = list.filter((p) => words.some((w) => `${p.title} ${p.storage}`.toLowerCase().includes(w)));
        }
        return res(200, {
          _links: { base: `${SITE}/wiki` },
          results: list.slice(0, Number(url.searchParams.get('limit') ?? 10)).map((p) => ({
            content: { id: p.id, type: 'page', title: p.title, _links: { webui: `/spaces/CSE401/pages/${p.id}` }, metadata: { labels: { results: p.labels.map((name) => ({ name })) } } },
            excerpt: p.storage.slice(0, 80),
          })),
        });
      }
      if (url.pathname === '/wiki/api/v2/spaces') {
        const key = url.searchParams.get('keys');
        return res(200, { results: this.spaces.filter((s) => s.key === key) });
      }
      if (method === 'POST' && url.pathname === '/wiki/api/v2/pages') {
        const id = this.addPage(body.title, body.body.value);
        return res(200, { id, _links: { webui: `/spaces/CSE401/pages/${id}`, base: `${SITE}/wiki` } });
      }
      if ((m = url.pathname.match(/^\/wiki\/api\/v2\/pages\/(\d+)$/))) {
        const p = this.pages.find((x) => x.id === m![1]);
        if (!p) return res(404, { message: 'not found' });
        return res(200, { id: p.id, title: p.title, body: { storage: { value: p.storage } }, _links: { webui: `/spaces/CSE401/pages/${p.id}`, base: `${SITE}/wiki` } });
      }
      if ((m = url.pathname.match(/^\/wiki\/rest\/api\/content\/(\d+)\/label$/))) {
        const p = this.pages.find((x) => x.id === m![1])!;
        body.forEach((l: any) => p.labels.push(l.name));
        return res(200, {});
      }
      return res(404, { message: `fake: no route ${method} ${path}` });
    },
  };

  deps(config: Record<string, unknown> = {}): Deps {
    const store = new Map<string, unknown>(Object.keys(config).length ? [['config:CSE', config]] : []);
    return {
      jira: new JiraService(this.http),
      confluence: new ConfluenceService(this.http, SITE),
      config: new ConfigService({ get: async (k) => store.get(k) as any, set: async (k, v) => void store.set(k, v) }),
      now: () => new Date(this.now),
    };
  }
}

export { SITE, textToAdf };
