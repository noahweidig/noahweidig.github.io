import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

/** Directory-per-entry: `src/content/<coll>/<slug>/index.md` → id `<slug>`. */
const dirLoader = (base: string) =>
  glob({
    base,
    pattern: '*/index.md',
    generateId: ({ entry }) => entry.replace(/\/index\.md$/, ''),
  });

const link = z.object({
  label: z.string(),
  href: z.string(),
  variant: z.enum(['primary', 'ghost']).default('ghost'),
  external: z.boolean().optional(),
});

const projects = defineCollection({
  loader: dirLoader('./src/content/projects'),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string(),
    categories: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    links: z.array(link).default([]),
    /** Describes the screenshot in `src/assets/albums/projects/<slug>.webp`. */
    'image-alt': z.string().optional(),
  }),
});

const publications = defineCollection({
  loader: dirLoader('./src/content/publications'),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    /** Set when Zotero has no day (or month); `date` is then filled in with 1s. */
    'date-precision': z.enum(['month', 'year']).optional(),
    description: z.string().optional(),
    categories: z.array(z.string()).default([]),
    citation: z.string().optional(),
    links: z.array(link).default([]),
    'pub-authors': z.string().optional(),
    'short-title': z.string().optional(),
    'pub-venue': z.string().optional(),
    'pub-details': z.string().optional(),
    'pub-doi': z.string().optional(),
    'pub-url': z.url().optional(),
    'pub-pdf': z.string().optional(),
    'pub-oa': z.boolean().optional(),
    'pub-citations': z.number().optional(),
    'pub-listed': z.string().optional(),
    'pub-appearance-of': z.string().optional(),
    'pub-appearance-count': z.number().optional(),
    'pub-appearances': z
      .array(
        z.object({
          venue: z.string().optional(),
          when: z.string().optional(),
          kind: z.string().optional(),
          url: z.string().optional(),
        }),
      )
      .optional(),
  }),
});

const awards = defineCollection({
  loader: dirLoader('./src/content/awards'),
  schema: ({ image }) =>
    z
      .object({
        title: z.string(),
        date: z.coerce.date(),
        description: z.string().optional(),
        featured: z.boolean().default(false),
        image: image().optional(),
        'image-alt': z.string().optional(),
        links: z.array(link).default([]),
      })
      .refine((data) => !data.image || !!data['image-alt'], {
        message: '`image-alt` is required whenever `image` is set',
        path: ['image-alt'],
      }),
});

const timeline = (base: string) =>
  defineCollection({
    loader: dirLoader(base),
    schema: ({ image }) =>
      z
        .object({
          title: z.string(),
          date: z.coerce.date(),
          dates: z.string().optional(),
          description: z.string().optional(),
          org: z.string().optional(),
          'org-url': z.url().optional(),
          location: z.string().optional(),
          categories: z.array(z.string()).default([]),
          links: z.array(link).default([]),
          image: image().optional(),
          'image-alt': z.string().optional(),
          // Attribution line for a third-party photo (CC licences require it).
          'image-credit': z.string().optional(),
        })
        .refine((data) => !data.image || !!data['image-alt'], {
          message: '`image-alt` is required whenever `image` is set',
          path: ['image-alt'],
        }),
  });

export const collections = {
  projects,
  publications,
  awards,
  education: timeline('./src/content/education'),
  experience: timeline('./src/content/experience'),
};
