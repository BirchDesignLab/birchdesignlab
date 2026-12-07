/**
 * The wall engine: every listed piece as a live tile in one mosaic. A typed port of the mockup's app.js, with the
 * flying thumbnails and the mockup's own list left out (the catalog's own list is the List view). Each tile is a plain
 * link straight to its piece, as the page hung it (reserve.ts): the engine draws in the tile and never takes its click,
 * so a click, a middle click, Enter and "open in a new tab" all do what a link does.
 *
 * One requestAnimationFrame loop owns all of it. What keeps it steady:
 *  - a style is written only when its rounded value changes;
 *  - a canvas is resized only when its box (or the pixel ratio) changes;
 *  - the loop sleeps when the tab is hidden, the List shows, or the wall is
 *    scrolled out of view, and on a wall at rest (nothing awake or easing): every
 *    event it answers and a picture arriving wake it (wake);
 *  - a tile rests on its rest frame and costs no drawing until it wakes: hovered,
 *    focused, or the middle tile on a phone. Once nothing keeps it awake it eases
 *    back to that frame over REST_MS and stops.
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
import { inFilter, readFilter } from './model';
import type { Filter, View } from './model';
import type { Mini, MiniEnv, Pointer, RestSize, WallEntry } from './types';

export type { View } from './model';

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

interface Written {
  x: number; y: number; w: number; h: number; fh: number; dim: number; tf: string;
}

interface Tile {
  e: WallEntry;
  idx: number;
  el: HTMLElement;
  face: HTMLElement;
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
  hot: boolean;
  focus: boolean;
  vis: boolean;
  intent: boolean;
  need: boolean;
  W: number;
  H: number;
  dpr: number;
  /** Something keeps the tile awake this frame: hovered or focused, or the phone's middle tile. */
  awake: boolean;
  /** The pointer is playing it (a mouse over it, or a finger held on it). */
  driven: boolean;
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

/** The element a selector names under `root`, or an error naming it: a missing piece of markup should be loud. (Typed by the one method it uses, not ParentNode, whose append the Workers types redeclare.) */
function need<E extends Element>(root: { querySelector: ParentNode['querySelector'] }, selector: string): E {
  const found = root.querySelector<E>(selector);
  if (!found) throw new Error('Lab wall: missing ' + selector);
  return found;
}

const sig = (n: number): number => Math.round(n * 100) / 100;

export function mountWall(): WallHandle {
  const root = document.documentElement;
  // The tokens and the scheme first: nothing draws until this has run (and T starts as the site's default, dark).
  readTheme();
  const wallEl = need<HTMLElement>(document, '[data-lw="wall"]');
  const dataEl = need<HTMLElement>(document, '[data-lw="data"]');
  const catalogEl = document.querySelector<HTMLElement>('.catalog');
  const entries = JSON.parse(dataEl.textContent || '[]') as WallEntry[];
  const byId = new Map(entries.map((e) => [e.id, e] as const));

  const coarse = matchMedia('(hover: none)').matches;
  let view: View = root.dataset.labView === 'wall' ? 'wall' : 'list';
  let filt: Filter = readFilter(catalogEl?.dataset.filter);
  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  let isPhone = false;
  let kind: WallKind = 'desk';
  let touchHold: Tile | null = null;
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
    pic(src) {
      let im = images.get(src);
      if (!im) {
        im = new Image();
        im.decoding = 'async';
        // whichever tiles draw it are at rest or awake: each draws again once it is here
        im.addEventListener('load', () => { for (const t of tiles) t.need = true; wake(); });
        im.src = src;
        images.set(src, im);
      }
      return im.complete && im.naturalWidth ? im : null;
    },
  };

  // ---- tiles ----
  const tiles: Tile[] = [];
  const matches = (s: Tile): boolean => inFilter(s.e.kind, filt);

  // Tiles the page already framed and captioned before this engine arrived (reserve.ts): each is adopted as it stands.
  const framed = new Map<string, HTMLElement>();
  for (const el of Array.from(wallEl.children)) {
    const id = el instanceof HTMLElement ? el.getAttribute(TILE_ATTR) : null;
    if (id && el instanceof HTMLElement) framed.set(id, el);
  }

  function makeTile(e: WallEntry, idx: number): Tile {
    const animated = hasMini(e.id);
    const adopted = framed.get(e.id);
    // A live piece's tile is a link to it, the same the page hangs (reserve.ts); a piece that is not live is a plain box, not focusable.
    const el = adopted ?? document.createElement(e.href ? 'a' : 'div');
    if (e.href && el instanceof HTMLAnchorElement) {
      el.setAttribute('href', e.href);
      el.setAttribute('aria-label', 'Open ' + e.title);
      el.draggable = false;
    }
    if (adopted) {
      // Its frame and caption are already on the wall; the picture's canvas goes in under the veil and fades in once drawn.
      // (It already carries its place in the load reveal, reserve.ts: changing it now would restart its fade.)
      const veil0 = need<HTMLElement>(el, '.lw-veil');
      if (animated) veil0.parentElement?.insertBefore(document.createElement('canvas'), veil0);
    } else {
      el.className = 'lw-tile';
      el.setAttribute(TILE_ATTR, e.id);
      el.style.setProperty('--i', String(idx));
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
      e, idx, el, face, veil,
      canvas, drawn: false, ctx: canvas ? canvas.getContext('2d') : null,
      mod: null, mini: null, loading: false, broken: false, err: false,
      wall: { x: 0, y: 0, w: 10, h: 10 },
      hot: false, focus: false, vis: false, intent: false, need: true,
      W: 0, H: 0, dpr: 0,
      awake: false, driven: false, atRest: true, clock: 0, mixA: 0, fade: null,
      p: restPointer(),
      v: { sc: 1, dim: 0 },
      w: { x: NaN, y: NaN, w: NaN, h: NaN, fh: NaN, dim: -1, tf: '' },
    };
    el.addEventListener('focus', () => { s.focus = true; });
    el.addEventListener('blur', () => { s.focus = false; });
    el.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'touch') touchHold = s; });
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

  // ---- layout ----
  function layout(): void {
    if (view !== 'wall') return;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    // Full-bleed margin, height and layout: measured the same way the first script measured the box before this engine arrived.
    const L = measureWall(wallEl, entries.map((e) => e.id));
    isPhone = L.phone;
    kind = L.kind;
    for (const s of tiles) {
      s.wall = L.rects[s.e.id] ?? s.wall;
      const size = sizeClass(s.wall.w);
      s.el.classList.toggle('lw-xs', size.xs);
      s.el.classList.toggle('lw-sm', size.sm);
      s.need = true;
    }
    inReadingOrder();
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

  /** The face's height in the tile's box: the tile less its caption. */
  const faceHeight = (s: Tile): number => Math.max(1, s.wall.h - TILE_CAP);
  /** Lay the tile out where it hangs, and write only what changed. */
  function place(s: Tile): void {
    const c = s.wall, st = s.el.style, w = s.w;
    const faceH = faceHeight(s);
    if (sig(c.x) !== w.x) { st.left = sig(c.x) + 'px'; w.x = sig(c.x); }
    if (sig(c.y) !== w.y) { st.top = sig(c.y) + 'px'; w.y = sig(c.y); }
    if (sig(c.w) !== w.w) { st.width = sig(c.w) + 'px'; w.w = sig(c.w); }
    if (sig(c.h) !== w.h) { st.height = sig(c.h) + 'px'; w.h = sig(c.h); }
    if (sig(faceH) !== w.fh) { s.face.style.height = sig(faceH) + 'px'; w.fh = sig(faceH); }
  }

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
        if (m) { s.mod = m; s.need = true; wake(); } else breakTile(s);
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
      m.resize(s.W, s.H, s.dpr);
      return m;
    } catch (err) {
      console.error(s.e.id, err);
      breakTile(s);
      return null;
    }
  }
  /** The rest frame this tile shows in the box it is in now. */
  const restSize = (): RestSize => (isPhone ? 'phone' : kind === 'tablet' ? 'tablet' : 'desktop');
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
    try { if (mini.rest) t = mini.rest(restSize()); } catch (err) { if (!s.err) { console.error(s.e.id, err); s.err = true; } }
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
    s.mini.resize(s.W, s.H, s.dpr);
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
    // one awake tile at a time: a tile focused from the keyboard wins until the pointer moves again
    const kbTile = ptr.kb > ptr.last ? tiles.find((s) => s.focus && matches(s)) : undefined;
    if (kbTile) hov = kbTile;
    else if (touchHold) hov = touchHold;
    else if (mouse) hov = inWall ? hitTile(qx, qy) : null;
    else if (isPhone || coarse) hov = midTile(cr.top, cw, vh);
    if (!hov && !mouse) { const f = tiles.find((s) => s.focus && matches(s)); if (f) hov = f; }
    if (!hov && mouse) { const f = tiles.find((s) => s.focus && matches(s)); if (f && !inWall && !ptr.down) hov = f; }

    const dark = T.dark;
    const kv = 1 - Math.exp(-dt * 8), kh = 1 - Math.exp(-dt * 16);
    // Anything that asks for another frame: a tile awake, easing (its swell, its veil, its picture back to rest) or owed a
    // draw on screen. With none, the loop stops after this frame and the next event wakes it (wake).
    let busy = false;
    for (const s of tiles) {
      // ---- geometry: laid out where it hangs ----
      place(s);
      const c = s.wall;
      const faceH = faceHeight(s);
      const st = s.el.style;
      const w = s.w;

      // ---- the hovered tile comes forward (nothing bobs at rest) ----
      // One hover signal: the tile swells a touch, and nothing else moves (no lean, no tilting or dimming of the neighbours).
      // The swell is capped so each side grows by less than the wall's gap (less the 2px ring), so a hovered tile stays inside
      // the wall's padding at the edge and never reaches a neighbour's caption. The phone has no swell: its tiles are full-width,
      // so any swell reaches the glass, and the awake tile there follows the scroll.
      let sc = 1, dim = 0;
      if (hov === s && !isPhone) {
        const room = Math.max(0, (kind === 'tablet' ? TABLET_GAP : DESK_GAP) - 2.5);
        sc = 1 + Math.min(HOVER_SCALE - 1, (2 * room) / Math.max(s.wall.w, s.wall.h));
      }
      // A piece the filter has let go sinks into the wall where it hangs.
      if (!matches(s)) { sc = 0.97; dim = dark ? 0.8 : 0.84; }
      const v = s.v;
      // the swell eases in and out in about 180ms (95% there); the filter's sink keeps the slower ease of its veil
      v.sc += (sc - v.sc) * (!matches(s) ? kv : kh); v.dim += (dim - v.dim) * kv;
      if (Math.abs(sc - v.sc) < 0.0002) v.sc = sc;
      if (Math.abs(dim - v.dim) < 0.002) v.dim = dim;
      if (v.sc !== sc || v.dim !== dim) busy = true;
      const tf = 'scale(' + v.sc.toFixed(4) + ')';
      if (tf !== w.tf) { st.transform = tf; w.tf = tf; }
      if (sig(v.dim) !== w.dim) { s.veil.style.opacity = String(sig(v.dim)); w.dim = sig(v.dim); }
      const isHot = hov === s;
      if (isHot !== s.hot) { s.hot = isHot; s.el.classList.toggle('lw-hot', isHot); }

      // ---- the miniature: it rests on its rest frame and draws only while awake, or while it eases back to rest ----
      const top = cr.top + c.y;
      s.vis = top < vh + 140 && top + c.h > -140 && c.x < vw + 40 && c.x + c.w > -40;
      const awake = s.vis && (hov === s || s.focus);
      s.awake = awake;
      // on screen, a tile awake, easing to rest or owed a draw needs the next frame (one off screen draws nothing until it is back)
      if (s.vis && s.canvas && (awake || s.fade || s.need || (s.mini && !s.atRest))) busy = true;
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
      const driven = awake && hov === s && (mouse || touchHold === s);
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
        // a picture that lands while it eases goes into the rest frame it is easing to, or the piece would come to rest on the
        // frame drawn before it was here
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

  /** The loop runs only when something can be seen: the wall showing, the tab up, the wall on screen. */
  function shouldRun(): boolean {
    return view === 'wall' && !document.hidden && wallInView;
  }
  function start(): void {
    if (raf || !shouldRun()) return;
    for (const s of tiles) s.need = true;
    wake();
  }
  /** Something the loop reads changed (an input, a scroll, a picture arriving): run it again, if it sleeps. */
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
  on(window, 'resize', () => { layout(); });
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
      if (s.mini && s.W) refresh(s, s.awake);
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

  return {
    setView(next: View): void {
      if (next === view) return;
      view = next;
      // The wall draws no filter, so a List filter must not ride over to it unseen: back to All.
      if (view === 'wall') { if (filt !== 'all') showAll(); layout(); start(); } else stop();
    },
    destroy(): void {
      stop();
      for (const d of disposers) d();
      for (const s of tiles) s.el.remove();
    },
  };
}
