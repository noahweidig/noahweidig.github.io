/** How much of a date the source gives; unset means the full date. */
export type DatePrecision = 'month' | 'year';

export const fullDate = (d: Date, precision?: DatePrecision) =>
  d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: precision === 'year' ? undefined : 'short',
    day: precision ? undefined : 'numeric',
    timeZone: 'UTC',
  });

/** `2025-04-09`, `2025-04` or `2025`. */
export const isoDate = (d: Date, precision?: DatePrecision) =>
  d.toISOString().slice(0, precision === 'year' ? 4 : precision === 'month' ? 7 : 10);

export const year = (d: Date) => d.getUTCFullYear();

/** Builds the `{ href, title }` link a detail page's prev/next nav takes. */
export const siblingLink =
  (section: string) => (entry: { id: string; data: { title: string } } | undefined) =>
    entry ? { href: `/${section}/${entry.id}/`, title: entry.data.title } : null;

/** Newest-first comparator for content entries. */
export const byDate = <T extends { data: { date: Date } }>(a: T, b: T) =>
  b.data.date.getTime() - a.data.date.getTime();

export const slugify = (s: string) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Renders the tiny `**bold**` / `*italic*` subset used in citation strings. */
export function inlineMarkup(input: string): string {
  const escaped = String(input).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
}

/**
 * Splits a `pub-authors` string ("Ivey, M. A., Wonkka, C. L. & Weidig, N. C.")
 * into individual "Surname, Initials" names.
 *
 * Every author is itself one comma ("Surname, Initials"), authors are chained
 * with ", ", and the final author is joined with " & " instead of a comma —
 * so a plain comma-split would cut surnames apart from their own initials.
 * The last " & " boundary is peeled off first, then the remaining comma list
 * is paired up two tokens at a time.
 */
export function splitAuthors(raw: string): string[] {
  const cleaned = raw.replace(/\*\*/g, '').trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/\s*&\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const last = parts.pop();
  const tokens = (parts.join(', ') || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const authors: string[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    authors.push(tokens[i + 1] ? `${tokens[i]}, ${tokens[i + 1]}` : tokens[i]!);
  }
  if (last) authors.push(last);
  return authors;
}

/**
 * Shortens a title for the `<title>`/og:title tag only — SERPs truncate past
 * ~60 chars anyway. Publication titles can run to full paper length, which
 * is fine on the page's own H1 but noise in a browser tab or search result.
 */
export function truncateTitle(text: string, max = 60): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > Math.min(20, max / 2) ? cut.slice(0, sp) : cut).replace(/[\s.,;:]+$/, '') + '…';
}

/** First sentence of a description, for the compact citation rows. */
export function firstSentence(text: string | undefined, max = 200): string {
  let t = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  const stop = t.slice(0, max).search(/[.!?](\s|$)/);
  if (stop > 40) return t.slice(0, stop + 1);
  if (t.length > max) {
    const cut = t.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    return (sp > 0 ? cut.slice(0, sp) : cut).replace(/[\s.,;:]+$/, '') + '…';
  }
  return t;
}

/** View-transition name shared by a card's title and the detail page H1 it links to. */
export const vtName = (path: string) => `t${path.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}`;
