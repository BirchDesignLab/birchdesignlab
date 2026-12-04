/** Shared shapes for the Lab wall: the miniature contract and what the engine gets per piece. */
import type { CatalogSet } from '../lab-sets';

/** The pointer as a miniature sees it: x,y smoothed (0..1), tx,ty raw target, a = activity (0..1). */
export interface Pointer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  a: number;
  /** A real pointer or finger is on the piece (wall.ts sets it each frame). Without it an awake piece is playing on its own:
      the phone's middle tile, a focused tile. A piece that answers a pointer by changing what it shows checks this, not `a`. */
  driven?: boolean;
}

/**
 * A site's real page, captured top to bottom and cut into chunks (scripts/lab-wall/captures.mjs, captures.json), for the
 * device the wall is on. The open piece scrolls through it and asks only for the chunks in view.
 */
export interface CaptureView {
  /** The page's width and height in CSS px, as captured. */
  w: number;
  h: number;
  /** Each chunk's height in CSS px, top to bottom. */
  chunks: readonly number[];
  /** Chunk n's picture once it has loaded, else null. Asking starts the load; the engine draws again when it lands. */
  img(n: number): HTMLImageElement | null;
}

/** What a miniature may ask of the page. Images are the entry's own picture, if it has loaded. */
export interface MiniEnv {
  img(id: string): HTMLImageElement | null;
  /** The piece's captured page on this device, or null when it has none. */
  capture?(id: string): CaptureView | null;
}

/** The box a miniature rests in: a tile on the desktop, tablet or phone wall, or the open piece. */
export type RestSize = 'desktop' | 'tablet' | 'phone' | 'open';

/**
 * The room the open piece's own controls leave it, in CSS px from each edge of its box: Back and the counter above it, the
 * arrows beside it, and a strip at the foot for the "try it" chip (the engine measures them, wall.ts, measureInset). A miniature keeps
 * anything a visitor reads or aims at inside what is left; a picture that is only a backdrop may run under the controls. A tile on the wall has none.
 */
export interface Inset { top: number; right: number; bottom: number; left: number }
export const NO_INSET: Inset = { top: 0, right: 0, bottom: 0, left: 0 };

/** Where a "try it" chip sits in the room the inset leaves, when it is not in the strip at the foot (wall.ts, CHIP_LANE: every piece, a still too, keeps that strip for it): the chip's centre as a share of the room, 0..1 each way. */
export interface HintAt { x: number; y: number }

/**
 * A running miniature. `c` in draw() is a 2D context already scaled so that
 * one unit is one CSS pixel; t is seconds, dt the frame step in seconds.
 *
 * A tile rests on a poster frame and draws nothing until it wakes: the engine
 * calls rest() on a fresh instance (after resize), draws one frame at the time
 * it returns, and when the tile wakes the miniature plays on from there.
 */
export interface Mini {
  t0?: number;
  /** The box, its pixel ratio and the room the controls leave it (none unless the piece is open). */
  resize(w: number, h: number, dpr: number, inset?: Inset): void;
  draw(c: CanvasRenderingContext2D, t: number, dt: number, p: Pointer): void;
  enter?(p: Pointer, t: number): void;
  /** Set up the rest frame for a box of this size and return the time it is drawn at (default t0). Called again after a resize at rest. */
  rest?(size: RestSize): number;
}

export type MiniFactory = (env: MiniEnv) => Mini;

/** One piece as the wall engine receives it. */
export interface WallEntry {
  id: string;
  designation: string;
  title: string;
  kind: CatalogSet;
  kindLabel: string;
  month: string;
  summary: string;
  href: string | null;
  live: boolean;
  thumb: string | null;
}
