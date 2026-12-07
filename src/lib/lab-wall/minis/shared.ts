/**
 * Helpers shared by several miniatures: the page-reading miniature factory
 * (008, 009), its text and bar helpers, and the six Portal styles
 * as pictures of their real pages (010, 011).
 */
import { TAU, clamp, rr } from '../draw';
import type { Mini, MiniEnv, MiniFactory } from '../types';

type Ctx = CanvasRenderingContext2D;

/* ---------------- a page that reads itself (008, 009) ---------------- */

/**
 * What a page miniature shows in a small box instead of the whole page shrunk: a few rows drawn at a size that reads, in
 * CSS pixels. `height` is how tall the strip is for a box of W x H; `build` draws it (the context is already scaled to CSS px).
 */
export interface Detail {
  height(c: Ctx, W: number, H: number): number;
  build(c: Ctx, W: number, H: number): void;
  /**
   * Where the strip rests in a box W x H (CSS px from its top): 0 where the heading and enough rows to read fit under it,
   * otherwise just above the first row, so the heading is left out whole and never cut by the box's top edge.
   */
  rest?(c: Ctx, W: number, H: number): number;
}

/** A box smaller than this (width x height, CSS px) gets the detail, not the page: the biggest wall tile is about 45,000. */
const SMALL_AREA = 90000;

export function pageMini(id: string, build: (c: Ctx, img: HTMLImageElement) => void, PH: number, detail?: Detail): MiniFactory {
  return (env: MiniEnv): Mini => {
    let W = 0, H = 0, dpr = 1, y = 0, dir = 1, pause = 2.2, scale = 1, ph = PH, small = false;
    let pg: HTMLCanvasElement | null = null;
    function make() {
      small = !!detail && W * H < SMALL_AREA;
      if (small && detail) {
        scale = 1;
        const probe = document.createElement('canvas').getContext('2d')!;
        ph = Math.max(H, Math.ceil(detail.height(probe, W, H)));
        pg = document.createElement('canvas');
        pg.width = Math.round(W * dpr);
        pg.height = Math.round(ph * dpr);
        const c = pg.getContext('2d')!;
        c.scale(dpr, dpr);
        detail.build(c, W, H);
        return;
      }
      const img = env.img(id);
      if (!img) return;
      ph = PH;
      scale = W / 1200;
      pg = document.createElement('canvas');
      pg.width = Math.round(W * dpr);
      pg.height = Math.round(PH * scale * dpr);
      const c = pg.getContext('2d')!;
      c.scale(scale * dpr, scale * dpr);
      build(c, img);
    }
    return {
      t0: 0,
      resize(w, h, d) { W = w; H = h; dpr = d; pg = null; },
      // rest: the top of the page, or in a small box the detail's own rest line (its readable rows), not scrolling, at every size
      rest() {
        if (!pg) make();
        dir = 1; pause = 2.2;
        y = small && detail?.rest ? clamp(detail.rest(document.createElement('canvas').getContext('2d')!, W, H), 0, Math.max(0, ph - H)) : 0;
        return 0;
      },
      draw(c, _t, dt, p) {
        if (!pg) make();
        c.fillStyle = '#f5f1e8'; c.fillRect(0, 0, W, H);
        const maxS = Math.max(1, ph - H / scale);
        // The whole page crawls at 30 page units a second (a few CSS px on a tile); the few rows of a small box move at a pace that reads.
        const down = small ? 15 : 30, up = small ? 45 : 90;
        if (p.a > 0.4) { y += (p.y * maxS - y) * (1 - Math.exp(-dt * 5)); pause = 1.2; dir = p.y > 0.5 ? 1 : -1; }
        else if (pause > 0) pause -= dt;
        else {
          y += dir * (dir > 0 ? down : up) * Math.min(dt, 0.1);
          if (y >= maxS) { y = maxS; dir = -1; pause = 2.4; } else if (y <= 0) { y = 0; dir = 1; pause = 3; }
        }
        y = clamp(y, 0, maxS);
        if (pg) c.drawImage(pg, 0, y * scale * dpr, W * dpr, H * dpr, 0, 0, W, H);
        // scroll bar: shows it is a page being read
        const th = Math.max(26, H * (H / scale / ph)), ty = (H - th - 12) * (y / maxS) + 6;
        c.fillStyle = 'rgba(30,25,18,.12)'; rr(c, W - 9, 6, 4, H - 12, 2); c.fill();
        c.fillStyle = 'rgba(30,25,18,.5)'; rr(c, W - 9, ty, 4, th, 2); c.fill();
        if (p.a > 0.4) { c.fillStyle = 'rgba(30,25,18,.55)'; c.beginPath(); c.arc(W - 7, clamp(p.y * H, 8, H - 8), 7, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
      },
    };
  };
}

export const heading = (c: Ctx, txt: string, x: number, yy: number, size: number, col: string, fam?: string): void => {
  c.font = `${size}px ${fam || 'Marcellus, serif'}`;
  c.fillStyle = col;
  c.textBaseline = 'alphabetic';
  c.fillText(txt, x, yy);
};

export const bar = (c: Ctx, x: number, yy: number, w: number, h: number, col: string): void => {
  rr(c, x, yy, w, h, h / 2);
  c.fillStyle = col;
  c.fill();
};

/* ---------------- fitting type to a box ---------------- */

/** How wide `txt` is per pixel of font size, in the font `font(size)` with `track` em of letter spacing. */
export const per = (c: Ctx, txt: string, font: (s: number) => string, track = 0): number => {
  c.font = font(100);
  c.letterSpacing = track * 100 + 'px';
  const w = c.measureText(txt).width / 100;
  c.letterSpacing = '0px';
  return w;
};

/** The font size at which the widest of `lines` just fits `maxW`, never above `cap`. */
export const fit = (c: Ctx, lines: string[], font: (s: number) => string, maxW: number, cap: number, track = 0): number =>
  Math.min(cap, maxW / Math.max(0.01, ...lines.map((l) => per(c, l, font, track))));

/** Of several ways to break a text into lines, the one that sets the biggest type inside maxW x maxH (a tie goes to fewer lines). */
export const bestLines = (c: Ctx, opts: string[][], font: (s: number) => string, maxW: number, maxH: number, cap: number, lead = 1, track = 0): { lines: string[]; size: number } => {
  let best = { lines: opts[0]!, size: 0 };
  for (const lines of opts) {
    const size = Math.min(fit(c, lines, font, maxW, cap, track), maxH / (lines.length * lead));
    if (size > best.size + 0.01) best = { lines, size };
  }
  return best;
};

/* ---------------- the six Portal styles, as their real pages (010, 011) ---------------- */

/** Where the styles' pictures live: the top of each style's real home page, shot wide and phone-tall (scripts/lab-wall/school-shots.mjs). */
export const SCHOOL_DIR = '/lab-wall/schools/';

/** The point of a picture (0..1 each way) a crop keeps in view: the page's wordmark. */
interface Focus { x: number; y: number }

export interface School {
  n: string;
  slug: string;
  /** The page's ground, drawn until its picture has loaded. */
  ground: string;
  wide: Focus;
  tall: Focus;
}

export const SCHOOLS: School[] = [
  { n: 'Bauhaus', slug: 'bauhaus', ground: '#f3efe6', wide: { x: 0.5, y: 0.6 }, tall: { x: 0.5, y: 0.82 } },
  { n: 'Swiss', slug: 'swiss', ground: '#fbfbf8', wide: { x: 0.4, y: 0.5 }, tall: { x: 0.45, y: 0.5 } },
  { n: 'Vaporwave', slug: 'vaporwave', ground: '#d9b3f0', wide: { x: 0.5, y: 0.36 }, tall: { x: 0.5, y: 0.52 } },
  { n: 'Cottagecore', slug: 'cottagecore', ground: '#f1eadb', wide: { x: 0.45, y: 0.5 }, tall: { x: 0.4, y: 0.45 } },
  { n: 'Grandmillennial', slug: 'grandmillennial', ground: '#f0eadc', wide: { x: 0.5, y: 0.52 }, tall: { x: 0.5, y: 0.55 } },
  { n: 'Glass', slug: 'glassmorphism', ground: '#3f5fd0', wide: { x: 0.5, y: 0.55 }, tall: { x: 0.5, y: 0.45 } },
];

/** The part of an iw x ih picture that covers a w x h box, kept on the focus `f` as far as the picture's edges allow: [sx, sy, sw, sh]. */
export function coverRect(iw: number, ih: number, w: number, h: number, f: Focus): [number, number, number, number] {
  const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
  return [clamp(f.x * iw - sw / 2, 0, iw - sw), clamp(f.y * ih - sh / 2, 0, ih - sh), sw, sh];
}

/**
 * How much of the wide picture a w x h box shows over the tall one (0 the phone's page, 1 the wide page). The two cross
 * over a narrow band past a square box (a box at rest in the band would show both at once), so a slice that widens under the pointer fades from one to the other and never jumps.
 */
export function wideShare(w: number, h: number): number {
  const u = clamp((w / Math.max(1, h) - 1.25) / 0.3, 0, 1);
  return u * u * (3 - 2 * u);
}

/** Draw the real page of style `i` into the box at the origin, w x h: its picture cropped to cover, on its ground until the picture is here. */
export function drawSchool(env: MiniEnv, i: number, c: Ctx, w: number, h: number): void {
  const s = SCHOOLS[i]!;
  c.fillStyle = s.ground; c.fillRect(0, 0, w, h);
  const share = wideShare(w, h);
  const put = (kind: 'wide' | 'tall', alpha: number): void => {
    if (alpha <= 0) return;
    const im = env.pic(SCHOOL_DIR + s.slug + '-' + kind + '.webp');
    if (!im) return;
    const [sx, sy, sw, sh] = coverRect(im.naturalWidth, im.naturalHeight, w, h, s[kind]);
    c.globalAlpha = alpha; c.drawImage(im, sx, sy, sw, sh, 0, 0, w, h); c.globalAlpha = 1;
  };
  put('tall', share < 1 ? 1 : 0);
  put('wide', share);
}
