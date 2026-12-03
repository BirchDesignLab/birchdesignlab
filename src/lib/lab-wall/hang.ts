/**
 * The hang: which piece goes where on the wall, worked out from a rule rather than drawn by hand (founder, 12-03-26, #152).
 * Pure data and pure functions, no DOM and no Astro: LabWall.astro runs it at build over the listed entries and writes the
 * three maps it makes into the page (the `data-lw="hang"` block), where layout.ts and the first-paint script read them.
 *
 * The rule:
 * - the featured pieces lead, in their own row, in the order their entries number them (`wall.featured`); the first is
 *   the lead and takes the most room;
 * - every other piece follows in date order, newest first, so a new piece lands near the top on its own and the old ones
 *   drift to the bottom;
 * - a tile's size follows the size its entry declares (`wall.size`: small, medium or large), and steps down one size for
 *   every AGE_STEP newer pieces ahead of it, so old pieces shrink as the wall fills.
 *
 * Each map is a stack of bands, top to bottom. A band is a run of the order laid side by side at one height, as tall as its
 * largest member. Its widths start from the sizes and are scaled up by largest remainder to fill the row exactly, so every
 * map tiles its mosaic with no hole and nothing overlapping, by construction (tests/lab-wall-hang.test.ts holds it).
 */
import type { Cell, MapSpec, WallKind } from './layout';

export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];

/** One piece as the hang needs it. `date` is an ISO day (yyyy-mm-dd). */
export interface HangPiece {
  id: string;
  date: string;
  size: Size;
  featured?: number;
}

/** A piece steps down one size for every this many newer unfeatured pieces ahead of it. */
export const AGE_STEP = 6;

/** The desktop wall fills the window while its bands add up to no more than this many rows; past it, it scrolls (rowsFromWidth). */
export const DESK_FILL_ROWS = 15;

/** A row unit as a fraction of a column's width, where the row unit follows the width. */
export const TABLET_ROW_RATIO = 0.45;
export const PHONE_ROW_RATIO = 0.45;
/** The desktop's row unit once the wall is taller than the window: about what it is at 1440x900 while it fills. */
export const DESK_ROW_RATIO = 0.8;

export const DESK_GAP = 7;
export const TABLET_GAP = 7;
export const PHONE_GAP = 6;

interface KindRule {
  cols: number;
  gap: number;
  /** Columns wide and rows tall a piece of each size asks for, before its band is scaled to fill the row. */
  width: Record<Size, number>;
  height: Record<Size, number>;
  /** How the featured pieces sit: their bands, as counts of pieces, and each band's height; the first band holds the lead. */
  featured: (n: number) => Array<{ n: number; rows: number; lead: boolean }>;
  /** The most featured pieces this map gives featured bands; any past it lead the rest at their own size. */
  maxFeatured: number;
}

/** The featured pieces in bands of `per`, after a lead band of `leadN`. */
const featuredBands = (n: number, leadN: number, leadRows: number, per: number, rows: number, leadShare: boolean) => {
  const out: Array<{ n: number; rows: number; lead: boolean }> = [];
  if (n <= 0) return out;
  const first = Math.min(n, leadN);
  out.push({ n: first, rows: leadRows, lead: leadShare });
  for (let i = first; i < n; i += per) out.push({ n: Math.min(per, n - i), rows, lead: false });
  return out;
};

export const RULES: Record<WallKind, KindRule> = {
  // 24 columns. The featured row: the lead takes two shares, the others one (today 12, 6, 6), seven rows tall.
  desk: {
    cols: 24, gap: DESK_GAP,
    width: { large: 8, medium: 6, small: 4 },
    height: { large: 4, medium: 4, small: 3 },
    featured: (n) => featuredBands(n, 7, 7, 7, 5, true),
    maxFeatured: 7,
  },
  // 6 columns. The lead full width, the other featured two up; then large and medium two up, small three up.
  tablet: {
    cols: 6, gap: TABLET_GAP,
    width: { large: 3, medium: 3, small: 2 },
    height: { large: 5, medium: 4, small: 3 },
    featured: (n) => featuredBands(n, 1, 7, 2, 5, false),
    maxFeatured: Infinity,
  },
  // 2 columns. The lead full width and about 70% of a screen; the other featured full width; large and medium full width,
  // small two up.
  phone: {
    cols: 2, gap: PHONE_GAP,
    width: { large: 2, medium: 2, small: 1 },
    height: { large: 4, medium: 3, small: 3 },
    featured: (n) => featuredBands(n, 1, 7, 1, 4, false),
    maxFeatured: Infinity,
  },
};

/** Featured first, by number; then the rest newest first (a tie goes to the higher id, the newer designation). */
export function orderPieces(pieces: readonly HangPiece[]): HangPiece[] {
  const featured = pieces.filter((p) => p.featured !== undefined).sort((a, b) => a.featured! - b.featured! || (a.id < b.id ? 1 : -1));
  const rest = pieces.filter((p) => p.featured === undefined).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return [...featured, ...rest];
}

/** The size a piece hangs at: its own, one step smaller for every AGE_STEP newer unfeatured pieces ahead of it. */
export function hangSize(size: Size, rank: number): Size {
  return SIZES[Math.max(0, SIZES.indexOf(size) - Math.floor(rank / AGE_STEP))]!;
}

/** Whole numbers in proportion to `want` that add up to exactly `total` (largest remainder; ties to the earlier one). */
export function apportion(want: readonly number[], total: number): number[] {
  const sum = want.reduce((a, b) => a + b, 0);
  if (!want.length) return [];
  const raw = want.map((w) => (sum > 0 ? (w * total) / sum : total / want.length));
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k]!.i]! += 1;
  return out;
}

/** One map's cells and its row count for pieces already in hang order. */
export function hangCells(ordered: readonly HangPiece[], kind: WallKind): { cells: Record<string, Cell>; rows: number } {
  const R = RULES[kind];
  const cells: Record<string, Cell> = {};
  let row = 0;
  const lay = (ids: string[], want: number[], rows: number) => {
    const widths = apportion(want, R.cols);
    let col = 0;
    ids.forEach((id, i) => { cells[id] = [col, row, widths[i]!, rows]; col += widths[i]!; });
    row += rows;
  };

  const all = ordered.filter((p) => p.featured !== undefined);
  const featured = all.slice(0, R.maxFeatured);
  let fi = 0;
  for (const band of R.featured(featured.length)) {
    const ids = featured.slice(fi, fi + band.n).map((p) => p.id);
    lay(ids, ids.map((_, i) => (band.lead && i === 0 && ids.length > 1 ? 2 : 1)), band.rows);
    fi += band.n;
  }

  // Featured pieces past the map's featured bands lead the rest, at their own size and never aged.
  const over = all.slice(R.maxFeatured).map((p) => ({ id: p.id, size: p.size }));
  const dated = ordered.filter((p) => p.featured === undefined).map((p, rank) => ({ id: p.id, size: hangSize(p.size, rank) }));
  const rest = [...over, ...dated];

  // Bands: as many pieces as fit the row at the widths their sizes ask for, in order.
  type P = (typeof rest)[number];
  const fits = (b: P[]) => b.reduce((a, p) => a + R.width[p.size], 0) <= R.cols;
  const bands: P[][] = [];
  for (const p of rest) {
    const last = bands[bands.length - 1];
    if (last && fits([...last, p])) last.push(p);
    else bands.push([p]);
  }
  // A last band that fills less than 60% of its row would be stretched to the full width: share the last two bands out
  // evenly instead, when both halves still fit, so the oldest pieces are not the widest.
  const tail = bands[bands.length - 1];
  if (bands.length > 1 && tail && tail.reduce((a, p) => a + R.width[p.size], 0) < 0.6 * R.cols) {
    const both = [...bands[bands.length - 2]!, ...tail];
    const half = Math.ceil(both.length / 2);
    const a = both.slice(0, half), b = both.slice(half);
    if (b.length && fits(a) && fits(b)) bands.splice(bands.length - 2, 2, a, b);
  }
  for (const b of bands) lay(b.map((p) => p.id), b.map((p) => R.width[p.size]), Math.max(...b.map((p) => R.height[p.size])));
  return { cells, rows: row };
}

/** The three maps for these pieces, in the shape layout.ts and the first-paint script read. */
export function hangMaps(pieces: readonly HangPiece[]): Record<WallKind, MapSpec> {
  const ordered = orderPieces(pieces);
  const spec = (kind: WallKind, ratio: number | null): MapSpec => {
    const { cells, rows } = hangCells(ordered, kind);
    const R = RULES[kind];
    return { cells, cols: R.cols, rows: Math.max(rows, 1), gap: R.gap, ratio };
  };
  const desk = spec('desk', null);
  if (desk.rows > DESK_FILL_ROWS) desk.ratio = DESK_ROW_RATIO;
  return { desk, tablet: spec('tablet', TABLET_ROW_RATIO), phone: spec('phone', PHONE_ROW_RATIO) };
}

/**
 * The hang for a page whose hang block could not be read: every id small, in the order given (the data block's, which is
 * already the hang order), so the wall is still sound.
 */
export function fallbackMaps(ids: readonly string[]): Record<WallKind, MapSpec> {
  const n = ids.length;
  return hangMaps(ids.map((id, i) => ({ id, size: 'small' as const, date: String(n - i).padStart(6, '0') })));
}

/** Throw on what the rule cannot hang: a repeated id, or two pieces claiming one featured spot. */
export function checkPieces(pieces: readonly HangPiece[]): void {
  const ids = new Set<string>();
  const spots = new Map<number, string>();
  for (const p of pieces) {
    if (ids.has(p.id)) throw new Error(`hang: ${p.id} is listed twice`);
    ids.add(p.id);
    if (p.featured === undefined) continue;
    const other = spots.get(p.featured);
    if (other) throw new Error(`hang: ${p.id} and ${other} both claim featured spot ${p.featured}`);
    spots.set(p.featured, p.id);
  }
}
