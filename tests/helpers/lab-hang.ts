/** The real Lab entries as the hang sees them, read from their frontmatter: what the wall tests hang. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { hangMaps, orderPieces } from '../../src/lib/lab-wall/hang';
import type { HangPiece } from '../../src/lib/lab-wall/hang';

const DIR = fileURLToPath(new URL('../../src/content/lab/', import.meta.url));

/** Every listed entry (noindexed ones are never listed, so never hung). */
export function realPieces(): HangPiece[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.md'))
    .flatMap((f) => {
      const raw = readFileSync(DIR + f, 'utf8').replace(/\r\n/g, '\n');
      const fm = parse(raw.slice(4, raw.indexOf('\n---\n', 4))) as { date: string | Date; noindex?: boolean; wall: { size: HangPiece['size']; featured?: number } };
      if (fm.noindex) return [];
      const date = fm.date instanceof Date ? fm.date.toISOString().slice(0, 10) : String(fm.date);
      return [{ id: f.slice(0, -3), date, size: fm.wall.size, ...(fm.wall.featured !== undefined ? { featured: fm.wall.featured } : {}) }];
    });
}

export const PIECES = realPieces();
/** The listed ids in hang order (the page's data block keeps the catalog's order; for the layout the order does not matter). */
export const IDS = orderPieces(PIECES).map((p) => p.id);
export const MAPS = hangMaps(PIECES);
