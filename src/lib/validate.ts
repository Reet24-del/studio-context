// Input validation for Rovo actions and resolvers. Never trust LLM-provided inputs.
const KEY_RE = /^[A-Z][A-Z0-9_]{0,9}-\d{1,7}$/;
const PROJECT_RE = /^[A-Z][A-Z0-9_]{0,9}$/;

export function isIssueKey(v: unknown): v is string {
  return typeof v === 'string' && KEY_RE.test(v.trim().toUpperCase());
}

/** Prefer the deterministic context key; fall back to the LLM input only if valid. */
export function resolveIssueKey(input: unknown, contextKey: unknown): string | null {
  if (typeof contextKey === 'string' && isIssueKey(contextKey)) return contextKey.toUpperCase();
  if (isIssueKey(input)) return String(input).trim().toUpperCase();
  return null;
}

export function resolveProjectKey(input: unknown, contextKey: unknown, issueKey?: string | null): string | null {
  for (const v of [contextKey, input]) {
    if (typeof v === 'string' && PROJECT_RE.test(v.trim().toUpperCase())) return v.trim().toUpperCase();
  }
  return issueKey ? issueKey.split('-')[0] : null;
}

export function cleanText(v: unknown, max = 2000): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

/** Split a planned list given as newline / "1." / "-" separated text into items. */
export function splitSteps(v: unknown, maxItems = 8): string[] {
  return cleanText(v, 4000)
    .split(/\n|;\s+|\s(?=\d+[.)]\s)/)
    .map((s) => s.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())
    .filter((s) => s.length > 2)
    .slice(0, maxItems);
}
