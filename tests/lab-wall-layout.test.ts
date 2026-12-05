import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DESK_MIN_HEIGHT, PHONE_BELOW, TABLET_BELOW, WALL_MAX, layoutWall as layoutWithMaps, revealStart, revealSteps, wallBleed, wallKind } from '../src/lib/lab-wall/layout';
import type { WallBox, WallKind, WallMaps } from '../src/lib/lab-wall/layout';
import type { Rect } from '../src/lib/lab-wall/layout';
import { hangMaps } from '../src/lib/lab-wall/hang';
import { MINI_IDS } from '../src/lib/lab-wall/minis';
import { EARLY_ATTR, HANG_SELECTOR, PAGE_MIN_VAR, RESERVE_INLINE, SM_BELOW, TILE_ATTR, TILE_CAP, XS_BELOW, holdBox, isWallMaps, posterSrc, sizeClass } from '../src/lib/lab-wall/reserve';
import { HANGS, IDS, MAPS, ONE_WINDOW, REAL, SCROLLS } from './helpers/lab-hang';
import type { Hang } from './helpers/lab-hang';

/** The wall laid out from the real hang (or the maps given). */
const layoutWall = (ids: string[], b: WallBox, maps: WallMaps = MAPS) => layoutWithMaps(ids, b, maps);
/** The page's hang block, as LabWall.astro writes it. */
const hangBlock = (maps: WallMaps = MAPS) => ({ textContent: JSON.stringify(maps) });
const WIDTHS = [1920, 1440, 1280, 1100, 1099, 1024, 820, 768, 720, 719, 430, 390, 360];
/** The wall's box. The window is as wide as the wall (no scrollbar) up to WALL_MAX; past it the wall stops there, centred. */
const box = (viewportWidth: number, width = Math.min(viewportWidth, WALL_MAX)) => ({ width, viewportWidth, viewportHeight: 900, topHeight: 120 });
const KINDS: WallKind[] = ['desk', 'tablet', 'phone'];
const kindAt = (vw: number): WallKind => (vw < PHONE_BELOW ? 'phone' : vw < TABLET_BELOW ? 'tablet' : 'desk');
const EPS = 1e-6;

/**
 * The height the stylesheet gives the wall once the inline script (or measureWall) has run: a number on a tablet or a
 * phone, and on desktop the row the page leaves it, which is the page's least height less everything above the wall
 * in the page (lab-wall.css: the page is a grid whose last row is the wall; border-box, so its bottom padding is inside).
 */
function cssHeight(wall: { height?: string; minHeight?: string }, pageProps: Record<string, string>, wallTop: number, pageTop: number, padBottom = 0): number {
  if (wall.height) return parseFloat(wall.height);
  return Math.max(parseFloat(wall.minHeight!), parseFloat(pageProps[PAGE_MIN_VAR]!) - padBottom - (wallTop - pageTop));
}

function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
}

function expectSound(ids: string[], width: number, h: Hang = REAL) {
  const { rects, height } = layoutWall(ids, box(width), h.maps);
  const keys = Object.keys(rects);
  for (const id of ids) if (h.ids.includes(id)) expect(rects[id], `${id} at ${width}, ${h.name}`).toBeDefined();
  for (const id of keys) {
    const r = rects[id]!;
    expect(r.w, `${id} width`).toBeGreaterThan(0);
    expect(r.h, `${id} height`).toBeGreaterThan(0);
    expect(r.x, `${id} x`).toBeGreaterThanOrEqual(-EPS);
    expect(r.y, `${id} y`).toBeGreaterThanOrEqual(-EPS);
    expect(r.x + r.w, `${id} right edge at ${width}`).toBeLessThanOrEqual(width + EPS);
    expect(r.y + r.h, `${id} bottom edge at ${width}`).toBeLessThanOrEqual(height + EPS);
  }
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      expect(overlap(rects[keys[i]!]!, rects[keys[j]!]!), `${keys[i]} vs ${keys[j]} at ${width}`).toBe(false);
    }
  }
  return { rects, height };
}

describe('lab wall layout', () => {
  it('hangs every listed piece in all three maps, and every miniature belongs to a listed piece', () => {
    const sorted = (a: string[]) => [...a].sort();
    for (const kind of ['desk', 'tablet', 'phone'] as const) expect(sorted(Object.keys(MAPS[kind].cells)), kind).toEqual(sorted(IDS));
    expect(new Set(IDS).size).toBe(IDS.length);
    for (const id of MINI_IDS) expect(IDS, id).toContain(id);
    expect(isWallMaps(JSON.parse(JSON.stringify(MAPS)))).toBe(true);
    expect(isWallMaps({ desk: MAPS.desk, tablet: MAPS.tablet })).toBe(false);
    expect(isWallMaps(null)).toBe(false);
  });

  it('uses the phone map under 720, the tablet map from 720 to 1099 and the desktop map from 1100', () => {
    expect(PHONE_BELOW).toBe(720);
    expect(TABLET_BELOW).toBe(1100);
    for (const [vw, kind] of [[719, 'phone'], [720, 'tablet'], [1099, 'tablet'], [1100, 'desk'], [1920, 'desk'], [360, 'phone']] as const) {
      const L = layoutWall(IDS, box(vw));
      expect(L.kind, `${vw}`).toBe(kind);
      expect(L.phone, `${vw}`).toBe(kind === 'phone');
      expect(wallKind(vw)).toBe(kind);
    }
  });

  it('chooses the map from the window, not the wall, so it agrees with the stylesheet (max-width: 719px, min-width: 1100px)', () => {
    // An always-visible scrollbar (15px) leaves the wall narrower than the window it sits in.
    for (const edge of [PHONE_BELOW, TABLET_BELOW]) {
      for (let vw = edge - 30; vw <= edge + 40; vw++) {
        const L = layoutWall(IDS, box(vw, vw - 15));
        expect(L.kind, `window ${vw} (wall ${vw - 15})`).toBe(kindAt(vw));
      }
    }
    // the wall's own width has no say
    expect(layoutWall(IDS, box(720, 705)).kind).toBe('tablet');
    expect(layoutWall(IDS, box(719, 735)).kind).toBe('phone');
    expect(layoutWall(IDS, box(1099, 1114)).kind).toBe('tablet');
    expect(layoutWall(IDS, box(1100, 1085)).kind).toBe('desk');
    expect(layoutWall(IDS, box(1440, 100)).kind).toBe('desk');
  });

  it('keeps every rectangle sound across both breakpoints with a scrollbar taking 15px', () => {
    for (const vw of [700, 719, 720, 721, 728, 735, 736, 737, 750, 1085, 1099, 1100, 1101, 1115, 1130]) {
      const { rects, height } = layoutWall(IDS, box(vw, vw - 15));
      const keys = Object.keys(rects);
      for (const id of keys) {
        const r = rects[id]!;
        expect(r.x, `${id} x at window ${vw}`).toBeGreaterThanOrEqual(-EPS);
        expect(r.x + r.w, `${id} right edge at window ${vw}`).toBeLessThanOrEqual(vw - 15 + EPS);
        expect(r.y + r.h, `${id} bottom edge at window ${vw}`).toBeLessThanOrEqual(height + EPS);
      }
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) expect(overlap(rects[keys[i]!]!, rects[keys[j]!]!), `${keys[i]} vs ${keys[j]} at window ${vw}`).toBe(false);
      }
    }
  });

  for (const width of WIDTHS) {
    it(`gives every piece a rectangle that fits, overlapping nothing, at ${width}, in one window or scrolling`, () => {
      for (const h of HANGS) expectSound(h.ids, width, h);
    });
  }

  const LEAD = 'bdl-010';
  const area = (r: Rect) => r.w * r.h;

  it('gives the lead the biggest rectangle at every width, top left, and about 70% of a phone screen, full width, in one window or scrolling', () => {
    expect(REAL.ids[0]).toBe(LEAD);
    for (const h of HANGS) {
      const lead = h.ids[0]!;
      for (const width of WIDTHS) {
        const { rects } = layoutWall(h.ids, box(width), h.maps);
        for (const id of h.ids) if (id !== lead) expect(area(rects[lead]!), `${id} at ${width}, ${h.name}`).toBeGreaterThan(area(rects[id]!));
        expect(rects[lead]!.x, `${width}, ${h.name}`).toBeLessThan(10);
        expect(rects[lead]!.y, `${width}, ${h.name}`).toBeLessThan(10);
      }
      for (const [vw, vh] of [[430, 932], [390, 844], [360, 800]] as const) {
        const L = layoutWall(h.ids, { width: vw, viewportWidth: vw, viewportHeight: vh, topHeight: 200 }, h.maps);
        const r = L.rects[lead]!;
        expect(r.w, `${vw} full width, ${h.name}`).toBeCloseTo(vw - 12, 1);
        expect(r.h / vh, `${vw} share of the screen, ${h.name}`).toBeGreaterThan(0.6);
        expect(r.h / vh, `${vw} share of the screen, ${h.name}`).toBeLessThan(0.8);
      }
    }
  });

  it('keeps every tile wide enough: 180px on the tablet at 768, 820 and 1024 (and 720 and 1099, scrollbar or not), 170px on the phone', () => {
    for (const h of HANGS) {
      for (const vw of [720, 768, 820, 1024, 1099]) {
        for (const wall of [vw, vw - 15]) {
          const { rects } = layoutWall(h.ids, box(vw, wall), h.maps);
          for (const [id, r] of Object.entries(rects)) expect(r.w, `${id} at ${vw} (wall ${wall}), ${h.name}`).toBeGreaterThanOrEqual(180);
        }
      }
      for (const vw of [360, 375, 390, 430, 719]) {
        const { rects } = layoutWall(h.ids, box(vw), h.maps);
        for (const [id, r] of Object.entries(rects)) expect(r.w, `${id} at ${vw}, ${h.name}`).toBeGreaterThanOrEqual(170);
      }
    }
  });

  it('is taller than the window on a tablet and a phone, with a number for its height; on a desktop it fills the window while the hang fits one, and scrolls past that', () => {
    expect(ONE_WINDOW.maps.desk.ratio).toBeNull();
    expect(SCROLLS.maps.desk.ratio).not.toBeNull();
    for (const h of HANGS) {
      for (const vw of [720, 768, 820, 1024, 1099]) {
        const L = layoutWall(h.ids, box(vw), h.maps);
        expect(L.fill, `${vw}, ${h.name}`).toBe(false);
        expect(L.height, `${vw}, ${h.name}`).toBeGreaterThan(900);
      }
      expect(layoutWall(h.ids, box(719), h.maps).fill, h.name).toBe(false);
      // the desktop fills the window exactly when the hang fits one (the real Lab, whichever it is today)
      for (const vw of [1100, 1440, 1920]) {
        const L = layoutWall(h.ids, box(vw), h.maps);
        expect(L.fill, `${vw}, ${h.name}`).toBe(h.maps.desk.ratio === null);
        if (!L.fill && vw >= 1440) expect(L.height, `${vw}, ${h.name}: taller than the room under the header`).toBeGreaterThan(900 - 120);
      }
    }
  });

  it('caps the wall at 1520: the tiles stop growing, and the bleed keeps the wall centred on the header row, which takes the same width', () => {
    expect(WALL_MAX).toBe(1520);
    for (const h of HANGS) {
      const at = (vw: number) => layoutWall(h.ids, box(vw), h.maps);
      const lead = h.ids[0]!;
      expect(at(1920).rects[lead]!.w, h.name).toBeCloseTo(at(1520).rects[lead]!.w, 6);
      expect(at(1920).rects[lead]!.w, h.name).toBeGreaterThan(at(1440).rects[lead]!.w);
      expect(at(1920).height, h.name).toBeCloseTo(at(1520).height, 6);
    }
    // the page's column (68rem, 24px padding, centred) holds the wall; the wall reaches past it to the window's edge, or to the cap's edge
    const column = (vw: number) => (vw - 1088) / 2 + 24;
    for (const vw of [1100, 1280, 1440, 1520, 1600, 1920, 2560]) {
      const wallLeft = column(vw) - wallBleed(column(vw), vw);
      expect(vw - 2 * wallLeft, `wall width at ${vw}`).toBeCloseTo(Math.min(vw, WALL_MAX), 6);
      // past the cap the wall is centred; at or below it the wall reaches the window's edge (the header keeps the site's column)
      if (vw > WALL_MAX) expect(wallLeft, `wall centred at ${vw}`).toBeCloseTo((vw - WALL_MAX) / 2, 6);
      else expect(wallLeft, `wall edge at ${vw}`).toBeCloseTo(0, 6);
    }
    // narrow windows are unchanged: the bleed is the column's own distance from the edge
    expect(wallBleed(104, 1440)).toBeCloseTo(104, 6);
    expect(wallBleed(24, 390)).toBeCloseTo(24, 6);
  });

  it('fills the viewport below the header on desktop while the hang fits one window, with a floor; past that its height follows the width alone; either way a late font that moves the top moves nothing else (#338)', () => {
    for (const h of HANGS) {
      const at = (vh: number, top: number) => layoutWall(h.ids, { width: 1440, viewportWidth: 1440, viewportHeight: vh, topHeight: top }, h.maps);
      if (h.maps.desk.ratio === null) {
        expect(at(900, 120).height, h.name).toBeCloseTo(900 - 120, 6);
        expect(at(400, 120).height, h.name).toBeCloseTo(DESK_MIN_HEIGHT, 6);
        // a late font raises the top 24px: the wall takes the room, its lower edge stays put
        expect(96 + at(900, 96).height, h.name).toBeCloseTo(120 + at(900, 120).height, 6);
      } else {
        // the height and every tile come from the width: neither the window's height nor the top moves them
        expect(at(900, 120).height, h.name).toBe(at(400, 96).height);
        expect(at(900, 120).rects, h.name).toEqual(at(1200, 96).rects);
        expect(at(900, 120).height, h.name).toBeGreaterThan(900 - 120);
      }
    }
    expect(ONE_WINDOW.maps.desk.ratio).toBeNull();
    expect(SCROLLS.maps.desk.ratio).not.toBeNull();
  });

  it('gives an id the maps do not hold no rectangle, and moves nothing else', () => {
    for (const width of WIDTHS) {
      const plain = layoutWall(IDS, box(width));
      const grown = expectSound([...IDS, 'bdl-900'], width);
      expect(grown.rects['bdl-900']).toBeUndefined();
      expect(grown.height).toBe(plain.height);
      for (const id of IDS) expect(grown.rects[id]).toEqual(plain.rects[id]);
    }
  });

  it('leaves the cell empty for a mapped id that is not in the list', () => {
    const fewer = IDS.filter((id) => id !== 'bdl-007');
    for (const width of WIDTHS) {
      const { rects } = expectSound(fewer, width);
      expect(rects['bdl-007']).toBeUndefined();
      expect(Object.keys(rects)).toHaveLength(fewer.length);
    }
  });

  it('ignores a repeated id and an id that only exists on the prototype', () => {
    const { rects } = layoutWall([...IDS, IDS[0]!, 'constructor'], box(1440));
    expect(Object.keys(rects)).toHaveLength(IDS.length);
  });
});

describe('the box held before the engine arrives', () => {
  /** Run the inline script against a stand-in page and return what it wrote on the wall. */
  function reserve(opts: { view: string | null; windowWidth: number; windowHeight: number; wallTop: number; wallWidth: number; scrollY?: number; padLeft?: number; pageLeft?: number; pageTop?: number; padBottom?: number; ids?: string[]; clientWidth?: number; maps?: WallMaps | null }) {
    const written: Record<string, string> = {};
    const props: Record<string, string> = {};
    const pageProps: Record<string, string> = {};
    const pageTop = opts.pageTop ?? 100;
    const page = {
      getBoundingClientRect: () => ({ left: opts.pageLeft ?? 0, top: pageTop - (opts.scrollY ?? 0) }),
      style: { setProperty: (k: string, v: string) => { pageProps[k] = v; }, removeProperty: (k: string) => { delete pageProps[k]; } },
    };
    const wall = {
      parentElement: page,
      clientWidth: opts.wallWidth,
      style: {
        get height() { return written.height ?? ''; },
        set height(v: string) { written.height = v; },
        get minHeight() { return written.minHeight ?? ''; },
        set minHeight(v: string) { written.minHeight = v; },
        setProperty: (k: string, v: string) => { props[k] = v; },
      },
      getBoundingClientRect: () => ({ top: opts.wallTop - (opts.scrollY ?? 0) }),
    };
    const data = { textContent: JSON.stringify((opts.ids ?? IDS).map((id) => ({ id }))) };
    const doc = {
      querySelector: (s: string) => (s === '[data-lw="wall"]' ? wall : s === '[data-lw="data"]' ? data : s === HANG_SELECTOR ? (opts.maps === null ? null : hangBlock(opts.maps)) : null),
      documentElement: { clientWidth: opts.clientWidth, getAttribute: (n: string) => (n === 'data-lab-view' ? opts.view : null) },
    };
    const win = { innerWidth: opts.windowWidth, innerHeight: opts.windowHeight, scrollY: opts.scrollY ?? 0 };
    const gcs = () => ({ paddingLeft: (opts.padLeft ?? 0) + 'px', paddingBottom: (opts.padBottom ?? 0) + 'px', borderBottomWidth: '0px' });
    new Function('document', 'window', 'getComputedStyle', RESERVE_INLINE)(doc, win, gcs);
    return { written, props, pageProps, height: () => cssHeight(written, pageProps, opts.wallTop, pageTop, opts.padBottom ?? 0) };
  }

  it('gives the wall the height layoutWall gives it on desktop, for a window of any height: the row the page leaves it while the hang fits one window, a number of its own past that', () => {
    for (const h of HANGS) {
      for (const [ww, wh, top, pb] of [[1440, 900, 220, 0], [1920, 1080, 236, 0], [1100, 768, 260, 24], [1280, 400, 250, 0], [1100, 800, 300, 0]] as const) {
        const wall = Math.min(ww, WALL_MAX);
        const got = reserve({ view: 'wall', windowWidth: ww, windowHeight: wh, wallTop: top, wallWidth: wall, padBottom: pb, ids: h.ids, maps: h.maps });
        const want = layoutWall(h.ids, { width: wall, viewportWidth: ww, viewportHeight: wh, topHeight: top }, h.maps).height;
        const at = `${ww}x${wh}, ${h.name}`;
        if (h.maps.desk.ratio === null) {
          // no number is written: the page is told its least height, and the wall's floor is the shortest mosaic
          expect(got.written.height, at).toBe('');
          expect(got.written.minHeight, at).toBe(DESK_MIN_HEIGHT + 'px');
          expect(got.pageProps[PAGE_MIN_VAR], at).toBeDefined();
        } else {
          // the wall scrolls: its own height, and no page rule that could stretch it to the window
          expect(parseFloat(got.written.height!), at).toBeCloseTo(want, 6);
          expect(got.written.minHeight, at).toBe('0');
          expect(got.pageProps[PAGE_MIN_VAR], at).toBeUndefined();
        }
        expect(got.height(), at).toBeCloseTo(want, 6);
      }
    }
    expect(ONE_WINDOW.maps.desk.ratio).toBeNull();
    expect(SCROLLS.maps.desk.ratio).not.toBeNull();
  });

  it('gives the wall a number of its own when the desktop hang is taller than the window, and takes the page rule away', () => {
    const tall = hangMaps(Array.from({ length: 40 }, (_, i) => ({ id: 'p-' + String(i).padStart(2, '0'), date: new Date(Date.UTC(2026, 0, 60 - i)).toISOString().slice(0, 10), size: 'small' as const })));
    const ids = Object.keys(tall.desk.cells);
    expect(tall.desk.ratio).not.toBeNull();
    const got = reserve({ view: 'wall', windowWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440, ids, maps: tall });
    const want = layoutWall(ids, { width: 1440, viewportWidth: 1440, viewportHeight: 900, topHeight: 220 }, tall);
    expect(want.fill).toBe(false);
    expect(parseFloat(got.written.height!)).toBeCloseTo(want.height, 6);
    expect(got.written.minHeight).toBe('0');
    expect(got.pageProps[PAGE_MIN_VAR]).toBeUndefined();
  });

  it('does nothing without a hang it can read: the engine lays the wall out when it arrives', () => {
    const got = reserve({ view: 'wall', windowWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440, maps: null });
    expect(got.written).toEqual({});
    expect(got.pageProps).toEqual({});
  });

  it('gives the wall a number for its height on a tablet, from the width alone, and takes the page rule away', () => {
    for (const ww of [720, 768, 820, 1024, 1099]) {
      for (const wh of [700, 1180]) {
        const got = reserve({ view: 'wall', windowWidth: ww, windowHeight: wh, wallTop: 220, wallWidth: ww - 15 });
        const L = layoutWall(IDS, { width: ww - 15, viewportWidth: ww, viewportHeight: wh, topHeight: 220 });
        expect(L.kind).toBe('tablet');
        expect(parseFloat(got.written.height!), `${ww}x${wh}`).toBeCloseTo(L.height, 6);
        expect(got.written.minHeight).toBe('0');
        expect(got.pageProps[PAGE_MIN_VAR]).toBeUndefined();
      }
    }
  });

  it('gives the wall the height layoutWall gives it on a phone, for any width', () => {
    for (const ww of [320, 360, 375, 390, 412, 600, 719]) {
      const got = reserve({ view: 'wall', windowWidth: ww, windowHeight: 800, wallTop: 200, wallWidth: ww });
      const want = layoutWall(IDS, { width: ww, viewportWidth: ww, viewportHeight: 800, topHeight: 200 }).height;
      expect(parseFloat(got.written.height!), `${ww}`).toBeCloseTo(want, 6);
      expect(got.written.minHeight).toBe('0');
      expect(got.pageProps[PAGE_MIN_VAR]).toBeUndefined();
    }
  });

  it('counts the page scroll in what sits above the wall, and holds the full-bleed margin and the page height', () => {
    for (const h of HANGS) {
      const got = reserve({ view: 'wall', windowWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440, scrollY: 100, pageLeft: 80, padLeft: 24, ids: h.ids, maps: h.maps });
      if (h.maps.desk.ratio === null) {
        expect(got.height(), h.name).toBeCloseTo(900 - 220, 6);
        expect(parseFloat(got.pageProps[PAGE_MIN_VAR]!), h.name).toBeCloseTo(900 - 100, 6);
      } else {
        // a wall that scrolls is as tall as its width makes it, wherever the page is scrolled to
        const unscrolled = reserve({ view: 'wall', windowWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440, ids: h.ids, maps: h.maps });
        expect(got.height(), h.name).toBeCloseTo(layoutWall(h.ids, { width: 1440, viewportWidth: 1440, viewportHeight: 900, topHeight: 220 }, h.maps).height, 6);
        expect(got.written.height, h.name).toBe(unscrolled.written.height);
        expect(got.pageProps[PAGE_MIN_VAR], h.name).toBeUndefined();
      }
      expect(got.props['--lw-bleed'], h.name).toBe('104.00px');
    }
  });

  it('caps the full-bleed margin where the window is wider than the wall may be, as the engine does, and not before', () => {
    // the page's column (68rem, 24px padding) centred in a 1920 window: its text starts at 440, the capped wall at 200
    const wide = reserve({ view: 'wall', windowWidth: 1920, clientWidth: 1920, windowHeight: 1080, wallTop: 220, wallWidth: 1520, pageLeft: 416, padLeft: 24 });
    expect(wide.props['--lw-bleed']).toBe(wallBleed(440, 1920).toFixed(2) + 'px');
    expect(wide.props['--lw-bleed']).toBe('240.00px');
    // an always-visible scrollbar: the window's width without it is what centres the page
    const bar = reserve({ view: 'wall', windowWidth: 1920, clientWidth: 1905, windowHeight: 1080, wallTop: 220, wallWidth: 1520, pageLeft: 408.5, padLeft: 24 });
    expect(bar.props['--lw-bleed']).toBe(wallBleed(432.5, 1905).toFixed(2) + 'px');
    // under the cap nothing changes
    const plain = reserve({ view: 'wall', windowWidth: 1440, clientWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440, pageLeft: 176, padLeft: 24 });
    expect(plain.props['--lw-bleed']).toBe('200.00px');
  });

  /** The held box through a late font and a change above the wall, on a stand-in page, for one hang. */
  async function lateFont(h: Hang) {
    const written: Record<string, string> = {};
    const attrs: Record<string, string> = {};
    let top = 244;
    const view = 'wall';
    const intro = { previousElementSibling: null };
    const hint = { previousElementSibling: intro };
    const body = {};
    const pageProps: Record<string, string> = {};
    const PAGE_TOP = 100;
    const page = {
      getBoundingClientRect: () => ({ left: 0, top: PAGE_TOP }),
      style: { setProperty: (k: string, v: string) => { pageProps[k] = v; }, removeProperty: (k: string) => { delete pageProps[k]; } },
      previousElementSibling: null,
      parentElement: body,
    };
    const wall = {
      parentElement: page,
      previousElementSibling: hint,
      clientWidth: 1440,
      style: {
        get height() { return written.height ?? ''; },
        set height(v: string) { written.height = v; },
        get minHeight() { return written.minHeight ?? ''; },
        set minHeight(v: string) { written.minHeight = v; },
        setProperty: () => {},
      },
      getBoundingClientRect: () => ({ top }),
      hasAttribute: (n: string) => n in attrs,
    };
    let land: () => void = () => {};
    let watchedLoaded = false;
    const loading = { status: 'loading', loaded: new Promise<void>((r) => { land = r; }) };
    const loaded = { status: 'loaded', get loaded() { watchedLoaded = true; return Promise.resolve(); } };
    const doc = {
      body,
      fonts: { forEach: (cb: (f: unknown) => void) => { cb(loading); cb(loaded); } },
      querySelector: (s: string) => (s === '[data-lw="wall"]' ? wall : s === HANG_SELECTOR ? hangBlock(h.maps) : null),
      documentElement: { getAttribute: (n: string) => (n === 'data-lab-view' ? view : null) },
    };
    const win = { innerWidth: 1440, innerHeight: 900, scrollY: 0 };
    const observers: Array<{ cb: () => void; observed: unknown[]; off: boolean }> = [];
    class FakeRO {
      rec: { cb: () => void; observed: unknown[]; off: boolean };
      constructor(cb: () => void) { this.rec = { cb, observed: [], off: false }; observers.push(this.rec); }
      observe(el: unknown) { this.rec.observed.push(el); }
      disconnect() { this.rec.off = true; }
    }
    new Function('document', 'window', 'getComputedStyle', 'ResizeObserver', RESERVE_INLINE)(doc, win, () => ({ paddingLeft: '0px' }), FakeRO);
    const want = (t: number) => layoutWall(h.ids, { width: 1440, viewportWidth: 1440, viewportHeight: 900, topHeight: t }, h.maps).height;
    // What the stylesheet makes of the box at the wall's top as it is now, with whatever the script last wrote.
    const made = () => cssHeight(written, pageProps, top, PAGE_TOP);
    expect(made(), h.name).toBeCloseTo(want(244), 6);
    const told = pageProps[PAGE_MIN_VAR];
    const number = written.height;
    expect(observers).toHaveLength(1);
    const ro = observers[0]!;
    // Everything laid out before the wall, and nothing that contains it.
    expect(ro.observed).toEqual([hint, intro]);
    // A face that was still loading when the measure ran lands, and the words above the wall take 24px less. A face
    // already loaded is not watched.
    expect(watchedLoaded).toBe(false);
    if (h.maps.desk.ratio === null) {
      // In one window the box follows its top in the task that landed it. The page is told its least height from where
      // the page starts, so the box follows its top in the very layout that moves the top: before anything has measured
      // again, its lower edge is where it was.
      expect(told, h.name).toBeDefined();
      top = 220;
      expect(made()).toBeCloseTo(want(220), 6);
      expect(top + made()).toBeCloseTo(244 + want(244), 6);
      land();
      await Promise.resolve();
      expect(pageProps[PAGE_MIN_VAR]).toBe(told);
      expect(made()).toBeCloseTo(want(220), 6);
      // Anything else above changes height: the box holds, and the observer's refit leaves the page's height as it was.
      top = 232;
      expect(top + made()).toBeCloseTo(244 + want(244), 6);
      ro.cb();
      expect(made()).toBeCloseTo(want(232), 6);
      top = 220;
      ro.cb();
      expect(made()).toBeCloseTo(want(220), 6);
      expect(want(220) - want(244)).toBeCloseTo(24, 6);
    } else {
      // A wall that scrolls has a height of its own, from its width: the top moves and the box keeps its size, through
      // the font landing and every refit, and no page rule is ever written that could stretch it.
      expect(told, h.name).toBeUndefined();
      expect(parseFloat(number!), h.name).toBeCloseTo(want(244), 6);
      expect(want(220), h.name).toBe(want(244));
      top = 220;
      expect(made(), h.name).toBeCloseTo(want(244), 6);
      land();
      await Promise.resolve();
      expect(written.height, h.name).toBe(number);
      top = 232;
      ro.cb();
      expect(written.height, h.name).toBe(number);
      expect(pageProps[PAGE_MIN_VAR], h.name).toBeUndefined();
    }
    // Once the engine is live the inline script stands down.
    attrs['data-lw-live'] = '';
    win.innerHeight = 700;
    top = 200;
    ro.cb();
    expect(pageProps[PAGE_MIN_VAR]).toBe(told);
    expect(written.height, h.name).toBe(number === undefined ? '' : number);
    expect(ro.off).toBe(true);
  }

  it('follows the wall top when a web font lands or what sits above it changes height before the engine arrives, then stands down', async () => {
    // in one window and scrolling: the synthetic Labs always, and the real one in whichever it hangs today
    for (const h of HANGS) await lateFont(h);
  });

  it('does nothing in the list view or with no view chosen', () => {
    for (const view of ['list', null]) {
      const got = reserve({ view, windowWidth: 1440, windowHeight: 900, wallTop: 220, wallWidth: 1440 });
      expect(got.written).toEqual({});
      expect(got.pageProps).toEqual({});
    }
  });
});

describe('the framed tiles held before the engine arrives', () => {
  interface Fake {
    tag: string; className: string; textContent: string; innerHTML: string; attrs: Record<string, string>;
    style: Record<string, string> & { setProperty(k: string, v: string): void }; children: Fake[];
    appendChild(c: Fake): Fake; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null;
  }
  const fake = (tag: string): Fake => {
    const f: Fake = {
      tag, className: '', textContent: '', innerHTML: '', attrs: {}, children: [],
      style: { setProperty(k: string, v: string) { (this as Record<string, string>)[k] = v; } } as Fake['style'],
      appendChild(c) { f.children.push(c); return c; },
      setAttribute(k, v) { f.attrs[k] = v; },
      getAttribute(k) { return k in f.attrs ? f.attrs[k]! : null; },
    };
    return f;
  };
  const KINDS: Record<string, string> = { experiment: 'Experiment', study: 'Study' };
  const rowsFor = (ids: string[]) => ids.map((id, i) => ({ id, designation: 'BDL-' + String(i + 1).padStart(3, '0'), title: 'Piece ' + id, kindLabel: KINDS[i % 2 ? 'study' : 'experiment'] }));

  type Listener = (ev: unknown) => void;
  type FakeWall = Fake & {
    parentElement: unknown; clientWidth: number; getBoundingClientRect(): { top: number };
    listeners: Record<string, Listener[]>; addEventListener(t: string, fn: Listener): void;
    hasAttribute(n: string): boolean; removeAttribute(n: string): void;
  };

  function hang(ids: string[], windowWidth: number, windowHeight: number, wallTop: number, wallWidth: number, maps: WallMaps = MAPS) {
    const wall = fake('div') as FakeWall;
    const pageProps: Record<string, string> = {};
    wall.parentElement = {
      getBoundingClientRect: () => ({ left: 0, top: 100 }),
      style: { setProperty: (k: string, v: string) => { pageProps[k] = v; }, removeProperty: (k: string) => { delete pageProps[k]; } },
    };
    wall.clientWidth = wallWidth;
    wall.getBoundingClientRect = () => ({ top: wallTop });
    wall.listeners = {};
    wall.addEventListener = (t, fn) => { (wall.listeners[t] ??= []).push(fn); };
    wall.hasAttribute = (n) => n in wall.attrs;
    wall.removeAttribute = (n) => { delete wall.attrs[n]; };
    const data = { textContent: JSON.stringify(rowsFor(ids)) };
    const doc = {
      querySelector: (q: string) => (q === '[data-lw="wall"]' ? wall : q === '[data-lw="data"]' ? data : q === HANG_SELECTOR ? hangBlock(maps) : null),
      createElement: (t: string) => fake(t),
      documentElement: { getAttribute: () => 'wall' },
    };
    const win = { innerWidth: windowWidth, innerHeight: windowHeight, scrollY: 0 };
    new Function('document', 'window', 'getComputedStyle', RESERVE_INLINE)(doc, win, () => ({ paddingLeft: '0px', paddingBottom: '0px', borderBottomWidth: '0px' }));
    const wallHeight = () => cssHeight(wall.style as unknown as { height?: string; minHeight?: string }, pageProps, wallTop, 100);
    return { wall, tiles: wall.children, wallHeight, pageProps };
  }
  const px = (v: string | undefined) => parseFloat(v ?? 'NaN');

  it('hangs a framed, captioned tile in the cell layoutWall gives each piece, desktop, tablet and phone, a scrollbar or not, in one window or scrolling', () => {
    for (const h of HANGS) for (const [ww, wh] of [[1920, 1080], [1440, 900], [1100, 800], [1099, 800], [1024, 768], [820, 1180], [768, 1024], [720, 900], [719, 900], [430, 932], [390, 844], [360, 640]] as const) {
      const wall = Math.min(ww, WALL_MAX);
      const { wallHeight, tiles } = hang(h.ids, ww, wh, 220, wall, h.maps);
      const L = layoutWall(h.ids, { width: wall, viewportWidth: ww, viewportHeight: wh, topHeight: 220 }, h.maps);
      expect(tiles, `${ww}, ${h.name}`).toHaveLength(h.ids.length);
      expect(wallHeight(), `${ww} height`).toBeCloseTo(L.height, 6);
      for (const t of tiles) {
        const id = t.attrs[TILE_ATTR]!;
        const r = L.rects[id]!;
        expect(px(t.style.left), `${id} x at ${ww}`).toBeCloseTo(r.x, 1);
        expect(px(t.style.top), `${id} y at ${ww}`).toBeCloseTo(r.y, 1);
        expect(px(t.style.width), `${id} w at ${ww}`).toBeCloseTo(r.w, 1);
        expect(px(t.style.height), `${id} h at ${ww}`).toBeCloseTo(r.h, 1);
        const [face, cap] = t.children;
        expect(px(face!.style.height)).toBeCloseTo(Math.max(1, r.h - TILE_CAP), 1);
        expect(t.className.includes('lw-xs'), `xs ${id} ${ww}`).toBe(r.w < XS_BELOW);
        expect(t.className.includes('lw-sm'), `sm ${id} ${ww}`).toBe(r.w < SM_BELOW);
        // keyboard-reachable and named as the engine will name it, before the engine is there
        expect(t.attrs.role, `role ${id}`).toBe('button');
        expect(t.attrs.tabindex, `tabindex ${id}`).toBe('0');
        const [d, title, kind] = cap!.children;
        expect(d!.textContent).toMatch(/^BDL-[0-9]{3}$/);
        expect(title!.textContent).toBe('Piece ' + id);
        expect(['Experiment', 'Study']).toContain(kind!.textContent);
      }
    }
  });

  it('fades the tiles in outward from where the reveal starts, and gives each miniature its rest frame as a picture from the first paint', () => {
    for (const h of HANGS) for (const [ww, wh, kind] of [[1440, 900, 'desk'], [820, 1180, 'tablet'], [390, 844, 'phone']] as const) {
      const wall = Math.min(ww, WALL_MAX);
      const { tiles } = hang(h.ids, ww, wh, 220, wall, h.maps);
      const L = layoutWall(h.ids, { width: wall, viewportWidth: ww, viewportHeight: wh, topHeight: 220 }, h.maps);
      const steps = tiles.map((t) => Number(t.style['--i']));
      expect([...steps].sort((a, b) => a - b), `${ww} steps, ${h.name}`).toEqual(h.ids.map((_, i) => i));
      const at = revealStart({ cw: wall, ch: L.height, top: 220, vh: wh }, kind === 'phone');
      const want = revealSteps(L.rects, at);
      for (const t of tiles) expect(Number(t.style['--i']), `${t.attrs[TILE_ATTR]} at ${ww}`).toBe(want[t.attrs[TILE_ATTR]!]);
      for (const t of tiles) {
        const id = t.attrs[TILE_ATTR]!;
        const img = t.children[0]!.children.find((c) => c.className === 'lw-poster') as (Fake & { src?: string }) | undefined;
        // a piece with no miniature yet has no rest frame to show: its still fades in when the engine has it
        expect(img?.src, `${id} poster at ${ww}`).toBe(MINI_IDS.includes(id as never) ? posterSrc(id, 'dark', kind) : undefined);
      }
    }
  });

  it('hangs a frame for a piece the maps do not hold without placing it, and moves nothing else', () => {
    const ids = [...IDS, 'bdl-901'];
    const { wallHeight, tiles } = hang(ids, 1440, 900, 220, 1440);
    const L = layoutWall(IDS, { width: 1440, viewportWidth: 1440, viewportHeight: 900, topHeight: 220 });
    expect(wallHeight()).toBeCloseTo(L.height, 6);
    const stray = tiles.find((t) => t.attrs[TILE_ATTR] === 'bdl-901')!;
    expect(stray.style.left).toBeUndefined();
  });

  it('hangs nothing for data it cannot read, and still sizes the box, in one window or scrolling', () => {
    for (const h of HANGS) {
      const { wallHeight, tiles } = hang([], 1440, 900, 220, 1440, h.maps);
      expect(tiles, h.name).toHaveLength(0);
      const want = layoutWall(h.ids, { width: 1440, viewportWidth: 1440, viewportHeight: 900, topHeight: 220 }, h.maps).height;
      expect(wallHeight(), h.name).toBeCloseTo(h.maps.desk.ratio === null ? 900 - 220 : want, 6);
      expect(wallHeight(), h.name).toBeCloseTo(want, 6);
    }
  });

  it('remembers the last click, Enter or Space on a framed tile until the engine is live, then stands down', () => {
    const { wall, tiles } = hang(IDS, 1440, 900, 220, 1440);
    const [a, b] = [tiles[0]!, tiles[1]!];
    for (const t of tiles) (t as Fake & { closest(s: string): Fake | null }).closest = (s) => (s === `[${TILE_ATTR}]` ? t : null);
    const ev = (target: Fake, key?: string) => {
      const e = { target, key, prevented: false, preventDefault() { e.prevented = true; } };
      return e;
    };
    const fire = (type: string, e: ReturnType<typeof ev>) => (wall.listeners[type] ?? []).forEach((fn) => fn(e));
    expect(wall.attrs[EARLY_ATTR]).toBeUndefined();
    fire('click', ev(a));
    expect(wall.attrs[EARLY_ATTR]).toBe(a.attrs[TILE_ATTR]);
    // the last one wins
    const enter = ev(b, 'Enter');
    fire('keydown', enter);
    expect(wall.attrs[EARLY_ATTR]).toBe(b.attrs[TILE_ATTR]);
    expect(enter.prevented).toBe(true);
    const space = ev(a, ' ');
    fire('keydown', space);
    expect(wall.attrs[EARLY_ATTR]).toBe(a.attrs[TILE_ATTR]);
    expect(space.prevented).toBe(true);
    // other keys and clicks off a tile are not clicks
    const tab = ev(b, 'Tab');
    fire('keydown', tab);
    expect(wall.attrs[EARLY_ATTR]).toBe(a.attrs[TILE_ATTR]);
    expect(tab.prevented).toBe(false);
    fire('click', ev(wall));
    expect(wall.attrs[EARLY_ATTR]).toBe(a.attrs[TILE_ATTR]);
    // once the engine is live it has its own handlers: nothing is remembered, nothing doubled
    delete wall.attrs[EARLY_ATTR];
    wall.attrs['data-lw-live'] = '';
    fire('click', ev(b));
    const live = ev(b, 'Enter');
    fire('keydown', live);
    expect(wall.attrs[EARLY_ATTR]).toBeUndefined();
    expect(live.prevented).toBe(false);
  });

  it('gives each tile the same caption size classes the engine gives it, at every width, and the engine reads them from the same place', () => {
    expect(sizeClass(XS_BELOW - 0.01)).toEqual({ xs: true, sm: true });
    expect(sizeClass(XS_BELOW)).toEqual({ xs: false, sm: true });
    expect(sizeClass(SM_BELOW - 0.01)).toEqual({ xs: false, sm: true });
    expect(sizeClass(SM_BELOW)).toEqual({ xs: false, sm: false });
    const seen = new Set<string>();
    for (let ww = 320; ww <= 1920; ww += 13) {
      const { tiles } = hang(IDS, ww, 900, 220, ww);
      const L = layoutWall(IDS, { width: ww, viewportWidth: ww, viewportHeight: 900, topHeight: 220 });
      for (const t of tiles) {
        const want = sizeClass(L.rects[t.attrs[TILE_ATTR]!]!.w);
        expect(t.className.includes('lw-xs'), `xs ${t.attrs[TILE_ATTR]} at ${ww}`).toBe(want.xs);
        expect(t.className.includes('lw-sm'), `sm ${t.attrs[TILE_ATTR]} at ${ww}`).toBe(want.sm);
        seen.add(`${want.xs}/${want.sm}`);
      }
    }
    // the sweep crosses the SM_BELOW threshold, so it tests something (whether any tile of the hang reaches XS_BELOW
    // depends on the catalog: the classes are checked against sizeClass either way)
    expect([...seen]).toContain('false/false');
    expect([...seen]).toContain('false/true');
    // wall.ts keeps no thresholds of its own
    const engine = readFileSync(fileURLToPath(new URL('../src/lib/lab-wall/wall.ts', import.meta.url)), 'utf8');
    expect(engine).toMatch(/sizeClass\(/);
    expect(engine).not.toMatch(/\.w\s*<\s*(150|260)\b/);
  });
});

describe('the box held on every path into the wall view', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stage() {
    const listeners: Record<string, Array<() => void>> = {};
    const body = {};
    const intro = { previousElementSibling: null };
    const page = { previousElementSibling: null, parentElement: body };
    const wall = { parentElement: page, previousElementSibling: intro };
    const win = {
      addEventListener: (t: string, fn: () => void) => { (listeners[t] ??= []).push(fn); },
      removeEventListener: (t: string, fn: () => void) => { listeners[t] = (listeners[t] ?? []).filter((x) => x !== fn); },
    };
    type Face = { status: string; loaded: Promise<unknown>; land(): void };
    const face = (status: string): Face => {
      let land = () => {};
      const f: Face = { status, loaded: new Promise<void>((r) => { land = r; }), land: () => { f.status = 'loaded'; land(); } };
      return f;
    };
    const faces: Face[] = [];
    const fontEvents: Record<string, Array<() => void>> = {};
    const fonts = {
      forEach: (cb: (f: Face) => void) => faces.forEach(cb),
      addEventListener: (t: string, fn: () => void) => { (fontEvents[t] ??= []).push(fn); },
      removeEventListener: (t: string, fn: () => void) => { fontEvents[t] = (fontEvents[t] ?? []).filter((x) => x !== fn); },
    };
    const ros: Array<{ cb: () => void; observed: unknown[]; off: boolean }> = [];
    class FakeRO {
      rec: { cb: () => void; observed: unknown[]; off: boolean };
      constructor(cb: () => void) { this.rec = { cb, observed: [], off: false }; ros.push(this.rec); }
      observe(el: unknown) { this.rec.observed.push(el); }
      disconnect() { this.rec.off = true; }
    }
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', { body, fonts });
    vi.stubGlobal('ResizeObserver', FakeRO);
    return { wall, intro, listeners, faces, face, fontEvents, ros };
  }
  const settle = () => Promise.resolve().then(() => Promise.resolve());

  it('refits on a resize, on anything above the wall changing height, and in the task each loading font lands, including one that starts later', async () => {
    const s = stage();
    const loading = s.face('loading');
    const loaded = s.face('loaded');
    s.faces.push(loading, loaded);
    let n = 0;
    const stop = holdBox(s.wall as unknown as HTMLElement, () => { n++; });
    expect(s.ros).toHaveLength(1);
    expect(s.ros[0]!.observed).toEqual([s.intro]);
    s.listeners.resize![0]!();
    expect(n).toBe(1);
    s.ros[0]!.cb();
    expect(n).toBe(2);
    loading.land();
    await settle();
    expect(n).toBe(3);
    // a face that starts loading after the hold began is watched when the set says loading starts
    const later = s.face('loading');
    s.faces.push(later);
    s.fontEvents.loading!.forEach((fn) => fn());
    s.fontEvents.loading!.forEach((fn) => fn());
    later.land();
    await settle();
    expect(n).toBe(4);
    stop();
  });

  it('stands down entirely when told: no listener, no observer, and a font that lands later refits nothing', async () => {
    const s = stage();
    const loading = s.face('loading');
    s.faces.push(loading);
    let n = 0;
    const stop = holdBox(s.wall as unknown as HTMLElement, () => { n++; });
    stop();
    expect(s.listeners.resize).toEqual([]);
    expect(s.fontEvents.loading).toEqual([]);
    expect(s.ros[0]!.off).toBe(true);
    loading.land();
    await settle();
    expect(n).toBe(0);
  });
});
