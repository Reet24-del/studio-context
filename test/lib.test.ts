import { describe, expect, it } from 'vitest';
import { rankSimilar } from '../src/lib/similarity';
import { findUnlinkedDeliverables, rankPages } from '../src/lib/deliverables';
import { adfToText, adfUrls, textToAdf, doc, p, t, link, mention } from '../src/lib/adf';
import { stem, stripHtml, tokenize } from '../src/lib/text';
import { cleanText, isIssueKey, resolveIssueKey, resolveProjectKey, splitSteps } from '../src/lib/validate';
import { buildNextSteps } from '../src/lib/nextSteps';
import { issue } from './fixtures';

describe('text', () => {
  it('tokenizes, stems and drops stop words', () => {
    expect(tokenize('Testing the REST APIs for students')).toEqual(['test', 'rest', 'apis']);
    expect(stem('tests')).toBe('test');
    expect(stem('studies')).toBe('study');
  });
  it('strips html and entities', () => {
    expect(stripHtml('<p>A &amp; B</p><p>C</p>')).toBe('A & B\nC');
  });
});

describe('adf', () => {
  const d = doc([p(t('Hello '), link('lab', 'https://x.atlassian.net/wiki/spaces/C/pages/123')), p(mention('abc', '@Ravi'))]);
  it('flattens to text', () => {
    expect(adfToText(d)).toBe('Hello lab\n@Ravi');
    expect(adfToText(null)).toBe('');
    expect(adfToText('plain')).toBe('plain');
  });
  it('collects urls', () => {
    expect(adfUrls(d)).toEqual(['https://x.atlassian.net/wiki/spaces/C/pages/123']);
  });
  it('builds paragraphs from text', () => {
    expect(textToAdf('a\n\nb').content).toHaveLength(2);
  });
});

describe('rankSimilar', () => {
  it('finds the resolved issue about the same topic', () => {
    const target = issue({ key: 'CSE-9', summary: 'Design API for bus-pass renewal service', descriptionText: 'endpoints and errors' });
    const cands = [
      issue({ key: 'CSE-3', summary: 'Design REST API endpoints for complaints service', descriptionText: 'Endpoints, JSON examples and error codes', statusCategory: 'done' }),
      issue({ key: 'CSE-4', summary: 'Set up GitHub Actions', descriptionText: 'CI workflow runs Vitest', statusCategory: 'done' }),
      target,
    ];
    const r = rankSimilar(target, cands);
    expect(r[0].issue.key).toBe('CSE-3');
    expect(r.find((x) => x.issue.key === 'CSE-9')).toBeUndefined();
  });
});

describe('deliverables', () => {
  const pages = [
    { id: '11', title: 'Project Charter', url: 'u', excerpt: '', labels: [] },
    { id: '12', title: 'Test Plan', url: 'u', excerpt: '', labels: [] },
    { id: '13', title: 'Demo Day Checklist', url: 'u', excerpt: '', labels: [] },
  ];
  it('treats a title mention or page-id URL as linked', () => {
    const r = findUnlinkedDeliverables(pages, ['Drafted the project charter'], ['https://s/wiki/spaces/C/pages/13/Demo']);
    expect(r.map((x) => x.title)).toEqual(['Test Plan']);
  });
  it('does not match page id prefixes', () => {
    expect(findUnlinkedDeliverables([pages[0]], [], ['https://s/wiki/spaces/C/pages/110'])).toHaveLength(1);
  });
  it('ranks pages by shared vocabulary', () => {
    const lab = { id: '1', title: 'Lab 3: REST API design', url: '', excerpt: 'endpoints and error codes', labels: [] };
    const guide = { id: '2', title: 'Guide: user study', url: '', excerpt: 'usability', labels: [] };
    expect(rankPages([guide, lab], new Set(tokenize('design the api endpoints')), tokenize)[0].id).toBe('1');
  });
});

describe('validate', () => {
  it('prefers context key over LLM input', () => {
    expect(resolveIssueKey('CSE-99', 'CSE-1')).toBe('CSE-1');
    expect(resolveIssueKey('cse-7', undefined)).toBe('CSE-7');
    expect(resolveIssueKey('DROP TABLE', undefined)).toBeNull();
    expect(isIssueKey('CSE-')).toBe(false);
  });
  it('resolves project keys', () => {
    expect(resolveProjectKey(undefined, undefined, 'CSE-4')).toBe('CSE');
    expect(resolveProjectKey('cse', undefined)).toBe('CSE');
    expect(resolveProjectKey('not a key!', undefined)).toBeNull();
  });
  it('splits plan steps', () => {
    expect(splitSteps('1. Read Lab 3\n2. List endpoints\n- Ask mentor')).toEqual(['Read Lab 3', 'List endpoints', 'Ask mentor']);
    expect(splitSteps('1. Read Lab 3 2. List endpoints')).toEqual(['Read Lab 3', 'List endpoints']);
    expect(cleanText('a\u0000b', 10)).toBe('ab');
  });
});

describe('buildNextSteps', () => {
  const base = { matched: [], pages: [], similar: [], mentor: null, stall: [], rubricUrl: null, siteUrl: 'https://s' };
  it('done issues get one evidence step', () => {
    const s = buildNextSteps({ ...base, issue: issue({ statusCategory: 'done' }) });
    expect(s.map((x) => x.id)).toEqual(['done']);
  });
  it('orders mentor, blockers, rubric, page, similar and caps at 5', () => {
    const s = buildNextSteps({
      ...base,
      issue: issue({ updated: '2026-12-10T00:00:00Z' }),
      mentor: { id: '1', authorId: 'm', authorName: 'Dr Rao', created: '2026-12-11T00:00:00Z', text: 'Start from Lab 3' },
      stall: [{ kind: 'blocked-label' }, { kind: 'overdue', days: 2 }],
      matched: [{ criterion: { id: 'R2', title: 'API design', weight: 20, description: 'Documented endpoints', keywords: [] }, score: 0.6 }],
      pages: [{ id: '1', title: 'Lab 3', url: 'https://s/wiki/1', excerpt: '', labels: [] }],
      similar: [{ issue: issue({ key: 'CSE-3', summary: 'Design REST API' }), score: 0.4 }],
      rubricUrl: 'https://s/wiki/r',
    });
    expect(s.map((x) => x.id)).toEqual(['mentor', 'unblock', 'overdue', 'rubric-R2', 'page']);
    expect(s[0].text).toContain('Dr Rao');
    expect(s[3].text).toContain('20% of the grade');
  });
  it('falls back to acceptance criteria', () => {
    expect(buildNextSteps({ ...base, issue: issue() })[0].id).toBe('start');
  });
});
