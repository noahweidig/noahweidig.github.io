/**
 * Zotero plugins keep their bookkeeping (reading status, citation counts, short
 * DOIs) in an item's Extra field, which the BibTeX export copies into `note`.
 * It means nothing to a reader of the published .bib file.
 */
const PLUGIN_LINE =
  /^(?:Read\\?_Status(?:\\?_Date)?|OpenAlex (?:Citations|Updated|Work ID)|short-doi):/;
const NOTE = '\tnote = {';

/** Removes plugin lines from a record's `note`, and the field if nothing else is in it. */
export function stripPluginNotes(bibtex) {
  const lines = bibtex.split('\n');
  const start = lines.findIndex((l) => l.startsWith(NOTE));
  if (start < 0) return bibtex;
  // The value runs to the next field, or to the record's closing brace.
  let end = start + 1;
  while (end < lines.length && lines[end] !== '}' && !/^\t\w+ = /.test(lines[end])) end++;

  const value = lines.slice(start, end).join('\n').slice(NOTE.length).replace(/\},?$/, '');
  const kept = value.split('\n').filter((l) => !PLUGIN_LINE.test(l));
  const note = kept.join('\n').trim() ? [`${NOTE}${kept.join('\n')}},`] : [];
  return [...lines.slice(0, start), ...note, ...lines.slice(end)].join('\n');
}
