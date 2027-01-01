/* The site has one accent: blue. Sections, categories and tiles all draw it,
   so nothing here varies; the helpers stay so call sites don't change. */
export const TINTS = ['blue'] as const;
export type Tint = (typeof TINTS)[number];

/* Every site section, shared by the navbar, page and section kickers. */
export const SECTION_TINT: Record<string, Tint> = {
  Projects: 'blue',
  Publications: 'blue',
  Experience: 'blue',
  About: 'blue',
  Education: 'blue',
  Awards: 'blue',
  CV: 'blue',
  Topics: 'blue',
  Newsletter: 'blue',
  'Tech stack': 'blue',
  FAQ: 'blue',
};

/** Accent tint for a label; always blue. */
export const tintFor = (_label: string): Tint => 'blue';

/** Accent tint for the i-th item in a list; always blue. */
export const tintAt = (_i: number): Tint => 'blue';

/** Base (wash) color variable for a tint. */
export const tintBase = (_t: Tint) => 'var(--c-accent)';
