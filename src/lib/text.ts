// Text helpers: tokenising, stop words, HTML stripping. Pure functions.

const STOP = new Set(
  (
    'a an and are as at be by can for from has have how i if in into is it its of on or our so ' +
    'that the their them then there these this to was we were what when where which who will with ' +
    'you your should must need needs use using used about all also any been but do does done each ' +
    'get has more most not now one only other out over same some such than too up very via just ' +
    'make made work task issue ticket team student students page'
  ).split(' '),
);

export function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((t) => stem(t))
    .filter((t) => t.length > 2 && !STOP.has(t));
}

/** Very small suffix stemmer: good enough for matching "tests"/"testing"/"tested". */
export function stem(word: string): string {
  let w = word;
  for (const suf of ['ations', 'ation', 'ings', 'ing', 'ies', 'ed', 'es', 's']) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      if (suf === 'ies') w += 'y';
      break;
    }
  }
  return w;
}

export function uniq<T>(xs: T[]): T[] {
  return Array.from(new Set(xs));
}

export function stripHtml(html: string): string {
  return (html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|tr|h[1-6]|div)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

export function daysBetween(fromIso: string, to: Date): number {
  const from = new Date(fromIso);
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

/** Calendar days from `now` (UTC date) to a YYYY-MM-DD date. Positive = in the future. */
export function calendarDaysUntil(date: string, now: Date): number {
  const target = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / 86_400_000);
}
