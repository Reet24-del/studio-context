import React from 'react';
import { invoke } from '@forge/bridge';
import { Lozenge, Text } from '@forge/react';
import type { Risk, StallReason } from '../lib/types';

export const AGENT = { agentKey: 'course-coach', agentName: 'Course Coach' };

export function errorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m.replace(/^Error:\s*/, '').slice(0, 300);
}

export function RiskLozenge({ risk }: { risk: Risk }) {
  const map: Record<Risk, ['success' | 'inprogress' | 'removed' | 'moved', string]> = {
    done: ['success', 'Done'],
    'on-track': ['inprogress', 'On track'],
    'at-risk': ['moved', 'At risk'],
    'off-track': ['removed', 'Off track'],
  };
  const [appearance, label] = map[risk];
  return <Lozenge appearance={appearance} isBold>{label}</Lozenge>;
}

export function reasonLabel(r: StallReason): string {
  switch (r.kind) {
    case 'no-update': return `Idle ${r.days}d`;
    case 'overdue': return `Overdue ${r.days}d`;
    case 'blocked-label': return 'Blocked';
    case 'flagged': return 'Flagged';
    case 'unassigned-in-progress': return 'No owner';
  }
}

export function ReasonLozenges({ reasons }: { reasons: StallReason[] }) {
  if (!reasons.length) return <Lozenge appearance="success">Moving</Lozenge>;
  return (
    <>
      {reasons.map((r, i) => (
        <Lozenge key={i} appearance={r.kind === 'no-update' || r.kind === 'unassigned-in-progress' ? 'moved' : 'removed'}>
          {reasonLabel(r)}
        </Lozenge>
      ))}
    </>
  );
}

export const Muted = ({ children }: { children: React.ReactNode }) => (
  <Text size="small" color="color.text.subtlest">{children}</Text>
);

/** Typed resolver call. We never request invoke metadata, so the body is returned directly. */
export async function call<T>(key: string, payload?: Record<string, unknown>): Promise<T> {
  return (await invoke(key, payload as any)) as unknown as T;
}
