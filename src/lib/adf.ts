// Atlassian Document Format helpers (Jira descriptions/comments). Pure functions.

export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableRow', 'rule']);

/** Flatten ADF (or a plain string, for older API responses) to readable text. */
export function adfToText(node: unknown): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  const out: string[] = [];
  const walk = (n: AdfNode) => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'text' && n.text) out.push(n.text);
    else if (n.type === 'mention') out.push(String(n.attrs?.text ?? '@user'));
    else if (n.type === 'hardBreak') out.push('\n');
    else if (n.type === 'inlineCard' || n.type === 'blockCard') out.push(String(n.attrs?.url ?? ''));
    n.content?.forEach(walk);
    if (BLOCKS.has(n.type)) out.push('\n');
  };
  walk(node as AdfNode);
  return out.join('').replace(/\n{3,}/g, '\n\n').trim();
}

/** Collect every URL in an ADF document (links, smart cards). */
export function adfUrls(node: unknown): string[] {
  const urls: string[] = [];
  const walk = (n: AdfNode) => {
    if (!n || typeof n !== 'object') return;
    n.marks?.forEach((m) => {
      if (m.type === 'link' && typeof m.attrs?.href === 'string') urls.push(m.attrs.href);
    });
    if ((n.type === 'inlineCard' || n.type === 'blockCard') && typeof n.attrs?.url === 'string') urls.push(n.attrs.url);
    if (n.type === 'text' && n.text) urls.push(...(n.text.match(/https?:\/\/\S+/g) ?? []));
    n.content?.forEach(walk);
  };
  if (typeof node === 'string') return node.match(/https?:\/\/\S+/g) ?? [];
  walk(node as AdfNode);
  return urls;
}

export const doc = (content: AdfNode[]): AdfNode & { version: 1 } => ({ type: 'doc', version: 1, content });
export const p = (...content: AdfNode[]): AdfNode => ({ type: 'paragraph', content });
export const t = (text: string, marks?: AdfNode['marks']): AdfNode => (marks ? { type: 'text', text, marks } : { type: 'text', text });
export const strong = (text: string): AdfNode => t(text, [{ type: 'strong' }]);
export const link = (text: string, href: string): AdfNode => t(text, [{ type: 'link', attrs: { href } }]);
export const mention = (accountId: string, text = '@mentor'): AdfNode => ({ type: 'mention', attrs: { id: accountId, text } });
export const bulletList = (items: AdfNode[][]): AdfNode => ({
  type: 'bulletList',
  content: items.map((c) => ({ type: 'listItem', content: [p(...c)] })),
});

/** Plain paragraphs → ADF (used for seeded descriptions). Blank lines split paragraphs. */
export function textToAdf(text: string): AdfNode {
  const paras = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  return doc(paras.length ? paras.map((s) => p(t(s))) : [p(t(' '))]);
}
