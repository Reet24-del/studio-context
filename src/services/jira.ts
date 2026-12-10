// Jira Cloud REST v3 calls and response mapping.
import { CommentSummary, IssueSummary, StatusCategory, VersionSummary } from '../lib/types';
import { adfToText, adfUrls, AdfNode } from '../lib/adf';
import { expectJson, Http, q } from './http';

export const ISSUE_FIELDS = [
  'summary', 'description', 'status', 'assignee', 'updated', 'created', 'duedate',
  'labels', 'components', 'fixVersions', 'issuetype', 'parent', 'customfield_10021',
];

export function mapStatusCategory(key: unknown): StatusCategory {
  return key === 'done' ? 'done' : key === 'indeterminate' ? 'indeterminate' : 'new';
}

/** A Jira "Flagged" impediment shows up as a custom field array containing {value: "Impediment"}. */
function isFlagged(fields: Record<string, any>): boolean {
  return Object.entries(fields).some(
    ([k, v]) => k.startsWith('customfield_') && Array.isArray(v) && v.some((x) => x && typeof x === 'object' && x.value === 'Impediment'),
  );
}

export function mapIssue(raw: any): IssueSummary {
  const f = raw?.fields ?? {};
  return {
    key: raw.key,
    summary: f.summary ?? '',
    descriptionText: adfToText(f.description),
    status: f.status?.name ?? 'Unknown',
    statusCategory: mapStatusCategory(f.status?.statusCategory?.key),
    assigneeId: f.assignee?.accountId ?? null,
    assigneeName: f.assignee?.displayName ?? null,
    updated: f.updated ?? f.created ?? new Date(0).toISOString(),
    created: f.created ?? new Date(0).toISOString(),
    dueDate: f.duedate ?? null,
    labels: f.labels ?? [],
    components: (f.components ?? []).map((c: any) => c.name),
    fixVersions: (f.fixVersions ?? []).map((v: any) => v.name),
    issueType: f.issuetype?.name ?? 'Task',
    flagged: isFlagged(f),
    parentKey: f.parent?.key ?? null,
  };
}

export function mapComment(raw: any): CommentSummary {
  return {
    id: String(raw.id),
    authorId: raw.author?.accountId ?? '',
    authorName: raw.author?.displayName ?? 'Someone',
    created: raw.created ?? '',
    text: adfToText(raw.body),
  };
}

export function siteFromSelf(self: unknown): string {
  try {
    return typeof self === 'string' ? new URL(self).origin : '';
  } catch {
    return '';
  }
}

export class JiraService {
  constructor(private http: Http) {}

  private async call(path: string, init?: { method?: string; body?: unknown }) {
    return expectJson('jira', path, await this.http.jira(path, init));
  }

  async getIssue(key: string): Promise<{ issue: IssueSummary; urls: string[]; site: string }> {
    const raw = await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}?${q({ fields: ISSUE_FIELDS.join(',') })}`);
    return { issue: mapIssue(raw), urls: adfUrls(raw.fields?.description), site: siteFromSelf(raw.self) };
  }

  /** Enhanced JQL search (POST /search/jql) with token pagination, capped for safety. */
  async search(jql: string, max = 200): Promise<{ issues: IssueSummary[]; urls: string[] }> {
    const issues: IssueSummary[] = [];
    const urls: string[] = [];
    let nextPageToken: string | undefined;
    do {
      const body: Record<string, unknown> = { jql, fields: ISSUE_FIELDS, maxResults: Math.min(100, max - issues.length) };
      if (nextPageToken) body.nextPageToken = nextPageToken;
      const page = await this.call('/rest/api/3/search/jql', { method: 'POST', body });
      for (const raw of page.issues ?? []) {
        issues.push(mapIssue(raw));
        urls.push(...adfUrls(raw.fields?.description));
      }
      nextPageToken = page.nextPageToken;
    } while (nextPageToken && issues.length < max);
    return { issues, urls };
  }

  async getComments(key: string, max = 50): Promise<CommentSummary[]> {
    const res = await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}/comment?${q({ maxResults: max, orderBy: '-created' })}`);
    return (res.comments ?? []).map(mapComment);
  }

  async getRemoteLinkUrls(key: string): Promise<string[]> {
    const res = await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}/remotelink`);
    return (Array.isArray(res) ? res : []).map((r: any) => r.object?.url).filter(Boolean);
  }

  async getVersions(projectKey: string): Promise<VersionSummary[]> {
    const res = await this.call(`/rest/api/3/project/${encodeURIComponent(projectKey)}/versions`);
    return (Array.isArray(res) ? res : []).map((v: any) => ({ id: String(v.id), name: v.name, releaseDate: v.releaseDate ?? null, released: !!v.released }));
  }

  async getProject(projectKey: string): Promise<{ id: string; key: string; name: string }> {
    const p = await this.call(`/rest/api/3/project/${encodeURIComponent(projectKey)}`);
    return { id: String(p.id), key: p.key, name: p.name };
  }

  async addComment(key: string, body: AdfNode): Promise<string> {
    const res = await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}/comment`, { method: 'POST', body: { body } });
    return String(res.id);
  }

  async addLabels(key: string, labels: string[]): Promise<void> {
    await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: { update: { labels: labels.map((l) => ({ add: l })) } },
    });
  }

  async issueTypes(projectKey: string): Promise<Array<{ id: string; name: string; subtask: boolean }>> {
    const res = await this.call(`/rest/api/3/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes`);
    const list = res.issueTypes ?? res.values ?? [];
    return list.map((t: any) => ({ id: String(t.id), name: t.name, subtask: !!t.subtask }));
  }

  async createIssue(fields: Record<string, unknown>): Promise<string> {
    const res = await this.call('/rest/api/3/issue', { method: 'POST', body: { fields } });
    return res.key;
  }

  async createVersion(projectId: string, name: string, releaseDate: string): Promise<void> {
    await this.call('/rest/api/3/version', { method: 'POST', body: { projectId: Number(projectId), name, releaseDate } });
  }

  async createComponent(projectKey: string, name: string): Promise<void> {
    await this.call('/rest/api/3/component', { method: 'POST', body: { project: projectKey, name } });
  }

  async components(projectKey: string): Promise<string[]> {
    const res = await this.call(`/rest/api/3/project/${encodeURIComponent(projectKey)}/components`);
    return (Array.isArray(res) ? res : []).map((c: any) => c.name);
  }

  /** True if the current user can administer the project (used to gate settings and seeding). */
  async canAdminister(projectKey: string): Promise<boolean> {
    const res = await this.call(`/rest/api/3/mypermissions?${q({ projectKey, permissions: 'ADMINISTER_PROJECTS' })}`);
    return !!res.permissions?.ADMINISTER_PROJECTS?.havePermission;
  }

  /** Move an issue to the first transition whose target status is in the given category. */
  async transitionTo(key: string, category: 'indeterminate' | 'done'): Promise<boolean> {
    const res = await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}/transitions`);
    const tr = (res.transitions ?? []).find((t: any) => t.to?.statusCategory?.key === category);
    if (!tr) return false;
    await this.call(`/rest/api/3/issue/${encodeURIComponent(key)}/transitions`, { method: 'POST', body: { transition: { id: tr.id } } });
    return true;
  }
}
