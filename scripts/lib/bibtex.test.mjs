import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { stripPluginNotes } from './bibtex.mjs';

const record = (note) =>
  `@article{a,\n\ttitle = {A {Title}},\n${note}\tpages = {1--2},\n\tyear = {2025},\n}`;

describe('stripPluginNotes', () => {
  it('drops a note that holds only plugin lines', () => {
    const note =
      '\tnote = {OpenAlex Citations: 3\nOpenAlex Updated: 2026-11-12\nOpenAlex Work ID: https://openalex.org/W1\n' +
      'Read\\_Status: Read\nRead\\_Status\\_Date: 2026-11-12T16:51:16.983Z\nshort-doi: 10/abc},\n';
    assert.equal(stripPluginNotes(record(note)), record(''));
  });

  it('drops a note that is the last field', () => {
    assert.equal(
      stripPluginNotes('@misc{a,\n\tyear = {2025},\n\tnote = {Read\\_Status: To Read},\n}'),
      '@misc{a,\n\tyear = {2025},\n}',
    );
  });

  it('keeps anything else in the note', () => {
    assert.equal(
      stripPluginNotes(record('\tnote = {Invited {Talk}\nRead\\_Status: Read},\n')),
      record('\tnote = {Invited {Talk}},\n'),
    );
  });

  it('leaves a record without a note alone', () => {
    assert.equal(stripPluginNotes(record('')), record(''));
  });
});
