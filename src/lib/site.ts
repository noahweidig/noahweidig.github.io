import { SECTION_TINT, type Tint } from './tint.ts';

export const site = {
  name: 'Noah Weidig',
  role: 'GIS Analyst & Data Scientist',
  url: 'https://noahweidig.com',
  email: 'noahweidig.com/contact',
  location: 'Orlando, FL',
  booking: 'https://cal.com/noahweidig/meet',
  newsletter: 'https://noahweidig.substack.com',
  resume: '/resume.pdf',
  cv: '/cv.pdf',
  description:
    'Noah is an ecologist and GIS analyst specializing in geospatial data science, environmental modeling, and large-scale spatial analysis.',
  // One social card for the whole site; pages with their own art override it.
  ogImage: '/media/authors/site-og.webp',
} as const;

/**
 * Giscus, for blog-post comments. The widget only mounts once `repoId` and
 * `categoryId` are filled in — giscus.app rejects a mount without them, and a
 * visible "giscus is not installed" error is worse than no comments at all.
 * Both ids come from https://giscus.app after enabling Discussions on the repo.
 */
export const giscus = {
  repo: 'noahweidig/noahweidig.github.io',
  repoId: 'R_kgDOUNb0Ww',
  category: 'Announcements',
  categoryId: 'DIC_kwDOUNb0W84DE4qC',
} as const;

export const nav = [
  { text: 'About', href: '/about/', tip: 'A bit more about who I am' },
  { text: 'Projects', href: '/projects/', tip: 'Open tools, maps and applications' },
  { text: 'Publications', href: '/publications/', tip: 'Papers, talks and peer review' },
  { text: 'Experience', href: '/experience/', tip: 'Roles, research posts and internships' },
  { text: 'Awards', href: '/awards/', tip: 'Fellowships, scholarships and honors' },
  { text: 'Blog', href: '/blog/', tip: 'Notes and tutorials on R and spatial work' },
  { text: 'CV', href: '/cv/', tip: 'Full record, plus CV and résumé PDFs' },
  { text: 'Contact', href: '/contact/', tip: 'Email, booking and the contact form' },
] as const;

export const navGroups = [
  {
    text: 'Work',
    items: [
      { text: 'Projects', href: '/projects/', tip: 'Open tools, maps and applications' },
      { text: 'Publications', href: '/publications/', tip: 'Papers, talks and peer review' },
      { text: 'Experience', href: '/experience/', tip: 'Roles, research posts and internships' },
    ],
  },
  {
    text: 'Background',
    items: [
      { text: 'About', href: '/about/', tip: 'A bit more about who I am' },
      { text: 'Education', href: '/education/', tip: 'Degrees and training' },
      { text: 'Awards', href: '/awards/', tip: 'Fellowships, scholarships and honors' },
      { text: 'CV', href: '/cv/', tip: 'Full record, plus CV and résumé PDFs' },
    ],
  },
  {
    text: 'Writing',
    items: [
      { text: 'Blog', href: '/blog/', tip: 'Notes and tutorials on R and spatial work' },
      { text: 'Newsletter', href: site.newsletter, tip: 'Subscribe on Substack', external: true },
    ],
  },
] as const;

/** Icon and color for each desktop nav dropdown card, keyed by item text. */
export const navMeta: Record<string, { icon: string; tint: Tint }> = {
  Projects: { icon: 'terminal', tint: SECTION_TINT.Projects! },
  Publications: { icon: 'book', tint: SECTION_TINT.Publications! },
  Experience: { icon: 'briefcase', tint: SECTION_TINT.Experience! },
  About: { icon: 'users', tint: SECTION_TINT.About! },
  Education: { icon: 'graduationCap', tint: SECTION_TINT.Education! },
  Awards: { icon: 'trophy', tint: SECTION_TINT.Awards! },
  CV: { icon: 'file', tint: SECTION_TINT.CV! },
  Blog: { icon: 'pencil', tint: SECTION_TINT.Blog! },
  Newsletter: { icon: 'mail', tint: SECTION_TINT.Newsletter! },
};

export const socials = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/noahweidig/', icon: 'linkedin' },
  { label: 'GitHub', href: 'https://github.com/noahweidig/', icon: 'github' },
  {
    label: 'Google Scholar',
    href: 'https://scholar.google.com/citations?hl=en&user=Ml95eTwAAAAJ',
    icon: 'scholar',
  },
  { label: 'ORCID', href: 'https://orcid.org/0000-0003-1205-3209', icon: 'orcid' },
  {
    label: 'ResearchGate',
    href: 'https://www.researchgate.net/profile/Noah-Weidig',
    icon: 'researchgate',
  },
] as const;

export const skills: [string, string][] = [
  ['Languages', 'R, Python, JavaScript, SQL'],
  ['Markup', 'Markdown, LaTeX, HTML, CSS'],
  ['Libraries', 'tidyverse, pandas, NumPy, Plotly'],
  [
    'GIS & Remote Sensing',
    'ArcGIS Pro, Google Earth Engine, QGIS, GDAL, sf, terra, GeoPandas, OpenStreetMap',
  ],
  ['Workflows', 'Git, GitHub, GitHub Actions, Conda, renv'],
];
