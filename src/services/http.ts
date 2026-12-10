// Thin HTTP abstraction so services can be unit-tested without Forge.
export interface HttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<any>;
  text(): Promise<string>;
}

export interface Http {
  jira(path: string, init?: { method?: string; body?: unknown }): Promise<HttpResponse>;
  confluence(path: string, init?: { method?: string; body?: unknown }): Promise<HttpResponse>;
}

export class AtlassianError extends Error {
  constructor(public product: 'jira' | 'confluence', public status: number, public path: string, detail: string) {
    super(`${product} ${status} on ${path.split('?')[0]}: ${detail.slice(0, 300)}`);
  }
}

export async function expectJson(product: 'jira' | 'confluence', path: string, res: HttpResponse): Promise<any> {
  if (res.status === 204) return {};
  if (!res.ok) throw new AtlassianError(product, res.status, path, await res.text().catch(() => ''));
  return res.json();
}

export const q = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
