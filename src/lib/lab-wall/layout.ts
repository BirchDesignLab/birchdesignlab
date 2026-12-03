/**
 * The arithmetic that turns the wall's cells into rectangles. Pure data and pure functions, no DOM.
 *
 * The cells themselves are not drawn here: the hang (hang.ts) works them out from a rule (featured pieces lead, the rest
 * newest first, sized by their entries) and LabWall.astro writes the three maps it makes into the page. Three maps, chosen
 * by the width of the window (scrollbar included, which is what a CSS media query sees): the desktop map from 1100, the
 * tablet map from 720 to 1099, the phone map under 720.
 *
 * A cell is [column, row, columns wide, rows tall]. A piece in no map gets no rectangle (the hang covers every listed
 * piece, so that never happens on a sound page); a piece in a map but not in the list leaves its cell empty.
 */

export type Cell = [col: number, row: number, cols: number, rows: number];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type WallKind = 'desk' | 'tablet' | 'phone';

export interface WallBox {
  /** Width of the wall element in CSS px: what the cells divide up. */
  width: number;
  /**
   * Width of the window in CSS px, scrollbar included: what a CSS media query sees.
   * It picks the map (see wallKind). It is the window and not the wall that decides, so the layout and the stylesheet's own
   * media rules always agree, even with an always-visible scrollbar taking 15px or so off the wall's width.
   */
  viewportWidth: number;
  viewportHeight: number;
  /** Height of whatever sits above the wall (the site header and the controls). */
  topHeight: number;
}

export interface WallLayout {
  /** Which map laid the wall out. */
  kind: WallKind;
  /** True under PHONE_BELOW: the phone map. */
  phone: boolean;
  /** Height of the whole wall. */
  height: number;
  /**
   * True when the whole height is the part that follows the window (desktop, while the hang fits one window): the
   * page can then let the wall fill what is left under whatever sits above it (reserve.ts, lab-wall.css), instead of
   * being told a number that goes stale the moment the words above it change height.
   */
  fill: boolean;
  rects: Record<string, Rect>;
}

export interface MapSpec {
  cells: Record<string, Cell>;
  cols: number;
  rows: number;
  /** The gap between cells, which is also the wall's inner padding. */
  gap: number;
  /**
   * A row unit as a fraction of a column's width. Null on a desktop wall that fits one window, where the rows share the
   * window's height instead; set wherever the wall is taller than the window, so its rows never follow the wall's top
   * (which a late web font moves: #338).
   */
  ratio: number | null;
}

/** The three maps, as the hang makes them. */
export type WallMaps = Record<WallKind, MapSpec>;

export { DESK_GAP, TABLET_GAP, PHONE_GAP, TABLET_ROW_RATIO, PHONE_ROW_RATIO } from './hang';

/** Below this window width (and the CSS rules that repeat it) the wall lays out as the phone map. */
export const PHONE_BELOW = 720;
/** From this window width (and the CSS rules that repeat it) the wall lays out as the desktop map; between the two it is the tablet map. */
export const TABLET_BELOW = 1100;

/** The shortest the desktop mosaic is allowed to be. */
export const DESK_MIN_HEIGHT = 540;

/**
 * The widest the wall grows. Past it the wall stays this wide and centred, so tiles do not grow without limit. The header
 * and the page's text keep the site's own column at every width; the wall is the one object that bleeds past it.
 */
export const WALL_MAX = 1520;

/** Which map a window of this width (scrollbar included) gets. */
export function wallKind(viewportWidth: number): WallKind {
  return viewportWidth < PHONE_BELOW ? 'phone' : viewportWidth < TABLET_BELOW ? 'tablet' : 'desk';
}

/**
 * The wall's full-bleed margin: how far the page's column (its left edge, padding already taken off) sits inside the wall.
 * The wall reaches past the column to the window's edges, or, in a window wider than WALL_MAX, to the edges of its
 * centred, capped width. `windowWidth` is the page's width without a scrollbar (what centres the page's own column).
 */
export function wallBleed(columnLeft: number, windowWidth: number): number {
  return Math.max(0, columnLeft - Math.max(0, (windowWidth - WALL_MAX) / 2));
}

const has = (map: Record<string, Cell>, id: string): boolean => Object.prototype.hasOwnProperty.call(map, id);

/** Lay out `ids` inside `box` from the hang's maps. */
export function layoutWall(ids: string[], box: WallBox, maps: WallMaps): WallLayout {
  const kind = wallKind(box.viewportWidth);
  const phone = kind === 'phone';
  const spec = maps[kind];
  const map = spec.cells;
  const uniq = [...new Set(ids)];

  const gap = spec.gap;
  const pad = gap;

  // Column and row units. A desktop wall that fits the window shares the window's height below the header; anywhere else
  // the row unit follows the column width, so nothing above the wall can change it.
  const cellW = (box.width - 2 * pad - (spec.cols - 1) * gap) / spec.cols;
  let cellH: number;
  let height: number;
  if (spec.ratio !== null) {
    cellH = Math.round(cellW * spec.ratio);
    height = 2 * pad + spec.rows * cellH + (spec.rows - 1) * gap;
  } else {
    height = Math.max(box.viewportHeight - box.topHeight, DESK_MIN_HEIGHT);
    cellH = (height - 2 * pad - (spec.rows - 1) * gap) / spec.rows;
  }

  const place = (cell: Cell): Rect => {
    const [c, r, nw, nh] = cell;
    return { x: pad + c * (cellW + gap), y: pad + r * (cellH + gap), w: nw * cellW + (nw - 1) * gap, h: nh * cellH + (nh - 1) * gap };
  };

  const rects: Record<string, Rect> = {};
  for (const id of uniq) if (has(map, id)) rects[id] = place(map[id]!);
  return { kind, phone, height, fill: kind === 'desk' && spec.ratio === null, rects };
}

/** The wall's size and place in the window, as the load reveal needs them. */
export interface RevealBox {
  /** Wall width and height, CSS px. */
  cw: number;
  ch: number;
  /** The wall's top edge relative to the window's. */
  top: number;
  /** Window height. */
  vh: number;
}

/**
 * The part of the wall the reveal starts in, y in wall px: from a fifth to seven tenths of the way down the window. A wall
 * taller than the window (the tablet map) puts the same fractions of the wall far below the fold; this keeps the start where
 * the visitor can see it. A wall that fits the window (the desktop map) is not moved.
 */
export function inView(y: number, box: RevealBox): number {
  return Math.min(Math.max(y, -box.top + box.vh * 0.2), -box.top + box.vh * 0.7);
}

/** Where the load reveal starts: the tiles fade in outward from here (reserve.ts repeats this arithmetic inline). */
export function revealStart(box: RevealBox, phone: boolean): { x: number; y: number } {
  return { x: box.cw * 0.64, y: phone ? box.vh * 0.45 - box.top : inView(box.ch * 0.36, box) };
}

/** The order tiles fade in on load: by distance of their centres from the reveal's start, nearest first. Returns each id's step. */
export function revealSteps(rects: Record<string, Rect>, at: { x: number; y: number }): Record<string, number> {
  const ids = Object.keys(rects);
  const d = (id: string) => { const r = rects[id]!; return Math.hypot(r.x + r.w / 2 - at.x, r.y + r.h / 2 - at.y); };
  const order = [...ids].sort((a, b) => d(a) - d(b) || (a < b ? -1 : 1));
  return Object.fromEntries(order.map((id, i) => [id, i]));
}
