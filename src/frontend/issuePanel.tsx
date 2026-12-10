// Issue panel: the student's view. What matters for this ticket, with citations.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Heading, Inline, Link, List, ListItem, Lozenge, SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { rovo } from '@forge/bridge';
import type { IssueContext } from '../lib/types';
import { AGENT, call, errorText, Muted, ReasonLozenges } from './shared';

function App() {
  const [ctx, setCtx] = useState<IssueContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState<string | null>(null);

  const load = () => {
    setError(null);
    call<IssueContext>('getIssueContext').then(setCtx).catch((e) => setError(errorText(e)));
  };
  useEffect(load, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Studio Context could not load">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }
  if (!ctx) return <Spinner label="Gathering course context" />;

  const postPlan = async () => {
    setPosting(true);
    try {
      await call('postPlan', { steps: ctx.nextSteps.map((s) => s.text) });
      setPosted('Plan posted as a comment.');
    } catch (e) {
      setPosted(`Could not post: ${errorText(e)}`);
    } finally {
      setPosting(false);
    }
  };

  const askCoach = () =>
    rovo.open({ type: 'forge', ...AGENT, prompt: `Help me with ${ctx.issue.key}: what should I do next, and does it meet the rubric?` }).catch(() => undefined);

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={ctx.issue.statusCategory === 'done' ? 'success' : ctx.issue.statusCategory === 'indeterminate' ? 'inprogress' : 'default'}>
          {ctx.issue.status}
        </Lozenge>
        <ReasonLozenges reasons={ctx.stall} />
        {ctx.issue.components[0] ? <Lozenge appearance="new">{ctx.issue.components[0]}</Lozenge> : null}
      </Inline>

      <Stack space="space.100">
        <Heading size="small">Next steps</Heading>
        <List type="ordered">
          {ctx.nextSteps.map((s) => (
            <ListItem key={s.id}>
              <Stack space="space.025">
                <Text>{s.text}</Text>
                <Inline space="space.050">
                  <Muted>{s.why}</Muted>
                  {s.source?.url ? <Link href={s.source.url} openNewTab>{s.source.label}</Link> : null}
                </Inline>
              </Stack>
            </ListItem>
          ))}
        </List>
        <Inline space="space.100">
          <Button appearance="primary" onClick={askCoach}>Ask Course Coach</Button>
          <Button onClick={postPlan} isDisabled={posting || !ctx.nextSteps.length}>{posting ? 'Posting…' : 'Post as plan'}</Button>
        </Inline>
        {posted ? <Muted>{posted}</Muted> : null}
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Rubric</Heading>
        {ctx.matchedCriteria.length ? (
          ctx.matchedCriteria.map((m) => (
            <Box key={m.criterion.id}>
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance="discovery" isBold>{m.criterion.id}</Lozenge>
                <Text weight="medium">{m.criterion.title}</Text>
                {m.criterion.weight ? <Muted>{`${m.criterion.weight}%`}</Muted> : null}
              </Inline>
              {m.criterion.description ? <Muted>{m.criterion.description}</Muted> : null}
            </Box>
          ))
        ) : (
          <Muted>No rubric line matched. Add a label like rubric-r3.</Muted>
        )}
        {ctx.rubricUrl ? <Link href={ctx.rubricUrl} openNewTab>Open full rubric</Link> : null}
      </Stack>

      {ctx.lastMentorComment ? (
        <SectionMessage appearance="discovery" title={`Latest from ${ctx.lastMentorComment.authorName}`}>
          <Text>{ctx.lastMentorComment.text.slice(0, 400)}</Text>
        </SectionMessage>
      ) : null}

      {ctx.relatedPages.length ? (
        <Stack space="space.050">
          <Heading size="small">From the course space</Heading>
          {ctx.relatedPages.map((p) => (
            <Link key={p.id} href={p.url} openNewTab>{p.title}</Link>
          ))}
        </Stack>
      ) : null}

      {ctx.similarResolved.length ? (
        <Stack space="space.050">
          <Heading size="small">Solved before</Heading>
          {ctx.similarResolved.map((s) => (
            <Inline key={s.issue.key} space="space.100">
              <Text weight="medium">{s.issue.key}</Text>
              <Text>{s.issue.summary}</Text>
            </Inline>
          ))}
        </Stack>
      ) : null}

      {ctx.warnings.length ? (
        <SectionMessage appearance="warning" title="Setup notes">
          {ctx.warnings.map((w, i) => <Text key={i}>{w}</Text>)}
        </SectionMessage>
      ) : null}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
