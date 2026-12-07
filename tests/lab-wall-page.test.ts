import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MiniEnv, Pointer } from '../src/lib/lab-wall/types';
import styleguide from '../src/lib/lab-wall/minis/bdl-002';
import { MINI_IDS, loadMini } from '../src/lib/lab-wall/minis';

const read = (...p: string[]): string => readFileSync(join(__dirname, '..', ...p), 'utf8');

type Call = { n: string; a: unknown[] };
/** A drawing context that records every call and answers measureText, so a miniature can draw with no canvas. */
function recorder(): { c: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = {};
  const c = new Proxy({}, {
    get(_t, k: string) {
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 7 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() { /* none */ } });
      if (k in state) return state[k];
      return (...a: unknown[]) => { calls.push({ n: k, a }); };
    },
    set(_t, k: string, v) { state[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { c, calls };
}
const still: Pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 0 };
const env: MiniEnv = { img: () => null, pic: () => null };

describe('a tile goes straight to its piece: no card opens over the wall (LabWall.astro, lab-wall.css, wall.ts)', () => {
  const page = read('src', 'components', 'LabWall.astro');
  const css = read('src', 'styles', 'lab-wall.css');
  const engine = read('src', 'lib', 'lab-wall', 'wall.ts');
  const boot = read('src', 'lib', 'lab-wall', 'boot.ts');
  it('renders no door, scrim, chip, thumb bar or words bar', () => {
    for (const hook of ['door', 'scrim', 'chip', 'thumb', 'peek', 'bar', 'back', 'prev', 'next', 'count', 'visit', 'talk']) {
      expect(page, hook).not.toContain(`data-lw="${hook}"`);
    }
  });
  it('keeps no style for them, nor for a piece in flight or the page held still under one', () => {
    expect(css).not.toMatch(/\.lw-(door|scrim|chip|thumb|peek|bar|back|arrow|count|visit|talk|ghost|open|fly|flying|shot|keys)\b/);
    expect(css).not.toMatch(/lw-locked|--lw-in-/);
  });
  it('keeps no history of its own: an old link is the head script\'s (src/pages/lab/index.astro), and a click is the link\'s', () => {
    for (const src of [engine, boot]) {
      expect(src).not.toMatch(/pushState|replaceState|popstate|hashchange|lwOpen|data-lw-early/);
    }
    const lab = read('src', 'pages', 'lab', 'index.astro');
    expect(lab).toMatch(/redirectInline\(pieceLinks\(/);
    expect(lab).toMatch(/specimenLink\(entry\)\.href/);
  });
  it('keeps the tile looking like a tile: the wall\'s own colours, no underline, no dimming when pressed', () => {
    expect(css).toMatch(/\.lw-tile \{[^}]*color: inherit; text-decoration: none;/);
    expect(css).toMatch(/a\.lw-tile:active \{ opacity: 1; \}/);
  });
  it('keeps the hint over the wall', () => {
    expect(page).toContain('Move across it. Click one to open it.');
    expect(page).toContain('Scroll the wall. Tap one to open it.');
  });
  it('ships no captured site pages: only the open piece drew them', () => {
    expect(existsSync(join(__dirname, '..', 'src', 'lib', 'lab-wall', 'captures.ts'))).toBe(false);
    expect(existsSync(join(__dirname, '..', 'public', 'lab-wall', 'captures'))).toBe(false);
  });
  it('loads each miniature as a drawing alone: no "try it" line, no chip placement', async () => {
    for (const id of MINI_IDS) {
      const m = await loadMini(id);
      expect(Object.keys(m!), id).toEqual(['factory']);
    }
  });
});

describe('the miniatures draw the tile they are in', () => {
  it('The Styleguide: the rows start at the left margin', () => {
    const m = styleguide(env);
    m.resize(400, 300, 1);
    const { c, calls } = recorder();
    m.draw(c, 0, 0.016, still);
    const first = calls.filter((x) => x.n === 'roundRect').map((x) => (x.a as number[]).slice(0, 4))[0]!;
    expect(first[0]).toBeCloseTo(Math.max(8, 400 * 0.06), 5);
  });
});

describe('the wall page (lab-wall.css, LabWall.astro)', () => {
  const css = read('src', 'styles', 'lab-wall.css');
  const page = read('src', 'components', 'LabWall.astro');
  it('plays the tiles\' entrance once: after the List has shown, the wall has no entrance', () => {
    expect(css).toMatch(/\.lw-wall\.lw-seen \.lw-tile \{ animation: none; \}/);
    expect(page).toMatch(/classList\.add\('lw-seen'\)/);
  });
  it('narrows the view switch under 360 so the headline and the switch never meet', () => {
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.lw-toggle button \{ min-width: 60px; padding: 0 12px; \}/);
  });
  it('keeps the site header on one line on /lab/ under 480px, from the lab sheet and keyed on the lab zone, and edits no header component (task 144)', () => {
    const block = css.slice(css.indexOf('@media (max-width: 479px)'));
    expect(block).toMatch(/html\[data-zone='lab'\] header \.bar nav \{ display: flex; flex-wrap: nowrap;/);
    // the links keep 14px type and get a 44px hit height from padding; the wordmark wraps to the kit's two lines (no rule makes it one)
    expect(block).toMatch(/header \.bar nav a \{[^}]*min-height: 44px;[^}]*font-size: 14px;/);
    expect(block).not.toMatch(/\.wm-line:first-child \{ display: inline; \}/);
    // under 360 the links take a line of their own rather than shrink
    expect(block).toMatch(/@media \(max-width: 359px\) \{[^}]*header \.wrap\.bar \{ flex-wrap: wrap;/);
  });
});
