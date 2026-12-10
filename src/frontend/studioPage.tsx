// Studio project page: the faculty view. Milestones, stalled work, teams,
// missing deliverables, plus Settings and "Load sample course".
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Link, ProgressBar, SectionMessage, Spinner, Stack,
  Tab, TabList, TabPanel, Tabs, Text, Textfield, Label, Badge,
} from '@forge/react';
import { rovo } from '@forge/bridge';
import type { CourseConfig, StudioHealth } from '../lib/types';
import { AGENT, call, errorText, Muted, ReasonLozenges, RiskLozenge } from './shared';

const SEED_STEPS = ['pages', 'structure', 'issues-1', 'issues-2'] as const;

function Overview({ refreshKey }: { refreshKey: number }) {
  const [h, setH] = useState<StudioHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setH(null);
    call<StudioHealth>('getStudioHealth').then(setH).catch((e) => setError(errorText(e)));
  }, [refreshKey]);

  if (error) return <SectionMessage appearance="error" title="Could not load the studio"><Text>{error}</Text></SectionMessage>;
  if (!h) return <Spinner label="Reading the course" />;

  return (
    <Stack space="space.300">
      <Inline space="space.300" shouldWrap>
        <Stat label="Issues" value={h.totals.issues} />
        <Stat label="Done" value={h.totals.done} />
        <Stat label="Need attention" value={h.totals.stalled} appearance={h.totals.stalled ? 'removed' : 'added'} />
        <Stat label="Missing deliverables" value={h.unlinkedDeliverables.length} appearance={h.unlinkedDeliverables.length ? 'important' : 'added'} />
        <Button
          appearance="primary"
          onClick={() => rovo.open({ type: 'forge', ...AGENT, prompt: `Which ${h.projectKey} teams need me this week, and why?` }).catch(() => undefined)}
        >
          Ask Course Coach
        </Button>
      </Inline>

      <Stack space="space.100">
        <Heading size="small">Milestones</Heading>
        {h.milestones.length ? (
          <DynamicTable
            head={{ cells: [{ key: 'm', content: 'Milestone' }, { key: 'd', content: 'Due' }, { key: 'p', content: 'Progress' }, { key: 'r', content: 'Risk' }] }}
            rows={h.milestones.map((m) => ({
              key: m.name,
              cells: [
                { key: 'm', content: m.name },
                { key: 'd', content: m.releaseDate ? `${m.releaseDate}${m.daysLeft !== null ? ` (${m.daysLeft >= 0 ? `${m.daysLeft}d left` : `${-m.daysLeft}d late`})` : ''}` : 'No date' },
                { key: 'p', content: <Stack space="space.050"><ProgressBar value={m.percentDone / 100} ariaLabel={`${m.percentDone}% done`} /><Muted>{`${m.done}/${m.total} done`}</Muted></Stack> },
                { key: 'r', content: <RiskLozenge risk={m.risk} /> },
              ],
            }))}
          />
        ) : (
          <Muted>No milestones yet. Create Jira versions (releases) such as "M2 MVP" with due dates.</Muted>
        )}
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Needs attention</Heading>
        {h.stalled.length ? (
          <DynamicTable
            head={{ cells: [{ key: 'k', content: 'Issue' }, { key: 't', content: 'Team' }, { key: 'a', content: 'Owner' }, { key: 'w', content: 'Why' }] }}
            rows={h.stalled.map((s) => ({
              key: s.issue.key,
              cells: [
                { key: 'k', content: <Stack space="space.0"><Text weight="medium">{s.issue.key}</Text><Muted>{s.issue.summary}</Muted></Stack> },
                { key: 't', content: s.issue.components[0] ?? (s.issue.labels.find((l) => l.startsWith('team-')) ?? '-') },
                { key: 'a', content: s.issue.assigneeName ?? 'Nobody' },
                { key: 'w', content: <Inline space="space.050" shouldWrap><ReasonLozenges reasons={s.reasons} /></Inline> },
              ],
            }))}
          />
        ) : (
          <Muted>Nothing is stuck. Nice.</Muted>
        )}
      </Stack>

      <Inline space="space.400" shouldWrap alignBlock="start">
        <Stack space="space.100">
          <Heading size="small">Teams</Heading>
          <DynamicTable
            head={{ cells: [{ key: 't', content: 'Team' }, { key: 'o', content: 'Open' }, { key: 's', content: 'Stuck' }, { key: 'd', content: 'Done' }] }}
            rows={h.teams.map((t) => ({
              key: t.team,
              cells: [
                { key: 't', content: t.team },
                { key: 'o', content: String(t.open) },
                { key: 's', content: <Badge appearance={t.stalled ? 'removed' : 'default'}>{t.stalled}</Badge> },
                { key: 'd', content: String(t.done) },
              ],
            }))}
          />
        </Stack>
        <Stack space="space.100">
          <Heading size="small">Required deliverables not linked from any issue</Heading>
          {h.unlinkedDeliverables.length ? (
            h.unlinkedDeliverables.map((p) => <Link key={p.id} href={p.url} openNewTab>{p.title}</Link>)
          ) : (
            <Muted>Every required page is linked from Jira.</Muted>
          )}
        </Stack>
      </Inline>

      {h.warnings.length ? (
        <SectionMessage appearance="warning" title="Setup notes">{h.warnings.map((w, i) => <Text key={i}>{w}</Text>)}</SectionMessage>
      ) : null}
      <Muted>{`Updated ${new Date(h.generatedAt).toLocaleString()}`}</Muted>
    </Stack>
  );
}

function Stat({ label, value, appearance = 'default' }: { label: string; value: number; appearance?: 'default' | 'removed' | 'added' | 'important' }) {
  return (
    <Box>
      <Muted>{label}</Muted>
      <Badge appearance={appearance}>{value}</Badge>
    </Box>
  );
}

function Settings({ onChanged }: { onChanged: () => void }) {
  const [cfg, setCfg] = useState<CourseConfig | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mentors, setMentors] = useState('');

  useEffect(() => {
    call<{ config: CourseConfig; canEdit: boolean }>('getConfig')
      .then((r) => { setCfg(r.config); setCanEdit(r.canEdit); setMentors(r.config.mentorAccountIds.join(', ')); })
      .catch((e) => setMsg(errorText(e)));
  }, []);

  if (!cfg) return msg ? <SectionMessage appearance="error"><Text>{msg}</Text></SectionMessage> : <Spinner />;

  const field = (key: keyof CourseConfig, label: string, help: string) => (
    <Stack space="space.050">
      <Label labelFor={`f-${key}`}>{label}</Label>
      <Textfield
        id={`f-${key}`}
        value={String(cfg[key] ?? '')}
        isDisabled={!canEdit}
        onChange={(e: any) => setCfg({ ...cfg, [key]: e.target.value })}
      />
      <Muted>{help}</Muted>
    </Stack>
  );

  const save = async () => {
    setBusy(true);
    try {
      const saved = await call<CourseConfig>('saveConfig', {
        config: { ...cfg, mentorAccountIds: mentors.split(/[\s,]+/).filter(Boolean) },
      });
      setCfg(saved);
      setMsg('Saved.');
      onChanged();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const seed = async () => {
    setBusy(true);
    try {
      await call('saveConfig', { config: { ...cfg, mentorAccountIds: mentors.split(/[\s,]+/).filter(Boolean) } });
      const log: string[] = [];
      for (const step of SEED_STEPS) {
        setMsg(`Loading sample course: ${step}…`);
        const r = await call<{ done: string[]; skipped: string[] }>('seedStep', { step });
        log.push(`${step}: ${r.done.length} created, ${r.skipped.length} already there`);
      }
      const r = await call<{ config: CourseConfig }>('getConfig');
      setCfg(r.config);
      setMsg(`Sample course ready. ${log.join(' · ')}`);
      onChanged();
    } catch (e) {
      setMsg(`Sample course stopped: ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack space="space.200">
      {!canEdit ? <SectionMessage appearance="information"><Text>Only project admins (faculty) can change these settings.</Text></SectionMessage> : null}
      {field('spaceKey', 'Course Confluence space key', 'Where the rubric, labs and deliverable pages live, e.g. CSE401.')}
      {field('rubricPageId', 'Rubric page id', 'Leave empty to use the page titled "Rubric" in the space.')}
      {field('deliverableLabel', 'Required deliverable label', 'Confluence label on pages every team must link, e.g. required-deliverable.')}
      {field('staleDays', 'Days before in-progress work counts as stalled', 'Default 5.')}
      <Stack space="space.050">
        <Label labelFor="f-mentors">Mentor account ids</Label>
        <Textfield id="f-mentors" value={mentors} isDisabled={!canEdit} onChange={(e: any) => setMentors(e.target.value)} />
        <Muted>Comma separated. Mentors are @mentioned when a student asks for help. Comments starting with "Mentor:" also count as mentor feedback.</Muted>
      </Stack>
      <Inline space="space.100">
        <Button appearance="primary" onClick={save} isDisabled={!canEdit || busy}>Save</Button>
        <Button onClick={seed} isDisabled={!canEdit || busy || !cfg.spaceKey}>Load sample course</Button>
      </Inline>
      <Muted>Load sample course adds a rubric, three lab and guide pages, three required deliverables, three milestones, three teams and 14 student issues. It skips anything that already exists.</Muted>
      {msg ? <Text>{msg}</Text> : null}
    </Stack>
  );
}

function App() {
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <Tabs id="studio-tabs">
      <TabList>
        <Tab>Studio</Tab>
        <Tab>Settings</Tab>
      </TabList>
      <TabPanel>
        <Box padding="space.200"><Overview refreshKey={refreshKey} /></Box>
      </TabPanel>
      <TabPanel>
        <Box padding="space.200"><Settings onChanged={() => setRefreshKey((k) => k + 1)} /></Box>
      </TabPanel>
    </Tabs>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
