// Required Confluence deliverables that no Jira issue links to yet. Pure functions.
import { PageSummary } from './types';

/** A page counts as linked if any issue text or URL mentions its id or exact title. */
export function findUnlinkedDeliverables(pages: PageSummary[], issueTexts: string[], urls: string[]): PageSummary[] {
  const haystack = issueTexts.join('\n').toLowerCase();
  const urlBlob = urls.join('\n');
  return pages.filter((page) => {
    const idHit = new RegExp(`(pages/|pageId=)${page.id}(\\D|$)`).test(urlBlob) || new RegExp(`(pages/|pageId=)${page.id}(\\D|$)`).test(haystack);
    const titleHit = page.title.length > 3 && haystack.includes(page.title.toLowerCase());
    return !idHit && !titleHit;
  });
}

/** Pages whose title or excerpt shares vocabulary with the issue, best first. */
export function rankPages(pages: PageSummary[], issueTokens: Set<string>, tokenize: (s: string) => string[], limit = 3): PageSummary[] {
  return pages
    .map((page) => {
      const toks = tokenize(`${page.title} ${page.title} ${page.excerpt}`);
      const hits = toks.filter((t) => issueTokens.has(t)).length;
      return { page, score: toks.length ? hits / Math.sqrt(toks.length) : 0 };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.page);
}
