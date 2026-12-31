import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatApa } from './cite.ts';

test('journal article', () => {
  assert.equal(
    formatApa({
      authors: '**Weidig, N. C.**, Miller, A. L. & Parker, A. T.',
      date: new Date('2022-11-01'),
      title: 'A title',
      kind: 'Journal Article',
      venue: 'PLOS One',
      details: 'vol. 17, no. 11, pp. e0277237',
      doi: '10.1371/x',
    }),
    'Weidig, N. C., Miller, A. L., & Parker, A. T. (2022). A title. PLOS One, 17(11), e0277237. https://doi.org/10.1371/x',
  );
});

test('presentation uses the full date and a label', () => {
  assert.equal(
    formatApa({
      authors: '**Weidig, N. C.**',
      date: new Date('2025-03-02'),
      title: 'Why?',
      kind: 'Presentation',
      venue: 'ESA',
    }),
    'Weidig, N. C. (2025, March 2). Why? [Conference presentation]. ESA.',
  );
});
