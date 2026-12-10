// Production wiring: Forge HTTP + Forge KVS.
import { kvs } from '@forge/kvs';
import { forgeHttp } from './forgeHttp';
import { JiraService } from './jira';
import { ConfluenceService } from './confluence';
import { ConfigService } from './config';
import { Deps } from './studio';

export function makeDeps(siteUrl = ''): Deps {
  return {
    jira: new JiraService(forgeHttp),
    confluence: new ConfluenceService(forgeHttp, siteUrl),
    config: new ConfigService({ get: (k) => kvs.get(k), set: (k, v) => kvs.set(k, v) }),
    now: () => new Date(),
  };
}
