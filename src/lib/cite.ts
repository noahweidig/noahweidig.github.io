import { splitAuthors, type DatePrecision } from './format.ts';

interface ApaInput {
  authors?: string;
  date: Date;
  precision?: DatePrecision;
  title: string;
  kind?: string;
  venue?: string;
  details?: string;
  doi?: string;
  url?: string;
}

const LABELS: Record<string, string> = {
  Presentation: 'Conference presentation',
  Webinar: 'Webinar',
};

const sentence = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);

/** APA 7 reference as plain text. Title capitalization is left as recorded. */
export function formatApa(p: ApaInput): string {
  const names = splitAuthors(p.authors ?? '');
  const last = names.pop();
  const authors = names.length ? `${names.join(', ')}, & ${last}` : (last ?? '');

  // Journals and other volumed periodicals take the year alone; the rest, as much of the date as is known.
  const year = p.date.getUTCFullYear();
  const month = p.date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  const periodical = p.kind === 'Journal Article' || Boolean(p.details);
  const when =
    periodical || p.kind === 'Thesis' || p.precision === 'year'
      ? year
      : `${year}, ${month}${p.precision ? '' : ` ${p.date.getUTCDate()}`}`;

  const label = p.kind === 'Thesis' ? `Master's thesis, ${p.venue}` : LABELS[p.kind ?? ''];
  const title = sentence(label ? `${p.title} [${label}]` : p.title);

  const volume = p.details?.match(/vol\. ([^,]+)/)?.[1];
  const issue = p.details?.match(/no\. ([^,]+)/)?.[1];
  const pages = p.details?.match(/pp\. (.+)$/)?.[1];
  const source =
    p.kind === 'Thesis' || !p.venue
      ? ''
      : sentence(
          [p.venue, volume && `${volume}${issue ? `(${issue})` : ''}`, pages]
            .filter(Boolean)
            .join(', '),
        );

  const link = p.doi ? `https://doi.org/${p.doi}` : p.url;

  return [authors && sentence(authors), `(${when}).`, title, source, link]
    .filter(Boolean)
    .join(' ');
}
