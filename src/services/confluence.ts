// Confluence Cloud calls: CQL search (v1) and pages (v2).
import { PageSummary } from '../lib/types';
import { stripHtml, truncate } from '../lib/text';
import { expectJson, Http, q } from './http';

const cqlString = (s: string) => `"${s.replace(/["\\]/g, ' ').trim()}"`;

export function mapSearchResult(r: any, base: string): PageSummary {
  const c = r.content ?? r;
  const webui = c._links?.webui ?? r.url ?? '';
  return {
    id: String(c.id),
    title: c.title ?? r.title ?? 'Untitled',
    url: webui.startsWith('http') ? webui : `${base}${webui}`,
    excerpt: truncate(stripHtml(r.excerpt ?? ''), 240),
    labels: (c.metadata?.labels?.results ?? []).map((l: any) => l.name),
  };
}

export class ConfluenceService {
  constructor(private http: Http, private siteUrl = '') {}

  private async call(path: string, init?: { method?: string; body?: unknown }) {
    return expectJson('confluence', path, await this.http.confluence(path, init));
  }

  private base(res: any) {
    return res?._links?.base ?? (this.siteUrl ? `${this.siteUrl}/wiki` : '');
  }

  async search(cql: string, limit = 10): Promise<PageSummary[]> {
    const res = await this.call(`/wiki/rest/api/search?${q({ cql, limit, expand: 'content.metadata.labels' })}`);
    const base = this.base(res);
    return (res.results ?? []).filter((r: any) => (r.content?.type ?? 'page') === 'page').map((r: any) => mapSearchResult(r, base));
  }

  /** Pages in the course space that match free-text terms. */
  searchSpace(spaceKey: string, terms: string[], limit = 6): Promise<PageSummary[]> {
    const text = terms.slice(0, 8).join(' ');
    if (!spaceKey || !text) return Promise.resolve([]);
    return this.search(`space = ${cqlString(spaceKey)} AND type = page AND text ~ ${cqlString(text)}`, limit);
  }

  pagesWithLabel(spaceKey: string, label: string, limit = 25): Promise<PageSummary[]> {
    if (!spaceKey || !label) return Promise.resolve([]);
    return this.search(`space = ${cqlString(spaceKey)} AND type = page AND label = ${cqlString(label)}`, limit);
  }

  async findByTitle(spaceKey: string, title: string): Promise<PageSummary | null> {
    if (!spaceKey) return null;
    const hits = await this.search(`space = ${cqlString(spaceKey)} AND type = page AND title = ${cqlString(title)}`, 1);
    return hits[0] ?? null;
  }

  async getPageStorage(id: string): Promise<{ id: string; title: string; storage: string; url: string }> {
    const res = await this.call(`/wiki/api/v2/pages/${encodeURIComponent(id)}?${q({ 'body-format': 'storage' })}`);
    const webui = res._links?.webui ?? '';
    return { id: String(res.id), title: res.title, storage: res.body?.storage?.value ?? '', url: webui ? `${this.base(res)}${webui}` : '' };
  }

  async spaceId(spaceKey: string): Promise<string | null> {
    const res = await this.call(`/wiki/api/v2/spaces?${q({ keys: spaceKey, limit: 1 })}`);
    return res.results?.[0]?.id ? String(res.results[0].id) : null;
  }

  async createPage(spaceId: string, title: string, storage: string): Promise<{ id: string; url: string }> {
    const res = await this.call('/wiki/api/v2/pages', {
      method: 'POST',
      body: { spaceId, status: 'current', title, body: { representation: 'storage', value: storage } },
    });
    return { id: String(res.id), url: res._links?.webui ? `${this.base(res)}${res._links.webui}` : '' };
  }

  async addLabels(pageId: string, labels: string[]): Promise<void> {
    if (!labels.length) return;
    await this.call(`/wiki/rest/api/content/${encodeURIComponent(pageId)}/label`, {
      method: 'POST',
      body: labels.map((name) => ({ prefix: 'global', name })),
    });
  }
}
