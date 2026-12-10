// Parse a Confluence rubric page and match issues to rubric criteria. Pure functions.
import { RubricCriterion } from './types';
import { stripHtml, tokenize, uniq } from './text';

const ID_RE = /^\s*(R\d{1,2}|C\d{1,2}|\d{1,2})[.):\s-]/i;
const PCT_RE = /\(\s*(\d{1,3})\s*%\s*\)/;

/**
 * Parse rubric criteria from Confluence storage-format HTML.
 * Supports the two layouts teachers actually use:
 *  1. A table: Criterion | Weight | What good looks like (header row optional).
 *  2. A list or headings: "R1. Problem definition (15%) - clear user and need".
 */
export function parseRubric(storageHtml: string): RubricCriterion[] {
  const fromTable = parseTable(storageHtml);
  const criteria = fromTable.length ? fromTable : parseLines(stripHtml(storageHtml));
  return criteria.map((c, i) => ({ ...c, id: c.id || `R${i + 1}` }));
}

function parseTable(html: string): RubricCriterion[] {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  const out: RubricCriterion[] = [];
  for (const row of rows) {
    const cells = (row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) ?? []).map((c) => stripHtml(c).replace(/\|/g, '').trim());
    if (cells.length < 2) continue;
    if (/<th/i.test(row) || /^criteri/i.test(cells[0])) continue; // header row
    const [first, second = '', third = ''] = cells;
    const isWeight = /^\s*\d{1,3}\s*%?\s*$/.test(second);
    out.push(build(first, isWeight ? second : null, isWeight ? third : [second, third].filter(Boolean).join(' ')));
  }
  return out.filter((c) => c.title.length > 1);
}

function parseLines(text: string): RubricCriterion[] {
  const out: RubricCriterion[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!ID_RE.test(line) && !PCT_RE.test(line)) continue;
    const [head, ...rest] = line.split(/\s[-–—:]\s/);
    const pct = line.match(PCT_RE);
    out.push(build(head, pct ? pct[1] : null, rest.join(' - ')));
  }
  return out;
}

function build(titleCell: string, weightText: string | null, description: string): RubricCriterion {
  const idMatch = titleCell.match(ID_RE);
  const id = idMatch ? normaliseId(idMatch[1]) : '';
  const title = titleCell.replace(ID_RE, '').replace(PCT_RE, '').replace(/\s+/g, ' ').trim();
  const w = weightText?.match(/(\d{1,3})/);
  const weight = w ? Math.min(100, Number(w[1])) : 0;
  const keywords = uniq(tokenize(`${title} ${description}`)).slice(0, 12);
  return { id, title, weight, description: description.trim(), keywords };
}

function normaliseId(raw: string): string {
  return /^\d+$/.test(raw) ? `R${raw}` : raw.toUpperCase();
}

/**
 * Score how strongly an issue maps to each criterion.
 * An explicit label like "rubric-r2" wins outright; otherwise keyword overlap.
 */
export function matchCriteria(
  criteria: RubricCriterion[],
  issueText: string,
  labels: string[],
  limit = 3,
): Array<{ criterion: RubricCriterion; score: number; matchedTerms: string[] }> {
  const tokens = new Set(tokenize(issueText));
  const labelIds = new Set<string>();
  for (const l of labels) {
    const m = l.toLowerCase().match(/^rubric[-_:]?r?(\d{1,2})$/);
    if (m) labelIds.add(`R${Number(m[1])}`);
  }
  return criteria
    .map((criterion) => {
      if (labelIds.has(criterion.id)) return { criterion, score: 1, matchedTerms: [`label rubric-${criterion.id.toLowerCase()}`] };
      const matchedTerms = criterion.keywords.filter((k) => tokens.has(k));
      const score = criterion.keywords.length ? matchedTerms.length / Math.min(criterion.keywords.length, 6) : 0;
      return { criterion, score: Math.round(Math.min(0.95, score) * 100) / 100, matchedTerms };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || b.criterion.weight - a.criterion.weight)
    .slice(0, limit);
}
