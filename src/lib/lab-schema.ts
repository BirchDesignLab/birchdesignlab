import { z } from 'astro/zod';

/**
 * The Lab collection schema: a discriminated union on `type`.
 * - experiment: self-initiated work with an interactive stage (howto/href rule).
 * - study: finished work shown as a narrative page with a hero image and a
 *   live URL; client work, a self-study (selfStudy: true, no client), or a
 *   genre study (genreStudy: true: a fictional business built to argue what
 *   a kind of site should do). Genre studies keep the study page but are
 *   catalogued with the experiments (src/lib/lab-sets.ts), because they are
 *   not client work.
 *
 * Exported as a factory because the study branch needs Astro's image()
 * helper, which only exists inside content.config's schema context. Tests
 * instantiate it with a string stub (labTestSchema below).
 *
 * Zod constraint that shaped this file: discriminatedUnion only accepts
 * plain ZodObjects, so the experiment howto/href rule lives in a
 * superRefine on the union, not a .refine on the branch.
 */
export function makeLabSchema<Img extends z.ZodType>(image: () => Img) {
  const base = {
    designation: z.string().regex(/^BDL-\d{3}$/),
    title: z.string().min(1),
    summary: z.string().min(1),
    date: z.coerce.date(),
    tech: z.array(z.string()).default([]),
    status: z.enum(['live', 'forthcoming']).default('live'),
    /** Instruments that ship publicly but stay out of search and the sitemap
        (the /styleguide convention: unlinked, noindexed, filtered). */
    noindex: z.boolean().default(false),
    /** The catalog picture: one still of the piece, shown in its row on /lab
        so the work is visible before the click. Optional: a forthcoming
        entry has nothing to show. scripts/lab/capture-catalog-thumbs.mjs
        makes most of them. */
    thumb: z.object({ src: image(), alt: z.string().min(1) }).optional(),
    /** Where the piece hangs on the Lab wall (src/lib/lab-wall/hang.ts). `size` is declared when the entry is made:
        the tile's size, which steps down as newer pieces push it toward the foot. `featured` puts it in the featured
        row at that spot (1 leads); without it the piece hangs in date order, newest first. `hangDate` is the day the
        wall orders an unfeatured piece by, in place of its own date: a pin for a piece the founder wants in a slot its
        date would not give it. The entry's date, and everything that shows it, is untouched. */
    wall: z
      .object({
        size: z.enum(['small', 'medium', 'large']),
        featured: z.number().int().positive().optional(),
        hangDate: z.coerce.date().optional(),
      })
      .strict(),
  };

  const experiment = z
    .object({
      ...base,
      type: z.literal('experiment'),
      device: z.enum(['mobile-first', 'desktop-forward', 'universal']),
      /** Experiments that live at their own route (e.g. /styleguide) link
          there from the catalog instead of getting a /lab/<id> page. */
      href: z.string().startsWith('/').optional(),
      /** Wall label: how to operate the piece, 1-4 short imperative lines.
          Cap is deliberate: a piece that needs five lines is too confusing,
          and that is the bug. */
      howto: z.array(z.string().min(1)).min(1).max(4).optional(),
    })
    .strict();

  const study = z
    .object({
      ...base,
      type: z.literal('study'),
      /** Who the work was for. A study of our own (BDL-011, the design
          schools) has no client and says so with selfStudy instead, so a
          missing client is always a decision, never an omission. */
      client: z.string().min(1).optional(),
      selfStudy: z.literal(true).optional(),
      /** A fictional business built as a demonstration (BDL-008, BDL-009).
          Founder call 11-17-26: these are experiments, not case studies. */
      genreStudy: z.literal(true).optional(),
      liveUrl: z.url(),
      hero: z.object({ src: image(), alt: z.string().min(1) }),
    })
    .strict();

  return z.discriminatedUnion('type', [experiment, study]).superRefine((d, ctx) => {
    if (d.type === 'experiment' && d.href === undefined && d.howto === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'experiments need a howto wall label (or an href)',
      });
    }
    if (d.type === 'study' && [d.client, d.selfStudy, d.genreStudy].filter((v) => v !== undefined).length !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'studies name a client, or declare selfStudy: true or genreStudy: true, exactly one',
      });
    }
  });
}

/** Schema instantiated with a plain-string image stub: what the unit tests
    parse against, and the source of the shared entry type. */
export const labTestSchema = makeLabSchema(() => z.string());
export type LabEntryData = z.infer<typeof labTestSchema>;
