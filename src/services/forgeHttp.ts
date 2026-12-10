// Forge adapter for the Http interface. Calls run as the current user, so Jira and
// Confluence permissions are always respected (students only see what they can see).
import api, { assumeTrustedRoute } from '@forge/api';
import { Http } from './http';

const init = (i?: { method?: string; body?: unknown }) => ({
  method: i?.method ?? 'GET',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  ...(i?.body !== undefined ? { body: JSON.stringify(i.body) } : {}),
});

export const forgeHttp: Http = {
  jira: (path, i) => api.asUser().requestJira(assumeTrustedRoute(path), init(i)) as any,
  confluence: (path, i) => api.asUser().requestConfluence(assumeTrustedRoute(path), init(i)) as any,
};
