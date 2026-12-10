// Find resolved issues similar to the current one (TF-IDF cosine). Pure functions.
import { IssueSummary } from './types';
import { tokenize } from './text';

type Vec = Map<string, number>;

function tf(tokens: string[]): Vec {
  const v: Vec = new Map();
  tokens.forEach((t) => v.set(t, (v.get(t) ?? 0) + 1));
  return v;
}

function cosine(a: Vec, b: Vec): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  a.forEach((x, k) => {
    na += x * x;
    const y = b.get(k);
    if (y) dot += x * y;
  });
  b.forEach((y) => (nb += y * y));
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function issueText(i: Pick<IssueSummary, 'summary' | 'descriptionText' | 'labels'>): string {
  return `${i.summary} ${i.summary} ${i.labels.join(' ')} ${i.descriptionText}`;
}

export function rankSimilar(target: IssueSummary, candidates: IssueSummary[], limit = 3, minScore = 0.12) {
  const docs = candidates.filter((c) => c.key !== target.key).map((c) => ({ issue: c, tokens: tokenize(issueText(c)) }));
  const targetTokens = tokenize(issueText(target));
  const all = [targetTokens, ...docs.map((d) => d.tokens)];
  const df = new Map<string, number>();
  all.forEach((toks) => new Set(toks).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const idf = (t: string) => Math.log((1 + all.length) / (1 + (df.get(t) ?? 0))) + 1;
  const weigh = (toks: string[]) => {
    const v = tf(toks);
    v.forEach((x, k) => v.set(k, x * idf(k)));
    return v;
  };
  const tv = weigh(targetTokens);
  return docs
    .map((d) => ({ issue: d.issue, score: Math.round(cosine(tv, weigh(d.tokens)) * 100) / 100 }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
