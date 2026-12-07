/** The real Lab entries as the hang sees them, read from their frontmatter: what the wall tests hang. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { hangMaps, orderPieces } from '../../src/lib/lab-wall/hang';
import type { HangPiece, Size } from '../../src/lib/lab-wall/hang';
import type { WallMaps } from '../../src/lib/lab-wall/layout';

const DIR = fileURLToPath(new URL('../../src/content/lab/', import.meta.url));

/** Every listed entry (noindexed ones are never listed, so never hung). */
export function realPieces(): HangPiece[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.md'))
    .flatMap((f) => {
      const raw = readFileSync(DIR + f, 'utf8').replace(/\r\n/g, '\n');
      const fm = parse(raw.slice(4, raw.indexOf('\n---\n', 4))) as { date: string | Date; noindex?: boolean; wall: { size: HangPiece['size']; featured?: number; hangDate?: string | Date } };
      if (fm.noindex) return [];
      const day = fm.wall.hangDate ?? fm.date; // the wall orders by the pin where an entry has one (lab-schema.ts)
      const date = day instanceof Date ? day.toISOString().slice(0, 10) : String(day);
      return [{ id: f.slice(0, -3), date, size: fm.wall.size, ...(fm.wall.featured !== undefined ? { featured: fm.wall.featured } : {}) }];
    });
}

export const PIECES = realPieces();
/** The listed ids in hang order (the page's data block keeps the catalog's order; for the layout the order does not matter). */
export const IDS = orderPieces(PIECES).map((p) => p.id);
export const MAPS = hangMaps(PIECES);

/** One hang to test against: its pieces, their ids in hang order, and the three maps. */
export interface Hang {
  name: string;
  pieces: HangPiece[];
  ids: string[];
  maps: WallMaps;
}

const hang = (name: string, pieces: HangPiece[]): Hang => ({ name, pieces, ids: orderPieces(pieces).map((p) => p.id), maps: hangMaps(pieces) });

/** A synthetic Lab: the featured pieces (by spot), then the rest newest first, one day apart from 2026-12-01. */
export function lab(featured: Size[], dated: Size[], prefix = 'syn'): HangPiece[] {
  const all = [...featured, ...dated];
  return all.map((size, i) => ({
    id: `${prefix}-${String(all.length - i).padStart(3, '0')}`,
    date: new Date(Date.UTC(2026, 11, 1 - i)).toISOString().slice(0, 10),
    size,
    ...(i < featured.length ? { featured: i + 1 } : {}),
  }));
}

const SMALLS: Size[] = Array(6).fill('small');
/** The featured row as first hung: the Portal (large) leads, Parallax (large) and a small piece beside it. */
export const FEATURED: Size[] = ['large', 'large', 'small'];
/** Twelve pieces in the shape of the Lab of 12-03-26: 14 desktop rows, so the desktop wall fills one window. */
export const ONE_WINDOW = hang('one window', lab(FEATURED, ['medium', 'large', 'large', ...SMALLS]));
/** The same Lab three large pieces later: 18 desktop rows, past DESK_FILL_ROWS, so the desktop wall scrolls. */
export const SCROLLS = hang('scrolls', lab(FEATURED, ['large', 'large', 'large', 'medium', 'large', 'large', ...SMALLS]));
/** The real Lab, whichever way its desktop wall hangs today. */
export const REAL = hang('real', PIECES);
/** Every hang the layout tests run: the real Lab, and one synthetic Lab in each desktop regime, so both are always tested. */
export const HANGS: Hang[] = [REAL, ONE_WINDOW, SCROLLS];
