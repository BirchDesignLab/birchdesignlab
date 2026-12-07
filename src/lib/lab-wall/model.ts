/**
 * The wall's small pure rules: which view a visitor gets, what the filter
 * lets through, and where an old link to a piece goes.
 * No DOM, so the tests can reach every one of them.
 */
import type { CatalogSet } from '../lab-sets';

export type View = 'wall' | 'list';
export type Filter = 'all' | CatalogSet;

/** localStorage key for the Wall/List choice. */
export const VIEW_KEY = 'lab-view';

/** The remembered view; anything else (nothing stored, junk, storage blocked) is the wall. */
export function readView(storage: Pick<Storage, 'getItem'> | null): View {
  try {
    return storage?.getItem(VIEW_KEY) === 'list' ? 'list' : 'wall';
  } catch {
    return 'wall';
  }
}

/** Remember a view. Storage failures are fine: the view still switches. */
export function writeView(storage: Pick<Storage, 'setItem'> | null, view: View): void {
  try {
    storage?.setItem(VIEW_KEY, view);
  } catch {
    /* storage blocked: nothing to remember it in */
  }
}

/** The catalog filter as the list's script writes it on .catalog[data-filter]; anything unknown shows all. */
export function readFilter(value: string | null | undefined): Filter {
  return value === 'experiment' || value === 'study' ? value : 'all';
}

/** True when a piece of this kind shows under the filter. */
export function inFilter(kind: CatalogSet, filter: Filter): boolean {
  return filter === 'all' || kind === filter;
}

// ---- old links to a piece ----
// A link to /lab/#bdl-007 once opened that piece in a card over the wall. The card is gone and a tile goes straight to its
// piece, so a link like that now goes there too: the page's head script replaces /lab/ with the piece's own page before
// the first paint (src/pages/lab/index.astro), and the wall is never left behind in the history.

/** Each listed piece that has somewhere to go, its id in lower case to its link. A piece with no link (not live) is left out. */
export function pieceLinks(rows: ReadonlyArray<{ id: string; href: string | null }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) if (r.href) out[r.id.toLowerCase()] = r.href;
  return out;
}

/**
 * Where a link's hash goes: the link of the piece it names (case does not matter), or null for anything else (no hash, a
 * hash for nothing here, a piece with no link, a broken escape), which leaves the page as it is.
 */
export function linkFromHash(hash: string, links: Readonly<Record<string, string>>): string | null {
  if (hash.charAt(0) !== '#') return null;
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1)).toLowerCase();
  } catch {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(links, id) ? links[id]! : null;
}

/**
 * linkFromHash as a script for the page's head (an inline script cannot import), with the links written into it at build:
 * it replaces the page with the piece's own (location.replace, so the wall takes no entry in the history) and does nothing
 * else. tests/lab-wall.test.ts runs this text against linkFromHash so the two cannot drift apart.
 */
export function redirectInline(links: Readonly<Record<string, string>>): string {
  // Inside a <script> block a "<" could end the block early; JSON reads the escape back as the same character.
  const json = JSON.stringify(links).replace(/</g, '\\u003c');
  return `(function () {
  var LINKS = ${json}, h = location.hash, id;
  if (h.charAt(0) !== '#') return;
  try { id = decodeURIComponent(h.slice(1)).toLowerCase(); } catch (e) { return; }
  if (Object.prototype.hasOwnProperty.call(LINKS, id)) location.replace(LINKS[id]);
})();`;
}
