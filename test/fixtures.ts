import { IssueSummary } from '../src/lib/types';

export const NOW = new Date('2026-12-15T10:00:00Z');

export function issue(over: Partial<IssueSummary> = {}): IssueSummary {
  return {
    key: 'CSE-1', summary: 'Do a thing', descriptionText: '', status: 'In Progress', statusCategory: 'indeterminate',
    assigneeId: 'u1', assigneeName: 'Asha', updated: '2026-12-14T10:00:00Z', created: '2026-12-01T10:00:00Z',
    dueDate: null, labels: [], components: ['Team Neem'], fixVersions: [], issueType: 'Task', flagged: false, parentKey: null,
    ...over,
  };
}
