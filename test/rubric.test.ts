import { describe, expect, it } from 'vitest';
import { matchCriteria, parseRubric } from '../src/lib/rubric';
import { RUBRIC_HTML } from '../src/seed/course';

describe('parseRubric', () => {
  it('parses the table layout with ids, weights and descriptions', () => {
    const c = parseRubric(RUBRIC_HTML);
    expect(c).toHaveLength(6);
    expect(c[1]).toMatchObject({ id: 'R2', title: 'Architecture and API design', weight: 20 });
    expect(c[3].description).toMatch(/unit tests/);
    expect(c.reduce((s, x) => s + x.weight, 0)).toBe(100);
  });

  it('parses a list layout with percentages', () => {
    const html = '<ul><li>R1. Problem definition (15%) - clear user</li><li>R2. Testing (25%) - unit tests in CI</li><li>Random note</li></ul>';
    const c = parseRubric(html);
    expect(c.map((x) => [x.id, x.title, x.weight])).toEqual([
      ['R1', 'Problem definition', 15],
      ['R2', 'Testing', 25],
    ]);
  });

  it('handles a table without a weight column', () => {
    const c = parseRubric('<table><tr><td>Teamwork</td><td>Everyone commits weekly</td></tr></table>');
    expect(c[0]).toMatchObject({ id: 'R1', title: 'Teamwork', weight: 0, description: 'Everyone commits weekly' });
  });

  it('returns nothing for a page with no criteria', () => {
    expect(parseRubric('<p>Welcome to the course!</p>')).toEqual([]);
  });
});

describe('matchCriteria', () => {
  const criteria = parseRubric(RUBRIC_HTML);

  it('matches by keywords', () => {
    const m = matchCriteria(criteria, 'Add integration tests for status updates and run them in CI', []);
    expect(m[0].criterion.id).toBe('R4');
    expect(m[0].matchedTerms).toEqual(expect.arrayContaining(['integr', 'test']));
  });

  it('an explicit rubric label wins', () => {
    const m = matchCriteria(criteria, 'unrelated words', ['rubric-r5']);
    expect(m[0]).toMatchObject({ score: 1 });
    expect(m[0].criterion.id).toBe('R5');
  });

  it('accepts label variants', () => {
    expect(matchCriteria(criteria, '', ['Rubric_R2'])[0].criterion.id).toBe('R2');
    expect(matchCriteria(criteria, '', ['rubric-3'])[0].criterion.id).toBe('R3');
  });

  it('returns empty when nothing overlaps', () => {
    expect(matchCriteria(criteria, 'zzz qqq', [])).toEqual([]);
  });
});
