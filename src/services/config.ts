// Per-project course configuration, stored in Forge KVS (free, on Atlassian).
import { CourseConfig, DEFAULT_CONFIG } from '../lib/types';
import { cleanText } from '../lib/validate';

export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

const keyFor = (projectKey: string) => `config:${projectKey}`;

export function normaliseConfig(projectKey: string, input: Partial<CourseConfig> | undefined): CourseConfig {
  const staleDays = Number(input?.staleDays);
  return {
    projectKey,
    spaceKey: cleanText(input?.spaceKey ?? DEFAULT_CONFIG.spaceKey, 50).toUpperCase().replace(/[^A-Z0-9~_]/g, ''),
    rubricPageId: cleanText(String(input?.rubricPageId ?? ''), 30).replace(/\D/g, ''),
    deliverableLabel: cleanText(input?.deliverableLabel || DEFAULT_CONFIG.deliverableLabel, 60).toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
    staleDays: Number.isFinite(staleDays) && staleDays >= 1 && staleDays <= 60 ? Math.round(staleDays) : DEFAULT_CONFIG.staleDays,
    mentorAccountIds: (Array.isArray(input?.mentorAccountIds) ? input!.mentorAccountIds : [])
      .map((x) => cleanText(String(x), 128))
      .filter((x) => /^[A-Za-z0-9:_-]{6,128}$/.test(x))
      .slice(0, 20),
  };
}

export class ConfigService {
  constructor(private store: KeyValueStore) {}

  async get(projectKey: string): Promise<CourseConfig> {
    return normaliseConfig(projectKey, await this.store.get<Partial<CourseConfig>>(keyFor(projectKey)));
  }

  async save(projectKey: string, input: Partial<CourseConfig>): Promise<CourseConfig> {
    const cfg = normaliseConfig(projectKey, input);
    await this.store.set(keyFor(projectKey), cfg);
    return cfg;
  }
}
