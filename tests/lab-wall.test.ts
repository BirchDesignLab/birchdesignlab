import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  VIEW_KEY, inFilter, linkFromHash, pieceLinks, readFilter, readView, redirectInline, writeView,
} from '../src/lib/lab-wall/model';
import { SCHOOLS, SCHOOL_DIR, bestLines, coverRect, drawSchool, fit, per, wideShare } from '../src/lib/lab-wall/minis/shared';
import { existsSync } from 'node:fs';
import { revealSteps } from '../src/lib/lab-wall/layout';
import { MINI_IDS } from '../src/lib/lab-wall/minis';
import { POSTER_IDS, posterSrc } from '../src/lib/lab-wall/reserve';
import { detail as bayouDetail } from '../src/lib/lab-wall/minis/bdl-009';
import { detail as magnoliaDetail } from '../src/lib/lab-wall/minis/bdl-008';

const store = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k]! : null),
    setItem: (k: string, v: string) => { data[k] = v; },
  };
};

describe('the remembered view', () => {
  it('is the wall unless the visitor chose the list', () => {
    expect(readView(store())).toBe('wall');
    expect(readView(store({ [VIEW_KEY]: 'list' }))).toBe('list');
    expect(readView(store({ [VIEW_KEY]: 'wall' }))).toBe('wall');
    expect(readView(store({ [VIEW_KEY]: 'grid' }))).toBe('wall');
  });
  it('survives storage that throws or is missing', () => {
    expect(readView(null)).toBe('wall');
    expect(readView({ getItem: () => { throw new Error('blocked'); } })).toBe('wall');
    expect(() => writeView({ setItem: () => { throw new Error('blocked'); } }, 'list')).not.toThrow();
    expect(() => writeView(null, 'list')).not.toThrow();
  });
  it('writes under the key the page script reads', () => {
    const s = store();
    writeView(s, 'list');
    expect(s.data[VIEW_KEY]).toBe('list');
  });
});

describe('the filter', () => {
  it('reads what the list script writes, and anything else as all', () => {
    expect(readFilter('experiment')).toBe('experiment');
    expect(readFilter('study')).toBe('study');
    expect(readFilter('all')).toBe('all');
    expect(readFilter(undefined)).toBe('all');
    expect(readFilter('nonsense')).toBe('all');
  });
  it('lets a piece through when its set is the filter, or the filter is all', () => {
    expect(inFilter('study', 'all')).toBe(true);
    expect(inFilter('study', 'study')).toBe(true);
    expect(inFilter('study', 'experiment')).toBe(false);
    expect(inFilter('experiment', 'experiment')).toBe(true);
    expect(inFilter('experiment', 'study')).toBe(false);
  });
});

describe('an old link to a piece (/lab/#bdl-007)', () => {
  const links = pieceLinks([
    { id: 'bdl-012', href: '/lab/bdl-012' },
    { id: 'bdl-010', href: '/t/quiet/' },
    { id: 'bdl-003', href: null },
  ]);
  it('maps each piece with somewhere to go, by its id in lower case; a piece with no link is left out', () => {
    expect(links).toEqual({ 'bdl-012': '/lab/bdl-012', 'bdl-010': '/t/quiet/' });
    expect(pieceLinks([{ id: 'BDL-007', href: '/lab/bdl-007' }])).toEqual({ 'bdl-007': '/lab/bdl-007' });
  });
  it('goes to the piece its hash names, whatever the case, and through an escaped character', () => {
    expect(linkFromHash('#bdl-012', links)).toBe('/lab/bdl-012');
    expect(linkFromHash('#BDL-012', links)).toBe('/lab/bdl-012');
    expect(linkFromHash('#bdl-010', links)).toBe('/t/quiet/');
    expect(linkFromHash('#bdl%2D012', links)).toBe('/lab/bdl-012');
  });
  it('leaves the page alone for no hash, a hash for nothing here, a piece with no link, or a broken escape', () => {
    for (const h of ['', '#', '#nonsense', '#bdl-003', '#bdl-004', '#bdl-012/extra', '#%E0%A4%A', 'bdl-012', '#constructor', '#__proto__', '#toString']) {
      expect(linkFromHash(h, links), h).toBeNull();
    }
  });
  /** Runs the head script's text with a stand-in location; returns where it went, if anywhere. */
  const run = (hash: string): string | null => {
    let went: string | null = null;
    const location = { hash, replace: (u: string) => { went = u; } };
    new Function('location', redirectInline(links))(location);
    return went;
  };
  it('runs, as the head script, exactly what linkFromHash says, with location.replace', () => {
    for (const h of ['#bdl-012', '#BDL-012', '#Bdl-010', '#bdl%2D012', '', '#', '#nonsense', '#bdl-003', '#%E0%A4%A', '#constructor', '#__proto__']) {
      expect(run(h), h).toBe(linkFromHash(h, links));
    }
  });
  it('writes the links so no "<" can end the script block early', () => {
    const text = redirectInline({ 'bdl-x': '/lab/</script><b>' });
    expect(text).not.toContain('<');
    let went: string | null = null;
    new Function('location', text)({ hash: '#bdl-x', replace: (u: string) => { went = u; } });
    expect(went).toBe('/lab/</script><b>');
  });
});

describe('fitting a miniature\'s type to its box', () => {
  // A stand-in for a 2D context: every glyph is half the font size wide, the font size is read from the font string.
  const ctx = () => {
    const c = { font: '', letterSpacing: '0px', measureText: (s: string) => ({ width: s.length * 0.5 * parseFloat(/(\d+(?:\.\d+)?)px/.exec(c.font)![1]!) }) };
    return c as unknown as CanvasRenderingContext2D;
  };
  const font = (s: number) => `${s}px Test`;
  it('measures a text per pixel of size, and sets the size that just fits a width', () => {
    expect(per(ctx(), 'abcd', font)).toBeCloseTo(2, 5);
    expect(fit(ctx(), ['abcd'], font, 100, 999)).toBeCloseTo(50, 5);
  });
  it('never sets type above its cap, and fits the widest line', () => {
    expect(fit(ctx(), ['abcd'], font, 100, 20)).toBe(20);
    expect(fit(ctx(), ['ab', 'abcdef'], font, 60, 999)).toBeCloseTo(20, 5);
  });
  it('picks the line breaks that set the biggest type, fewer lines on a tie', () => {
    const opts = [['abcdefgh'], ['abcd', 'efgh'], ['ab', 'cd', 'ef', 'gh']];
    // wide and short: one line is as big as the height allows
    expect(bestLines(ctx(), opts, font, 400, 30, 30).lines).toHaveLength(1);
    // narrow and tall: the width rules out one line, more lines win
    const tall = bestLines(ctx(), opts, font, 40, 400, 400);
    expect(tall.lines.length).toBeGreaterThan(1);
    expect(tall.size).toBeGreaterThan(fit(ctx(), opts[0]!, font, 40, 400));
    // a tie between a one-line and a two-line break goes to the one line
    expect(bestLines(ctx(), [['abcd'], ['ab', 'cd']], font, 400, 400, 20).lines).toHaveLength(1);
  });
});

describe('the wall at rest', () => {
  it('reveals tiles nearest the start of the reveal first', () => {
    const steps = revealSteps({ a: { x: 0, y: 0, w: 10, h: 10 }, b: { x: 100, y: 0, w: 10, h: 10 }, c: { x: 40, y: 0, w: 10, h: 10 } }, { x: 105, y: 5 });
    expect(steps).toEqual({ b: 0, c: 1, a: 2 });
  });
  it('rests the menu and the price cards on whole rows: the heading whole above them, or left out whole', () => {
    const fake = { font: '', letterSpacing: '0px', measureText: (t: string) => ({ width: t.length * parseFloat(fake.font) * 0.5 }) };
    const c = fake as unknown as CanvasRenderingContext2D;
    for (const [name, d] of [['bayou', bayouDetail], ['magnolia', magnoliaDetail]] as const) {
      for (const W of [180, 240, 300, 380]) {
        const tall = d.rest!(c, W, 2000), short = d.rest!(c, W, 90);
        expect(tall, `${name} ${W} tall`).toBe(0);
        // a heading is at most 13 * 1.15 or 1.5 high with its baseline at most pad + 13 * 1.2: the rest line sits below all of it
        expect(short, `${name} ${W} short`).toBeGreaterThan(Math.round(W * 0.055) + 13 * 1.2 + 4);
        expect(short, `${name} ${W} short is inside the strip`).toBeLessThan(d.height(c, W, 90));
      }
    }
  });
  it('has a rest frame for every miniature', async () => {
    for (const id of MINI_IDS) {
      const m = (await import(`../src/lib/lab-wall/minis/${id}.ts`)) as { default: unknown };
      expect(typeof m.default, id).toBe('function');
    }
    expect(POSTER_IDS).toEqual([...MINI_IDS]);
    expect(posterSrc('bdl-010', 'dark', 'desk')).toBe('/lab-wall/posters/bdl-010-dark-desk.webp');
  });
});

describe('waking a tile from its rest frame', () => {
  /** A 2D context that draws nothing and records what would have been drawn: each text, and how many path points. */
  const recorder = () => {
    const log = { text: [] as string[], points: 0 };
    const state: Record<string | symbol, unknown> = {};
    const c = new Proxy(state, {
      get(_o, k) {
        if (k in state) return state[k];
        if (k === 'fillText') return (s: string) => { log.text.push(s); };
        if (k === 'lineTo' || k === 'moveTo') return () => { log.points++; };
        if (k === 'measureText') return (s: string) => ({ width: s.length * 6 });
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
        return () => undefined;
      },
      set(_o, k, v) { state[k] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    return { c, log };
  };
  // the pieces whose enter() replays a cycle: a hover from rest must not wipe what the rest frame shows
  for (const id of ['bdl-005', 'bdl-013']) {
    it(`${id}: the first frames after a hover from rest draw everything the rest frame drew`, async () => {
      const m = (await import(`../src/lib/lab-wall/minis/${id}.ts`)) as { default: (env: { img: () => null }) => import('../src/lib/lab-wall/types').Mini };
      for (const [w, h] of [[460, 300], [300, 200], [720, 420]] as const) {
        const mini = m.default({ img: () => null });
        mini.resize(w, h, 1);
        const t = mini.rest?.('desktop') ?? 0;
        const p = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 0 };
        const rest = recorder();
        mini.draw(rest.c, t, 0, p);
        mini.enter?.(p, t);
        for (let k = 1; k <= 6; k++) {
          const next = recorder();
          mini.draw(next.c, t + k / 60, 1 / 60, p);
          expect(next.log.text, `${id} ${w}x${h} frame ${k}`).toEqual(rest.log.text);
          expect(next.log.points, `${id} ${w}x${h} frame ${k}`).toBe(rest.log.points);
        }
      }
    });
  }
});

describe('the wall has no lamp (lab-wall.css)', () => {
  const css = readFileSync(join(__dirname, '..', 'src', 'styles', 'lab-wall.css'), 'utf8');

  it('has no lamp, pool, cast, lift or bulb rules, no dusk, no rim and no blend mode', () => {
    expect(css).not.toMatch(/lw-lamp|lw-pool|lw-glide|lw-cast|lw-lift|lw-bulb|data-lab-lamp/);
    expect(css).not.toMatch(/lw-dusk/);
    expect(css).not.toMatch(/lw-rim/);
    expect(css).not.toMatch(/mix-blend-mode/);
  });
  it('keeps the light scheme standing tile shadow whole (no lamped variant takes it away)', () => {
    expect(css).toMatch(/:root\[data-scheme='light'\] \.lw-tile \{ box-shadow: 0 14px 26px -18px/);
    expect(css).not.toMatch(/lw-lamped/);
  });
  it('fades the wall colour out at the capped wall edges, only where the wall is capped', () => {
    expect(css).toMatch(/@media \(min-width: 1521px\)[^{]*\{[^}]*--lw-fade: clamp\(0px, calc\(\(100vw - 1520px\) \* 100\), 180px\)/);
    expect(css).toMatch(/\.lw-wall::before \{[^}]*mask-image: linear-gradient\(90deg, transparent 0, #000 var\(--lw-fade\)/);
  });
  it('still defines --lw-glow, the colour of the List lit Portal card', () => {
    expect(css).toMatch(/:root \{ --lw-glow: 255 222 160; \}/);
  });
});

describe('the six styles as pictures of their real pages', () => {
  it('has a wide and a tall picture on disk for every style', () => {
    expect(SCHOOLS).toHaveLength(6);
    for (const s of SCHOOLS) for (const kind of ['wide', 'tall']) expect(existsSync('public' + SCHOOL_DIR + s.slug + '-' + kind + '.webp'), s.slug + '-' + kind).toBe(true);
  });
  it('crops a picture to cover the box, on the focus, never past an edge', () => {
    // a 2:1 box from a 960x540 picture: full width, 480 tall, centred on the focus
    expect(coverRect(960, 540, 200, 100, { x: 0.5, y: 0.5 })).toEqual([0, 30, 960, 480]);
    // a focus near the top is held at the edge
    expect(coverRect(960, 540, 200, 100, { x: 0.5, y: 0 })).toEqual([0, 0, 960, 480]);
    // a narrow box: full height, a strip of the width
    const [sx, sy, sw, sh] = coverRect(520, 967, 50, 967, { x: 1, y: 0.5 });
    expect([sy, sh]).toEqual([0, 967]);
    expect(sx + sw).toBeCloseTo(520, 5);
  });
  it('shows the tall picture in a tall or square box, the wide one in a wide box, and crosses between', () => {
    expect(wideShare(100, 200)).toBe(0);
    expect(wideShare(100, 100)).toBe(0);
    expect(wideShare(270, 100)).toBe(1);
    const mid = wideShare(140, 100);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
  it('draws the ground until the picture is here, then the picture the box calls for', () => {
    const calls: string[] = [];
    const c = { fillStyle: '', globalAlpha: 1, fillRect: () => calls.push('ground'), drawImage: () => calls.push('picture') } as unknown as CanvasRenderingContext2D;
    const asked: string[] = [];
    drawSchool({ img: () => null, pic: (src) => { asked.push(src); return null; } }, 0, c, 300, 100);
    expect(calls).toEqual(['ground']);
    expect(asked).toEqual([SCHOOL_DIR + 'bauhaus-wide.webp']);
    const im = { naturalWidth: 520, naturalHeight: 967 } as HTMLImageElement;
    drawSchool({ img: () => null, pic: () => im }, 0, c, 100, 300);
    expect(calls).toEqual(['ground', 'ground', 'picture']);
  });
});
