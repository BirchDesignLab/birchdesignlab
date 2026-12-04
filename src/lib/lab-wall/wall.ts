/**
 * The wall engine: every listed piece as a live tile in one mosaic, and the
 * open piece (the "door") that fills the window. A typed port of the
 * mockup's app.js, with the flying thumbnails and the mockup's own list left
 * out (the catalog's own list is the List view; a piece now flies open from its own tile).
 *
 * One requestAnimationFrame loop owns all of it. What keeps it steady:
 *  - a tile is laid out once where it is going; opening, closing and stepping move it there by transform on the
 *    compositor (the flight section), and its picture neither draws nor resizes until it lands;
 *  - a style is written only when its rounded value changes;
 *  - a canvas is resized only when its box (or the pixel ratio) changes;
 *  - the loop sleeps when the tab is hidden, the List shows, or the wall is
 *    scrolled out of view, and on a wall at rest (nothing awake, flying or easing): every
 *    event it answers, a picture arriving and a flight landing wake it (wake);
 *  - a tile rests on its rest frame and costs no drawing until it wakes: hovered,
 *    focused, open and played, or the middle tile on a phone. An open piece holds still on its open frame
 *    until the visitor's first input (a move over it, a touch, a press). Once
 *    nothing keeps it awake it eases back to that frame over REST_MS and stops.
 *
 * Entry point: mountWall(). It reads the markup LabWall.astro rendered.
 */
import { clamp, readTheme, T } from './draw';
import { currentScheme } from '../scheme';
import type { Rect, WallKind } from './layout';
import { ARROW_SVG, LIVE_ATTR, POSTER_IDS, TILE_ATTR, TILE_CAP, aboveWall, measureWall, posterSrc, sizeClass } from './reserve';
import { DESK_GAP, TABLET_GAP, revealStart, revealSteps, wallKind } from './layout';
import { hasMini, loadMini } from './minis';
import type { LoadedMini } from './minis';
import { counterLabel, hashFor, idFromHash, inFilter, readFilter, stepTarget, tryLine } from './model';
import type { Filter, View } from './model';
import { captureInfo, captureSrc } from './captures';
import type { CaptureDevice } from './captures';
import { NO_INSET } from './types';
import type { CaptureView, HintAt, Inset, Mini, MiniEnv, Pointer, RestSize, WallEntry } from './types';

export type { View } from './model';

/** How an open piece sits in the history: pushes an entry (a click), rides one already there (Forward, or a reload onto it), or has none (a link to it). */
export type Entry = 'push' | 'existing' | 'none';

export interface MountOptions {
  /** A piece to open as soon as the wall is up (a link to /lab/#bdl-007, or a click made before the engine arrived), already checked against the list. */
  open?: string | null;
  /** How that piece sits in the history. A link has no entry of its own ('none', the default); a click made before the engine arrived pushes one ('push'), as a click after mount does; a reload onto an entry this page pushed rides it ('existing'). */
  entry?: Entry;
}

export interface WallHandle {
  /** Show the wall or the list: the loop runs for one and sleeps for the other. */
  setView(view: View): void;
  /** Take the wall down and give the page back. */
  destroy(): void;
}

/** The widest pixel ratio a canvas is drawn at. */
const MAX_DPR = 2;
/** How long a tile takes to ease back to its rest frame once nothing keeps it awake, ms. */
const REST_MS = 400;
/** The pointer as a resting miniature sees it: centred, idle. */
const restPointer = (): Pointer => ({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 0 });
/** How much a hovered or focused tile swells (capped per tile so it stays inside the wall's gap). */
const HOVER_SCALE = 1.035;
const easeInOut = (u: number): number => u * u * (3 - 2 * u);

// ---- the flight: a piece opening, closing or stepping moves by transform on the compositor (FLIP), never by layout ----
/** How long a piece takes to open, to close and to step aside, ms. */
const OPEN_MS = 480;
const CLOSE_MS = 320;
const STEP_MS = 420;
/** The open piece's bar, Back, counter and arrows: how long each takes to come in, how far apart they start, and how long they take to leave, ms. */
const CHROME_MS = 320;
const CHROME_STAGGER = 40;
const CHROME_OUT_MS = 140;
const CHROME_OUT_STAGGER = 20;
/** The chrome starts coming in at this share of the open flight. */
const CHROME_AT = 0.6;
/** How long the frozen frame takes to give way to the first open (or rest) frame once the piece has landed, ms. */
const XFADE_MS = 120;
/** The words in the open piece's bar wait until the bar has come in, then fade in over this long, ms (so they never cross the title flying to its place). */
const BAR_WORDS_MS = 140;
/** On close the bar's words fade over this, and the chrome waits it out before it moves. */
const BAR_WORDS_OUT_MS = 80;
/** With reduced motion every move is a cross-fade of this length, ms. */
const CALM_MS = 150;
const EASE_OPEN = [0.2, 0.8, 0.2, 1] as const;
const EASE_CLOSE = [0.4, 0, 0.2, 1] as const;
const css = (b: readonly number[]): string => 'cubic-bezier(' + b.join(', ') + ')';

/** A box on screen, px. */
export interface Box { x: number; y: number; w: number; h: number }
/** A transform with its origin at the element's top left: translate, then scale. */
export interface Xf { tx: number; ty: number; sx: number; sy: number }

/** cubic-bezier(x1, y1, x2, y2) as a function of the time share 0..1, as CSS reads it. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (u: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number): number => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number): number => ((ay * t + by) * t + cy) * t;
  const dX = (t: number): number => (3 * ax * t + 2 * bx) * t + cx;
  return (u: number): number => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    let t = u;
    for (let i = 0; i < 8; i++) {
      const e = X(t) - u, d = dX(t);
      if (Math.abs(e) < 1e-6) return Y(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = u;
    for (let i = 0; i < 40; i++) {
      const v = X(t);
      if (Math.abs(v - u) < 1e-6) break;
      if (v < u) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return Y(t);
  };
}

const lerp = (a: number, b: number, e: number): number => a + (b - a) * e;
const lerpBox = (a: Box, b: Box, e: number): Box => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e) });

/** The box a picture of aspect `ar` takes to cover `clip` (cropped, never stretched), centred, or on the clip's top edge when `top`. */
export function coverBox(ar: number, clip: Box, top: boolean): Box {
  const w = Math.max(clip.w, clip.h * ar), h = w / ar;
  return { x: clip.x + (clip.w - w) / 2, y: top ? clip.y : clip.y + (clip.h - h) / 2, w, h };
}

/** The box a picture of aspect `ar` takes to sit whole inside `clip` (never cropped, never stretched), centred. */
export function containBox(ar: number, clip: Box): Box {
  const w = Math.min(clip.w, clip.h * ar), h = w / ar;
  return { x: clip.x + (clip.w - w) / 2, y: clip.y + (clip.h - h) / 2, w, h };
}

/**
 * The transform a child needs so that it shows at `childShown` while its parent, laid out at `parentLaid`, shows at
 * `parentShown`. Every box is on screen as laid out with no transform; every transform has its origin at the top left.
 */
export function relXf(parentLaid: Box, parentShown: Box, childLaid: Box, childShown: Box): Xf {
  const psx = parentShown.w / parentLaid.w, psy = parentShown.h / parentLaid.h;
  return {
    tx: (childShown.x - parentShown.x) / psx - (childLaid.x - parentLaid.x),
    ty: (childShown.y - parentShown.y) / psy - (childLaid.y - parentLaid.y),
    sx: childShown.w / (childLaid.w * psx),
    sy: childShown.h / (childLaid.h * psy),
  };
}
export const xfCss = (x: Xf): string => 'translate(' + x.tx.toFixed(2) + 'px, ' + x.ty.toFixed(2) + 'px) scale(' + x.sx.toFixed(5) + ', ' + x.sy.toFixed(5) + ')';

/** What a tile's face holds: a picture of aspect `ar` (0 for one with none yet: it fills the face), pinned to the top or centred; or `plain` words that keep their own size. */
export type FaceContent = { ar: number; top: boolean; room?: boolean } | 'plain';

/**
 * How a flight treats a picture that keeps to the room (`room`: a still, open): it covers the face on the wall and sits whole in the
 * room the controls leave when open. `w0` and `w1` are how far into the room it is at the start and at the end (0 on the wall, 1 open),
 * `laid` whether it is laid out in the room (the tile is open as it flies) rather than across the face.
 */
export interface RoomFlight { inset: Inset; w0: number; w1: number; laid: boolean }

/**
 * The keyframes of one flight, every `1/n` of the time with the easing baked in: the tile goes from the box it shows
 * now (`from`, its face `fromFaceH` tall) to `end` while it is laid out at `laid` (its face `faceH` tall, at its top);
 * the face follows its own height, and each picture in the face covers the face at its own aspect, never stretched.
 */
export function planFlight(o: { from: Box; fromFaceH: number; end: Box; laid: Box; faceH: number; contents: readonly FaceContent[]; n: number; ease: (u: number) => number; room?: RoomFlight }): { tile: Xf[]; face: Xf[]; content: Xf[][] } {
  const id: Box = { x: 0, y: 0, w: 1, h: 1 };
  const faceLaid: Box = { x: o.laid.x, y: o.laid.y, w: o.laid.w, h: o.faceH };
  const out = { tile: [] as Xf[], face: [] as Xf[], content: o.contents.map(() => [] as Xf[]) };
  for (let i = 0; i <= o.n; i++) {
    const e = o.ease(i / o.n);
    const S = lerpBox(o.from, o.end, e);
    const F: Box = { x: S.x, y: S.y, w: S.w, h: lerp(o.fromFaceH, o.faceH, e) };
    out.tile.push(relXf(id, id, o.laid, S));
    out.face.push(relXf(o.laid, S, faceLaid, F));
    o.contents.forEach((c, k) => {
      if (c !== 'plain' && c.room && o.room) {
        const q = o.room, r = (b: Box): Box => ({ x: b.x + q.inset.left, y: b.y + q.inset.top, w: Math.max(1, b.w - q.inset.left - q.inset.right), h: Math.max(1, b.h - q.inset.top - q.inset.bottom) });
        const shown = c.ar > 0 ? lerpBox(coverBox(c.ar, F, c.top), containBox(c.ar, r(F)), lerp(q.w0, q.w1, e)) : F;
        out.content[k]!.push(relXf(faceLaid, F, q.laid ? r(faceLaid) : faceLaid, shown));
        return;
      }
      const shown = c === 'plain'
        ? { x: F.x + (F.w - faceLaid.w) / 2, y: F.y + (F.h - faceLaid.h) / 2, w: faceLaid.w, h: faceLaid.h }
        : c.ar > 0 ? coverBox(c.ar, F, c.top) : F;
      out.content[k]!.push(relXf(faceLaid, F, faceLaid, shown));
    });
  }
  return out;
}

/** Where an element starts (or ends) when it comes in from (or leaves by) the window edge nearest it: just past that edge. */
export function edgeOffset(r: { left: number; top: number; right: number; bottom: number }, vw: number, vh: number): { x: number; y: number } {
  const gaps = [r.top, vh - r.bottom, r.left, vw - r.right];
  let k = 0;
  for (let i = 1; i < 4; i++) if (gaps[i]! < gaps[k]! - 0.5) k = i;
  if (k === 0) return { x: 0, y: -(r.bottom + 12) };
  if (k === 1) return { x: 0, y: vh - r.top + 12 };
  if (k === 2) return { x: -(r.right + 12), y: 0 };
  return { x: vw - r.left + 12, y: 0 };
}

interface Written {
  x: number; y: number; w: number; h: number; fh: number; cf: number; r: number; dim: number; tf: string;
}

interface Tile {
  e: WallEntry;
  idx: number;
  el: HTMLElement;
  face: HTMLElement;
  cap: HTMLElement;
  veil: HTMLElement;
  canvas: HTMLCanvasElement | null;
  /** The miniature has drawn its first frame (its canvas fades in then). */
  drawn: boolean;
  ctx: CanvasRenderingContext2D | null;
  mod: LoadedMini | null;
  mini: Mini | null;
  loading: boolean;
  broken: boolean;
  err: boolean;
  wall: Rect;
  cur: Rect | null;
  open: boolean;
  /** It steps aside out of the window after a step: laid out where the open piece is until it is gone, then back on the wall. */
  leave: boolean;
  /** The flight under way, if any. */
  flight: Flight | null;
  /** The frozen frame giving way to the landed one, while it fades (XFADE_MS). */
  shot: HTMLCanvasElement | null;
  hot: boolean;
  focus: boolean;
  vis: boolean;
  intent: boolean;
  need: boolean;
  /** Caption factor (1 on the wall, 0 while open) and open factor. */
  cf: number;
  oa: number;
  W: number;
  H: number;
  dpr: number;
  /** Something keeps the tile awake this frame: hovered, focused, open and played, or flying. */
  awake: boolean;
  /** The pointer is playing it (a mouse over it, or a finger held on it). */
  driven: boolean;
  /** The visitor has moved over the open piece, touched it or pressed on it: until then it holds still on its open frame. */
  played: boolean;
  /** The canvas holds the rest frame and the live miniature sits at it: nothing is drawn until the tile wakes or its box changes. */
  atRest: boolean;
  /** The miniature's own clock, seconds: it runs only while the tile is awake, so waking plays on from the rest frame. */
  clock: number;
  /** How much of the live picture shows over the rest frame while the tile eases between them (1 awake, 0 at rest). */
  mixA: number;
  /** While it eases: the rest frame, the fresh miniature that drew it (it takes over at rest), its time, and the live picture. */
  fade: { poster: HTMLCanvasElement; mini: Mini; t: number; live: HTMLCanvasElement } | null;
  p: Pointer;
  v: { sc: number; dim: number };
  w: Written;
}

/** One flight: its animations, and whether the picture is frozen (no drawing, no resizing) until it lands. */
interface Flight {
  anims: Animation[];
  freeze: boolean;
  /** The frozen canvas's transform at the end of the flight: the frame it lands on, which then fades into the first landed frame. */
  shot: string | null;
  then: (() => void) | null;
}

interface Door {
  el: HTMLElement;
  scrim: HTMLElement;
  back: HTMLButtonElement;
  prev: HTMLButtonElement;
  next: HTMLButtonElement;
  /** The thumb bar's peek of the next piece (a phone's): its button, its small picture and its title. */
  thumb: HTMLElement;
  peek: HTMLButtonElement;
  peekPic: HTMLImageElement;
  peekTitle: HTMLElement;
  count: HTMLElement;
  bar: HTMLElement;
  meta: HTMLElement;
  title: HTMLElement;
  sum: HTMLElement;
  visit: HTMLAnchorElement;
  visitLabel: HTMLElement;
  soon: HTMLElement;
  /** The "try it" chip inside the piece, and its words. */
  chip: HTMLElement;
  chipText: HTMLElement;
}

/** The element a selector names under `root`, or an error naming it: a missing piece of markup should be loud. (Typed by the one method it uses, not ParentNode, whose append the Workers types redeclare.) */
function need<E extends Element>(root: { querySelector: ParentNode['querySelector'] }, selector: string): E {
  const found = root.querySelector<E>(selector);
  if (!found) throw new Error('Lab wall: missing ' + selector);
  return found;
}

const sig = (n: number): number => Math.round(n * 100) / 100;

// ---- the open piece's own words: the "try it" chip ----
/** The chip's words for a piece with no miniature (a still): it points into the live page. */
export const STILL_HINT = 'Visit it to try it live';
/** The chip's words for a miniature's hint ("Move to turn it"): the line the hint makes, without its lead (a touch screen drags where a mouse moves). */
export function chipLine(hint: string | null | undefined, touch: boolean): string | null {
  const line = tryLine(hint, touch);
  if (!line) return null;
  const said = line.slice('Try it: '.length);
  return said.charAt(0).toUpperCase() + said.slice(1);
}
/** The gap between a control of the open piece and the room its picture keeps, px. */
export const INSET_GAP = 12;
/**
 * The strip at the foot of the room that belongs to the chip, px: a piece keeps its content above it, so the chip never covers what a
 * piece draws, at any size. The chip stands CHIP_FOOT from the foot of the piece.
 */
export const CHIP_LANE = 48;
const CHIP_FOOT = 14;
/** How long the chip stays after the visitor first plays the piece, if the piece's own verb has not come first (ms). */
const CHIP_LINGER_MS = 2500;
/** The chip's fade-in once its delay is over (css: .lw-chip-show). */
const CHIP_IN_MS = 300;
/** A piece opened from the keyboard starts this long after its chip is fully in, ms (no pointer can start it). */
const KB_PLAY_MS = 1200;
/** How far the pointer travels after the first move before a piece that is moved (not pressed) has said what it does (px). */
const CHIP_TRAVEL = 60;
/** What a visitor does with a piece, from the chip's words: a click or a touch presses it, anything else (move, drag) moves over it. */
export function chipVerb(line: string | null | undefined): 'press' | 'move' {
  return line && /^(click|touch)\b/i.test(line) ? 'press' : 'move';
}
/** On a phone: the gap between the foot of the piece and the top of the words' card, px. */
const PHONE_CARD_GAP = 10;
/** A control whose lower edge is above this (px from the window's top) is in the top row with Back; the others are beside the piece. */
const TOP_ROW = 120;
/**
 * Where the chip's centre goes, in px of the open piece's box (`w` by `h`), the chip `cw` by `ch`: in the strip at the foot of the room,
 * centred (every piece, a still included, keeps its content out of it, CHIP_LANE), or at `at` (a share of the room the inset leaves) for a
 * piece that asks. Held inside the piece whole, and between the arrows.
 */
export function chipSpot(w: number, h: number, inset: Inset, at: HintAt | null, cw: number, ch: number): { x: number; y: number } {
  const rw = Math.max(1, w - inset.left - inset.right), rh = Math.max(1, h - inset.top - inset.bottom);
  const lo = { x: inset.left + cw / 2, y: inset.top + ch / 2 }, hi = { x: w - inset.right - cw / 2, y: h - CHIP_FOOT - ch / 2 };
  const a = at ?? { x: 0.5, y: 1 };
  const y = at ? inset.top + rh * a.y : hi.y;
  return { x: clamp(inset.left + rw * a.x, lo.x, Math.max(lo.x, hi.x)), y: clamp(y, lo.y, Math.max(lo.y, hi.y)) };
}

export function mountWall(opts: MountOptions = {}): WallHandle {
  const root = document.documentElement;
  // The tokens and the scheme first: nothing draws until this has run (and T starts as the site's default, dark).
  readTheme();
  const wallEl = need<HTMLElement>(document, '[data-lw="wall"]');
  const dataEl = need<HTMLElement>(document, '[data-lw="data"]');
  const hintEl = document.querySelector<HTMLElement>('[data-lw="hint"]');
  const catalogEl = document.querySelector<HTMLElement>('.catalog');
  const entries = JSON.parse(dataEl.textContent || '[]') as WallEntry[];
  const byId = new Map(entries.map((e) => [e.id, e] as const));

  const D: Door = (() => {
    const el = need<HTMLElement>(document, '[data-lw="door"]');
    const scrim = need<HTMLElement>(document, '[data-lw="scrim"]');
    // The door and its scrim sit at the end of <body>: nothing the page lays out can clip or reposition them.
    document.body.appendChild(scrim);
    document.body.appendChild(el);
    return {
      el, scrim,
      back: need<HTMLButtonElement>(el, '[data-lw="back"]'),
      prev: need<HTMLButtonElement>(el, '[data-lw="prev"]'),
      next: need<HTMLButtonElement>(el, '[data-lw="next"]'),
      thumb: need<HTMLElement>(el, '[data-lw="thumb"]'),
      peek: need<HTMLButtonElement>(el, '[data-lw="peek"]'),
      peekPic: need<HTMLImageElement>(el, '[data-lw="peek-pic"]'),
      peekTitle: need<HTMLElement>(el, '[data-lw="peek-title"]'),
      count: need<HTMLElement>(el, '[data-lw="count"]'),
      bar: need<HTMLElement>(el, '[data-lw="bar"]'),
      meta: need<HTMLElement>(el, '[data-lw="meta"]'),
      title: need<HTMLElement>(el, '[data-lw="title"]'),
      sum: need<HTMLElement>(el, '[data-lw="sum"]'),
      visit: need<HTMLAnchorElement>(el, '[data-lw="visit"]'),
      visitLabel: need<HTMLElement>(el, '[data-lw="visit-label"]'),
      soon: need<HTMLElement>(el, '[data-lw="soon"]'),
      chip: need<HTMLElement>(el, '[data-lw="chip"]'),
      chipText: need<HTMLElement>(el, '[data-lw="chip-text"]'),
    };
  })();

  const coarse = matchMedia('(hover: none)').matches;
  let view: View = root.dataset.labView === 'wall' ? 'wall' : 'list';
  let filt: Filter = readFilter(catalogEl?.dataset.filter);
  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  let isPhone = false;
  let kind: WallKind = 'desk';
  let cardReserve = 0;
  let current: Tile | null = null;
  let pushed = false;
  /** The open piece has no entry of its own (a link, or a hash the visitor typed over another piece): its hash is kept in the bar by replaceState, and closing clears it the same way. */
  let kept = false;
  let backPending = false;
  let backTimer = 0;
  let touchHold: Tile | null = null;
  /** The piece being opened was opened from the keyboard (Enter or Space on its tile): Back keeps its focus ring. A piece opened from a link or a pointer shows none on Back until a key is pressed. */
  let keyOpen = false;
  let raf = 0;
  let lastNow = performance.now();
  let wallInView = true;
  let midCur: Tile | null = null;
  const disposers: Array<() => void> = [];
  // Every window event the engine answers also wakes the loop (it sleeps once the wall is at rest: see tick).
  const on = <K extends keyof WindowEventMap>(t: Window, type: K, fn: (ev: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    const h = (ev: WindowEventMap[K]): void => { fn(ev); wake(); };
    t.addEventListener(type, h, opts);
    disposers.push(() => t.removeEventListener(type, h, opts));
  };

  // ---- pictures for the pieces that draw a page ----
  const images = new Map<string, HTMLImageElement>();
  const env: MiniEnv = {
    img(id) {
      let im = images.get(id);
      if (!im) {
        const src = byId.get(id)?.thumb;
        if (!src) return null;
        im = new Image();
        im.decoding = 'async';
        // a resting tile draws its rest frame again once its picture is here
        im.addEventListener('load', () => { const t = tiles.find((x) => x.e.id === id); if (t) { t.need = true; wake(); } });
        im.src = src;
        images.set(id, im);
      }
      return im.complete && im.naturalWidth ? im : null;
    },
    // a site piece's captured page, in chunks, for the device the wall is on (captures.ts); a chunk loads when it is asked for
    capture(id) {
      const device: CaptureDevice = isPhone ? 'phone' : 'desk';
      const key = id + '-' + device;
      let v = captures.get(key);
      if (!v) {
        const info = captureInfo(id, device);
        if (!info) return null;
        const pics: HTMLImageElement[] = [];
        // a chunk is handed out only once it is decoded: drawImage would otherwise decode a 2048 px tall picture in the frame
        // it first scrolls into, and the page would hitch
        const ready: boolean[] = [];
        v = {
          w: info.w, h: info.h, chunks: info.chunks,
          img(n) {
            if (n < 0 || n >= info.chunks.length) return null;
            let im = pics[n];
            if (!im) {
              const pic = new Image();
              pic.decoding = 'async';
              pic.src = captureSrc(id, device, n);
              pics[n] = im = pic;
              // the piece draws again once a chunk is ready, whether it holds still, plays or eases to rest
              pic.decode().then(
                () => { if (pics[n] !== pic) return; ready[n] = true; const t = tiles.find((x) => x.e.id === id); if (t) { t.need = true; wake(); } },
                () => { /* a chunk that will not load leaves the page's ground showing in its place */ },
              );
            }
            return ready[n] ? im : null;
          },
        };
        captureKeys.set(key, { id, pics });
        captures.set(key, v);
      }
      return v;
    },
  };
  const captures = new Map<string, CaptureView>();
  const captureKeys = new Map<string, { id: string; pics: HTMLImageElement[] }>();
  /** A site piece about to open: the top of its captured page starts loading now, so it is there when the flight lands. */
  const warmCapture = (s: Tile): void => { env.capture?.(s.e.id)?.img(0); };
  /**
   * A site piece no longer open lets its captured page go: a long page decoded on a phone is tens of MB, and the tile never
   * draws it. Opening the piece again fetches it from the HTTP cache.
   */
  function dropCapture(s: Tile): void {
    for (const [key, c] of captureKeys) {
      if (c.id !== s.e.id) continue;
      for (const im of c.pics) if (im) im.src = '';
      c.pics.length = 0;
      captureKeys.delete(key);
      captures.delete(key);
    }
  }

  // ---- tiles ----
  const tiles: Tile[] = [];
  const matches = (s: Tile): boolean => inFilter(s.e.kind, filt);
  /** The pieces the counter, the arrows, a swipe and the peek step through. On a phone it is the order the wall shows them, top to bottom (left to right in a row); elsewhere it is the catalog's. */
  const pool = (): Tile[] => {
    const p = tiles.filter(matches);
    return isPhone ? p.sort((a, b) => (Math.abs(a.wall.y - b.wall.y) > 1 ? a.wall.y - b.wall.y : a.wall.x - b.wall.x)) : p;
  };

  // Tiles the page already framed and captioned before this engine arrived (reserve.ts): each is adopted as it stands.
  const framed = new Map<string, HTMLElement>();
  for (const el of Array.from(wallEl.children)) {
    const id = el instanceof HTMLElement ? el.getAttribute(TILE_ATTR) : null;
    if (id && el instanceof HTMLElement) framed.set(id, el);
  }

  function makeTile(e: WallEntry, idx: number): Tile {
    const animated = hasMini(e.id);
    const adopted = framed.get(e.id);
    const el = adopted ?? document.createElement('div');
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Open ' + e.title);
    // A tile the page hung already carries its place in the load reveal (reserve.ts, by distance from the reveal's start): changing it now would restart its fade.
    if (!adopted) el.style.setProperty('--i', String(idx));
    if (adopted) {
      // Its frame and caption are already on the wall; the picture's canvas goes in under the veil and fades in once drawn.
      const veil0 = need<HTMLElement>(el, '.lw-veil');
      if (animated) veil0.parentElement?.insertBefore(document.createElement('canvas'), veil0);
    } else {
      el.className = 'lw-tile';
      // the rest frame as a picture under the canvas until the miniature draws (reserve.ts), as on a tile the page hung
      const poster = animated && POSTER_IDS.includes(e.id) ? '<img class="lw-poster" alt="" draggable="false" decoding="async" src="' + posterSrc(e.id, currentScheme(), wallKind(window.innerWidth)) + '">' : '';
      el.innerHTML =
        '<div class="lw-face">' + poster + (animated ? '<canvas></canvas>' : '') + '<div class="lw-veil"></div></div>' +
        '<div class="lw-cap"><span class="lw-d"></span><span class="lw-t"></span><span class="lw-k"></span><span class="lw-o">Open ' + ARROW_SVG + '</span></div>';
      need(el, '.lw-d').textContent = e.designation;
      need(el, '.lw-t').textContent = e.title;
      need(el, '.lw-k').textContent = e.kindLabel;
    }
    const face = need<HTMLElement>(el, '.lw-face');
    const veil = need<HTMLElement>(el, '.lw-veil');
    if (!animated) stillFor(face, veil, e);
    const canvas = el.querySelector<HTMLCanvasElement>('canvas');
    const s: Tile = {
      e, idx, el, face, veil, cap: need<HTMLElement>(el, '.lw-cap'),
      canvas, drawn: false, ctx: canvas ? canvas.getContext('2d') : null,
      mod: null, mini: null, loading: false, broken: false, err: false,
      wall: { x: 0, y: 0, w: 10, h: 10 }, cur: null,
      open: false, leave: false, flight: null, shot: null, hot: false, focus: false, vis: false, intent: false, need: true,
      cf: 1, oa: 0, W: 0, H: 0, dpr: 0,
      awake: false, driven: false, played: false, atRest: true, clock: 0, mixA: 0, fade: null,
      p: restPointer(),
      v: { sc: 1, dim: 0 },
      w: { x: NaN, y: NaN, w: NaN, h: NaN, fh: NaN, cf: -1, r: -1, dim: -1, tf: '' },
    };
    el.addEventListener('click', () => { if (!current) openTile(s); });
    el.addEventListener('keydown', (ev) => {
      if (!current && (ev.key === 'Enter' || ev.key === ' ')) {
        ev.preventDefault();
        keyOpen = true;
        openTile(s);
        keyOpen = false;
        // a keyboard visitor has no pointer to answer the piece with: it starts on its own once its chip has been read
        // (read `current` through a call: the check above narrows it to null for the compiler)
        const openNow = (): Tile | null => current;
        if (openNow() === s) window.setTimeout(function kbPlay(): void {
          if (openNow() !== s || s.played) return;
          const wait = chipReadyAt - performance.now();
          if (wait > 0) { window.setTimeout(kbPlay, wait + KB_PLAY_MS); return; }
          play();
        }, KB_PLAY_MS);
      }
    });
    el.addEventListener('focus', () => { s.focus = true; });
    el.addEventListener('blur', () => { s.focus = false; });
    el.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'touch' && !current) touchHold = s; });
    return s;
  }

  /** A tile with no miniature: its picture, or failing that its title. */
  function stillFor(face: HTMLElement, veil: HTMLElement, e: WallEntry): void {
    if (e.thumb) {
      const img = document.createElement('img');
      img.className = 'lw-still';
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      // The picture fades in as it arrives; the frame and the caption are already there.
      img.addEventListener('load', () => img.classList.add('lw-drawn'));
      img.src = e.thumb;
      if (img.complete && img.naturalWidth) img.classList.add('lw-drawn');
      face.insertBefore(img, veil);
    } else {
      const plain = document.createElement('div');
      plain.className = 'lw-plain';
      const t = document.createElement('span');
      t.textContent = e.title;
      plain.appendChild(t);
      face.insertBefore(plain, veil);
    }
  }

  entries.forEach((e, idx) => {
    const s = makeTile(e, idx);
    tiles.push(s);
    // A tile the page already hung stays where it is: moving it would start its fade over.
    if (s.el.parentNode !== wallEl) wallEl.appendChild(s.el);
  });
  const tileFor = (id: string): Tile | undefined => tiles.find((t) => t.e.id === id);

  // ---- layout ----
  function layout(): void {
    if (view !== 'wall') return;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    // Full-bleed margin, height and layout: measured the same way the first script measured the box before this engine arrived.
    const L = measureWall(wallEl, entries.map((e) => e.id));
    const wasPhone = isPhone;
    isPhone = L.phone;
    kind = L.kind;
    for (const s of tiles) {
      const was = s.wall;
      s.wall = L.rects[s.e.id] ?? s.wall;
      // a tile flying home to a place that has just moved lands at once, where it now hangs
      if (s.flight && !s.open && !s.leave && Math.abs(was.x - s.wall.x) + Math.abs(was.y - s.wall.y) + Math.abs(was.w - s.wall.w) + Math.abs(was.h - s.wall.h) > 1) endFlight(s);
      const size = sizeClass(s.wall.w);
      s.el.classList.toggle('lw-xs', size.xs);
      s.el.classList.toggle('lw-sm', size.sm);
      if (!s.cur) s.cur = { ...s.wall };
      s.need = true;
    }
    inReadingOrder();
    // The window crossed the phone's width with a piece open: its place moves between the meta line and the pill, and the order it steps in changes.
    if (current && wasPhone !== isPhone) { writeMeta(current); D.count.textContent = placeOf(current); fillPeek(current); }
    if (current) measureBar();
    wake();
  }
  /**
   * The tiles sit in the wall in reading order (top edge, then left edge), so the Tab key walks the mosaic as it is seen
   * (#148). The page hung them in that order (reserve.ts); a new hang (the window crossed a width) moves them. A tile moved
   * in the DOM would start its load fade over, so the fade is put away first (lab-wall.css, .lw-seen): by then it has played.
   */
  function inReadingOrder(): void {
    const want = tiles.slice().sort((a, b) => (Math.abs(a.wall.y - b.wall.y) > 1 ? a.wall.y - b.wall.y : a.wall.x - b.wall.x));
    const own = new Set<Element>(tiles.map((s) => s.el));
    const have = Array.from(wallEl.children).filter((el) => own.has(el));
    if (want.every((s, i) => have[i] === s.el)) return;
    // the focused tile keeps its focus across the move
    const focused = document.activeElement;
    wallEl.classList.add('lw-seen');
    for (const s of want) wallEl.appendChild(s.el);
    if (focused instanceof HTMLElement && focused !== document.activeElement && wallEl.contains(focused)) focused.focus({ preventScroll: true });
  }

  // ---- pointer ----
  // kb: when a key last moved focus; a tile focused from the keyboard leads the pointer until the pointer moves again.
  const ptr = { x: -1, y: -1, in: false, type: 'mouse', down: false, last: 0, kb: -1 };
  const track = (ev: PointerEvent): void => {
    ptr.x = ev.clientX; ptr.y = ev.clientY; ptr.type = ev.pointerType || 'mouse'; ptr.in = true; ptr.last = performance.now();
  };
  on(window, 'pointermove', track, { passive: true });
  on(window, 'keydown', (ev) => { if (ev.key === 'Tab') ptr.kb = performance.now(); });
  on(window, 'pointerdown', (ev) => { track(ev); ptr.down = true; }, { passive: true });
  const release = (ev: PointerEvent): void => {
    ptr.down = false;
    if (ev.pointerType === 'touch') ptr.in = false;
    touchHold = null;
  };
  on(window, 'pointerup', release, { passive: true });
  on(window, 'pointercancel', release, { passive: true });
  const onLeave = (): void => { ptr.in = false; wake(); };
  root.addEventListener('pointerleave', onLeave);
  disposers.push(() => root.removeEventListener('pointerleave', onLeave));
  on(window, 'blur', onLeave);
  // What else the loop reads that no handler here answers: a scroll (a tile coming into view, the phone's middle tile) and focus moving.
  on(window, 'scroll', () => {}, { passive: true });
  document.addEventListener('focusin', wake);
  document.addEventListener('focusout', wake);
  disposers.push(() => { document.removeEventListener('focusin', wake); document.removeEventListener('focusout', wake); });

  // ---- the door: one piece, filling the window ----
  const fullRect = (): Rect => {
    const d = D.el.getBoundingClientRect();
    const w = wallEl.getBoundingClientRect();
    return { x: d.left - w.left, y: d.top - w.top, w: d.width, h: d.height };
  };
  /** The room the open piece's own controls leave its picture, measured from where they are laid out (an animation's transform never moves it). */
  function measureInset(): Inset {
    const dw = D.el.clientWidth;
    let top = 0, left = 0, right = 0;
    // On a phone Back, the counter, the arrows and the peek are the thumb bar at the foot of the window, below the words and so below
    // the piece's face (cardReserve): nothing of them is beside the piece or over it, so the room keeps only its gap on every side.
    if (isPhone) return { top: INSET_GAP, right: INSET_GAP, bottom: INSET_GAP + CHIP_LANE, left: INSET_GAP };
    for (const el of [D.back, countBox, D.prev, D.next]) {
      if (getComputedStyle(el).display === 'none') continue;
      const l = el.offsetLeft, r = l + el.offsetWidth, b = el.offsetTop + el.offsetHeight;
      if (b <= TOP_ROW) top = Math.max(top, b + INSET_GAP);
      else if (l + r < dw) left = Math.max(left, r + INSET_GAP);
      else right = Math.max(right, dw - l + INSET_GAP);
    }
    return { top, right: Math.max(right, INSET_GAP), bottom: INSET_GAP + CHIP_LANE, left: Math.max(left, INSET_GAP) };
  }
  /** The open piece's inset: measured with the bar, written on the door (so the page's own checks can read it) and handed to the miniature. */
  let inset: Inset = NO_INSET;
  const insetFor = (s: Tile): Inset => (s.open ? inset : NO_INSET);
  function writeInset(el: HTMLElement): void {
    el.style.setProperty('--lw-in-top', inset.top + 'px');
    el.style.setProperty('--lw-in-right', inset.right + 'px');
    el.style.setProperty('--lw-in-bottom', inset.bottom + 'px');
    el.style.setProperty('--lw-in-left', inset.left + 'px');
  }
  function measureBar(): void {
    // The foot of the window the piece leaves: on a phone the words' card and the thumb bar under it (and a gap above the card).
    cardReserve = isPhone ? Math.max(0, D.el.clientHeight - D.bar.offsetTop) + PHONE_CARD_GAP : D.bar.offsetHeight;
    inset = measureInset();
    writeInset(D.el);
    if (current) { writeInset(current.el); placeChip(); }
  }
  const hintOf = (s: Tile): string | null => s.mod?.hint ?? null;

  // The chip: one small pill inside the open piece that says what to do with it, until the visitor does it. It never takes a
  // touch or a click (the piece under it gets them), so a press on it is a press on the piece.
  /** Put the chip where the piece says it goes, inside the room the controls leave. */
  function placeChip(): void {
    const cw = D.chip.offsetWidth, ch = D.chip.offsetHeight;
    if (!cw || !ch) return;
    // the open piece's box, not the tile's: the chip is placed while the tile is still laid out at its wall size (the flight has not started)
    // a piece may ask for another spot on a short face (its own words sit where the strip at the foot is): its module's hintAt says
    const w = D.el.clientWidth, h = Math.max(1, D.el.clientHeight - cardReserve);
    const at = chipSpot(w, h, inset, current?.mod?.hintAt?.(w, h) ?? null, cw, ch);
    D.chip.style.left = Math.round(at.x) + 'px';
    D.chip.style.top = Math.round(at.y) + 'px';
  }
  /** The chip's words for a piece, and whether they are about a still (a still has nothing to play, so its chip stays). */
  function chipFor(s: Tile): { line: string | null; still: boolean } {
    if (!hasMini(s.e.id)) return { line: s.e.live && s.e.href ? STILL_HINT : null, still: true };
    return { line: chipLine(hintOf(s), coarse), still: false };
  }
  // The chip's life, for a piece with something to play: it comes in (chipReadyAt is when it is fully in; a move before that is not read,
  // the visitor has not been told yet), the first move over the piece plays it and the chip stays, and it goes on the piece's own verb
  // (a press for a piece that is clicked or touched, a stretch of travel for one that is moved over) or CHIP_LINGER_MS after the first move.
  let chipReadyAt = 0, chipTimer = 0, chipLive = false;
  /** Where the pointer was at the first move: the travel that says a moved piece has been understood is measured from it. */
  let chipFrom: { x: number; y: number } | null = null;
  function hideChip(): void {
    clearTimeout(chipTimer);
    chipTimer = 0;
    chipFrom = null;
    chipLive = false;
    D.chip.classList.remove('lw-chip-show');
  }
  /** Write the chip for the open piece; it comes in `delay` ms from now (and stays up until the visitor has played the piece and done what it says). */
  function fillChip(s: Tile, delay: number): void {
    const { line, still } = chipFor(s);
    hideChip();
    D.chipText.textContent = line ?? '';
    D.chip.classList.toggle('lw-chip-still', still);
    D.chip.style.setProperty('--chip-delay', delay + 'ms');
    placeChip();
    chipReadyAt = performance.now() + delay + CHIP_IN_MS;
    if (!line || current !== s) return;
    if (still) { D.chip.classList.add('lw-chip-show'); return; }
    if (s.played) return;
    chipLive = true;
    D.chip.classList.add('lw-chip-show');
  }
  /** The visitor's first input on the open piece: it starts. Its chip stays a while (hideChip), a still's for good. */
  function play(): void {
    const s = current;
    if (!s || s.played) return;
    s.played = true;
    wake();
    D.el.classList.add('lw-played');
    if (!chipLive) return;
    chipFrom = { x: ptr.x, y: ptr.y };
    chipTimer = window.setTimeout(hideChip, CHIP_LINGER_MS);
  }
  const placeOf = (s: Tile): string => {
    const P = pool();
    return counterLabel(P.indexOf(s) + 1, P.length);
  };
  /** The meta line: kind and month, and the BDL number last. On a phone the piece's place leads it ("5 of 12 · Experiment · Sep 2026 · BDL-010"); elsewhere the place is the pill's. */
  function writeMeta(s: Tile): void {
    D.meta.textContent = '';
    D.meta.appendChild(document.createTextNode((isPhone ? placeOf(s) + ' · ' : '') + s.e.kindLabel + ' · ' + s.e.month + ' · '));
    const id = document.createElement('span');
    id.className = 'lw-id';
    id.textContent = s.e.designation;
    D.meta.appendChild(id);
  }
  /** The thumb bar's peek: the next piece's small picture (its poster, or its still) and its title; a tap on it steps to it. */
  function fillPeek(s: Tile): void {
    const n = stepTarget(pool(), s, 1);
    D.peek.hidden = !n;
    if (!n) { D.peekPic.removeAttribute('src'); D.peekTitle.textContent = ''; return; }
    D.peekTitle.textContent = n.e.title;
    D.peek.setAttribute('aria-label', 'Next piece: ' + n.e.title);
    const src = POSTER_IDS.includes(n.e.id) ? posterSrc(n.e.id, currentScheme(), 'phone') : n.e.thumb;
    if (src) { if (D.peekPic.getAttribute('src') !== src) D.peekPic.src = src; } else D.peekPic.removeAttribute('src');
  }
  function fillDoor(s: Tile, chipDelay = 200): void {
    const e = s.e;
    const place = placeOf(s);
    writeMeta(s);
    D.title.textContent = e.title;
    D.sum.textContent = e.summary;
    const link = e.live && e.href ? e.href : null;
    D.visit.hidden = !link;
    D.soon.hidden = !!link;
    if (link) { D.visit.href = link; D.visitLabel.textContent = 'Visit ' + e.title; } else D.visit.removeAttribute('href');
    D.count.textContent = place;
    fillPeek(s);
    requestMod(s);
    measureBar();
    fillChip(s, chipDelay);
  }
  D.back.addEventListener('click', () => closeTile());
  D.prev.addEventListener('click', () => step(-1));
  D.next.addEventListener('click', () => step(1));
  D.peek.addEventListener('click', () => step(1));

  /** Everything outside the wall, and every tile but `open`, stops answering to the keyboard, the pointer and screen readers. */
  const inerted: HTMLElement[] = [];
  function markInert(el: HTMLElement): void {
    if (!el.inert) { el.inert = true; inerted.push(el); }
  }
  function inertForOpen(s: Tile): void {
    let n: HTMLElement = wallEl;
    while (n.parentElement && n !== document.body) {
      for (const sib of Array.from(n.parentElement.children)) {
        if (sib === n || sib === D.el || sib === D.scrim || sib === ghostLayer || !(sib instanceof HTMLElement)) continue;
        if (sib.tagName === 'SCRIPT' || sib.tagName === 'STYLE') continue;
        markInert(sib);
      }
      n = n.parentElement;
    }
    for (const t of tiles) t.el.inert = t !== s;
  }
  function clearInert(): void {
    for (const el of inerted) el.inert = false;
    inerted.length = 0;
    for (const t of tiles) t.el.inert = !matches(t);
  }

  // ---- the flight ----
  // A piece opening, closing or stepping is laid out where it ends, once, and moves there by transform (FLIP, on the
  // Web Animations API, so the compositor runs it): the tile from the box it shows now, its face to its own height,
  // and each picture in the face at its own aspect. The picture does not draw or resize in flight: it flies as the
  // frame it had, then sizes once to its new box and draws, the frozen frame fading out over it (XFADE_MS).
  const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOpen = bezier(...EASE_OPEN), easeClose = bezier(...EASE_CLOSE);
  /** The face's height in the box the tile is laid out at. */
  const faceHeight = (s: Tile): number => Math.max(1, (s.cur ?? s.wall).h - TILE_CAP * s.cf - cardReserve * s.oa);
  /** Lay the tile out where its state puts it (the open piece's place, or where it hangs), and write only what changed. */
  function place(s: Tile, full: Rect | null): void {
    const big = s.open || s.leave;
    const tg = big ? (full ?? fullRect()) : s.wall;
    const c = s.cur ?? (s.cur = { ...tg });
    c.x = tg.x; c.y = tg.y; c.w = tg.w; c.h = tg.h;
    s.cf = big ? 0 : 1;
    s.oa = big ? 1 : 0;
    const faceH = faceHeight(s);
    // square corners in flight: a rounded corner scaled with the piece would swell and shrink
    const rad = big || s.flight ? 0 : 10;
    const st = s.el.style, w = s.w;
    if (sig(c.x) !== w.x) { st.left = sig(c.x) + 'px'; w.x = sig(c.x); }
    if (sig(c.y) !== w.y) { st.top = sig(c.y) + 'px'; w.y = sig(c.y); }
    if (sig(c.w) !== w.w) { st.width = sig(c.w) + 'px'; w.w = sig(c.w); }
    if (sig(c.h) !== w.h) { st.height = sig(c.h) + 'px'; w.h = sig(c.h); }
    if (sig(faceH) !== w.fh) { s.face.style.height = sig(faceH) + 'px'; w.fh = sig(faceH); }
    if (s.cf !== w.cf) { s.cap.style.opacity = String(s.cf); s.cap.style.transform = 'translateY(' + (1 - s.cf) * 10 + 'px)'; w.cf = s.cf; }
    if (rad !== w.r) { st.setProperty('--r', rad + 'px'); w.r = rad; }
  }
  /** The box the tile is laid out at, on screen. */
  function laidOf(s: Tile): Box {
    const wr = wallEl.getBoundingClientRect();
    const c = s.cur ?? s.wall;
    return { x: wr.left + c.x, y: wr.top + c.y, w: c.w, h: c.h };
  }
  /** What the tile shows now, flight and swell included: its box and its face's height. */
  function seen(s: Tile): { tile: Box; faceH: number } {
    const r = s.el.getBoundingClientRect();
    return { tile: { x: r.left, y: r.top, w: r.width, h: r.height }, faceH: s.face.getBoundingClientRect().height };
  }
  const shift = (b: Box, dx: number): Box => ({ ...b, x: b.x + dx });
  /** The pictures in a tile's face, and how each covers the face. */
  function contents(s: Tile): Array<{ el: HTMLElement; c: FaceContent }> {
    const out: Array<{ el: HTMLElement; c: FaceContent }> = [];
    for (const el of Array.from(s.face.children)) {
      if (!(el instanceof HTMLElement) || el === s.veil || el.classList.contains('lw-shot')) continue;
      if (el instanceof HTMLCanvasElement) out.push({ el, c: { ar: el.width && el.height ? el.width / el.height : 0, top: false } });
      else if (el instanceof HTMLImageElement) out.push({ el, c: { ar: el.naturalWidth && el.naturalHeight ? el.naturalWidth / el.naturalHeight : 0, top: el.classList.contains('lw-still'), room: el.classList.contains('lw-still') } });
      else if (el.classList.contains('lw-plain')) out.push({ el, c: 'plain' });
    }
    return out;
  }
  /** Stop a tile's flight where it is, without landing it (a new move takes over from what it shows now). */
  function kill(s: Tile): void {
    const f = s.flight;
    s.flight = null;
    if (f) for (const a of f.anims) a.cancel();
    s.el.classList.remove('lw-fly', 'lw-flying');
    s.shot?.remove();
    s.shot = null;
  }
  /**
   * Fly the tile from what it shows now (`from`) to `end` (its laid-out box, or that box beside the window when it
   * steps aside). A move that keeps its size is a plain slide and the picture goes on drawing, unless `freeze`.
   */
  function fly(s: Tile, from: { tile: Box; faceH: number }, end: Box, dur: number, delay: number, ease: readonly number[], freeze = false, then: (() => void) | null = null, room: readonly [number, number] = [0, 0]): void {
    const laid = laidOf(s);
    const faceH = faceHeight(s);
    const near = (a: Box): boolean => Math.abs(a.w - laid.w) < 0.5 && Math.abs(a.h - laid.h) < 0.5;
    const slide = near(from.tile) && near(end) && Math.abs(from.faceH - faceH) < 0.5;
    const f: Flight = { anims: [], freeze: freeze || !slide, shot: null, then };
    s.flight = f;
    s.el.classList.add('lw-flying');
    place(s, null);
    // each part holds its last frame until the tile lands (a task of its own, after the flight's last frame is painted)
    const opts: KeyframeAnimationOptions = { duration: dur, delay, fill: 'both', easing: 'linear' };
    if (slide) {
      f.anims.push(s.el.animate([
        { transform: 'translate(' + (from.tile.x - laid.x) + 'px, ' + (from.tile.y - laid.y) + 'px)' },
        { transform: 'translate(' + (end.x - laid.x) + 'px, ' + (end.y - laid.y) + 'px)' },
      ], { ...opts, easing: css(ease) }));
    } else {
      s.el.classList.add('lw-fly');
      const parts = contents(s);
      const plan = planFlight({ from: from.tile, fromFaceH: from.faceH, end, laid, faceH, contents: parts.map((p) => p.c), n: Math.max(2, Math.ceil(dur / 16)), ease: bezier(ease[0]!, ease[1]!, ease[2]!, ease[3]!), room: { inset, w0: room[0], w1: room[1], laid: s.open } });
      f.anims.push(s.el.animate(plan.tile.map((x) => ({ transform: xfCss(x) })), opts));
      f.anims.push(s.face.animate(plan.face.map((x) => ({ transform: xfCss(x) })), opts));
      parts.forEach((p, k) => {
        const keys = plan.content[k]!;
        f.anims.push(p.el.animate(keys.map((x) => ({ transform: xfCss(x) })), opts));
        if (p.el === s.canvas) f.shot = xfCss(keys[keys.length - 1]!);
      });
    }
    f.anims[0]!.addEventListener('finish', () => { setTimeout(() => land(s, f), 0); });
  }
  /** A flight ends: the tile is where it is laid out (or back on the wall, after stepping aside), and its picture sizes to it once. */
  function land(s: Tile, f: Flight | null): void {
    if (!f || s.flight !== f) return;
    s.flight = null;
    for (const a of f.anims) a.cancel();
    s.el.classList.remove('lw-fly', 'lw-flying');
    const left = s.leave;
    if (left) s.leave = false;
    place(s, null);
    if (f.freeze && !left) settle(s, f.shot);
    s.need = true;
    wake();
    if (s === current) placeChip();
    f.then?.();
  }
  /** Land a flight now, wherever it is. */
  function endFlight(s: Tile): void {
    if (s.flight) land(s, s.flight);
  }
  /** The picture sizes to the box the tile landed in and draws its first frame there (live when open, its rest frame on the wall), the frozen frame fading out over it. */
  function settle(s: Tile, shot: string | null): void {
    const c = s.canvas;
    if (!c || !s.mini || !s.ctx) return;
    const W = Math.round((s.cur ?? s.wall).w), H = Math.round(faceHeight(s));
    if (W === s.W && H === s.H && s.dpr === dpr && c.width === Math.round(W * dpr)) return;
    let ghost: HTMLCanvasElement | null = null;
    if (shot && c.width > 1 && c.height > 1 && s.drawn) {
      ghost = document.createElement('canvas');
      ghost.className = 'lw-shot';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.width = c.width;
      ghost.height = c.height;
      ghost.getContext('2d')?.drawImage(c, 0, 0);
      ghost.style.transform = shot;
      c.parentNode?.insertBefore(ghost, c.nextSibling);
    }
    s.W = W; s.H = H; s.dpr = dpr;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    // an open piece shows its open frame and holds it until the visitor plays it (s.played)
    if (s.open) refresh(s, s.played);
    else build(s);
    if (ghost) {
      const g = ghost;
      s.shot?.remove();
      s.shot = g;
      const done = (): void => { g.remove(); if (s.shot === g) s.shot = null; };
      g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: XFADE_MS, easing: 'ease-out' }).finished.then(done, done);
    }
  }

  // ---- the chrome: the open piece's bar, Back, counter and arrows ----
  const countBox = D.count.parentElement as HTMLElement;
  let chromeAnims: Animation[] = [];
  // On a phone Back, the counter, the arrows and the peek are one thumb bar and come in as one; elsewhere each comes in on its own.
  const chrome = (): HTMLElement[] => (isPhone ? [D.bar, D.thumb] : [D.bar, D.back, countBox, D.prev, D.next]).filter((el) => getComputedStyle(el).display !== 'none');
  const baseOf = (el: HTMLElement): string => { const t = getComputedStyle(el).transform; return t === 'none' ? '' : t + ' '; };
  /** The chrome comes in from the window edges nearest each piece of it, one after another, starting `delay` ms from now. Returns the bar's animation. */
  function chromeIn(calm: boolean, delay: number): Animation | null {
    for (const a of chromeAnims) a.cancel();
    chromeAnims = [];
    const vw = D.el.clientWidth, vh = D.el.clientHeight;
    let bar: Animation | null = null;
    const els = chrome();
    for (let i = 0; i < els.length; i++) {
      const el = els[i]!;
      let a: Animation;
      if (calm) a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CALM_MS, fill: 'backwards' });
      else {
        const b = baseOf(el), off = edgeOffset(el.getBoundingClientRect(), vw, vh);
        a = el.animate([
          { transform: b + 'translate(' + off.x + 'px, ' + off.y + 'px)', opacity: 0 },
          { transform: b + 'translate(0px, 0px)', opacity: 1 },
        ], { duration: CHROME_MS, delay: delay + i * CHROME_STAGGER, easing: css(EASE_OPEN), fill: 'backwards' });
      }
      if (el === D.bar) bar = a;
      chromeAnims.push(a);
    }
    return bar;
  }
  /** The chrome leaves by the same edges, from wherever it is, starting `lead` ms from now. Returns how long to wait before the face flies (none when nothing showed). */
  function chromeOut(calm: boolean, lead = 0): number {
    const els = chrome();
    const now = els.map((el) => { const cs = getComputedStyle(el); return { o: Number(cs.opacity), t: cs.transform }; });
    for (const a of chromeAnims) a.cancel();
    chromeAnims = [];
    const vw = D.el.clientWidth, vh = D.el.clientHeight;
    let shown = false;
    els.forEach((el, i) => {
      const cur = now[i]!;
      if (cur.o > 0.05) shown = true;
      if (calm) { chromeAnims.push(el.animate([{ opacity: cur.o }, { opacity: 0 }], { duration: CALM_MS, fill: 'forwards' })); return; }
      const b = baseOf(el), off = edgeOffset(el.getBoundingClientRect(), vw, vh);
      chromeAnims.push(el.animate([
        { transform: cur.t, opacity: cur.o },
        { transform: b + 'translate(' + off.x + 'px, ' + off.y + 'px)', opacity: 0 },
      ], { duration: CHROME_OUT_MS, delay: lead + i * CHROME_OUT_STAGGER, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }));
    });
    // the face waits until the last of the chrome is gone
    return shown && !calm ? lead + CHROME_OUT_MS + Math.max(0, els.length - 1) * CHROME_OUT_STAGGER : 0;
  }

  // ---- the caption and the title: one shared element ----
  // The tile's caption becomes the open piece's title (and back): a copy of each, over everything, moves and scales from
  // one to the other while the two cross-fade; the real ones stay hidden until it is done.
  const ghostLayer = document.createElement('div');
  ghostLayer.className = 'lw-ghosts';
  ghostLayer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ghostLayer);
  disposers.push(() => ghostLayer.remove());
  let ghosts: { els: HTMLElement[]; anims: Animation[] } | null = null;
  interface Words { el: HTMLElement; r: DOMRect; fs: number; lh: number }
  const capWords = (s: Tile): HTMLElement => need<HTMLElement>(s.el, '.lw-t');
  function wordsOf(el: HTMLElement): Words {
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 16;
    return { el, r: el.getBoundingClientRect(), fs, lh: parseFloat(cs.lineHeight) || fs * 1.2 };
  }
  function copyOf(w: Words): HTMLElement {
    const g = document.createElement('div');
    g.className = 'lw-ghost';
    g.textContent = w.el.textContent ?? '';
    const cs = getComputedStyle(w.el);
    for (const p of ['font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'letter-spacing', 'line-height', 'color', 'text-transform', 'white-space', 'text-overflow', 'text-align']) g.style.setProperty(p, cs.getPropertyValue(p));
    g.style.left = w.r.left + 'px';
    g.style.top = w.r.top + 'px';
    g.style.width = w.r.width + 'px';
    g.style.height = w.r.height + 'px';
    return g;
  }
  /** The transform that puts words laid out like `a` where `b` is: the left edges and the first lines' middles together, scaled by type size. */
  function onto(a: Words, b: Words): string {
    const k = b.fs / a.fs;
    return 'translate(' + (b.r.left - a.r.left).toFixed(2) + 'px, ' + (b.r.top + b.lh / 2 - (a.r.top + (k * a.lh) / 2)).toFixed(2) + 'px) scale(' + k.toFixed(4) + ')';
  }
  function endGhosts(): void {
    if (!ghosts) return;
    for (const a of ghosts.anims) a.cancel();
    for (const el of ghosts.els) el.remove();
    ghosts = null;
    D.title.style.opacity = '';
  }
  /** Morph the words `a` into `b` over a flight; `held` (more animations) must end too before the real words show. */
  function morph(a: Words, b: Words, dur: number, delay: number, ease: readonly number[], held: Array<Promise<unknown>>): void {
    endGhosts();
    const ga = copyOf(a), gb = copyOf(b);
    ghostLayer.appendChild(ga);
    ghostLayer.appendChild(gb);
    const opts: KeyframeAnimationOptions = { duration: dur, delay, easing: css(ease), fill: 'both' };
    const anims = [
      ga.animate([{ transform: 'none', opacity: 1 }, { opacity: 0, offset: 0.5 }, { transform: onto(a, b), opacity: 0 }], opts),
      gb.animate([{ transform: onto(b, a), opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: 'none', opacity: 1 }], opts),
    ];
    const mine = { els: [ga, gb], anims };
    ghosts = mine;
    Promise.all([...anims.map((x) => x.finished), ...held]).then(() => { if (ghosts === mine) endGhosts(); }, () => {});
  }

  /** A still copy of a piece's face as it shows now, fixed where it is on screen (the reduced-motion close fades it out). */
  function snapOf(s: Tile): HTMLElement | null {
    const r = s.face.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const box = document.createElement('div');
    box.className = 'lw-snap';
    box.style.cssText = 'position:absolute;overflow:hidden;pointer-events:none;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;background:' + getComputedStyle(s.face).backgroundColor;
    const fill = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:1;';
    const c = s.canvas;
    if (c && s.drawn && c.width > 1 && c.height > 1) {
      const k = document.createElement('canvas');
      k.width = c.width;
      k.height = c.height;
      k.getContext('2d')?.drawImage(c, 0, 0);
      k.style.cssText = fill;
      box.appendChild(k);
    } else {
      const img = s.face.querySelector<HTMLImageElement>('img.lw-still, img.lw-poster');
      if (img) {
        const i = img.cloneNode() as HTMLImageElement;
        i.removeAttribute('class');
        i.alt = '';
        const roomed = s.open && img.classList.contains('lw-still');
        i.style.cssText = roomed
          ? 'position:absolute;display:block;opacity:1;object-fit:contain;object-position:center;left:' + inset.left + 'px;top:' + inset.top + 'px;width:' + Math.max(1, r.width - inset.left - inset.right) + 'px;height:' + Math.max(1, r.height - inset.top - inset.bottom) + 'px'
          : fill + 'object-fit:cover;object-position:' + (img.classList.contains('lw-still') ? 'top center' : 'center');
        box.appendChild(i);
      }
    }
    return box;
  }

  // ---- stepping: the words change while they are out of sight ----
  const wordEls = (): HTMLElement[] => [D.meta, D.title, D.sum, D.visit.parentElement as HTMLElement];
  let swap: { state: 'out' | 'in'; anims: Animation[] } | null = null;
  /** The bar's words other than the title: out of sight while the title flies to or from its place, so they never cross it. */
  const barWords = (): HTMLElement[] => [D.meta, D.sum, D.visit.parentElement as HTMLElement];
  let barHold: Animation[] = [];
  function cancelBarHold(): void {
    for (const a of barHold) a.cancel();
    barHold = [];
  }
  function cancelSwap(): void {
    if (swap) for (const a of swap.anims) a.cancel();
    swap = null;
    cancelBarHold();
  }
  /** Fade the words out, change them to the open piece's at zero opacity, fade them in. A step while they are out changes nothing more: the last step wins. */
  function swapWords(): void {
    if (swap?.state === 'out') return;
    const els = wordEls();
    const from = els.map((el) => Number(getComputedStyle(el).opacity));
    cancelSwap();
    const out = els.map((el, i) => el.animate([{ opacity: from[i] }, { opacity: 0 }], { duration: Math.max(1, 140 * from[i]!), easing: 'ease-in', fill: 'forwards' }));
    const mine: { state: 'out' | 'in'; anims: Animation[] } = { state: 'out', anims: out };
    swap = mine;
    out[0]!.finished.then(() => {
      if (swap !== mine || !current) return;
      fillDoor(current);
      for (const a of out) a.cancel();
      mine.state = 'in';
      mine.anims = els.map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }));
      mine.anims[0]!.finished.then(() => { if (swap === mine) swap = null; }, () => {});
    }, () => {});
  }

  /** Every move ends where it is headed, now (the window resized, the List shown, the wall taken down). */
  function endAll(): void {
    for (const s of tiles) endFlight(s);
    endGhosts();
    for (const a of chromeAnims) a.finish();
    for (const a of barHold) a.finish();
  }

  /** Where the pointer was when the open piece (or the one stepped to) came up: a move of a few px from there is the visitor's. */
  const rest0 = { x: -1, y: -1 };
  /** The open piece starts still: the chip asks for the first input, and nothing plays until it comes. */
  function holdStill(s: Tile): void {
    s.played = false;
    D.el.classList.remove('lw-played');
    hideChip();
    // no move is read until the chip is written and fully in (fillChip says when): a step has its words out of sight for a moment first
    chipReadyAt = Infinity;
    rest0.x = ptr.x; rest0.y = ptr.y;
  }
  function openTile(s: Tile, entry: Entry = 'push'): void {
    if (current || backPending || view !== 'wall' || !matches(s)) return;
    const calm = reduced();
    const from = seen(s);
    // a tile caught in flight has no caption showing to turn into the title
    const cap = calm || s.flight ? null : wordsOf(capWords(s));
    kill(s);
    endGhosts();
    cancelSwap();
    current = s;
    wake();
    s.open = true;
    s.leave = false;
    s.v = { sc: 1, dim: 0 };
    holdStill(s);
    warmCapture(s);
    hintEl?.classList.add('lw-gone');
    root.classList.add('lw-locked');
    layout();
    D.scrim.classList.add('lw-on');
    inertForOpen(s);
    s.el.classList.add('lw-open');
    s.el.removeAttribute('tabindex');
    s.el.removeAttribute('role');
    // the chip comes in once the chrome is in (or with the cross-fade, under reduced motion)
    fillDoor(s, calm ? CALM_MS : OPEN_MS * CHROME_AT + CHROME_MS + 100);
    // the chrome as it was left (out of sight) goes, so the title is read where it sits
    for (const a of chromeAnims) a.cancel();
    chromeAnims = [];
    D.el.inert = false;
    D.el.classList.add('lw-on');
    place(s, null);
    if (calm) {
      // reduced motion: the piece is there at once and fades in, as does its chrome
      s.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CALM_MS });
      chromeIn(true, 0);
    } else {
      fly(s, from, laidOf(s), OPEN_MS, 0, EASE_OPEN, false, null, [0, 1]);
      const title = wordsOf(D.title);
      const bar = chromeIn(false, OPEN_MS * CHROME_AT);
      if (cap && cap.r.width > 0 && title.r.width > 0) {
        D.title.style.opacity = '0';
        morph(cap, title, OPEN_MS, 0, EASE_OPEN, bar ? [bar.finished] : []);
        // the rest of the bar's words show once the bar is in, under a title already in place
        if (bar) {
          const at = OPEN_MS * CHROME_AT + CHROME_MS;
          barHold = barWords().map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: BAR_WORDS_MS, delay: at, easing: 'ease-out', fill: 'backwards' }));
        }
      }
    }
    if (entry === 'push') {
      // A link's hash may still be in the bar (a tile clicked before the engine arrived, on a page opened from a link): take it off
      // the entry under this one first, or closing would step back onto that hash and open the linked piece.
      if (/^#bdl-/i.test(location.hash)) clearHash();
      history.pushState({ lwOpen: s.e.id }, '', hashFor(s.e.id));
    }
    // Riding an entry that holds another piece (a click before the engine arrived, on a page reloaded onto a piece): the entry now holds this one.
    else if (entry === 'existing' && (history.state as { lwOpen?: string } | null)?.lwOpen !== s.e.id) history.replaceState({ lwOpen: s.e.id }, '', hashFor(s.e.id));
    pushed = entry !== 'none';
    // A link has no entry of its own: its hash stays in the bar as it came, written over the entry the visitor is on.
    kept = entry === 'none';
    if (kept) writeHash(s.e.id);
    D.el.classList.toggle('lw-quiet', !keyOpen);
    D.back.focus({ preventScroll: true });
    start();
  }
  /** Put a piece's hash in the bar on the entry the visitor is on (no new entry, no event); the entry's state is left as it is. */
  function writeHash(id: string): void {
    if (location.hash === hashFor(id)) return;
    try { history.replaceState(history.state, '', location.pathname + location.search + hashFor(id)); } catch { /* history blocked: the bar keeps what it had */ }
  }
  /** Take the hash out of the bar, on the entry the visitor is on. */
  function clearHash(): void {
    if (!location.hash) return;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* history blocked */ }
  }
  function closeTile(fromPop = false): void {
    const s = current;
    if (!s) return;
    const calm = reduced();
    const from = seen(s);
    // the title flies home to the caption only from a bar that is up and settled; otherwise the caption just fades back in
    const title = !calm && !ghosts && !swap && Number(getComputedStyle(D.bar).opacity) > 0.9 ? wordsOf(D.title) : null;
    // with reduced motion the open piece, as it shows now, fades out over the wall while the tile fades in at home
    const snap = calm ? snapOf(s) : null;
    // the bar's other words go first, from wherever they are; the chrome holds still until they are gone, so the bar carries none of them across the title held for the flight home
    const words = barWords(), shown = words.map((el) => Number(getComputedStyle(el).opacity));
    const lead = !calm && shown.some((o) => o > 0.05) ? BAR_WORDS_OUT_MS : 0;
    const wait = chromeOut(calm, lead);
    cancelBarHold();
    if (!calm) barHold = words.map((el, i) => el.animate([{ opacity: shown[i] }, { opacity: 0 }], { duration: BAR_WORDS_OUT_MS, easing: 'ease-in', fill: 'forwards' }));
    kill(s);
    endGhosts();
    current = null;
    wake();
    s.open = false;
    s.played = false;
    dropCapture(s);
    hideChip();
    s.el.classList.remove('lw-open');
    s.el.tabIndex = 0;
    s.el.setAttribute('role', 'button');
    D.scrim.classList.remove('lw-on');
    D.el.classList.remove('lw-on');
    D.el.inert = true;
    root.classList.remove('lw-locked');
    // A piece opened from a link was never found on the wall: a phone visitor closes it onto the top of the wall, not wherever the page happened to be scrolled.
    if (kept && isPhone && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
    clearInert();
    layout();
    place(s, null);
    if (calm) {
      s.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CALM_MS });
      if (snap) {
        ghostLayer.appendChild(snap);
        const gone = (): void => { snap.remove(); };
        snap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CALM_MS, fill: 'forwards' }).finished.then(gone, gone);
      }
    } else {
      // the caption waits out of sight until the piece is home, then fades in under the title that flew to it
      let back: () => void = () => {};
      const home = new Promise<void>((r) => { back = r; });
      const capIn = (): void => {
        s.cap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' }).finished.then(back, back);
      };
      // where the caption's words sit once home (read before the flight's transform applies)
      const cap = title ? wordsOf(capWords(s)) : null;
      fly(s, from, laidOf(s), CLOSE_MS, wait, EASE_CLOSE, false, capIn, [1, 0]);
      s.flight?.anims.push(s.cap.animate([{ opacity: 0 }, { opacity: 0 }], { duration: wait + CLOSE_MS, fill: 'forwards' }));
      if (title && cap && title.r.width > 0 && cap.r.width > 0) {
        D.title.style.opacity = '0';
        // the caption's copy stays until the caption itself is back
        morph(title, cap, CLOSE_MS, wait, EASE_CLOSE, [home]);
      }
    }
    if (pushed) {
      pushed = false;
      if (!fromPop) {
        // history.back() answers with a popstate; that one is ours, not the visitor's.
        backPending = true;
        clearTimeout(backTimer);
        backTimer = window.setTimeout(() => { backPending = false; }, 1000);
        history.back();
      }
    }
    if (kept) {
      kept = false;
      clearHash();
    }
    try { s.el.focus({ preventScroll: true }); } catch { /* element gone */ }
  }
  function step(dir: 1 | -1): void {
    const old = current;
    if (!old) return;
    const n = stepTarget(pool(), old, dir);
    if (!n || n === old) return;
    goTo(n, dir);
  }
  /** The open piece gives way to `n`, which comes in from the `dir` side. */
  function goTo(n: Tile, dir: 1 | -1): void {
    const old = current;
    if (!old || n === old) return;
    const calm = reduced();
    const full = fullRect();
    const fromOld = seen(old);
    const fromNew = n.flight ? seen(n) : null;
    kill(old);
    kill(n);
    endGhosts();
    old.open = false;
    old.played = false;
    dropCapture(old);
    old.leave = !calm;
    old.el.classList.remove('lw-open');
    old.el.tabIndex = 0;
    old.el.setAttribute('role', 'button');
    n.open = true;
    n.leave = false;
    n.v = { sc: 1, dim: 0 };
    holdStill(n);
    warmCapture(n);
    writeInset(n.el);
    n.el.classList.add('lw-open');
    n.el.removeAttribute('tabindex');
    n.el.removeAttribute('role');
    current = n;
    wake();
    for (const t of tiles) t.el.inert = t !== n;
    place(old, full);
    place(n, full);
    if (calm) n.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CALM_MS });
    else {
      // the old piece slides out of the window on one side as the new one slides in from the other
      const lo = laidOf(n), w = lo.w;
      fly(old, fromOld, shift(lo, -dir * w), STEP_MS, 0, EASE_OPEN, true, null, [1, 1]);
      fly(n, fromNew ?? { tile: shift(lo, dir * w), faceH: faceHeight(n) }, lo, STEP_MS, 0, EASE_OPEN, false, null, fromNew ? [0, 1] : [1, 1]);
    }
    swapWords();
    D.count.textContent = counterLabel(pool().indexOf(n) + 1, pool().length);
    if (pushed) history.replaceState({ lwOpen: n.e.id }, '', hashFor(n.e.id));
    else if (kept) writeHash(n.e.id);
    D.back.focus({ preventScroll: true });
    requestMod(n);
  }


  on(window, 'keydown', (ev) => {
    if (!current) return;
    // the visitor's first key brings the focus ring back (a piece opened from a link or a pointer shows none before it)
    D.el.classList.remove('lw-quiet');
    if (ev.key === 'Escape') { ev.preventDefault(); closeTile(); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
    else if (ev.key === 'Tab') {
      // Focus stays inside the door: wrap from the last control to the first and back.
      const stops = Array.from(D.el.querySelectorAll<HTMLElement>('button, a[href]')).filter((x) => !x.hidden && !x.closest('[hidden]') && getComputedStyle(x).display !== 'none');
      const first = stops[0], last = stops[stops.length - 1];
      if (!first || !last) return;
      const at = document.activeElement;
      if (ev.shiftKey && (at === first || !D.el.contains(at))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && (at === last || !D.el.contains(at))) { ev.preventDefault(); first.focus(); }
    }
  });
  /** The piece the address bar's hash names, if it is a listed one. */
  const hashId = (): string | null => idFromHash(location.hash, tiles.map((t) => t.e.id));
  on(window, 'popstate', (ev) => {
    if (backPending) { backPending = false; clearTimeout(backTimer); return; }
    // An entry that names a piece (the visitor edited the hash, or came Back to one) is for hashchange to answer: it steps the open piece to that one.
    if (current) { if (hashId() === null) closeTile(true); return; }
    // Forward onto an entry this page pushed: open that piece again, without pushing another.
    const id = (ev.state as { lwOpen?: string } | null)?.lwOpen;
    const s = id ? tileFor(id) : undefined;
    if (s && view === 'wall') openTile(s, 'existing');
  });
  // The visitor edits the hash while the wall shows: a listed piece opens (an open one gives way to it), anything else closes the piece.
  on(window, 'hashchange', () => {
    if (backPending) return;
    // The List opens no piece, so a piece's hash typed there does not stay in the bar with nothing open.
    if (view !== 'wall') { if (hashId() !== null) clearHash(); return; }
    const id = hashId();
    if (id === null) {
      // The browser made the entry for the new address already, so there is nothing for the close to step back over.
      if (current) { pushed = false; closeTile(true); }
      return;
    }
    const s = tileFor(id);
    if (!s || s === current) return;
    // Nothing open: a hash alone (an edit, or Back onto a link's entry) opens the piece but does not take the entry over, so closing it leaves the entry and the page where they are.
    // An entry this page wrote for a piece was already opened by popstate, so it never gets here.
    if (!current) { openFromLink(id, 'none'); return; }
    if (!matches(s)) showAll();
    const order = pool(), dir: 1 | -1 = order.indexOf(s) > order.indexOf(current) ? 1 : -1;
    // On the entry the visitor is now on: it holds the piece, if this page wrote it there (Back or Forward), or the hash alone (an edit).
    pushed = (history.state as { lwOpen?: string } | null)?.lwOpen === id;
    kept = !pushed;
    goTo(s, dir);
  });

  // Swipe between open pieces (touch or pen): a quick, mostly horizontal flick that starts on the bar. A drag on the piece plays the piece.
  let sw: { x: number; y: number; t: number; id: number } | null = null;
  on(window, 'pointerdown', (ev) => {
    const target = ev.target as Element | null;
    if (current && ev.pointerType !== 'mouse' && target && !target.closest('button, a') && target.closest('[data-lw="bar"]')) {
      sw = { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId };
    }
  }, { passive: true });
  on(window, 'pointerup', (ev) => {
    if (!sw || ev.pointerId !== sw.id) return;
    const dx = ev.clientX - sw.x, dy = ev.clientY - sw.y, dt = performance.now() - sw.t;
    sw = null;
    if (current && Math.abs(dx) > 64 && Math.abs(dy) < Math.abs(dx) * 0.6 && dt < 700) step(dx < 0 ? 1 : -1);
  }, { passive: true });
  on(window, 'pointercancel', () => { sw = null; }, { passive: true });

  // The open piece holds still until the visitor plays it: a move of the pointer over it (a few px from where it was when the piece
  // came up), a touch or a press on it. No piece uses a key, so a piece opened from the keyboard starts on its own (KB_PLAY_MS). The controls and the bar do not count.
  const overFace = (ev: PointerEvent): boolean => !!current && ev.target instanceof Node && current.face.contains(ev.target);
  on(window, 'pointermove', (ev) => {
    if (!current) return;
    if (!current.played) {
      if (!overFace(ev)) return;
      // moves while the piece comes up, or the chip is still coming in, are not the visitor answering it: where the pointer is then is where it rests
      if (performance.now() < chipReadyAt) { rest0.x = ev.clientX; rest0.y = ev.clientY; return; }
      if (Math.hypot(ev.clientX - rest0.x, ev.clientY - rest0.y) >= 4) play();
    } else if (chipFrom && chipVerb(D.chipText.textContent) === 'move' && Math.hypot(ev.clientX - chipFrom.x, ev.clientY - chipFrom.y) >= CHIP_TRAVEL) hideChip();
  }, { passive: true });
  on(window, 'pointerdown', (ev) => {
    if (!overFace(ev)) return;
    play();
    // a press is what a clicked or touched piece asks for: the chip has said its piece
    if (chipLive && chipVerb(D.chipText.textContent) === 'press') hideChip();
  }, { passive: true });

  // ---- the filter: the catalog's own, written onto .catalog[data-filter] by the list's script ----
  function applyFilter(): void {
    for (const s of tiles) {
      const m = matches(s);
      s.el.inert = !m;
      s.el.classList.toggle('lw-out', !m);
      s.need = true;
    }
    if (midCur && !matches(midCur)) midCur = null;
    wake();
  }
  if (catalogEl) {
    const mo = new MutationObserver(() => {
      const f = readFilter(catalogEl.dataset.filter);
      if (f !== filt) { filt = f; applyFilter(); }
    });
    mo.observe(catalogEl, { attributes: true, attributeFilter: ['data-filter'] });
    disposers.push(() => mo.disconnect());
  }
  applyFilter();

  // ---- the scheme: the header's switch writes data-scheme on <html>; read the tokens again and redraw ----
  const schemeObs = new MutationObserver(() => {
    readTheme();
    for (const s of tiles) s.need = true;
    wake();
    // the peek's poster is the scheme's own
    if (current) fillPeek(current);
  });
  schemeObs.observe(root, { attributes: true, attributeFilter: ['data-scheme'] });
  disposers.push(() => schemeObs.disconnect());

  // ---- miniatures ----
  function requestMod(s: Tile): void {
    if (s.mod || s.loading || s.broken || !hasMini(s.e.id)) return;
    s.loading = true;
    loadMini(s.e.id).then(
      (m) => {
        s.loading = false;
        if (m) { s.mod = m; s.need = true; wake(); if (current === s) fillChip(s, 200); } else breakTile(s);
      },
      (err: unknown) => { s.loading = false; console.error(s.e.id, err); breakTile(s); },
    );
  }
  /** A miniature that will not run leaves its still picture (or its title) in its place. */
  function breakTile(s: Tile): void {
    if (s.broken) return;
    s.broken = true;
    s.mini = null;
    s.canvas?.remove();
    s.canvas = null;
    s.ctx = null;
    stillFor(s.face, s.veil, s.e);
  }
  /** A new instance of the tile's miniature, sized to its box; null (and the tile's still put back) if it will not build. */
  function freshMini(s: Tile): Mini | null {
    if (!s.mod) return null;
    try {
      const m = s.mod.factory(env);
      m.resize(s.W, s.H, s.dpr, insetFor(s));
      return m;
    } catch (err) {
      console.error(s.e.id, err);
      breakTile(s);
      return null;
    }
  }
  /** The rest frame this tile shows in the box it is in now. */
  const restSize = (s: Tile): RestSize => (s.open ? 'open' : isPhone ? 'phone' : kind === 'tablet' ? 'tablet' : 'desktop');
  function markDrawn(s: Tile): void {
    if (s.drawn) return;
    // The first frame is down: the picture fades in over the frame and the caption that were already there.
    s.drawn = true;
    s.canvas?.classList.add('lw-drawn');
  }
  /** One frame of `mini` into `c` at time t. */
  function paint(s: Tile, mini: Mini, c: CanvasRenderingContext2D, t: number, dt: number, p: Pointer): void {
    c.save();
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    try { mini.draw(c, t, dt, p); } catch (err) { if (!s.err) { console.error(s.e.id, err); s.err = true; } }
    c.restore();
  }
  /** Draw `mini`'s rest frame into `c` (it sets itself up for this box) and return the time it was drawn at. */
  function drawRest(s: Tile, mini: Mini, c: CanvasRenderingContext2D): number {
    let t = mini.t0 || 0;
    try { if (mini.rest) t = mini.rest(restSize(s)); } catch (err) { if (!s.err) { console.error(s.e.id, err); s.err = true; } }
    paint(s, mini, c, t, 0, restPointer());
    return t;
  }
  /** The live frame, onto the tile's canvas. */
  function render(s: Tile, dt: number): void {
    if (!s.mini || !s.ctx) return;
    paint(s, s.mini, s.ctx, s.clock, dt, s.p);
    markDrawn(s);
  }
  /** The tile's first miniature: it goes up on its rest frame. */
  function build(s: Tile): void {
    const m = freshMini(s);
    if (!m || !s.ctx) return;
    s.mini = m;
    s.clock = drawRest(s, m, s.ctx);
    s.atRest = true;
    s.mixA = 0;
    s.fade = null;
    markDrawn(s);
  }
  const blankLike = (src: HTMLCanvasElement): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    return c;
  };
  /** Start easing back to rest: the rest frame from a fresh miniature, and the live picture as it stands. */
  function beginRest(s: Tile): boolean {
    if (!s.canvas) return false;
    const m = freshMini(s);
    if (!m) return false;
    const poster = blankLike(s.canvas), live = blankLike(s.canvas);
    const pc = poster.getContext('2d'), lc = live.getContext('2d');
    if (!pc || !lc) return false;
    const t = drawRest(s, m, pc);
    lc.drawImage(s.canvas, 0, 0);
    s.fade = { poster, mini: m, t, live };
    return true;
  }
  /** The rest frame with the live picture over it at `a`. */
  function blend(s: Tile, a: number): void {
    const f = s.fade, c = s.ctx;
    if (!f || !c) return;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(f.poster, 0, 0);
    if (a > 0) { c.globalAlpha = a; c.drawImage(f.live, 0, 0); }
    c.restore();
    markDrawn(s);
  }
  /** The tile's box changed: size the miniature to it and draw it again, at rest or live (an ease under way ends where it is headed). */
  function refresh(s: Tile, awake: boolean): void {
    if (!s.mini || !s.ctx) return;
    if (s.fade) {
      if (awake) { s.fade = null; s.mixA = 1; }
      else { s.mini = s.fade.mini; s.fade = null; s.atRest = true; s.mixA = 0; s.p = restPointer(); }
    }
    s.mini.resize(s.W, s.H, s.dpr, insetFor(s));
    if (s.atRest) { s.clock = drawRest(s, s.mini, s.ctx); markDrawn(s); }
    else render(s, 0);
  }

  // ---- who is awake ----
  function hitTile(x: number, y: number): Tile | null {
    let best: Tile | null = null, bd = 1e9;
    for (const s of tiles) {
      if (!matches(s)) continue;
      const r = s.wall;
      if (x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4) {
        const d = Math.hypot(x - (r.x + r.w / 2), y - (r.y + r.h / 2));
        if (d < bd) { bd = d; best = s; }
      }
    }
    return best;
  }
  function midTile(top: number, cw: number, vh: number): Tile | null {
    const cy = vh * 0.5 - top, cx = cw / 2;
    let best: Tile | null = null, bd = 1e9;
    const dist = (s: Tile): number => Math.hypot(s.wall.x + s.wall.w / 2 - cx, s.wall.y + s.wall.h / 2 - cy);
    for (const s of tiles) {
      if (!matches(s)) continue;
      const d = dist(s);
      if (d < bd) { bd = d; best = s; }
    }
    if (midCur && matches(midCur) && dist(midCur) < bd * 1.25 + 8) return midCur;
    midCur = best;
    return best;
  }

  // ---- the loop ----
  function tick(now: number): void {
    raf = 0;
    if (!shouldRun()) return;
    raf = requestAnimationFrame(tick);
    // (a wake from an event in the same frame sets lastNow a hair after this frame's time: never a negative step)
    const dt = Math.max(0, Math.min((now - lastNow) / 1000 || 0.016, 0.05));
    lastNow = now;
    const vw = root.clientWidth, vh = window.innerHeight;
    const cr = wallEl.getBoundingClientRect(), cw = cr.width, ch = cr.height;
    const qx = ptr.x - cr.left, qy = ptr.y - cr.top;
    const mouse = ptr.in && ptr.type !== 'touch';
    const inWall = mouse && qx >= 0 && qx <= cw && qy >= 0 && qy <= ch;

    // who is awake: the tile under the mouse; on the phone the tile at the middle of the screen (scroll-wake), and on a touch
    // screen the same; a focused tile when no pointer says otherwise
    let hov: Tile | null = null;
    if (!current) {
      // one awake tile at a time: a tile focused from the keyboard wins until the pointer moves again
      const kbTile = ptr.kb > ptr.last ? tiles.find((s) => s.focus && matches(s)) : undefined;
      if (kbTile) hov = kbTile;
      else if (touchHold) hov = touchHold;
      else if (mouse) hov = inWall ? hitTile(qx, qy) : null;
      else if (isPhone || coarse) hov = midTile(cr.top, cw, vh);
      if (!hov && !mouse) { const f = tiles.find((s) => s.focus && matches(s)); if (f) hov = f; }
      if (!hov && mouse) { const f = tiles.find((s) => s.focus && matches(s)); if (f && !inWall && !ptr.down) hov = f; }
    }
    const fx = !current;

    const moving = current !== null || tiles.some((s) => s.leave);
    const full = moving ? fullRect() : null;
    const dark = T.dark;
    const kv = 1 - Math.exp(-dt * 8), kh = 1 - Math.exp(-dt * 16);
    // Anything that asks for another frame: a piece open, a tile flying, awake, easing (its swell, its veil, its picture back
    // to rest) or owed a draw on screen. With none, the loop stops after this frame and the next event wakes it (wake).
    let busy = current !== null;
    for (const s of tiles) {
      // ---- geometry: laid out where its state puts it, once (a move between places is a flight, on the compositor) ----
      place(s, full);
      const c = s.cur!;
      const faceH = faceHeight(s);
      const st = s.el.style;
      const w = s.w;

      // ---- the hovered tile comes forward (nothing bobs at rest) ----
      // One hover signal: the tile swells a touch, and nothing else moves (no lean, no tilting or dimming of the neighbours).
      // The swell is capped so each side grows by less than the wall's gap (less the 2px ring), so a hovered tile stays inside
      // the wall's padding at the edge and never reaches a neighbour's caption. The phone has no swell: its tiles are full-width,
      // so any swell reaches the glass, and the awake tile there follows the scroll.
      let sc = 1, dim = 0;
      if (fx && hov === s && !isPhone) {
        const room = Math.max(0, (kind === 'tablet' ? TABLET_GAP : DESK_GAP) - 2.5);
        sc = 1 + Math.min(HOVER_SCALE - 1, (2 * room) / Math.max(s.wall.w, s.wall.h));
      }
      // A piece the filter has let go sinks into the wall where it hangs.
      if (fx && !matches(s)) { sc = 0.97; dim = dark ? 0.8 : 0.84; }
      // open or in flight it is its own size: the flight measures from it and lands on it
      if (s.open || s.flight) { sc = 1; dim = 0; }
      const v = s.v;
      // the swell eases in and out in about 180ms (95% there); the filter's sink keeps the slower ease of its veil
      v.sc += (sc - v.sc) * (fx && !matches(s) ? kv : kh); v.dim += (dim - v.dim) * kv;
      if (Math.abs(sc - v.sc) < 0.0002) v.sc = sc;
      if (Math.abs(dim - v.dim) < 0.002) v.dim = dim;
      if (s.open || s.flight) v.sc = 1;
      if (v.sc !== sc || v.dim !== dim || s.flight || s.leave) busy = true;
      const tf = 'scale(' + v.sc.toFixed(4) + ')';
      if (tf !== w.tf) { st.transform = tf; w.tf = tf; }
      if (sig(v.dim) !== w.dim) { s.veil.style.opacity = String(sig(v.dim)); w.dim = sig(v.dim); }
      const isHot = hov === s && !current;
      if (isHot !== s.hot) { s.hot = isHot; s.el.classList.toggle('lw-hot', isHot); }

      // ---- the miniature: it rests on its rest frame and draws only while awake, or while it eases back to rest ----
      const top = cr.top + c.y;
      const onScreen = top < vh + 140 && top + c.h > -140 && c.x < vw + 40 && c.x + c.w > -40;
      s.vis = onScreen && (!current || s.open || !!s.flight);
      // an open piece holds still on its open frame until the visitor's first input (play)
      const awake = s.vis && (hov === s || (s.open ? s.played : !!s.flight) || (s.focus && !current));
      s.awake = awake;
      // on screen, a tile awake, easing to rest or owed a draw needs the next frame (one off screen draws nothing until it is back)
      if (s.vis && s.canvas && (awake || s.fade || s.need || (s.mini && !s.atRest))) busy = true;
      // in flight the picture holds the frame it had: no drawing, no resizing until it lands
      if (s.flight?.freeze) continue;
      const W = Math.round(c.w), H = Math.round(faceH);
      if (W !== s.W || H !== s.H || (s.canvas && s.mini && s.dpr !== dpr)) {
        s.W = W; s.H = H;
        if (s.canvas && (s.vis || s.mini)) {
          s.dpr = dpr;
          s.canvas.width = Math.round(W * dpr);
          s.canvas.height = Math.round(H * dpr);
          if (s.mini) refresh(s, awake);
          else s.need = true;
        }
      }
      if (!s.vis || !s.canvas) continue;
      if (!s.mini && !s.broken) {
        if (!s.mod) { requestMod(s); continue; }
        if (!s.W) continue;
        s.dpr = dpr;
        s.canvas.width = Math.round(s.W * dpr);
        s.canvas.height = Math.round(s.H * dpr);
        build(s);
        s.need = false;
      }
      if (!s.mini) continue;
      const p = s.p;
      const driven = awake && ((hov === s && (mouse || touchHold === s)) || (s.open && ptr.in && now - ptr.last < 2600));
      if (awake && !s.intent) {
        if (driven) {
          p.tx = clamp((ptr.x - (cr.left + c.x)) / Math.max(1, c.w));
          p.ty = clamp((ptr.y - (cr.top + c.y)) / Math.max(1, faceH));
          p.x = p.tx; p.y = p.ty;
        } else { p.tx = p.x; p.ty = p.y; }
      }
      // a pointer that starts playing the piece is the visitor's own move: the piece answers it (a replay, a regrowth)
      if (driven && !s.driven) s.mini.enter?.(p, s.clock);
      s.intent = awake;
      s.driven = driven;
      p.driven = driven;
      if (awake) {
        // the live miniature sits at its rest frame: it plays on from there, no jump
        if (s.atRest) { s.atRest = false; s.mixA = 1; }
        if (driven) {
          p.tx = clamp((ptr.x - (cr.left + c.x)) / Math.max(1, c.w));
          p.ty = clamp((ptr.y - (cr.top + c.y)) / Math.max(1, faceH));
        } else {
          p.tx = 0.5 + 0.32 * Math.sin(now / 1700 + s.idx);
          p.ty = 0.5 + 0.28 * Math.sin(now / 2300 + s.idx * 2);
        }
        const k = 1 - Math.exp(-dt * 9), ta = driven ? 1 : 0.85;
        p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.a += (ta - p.a) * (1 - Math.exp(-dt * 5));
        s.clock += dt;
        const f = s.fade;
        if (f) {
          // woken while it eased to rest: the live picture comes back over the rest frame
          const lc = f.live.getContext('2d');
          if (lc) paint(s, s.mini, lc, s.clock, dt, p);
          s.mixA = Math.min(1, s.mixA + (dt * 1000) / REST_MS);
          blend(s, easeInOut(s.mixA));
          if (s.mixA >= 1) s.fade = null;
        } else render(s, dt);
      } else if (!s.atRest) {
        // nothing keeps it awake: ease back to the rest frame, then stop drawing
        if (!s.fade && !beginRest(s)) continue;
        // a picture that lands while it eases (a site piece's captured page, just after the flight) goes into the rest frame
        // it is easing to, or the piece would come to rest on the frame drawn before it was here
        if (s.need) { const pc = s.fade?.poster.getContext('2d'); if (pc && s.fade) s.fade.t = drawRest(s, s.fade.mini, pc); }
        s.mixA = Math.max(0, s.mixA - (dt * 1000) / REST_MS);
        blend(s, easeInOut(s.mixA));
        const f = s.fade;
        if (s.mixA <= 0 && f) {
          s.mini = f.mini; s.clock = f.t; s.fade = null; s.atRest = true; s.p = restPointer();
        }
      } else if (s.need && s.ctx) {
        // at rest, only a reason to draw draws: the scheme changed, a picture arrived, a face landed
        s.clock = drawRest(s, s.mini, s.ctx);
        markDrawn(s);
      }
      s.need = false;
    }
    if (!busy) stop();
  }

  /** The loop runs only when something can be seen: the wall showing, the tab up, the wall on screen or a piece open. */
  function shouldRun(): boolean {
    return view === 'wall' && !document.hidden && (wallInView || current !== null);
  }
  function start(): void {
    if (raf || !shouldRun()) return;
    for (const s of tiles) s.need = true;
    wake();
  }
  /** Something the loop reads changed (an input, a scroll, a picture arriving, a flight landing): run it again, if it sleeps. */
  function wake(): void {
    if (raf || !shouldRun()) return;
    lastNow = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const io = new IntersectionObserver((rows) => {
    const row = rows[rows.length - 1];
    if (!row) return;
    wallInView = row.isIntersecting;
    if (wallInView) start();
  }, { rootMargin: '140px 0px' });
  io.observe(wallEl);
  disposers.push(() => io.disconnect());
  const onVisibility = (): void => { if (document.hidden) stop(); else start(); };
  document.addEventListener('visibilitychange', onVisibility);
  disposers.push(() => document.removeEventListener('visibilitychange', onVisibility));

  // ---- size ----
  on(window, 'resize', () => { endAll(); layout(); });
  let lastWidth = 0;
  // The wall's own width, and the height of everything above it: a web font landing after mount reflows the words over
  // the wall and moves its top. The box follows by itself (it is the row the page leaves it, lab-wall.css); this places the
  // tiles again, before the frame is painted.
  const ro = new ResizeObserver((records) => {
    const w = wallEl.clientWidth;
    const above = records.some((r) => r.target !== wallEl);
    if (w !== lastWidth || above) { lastWidth = w; layout(); }
  });
  ro.observe(wallEl);
  for (const el of aboveWall(wallEl)) ro.observe(el);
  // The engine keeps the box from here: the page's inline script stands down (reserve.ts).
  wallEl.setAttribute(LIVE_ATTR, '');
  disposers.push(() => wallEl.removeAttribute(LIVE_ATTR));
  disposers.push(() => ro.disconnect());
  const refit = (): void => {
    layout();
    for (const s of tiles) {
      s.need = true;
      // a face that landed changes how the type fits: size and draw again, at rest or live
      if (s.mini && s.W && !s.flight?.freeze) refresh(s, s.awake);
    }
  };
  if (document.fonts) {
    Promise.all(['20px Marcellus', '20px Spectral', '600 20px Spectral'].map((f) => document.fonts.load(f))).then(refit, () => {});
    document.fonts.ready.then(refit, () => {});
    // A face still loading now lands in a task of its own: refit in that task, and once more a task later (the browser can
    // apply the face to the layout just after its promise settles), so the tiles are placed again soon after the face lands.
    try {
      document.fonts.forEach((f) => { if (f.status === 'loading') f.loaded.then(() => { refit(); setTimeout(refit, 0); }, () => {}); });
    } catch {
      /* the observer and the promises above still refit */
    }
  }

  layout();
  // Tiles this engine made itself (the page hung none: it opened on the List) fade in by distance from the reveal's start too.
  {
    const made = tiles.filter((s) => !framed.has(s.e.id));
    if (made.length) {
      const cr = wallEl.getBoundingClientRect();
      const steps = revealSteps(Object.fromEntries(made.map((s) => [s.e.id, s.wall])), revealStart({ cw: cr.width, ch: cr.height, top: cr.top, vh: window.innerHeight }, isPhone));
      for (const s of made) s.el.style.setProperty('--i', String(steps[s.e.id] ?? s.idx));
    }
  }
  start();

  /** A link to a piece: open it over the wall, with the filter set to All if the filter would have hidden it. */
  function openFromLink(id: string, entry: Entry): void {
    const s = tileFor(id);
    if (!s || view !== 'wall') { if (entry === 'none') clearHash(); return; }
    if (!matches(s)) {
      // A click on a piece the filter has let go opens nothing, before the engine as after it.
      if (entry === 'push') return;
      showAll();
    }
    openTile(s, entry);
  }
  /** The filter set to All, as the visitor's own choice of it would. */
  function showAll(): void {
    const all = document.querySelector<HTMLElement>('.filter a[data-set="all"]');
    if (all) all.click();
    else if (catalogEl) catalogEl.dataset.filter = 'all';
    filt = readFilter(catalogEl?.dataset.filter);
    applyFilter();
  }
  // Mounted straight onto the wall with a List filter set (a visitor whose remembered view was List picked a set, then Wall,
  // before the engine had arrived): the wall draws no filter, so it starts on All, as setView('wall') does later on.
  if (view === 'wall' && filt !== 'all') showAll();
  if (opts.open) openFromLink(opts.open, opts.entry ?? 'none');

  return {
    setView(next: View): void {
      if (next === view) return;
      view = next;
      // The wall draws no filter, so a List filter must not ride over to it unseen: back to All.
      if (view === 'wall') { if (filt !== 'all') showAll(); layout(); start(); } else { if (current) closeTile(); endAll(); stop(); }
    },
    destroy(): void {
      stop();
      if (current) closeTile();
      endAll();
      for (const d of disposers) d();
      for (const s of tiles) s.el.remove();
    },
  };
}
