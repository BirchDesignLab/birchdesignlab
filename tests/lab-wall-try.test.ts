import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHIP_LANE, INSET_GAP, STILL_HINT, chipLine, chipSpot, chipVerb } from '../src/lib/lab-wall/wall';
import { NO_INSET } from '../src/lib/lab-wall/types';
import type { Inset, Mini, MiniEnv, Pointer } from '../src/lib/lab-wall/types';
import { framed } from '../src/lib/lab-wall/minis/shared';
import styleguide from '../src/lib/lab-wall/minis/bdl-002';
import cheer from '../src/lib/lab-wall/minis/bdl-005';
import portal from '../src/lib/lab-wall/minis/bdl-010';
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
const env: MiniEnv = { img: () => null };
const ROOM: Inset = { top: 72, right: 86, bottom: INSET_GAP + CHIP_LANE, left: 86 };

describe('the chip says what to do', () => {
  it('is the hint as a short line, in sentence case, for a mouse and for a finger', () => {
    expect(chipLine('Move to turn it', false)).toBe('Move to turn it');
    expect(chipLine('Move to turn it', true)).toBe('Drag to turn it');
    expect(chipLine('Touch a node', false)).toBe('Click a node');
    expect(chipLine('Touch a node', true)).toBe('Touch a node');
  });
  it('has no line for a piece with no hint', () => {
    expect(chipLine(null, false)).toBeNull();
    expect(chipLine('', true)).toBeNull();
  });
  it('speaks to every piece that has a miniature, in plain words with no dash', async () => {
    for (const id of MINI_IDS) {
      const m = await loadMini(id);
      expect(m, id).not.toBeNull();
      for (const touch of [false, true]) {
        const line = chipLine(m!.hint, touch)!;
        expect(line.length, id).toBeGreaterThan(7);
        expect(line, id).toMatch(/^[A-Z]/);
        expect(line, id).not.toMatch(/[–—]|:/);
      }
    }
  });
  it('points a still into the live page, with no dash', () => {
    expect(STILL_HINT).toBe('Visit it to try it live');
    expect(STILL_HINT).not.toMatch(/[–—]/);
  });
});

describe('what a visitor does to make the chip go', () => {
  it('presses a piece that is clicked or touched, and moves over the rest', () => {
    for (const l of ['Click to regrow', 'Touch to replay', 'Click a node', 'Click a line', 'Touch a node']) expect(chipVerb(l)).toBe('press');
    for (const l of ['Move to restyle', 'Drag to restyle', 'Move to cross styles', 'Drag to widen']) expect(chipVerb(l)).toBe('move');
    expect(chipVerb(null)).toBe('move');
    expect(chipVerb('Clickable')).toBe('move');
  });
});

describe('where the chip sits', () => {
  const w = 1440, h = 810, cw = 180, ch = 40;
  it('is centred in the strip at the foot of the piece, below the room a piece keeps its content in', () => {
    const at = chipSpot(w, h, ROOM, null, cw, ch);
    expect(at.x).toBe(720);
    expect(at.y + ch / 2).toBe(h - 14);
    // the strip is the room's own: the chip's top edge is under the room's foot
    expect(at.y - ch / 2).toBeGreaterThanOrEqual(h - ROOM.bottom);
  });
  it('keeps the strip clear of the room: the room is the foot gap plus the chip lane', () => {
    expect(ROOM.bottom).toBe(60);
    expect(CHIP_LANE).toBeGreaterThanOrEqual(40 + 8);
  });
  it('sits where a piece that asks says, in the room', () => {
    const at = chipSpot(w, h, ROOM, { x: 0.25, y: 0.5 }, cw, ch);
    expect(at.x).toBeCloseTo(ROOM.left + (w - ROOM.left - ROOM.right) * 0.25, 5);
    expect(at.y).toBeCloseTo(ROOM.top + (h - ROOM.top - ROOM.bottom) * 0.5, 5);
  });
  it('is held whole inside the piece, between the arrows, at every corner of the share', () => {
    for (const x of [0, 1]) for (const y of [0, 1]) {
      const at = chipSpot(w, h, ROOM, { x, y }, cw, ch);
      expect(at.x - cw / 2).toBeGreaterThanOrEqual(ROOM.left);
      expect(at.x + cw / 2).toBeLessThanOrEqual(w - ROOM.right);
      expect(at.y - ch / 2).toBeGreaterThanOrEqual(ROOM.top);
      expect(at.y + ch / 2).toBeLessThanOrEqual(h - 14);
    }
  });
  it("a room too narrow for it holds it at the room's left edge", () => {
    const at = chipSpot(200, 120, { top: 62, right: 12, bottom: 60, left: 12 }, null, 300, 40);
    expect(at.x).toBe(12 + 150);
  });
  it('a gap of 12px stands between a control and the room', () => {
    expect(INSET_GAP).toBe(12);
  });
});

describe('a composition that keeps inside the room the controls leave (framed)', () => {
  /** A miniature that records what it was sized to and what it was asked to draw at. */
  function probe(): { make: () => Mini; seen: { size: number[]; ptr: Pointer[]; draws: number; entered: Pointer[] } } {
    const seen = { size: [] as number[], ptr: [] as Pointer[], draws: 0, entered: [] as Pointer[] };
    const make = (): Mini => ({
      t0: 3,
      resize(w, h, dpr) { seen.size.push(w, h, dpr); },
      draw(_c, _t, _dt, p) { seen.draws++; seen.ptr.push({ ...p }); },
      enter(p) { seen.entered.push({ ...p }); },
      rest() { return 7; },
    });
    return { make, seen };
  }
  it('is the inner miniature, as it was, on the wall (no inset)', () => {
    const { make, seen } = probe();
    const m = framed(make)(env);
    m.resize(300, 200, 2);
    expect(seen.size).toEqual([300, 200, 2]);
    const { c, calls } = recorder();
    m.draw(c, 1, 0.016, still);
    expect(seen.draws).toBe(1);
    expect(seen.ptr[0]).toEqual(still);
    expect(calls.map((x) => x.n)).not.toContain('clip');
    expect(m.t0).toBe(3);
    expect(m.rest!('desktop')).toBe(7);
  });
  it('sizes the inner miniature to the room and draws it clipped to the room, open', () => {
    const { make, seen } = probe();
    const m = framed(make)(env);
    m.resize(1440, 810, 1, ROOM);
    expect(seen.size).toEqual([1440 - 172, 810 - 72 - 60, 1]);
    const { c, calls } = recorder();
    m.draw(c, 1, 0.016, still);
    const names = calls.map((x) => x.n);
    expect(names).toContain('clip');
    expect(names).toContain('translate');
    expect(calls.find((x) => x.n === 'translate')!.a).toEqual([86, 72]);
    const rect = calls.find((x) => x.n === 'roundRect')!.a as number[];
    expect(rect.slice(0, 4)).toEqual([86, 72, 1268, 678]);
  });
  it('hands the pointer to the inner miniature as a share of the room', () => {
    const { make, seen } = probe();
    const m = framed(make)(env);
    m.resize(1000, 800, 1, { top: 100, right: 100, bottom: 100, left: 100 });
    const { c } = recorder();
    // the middle of the piece is the middle of the room; the room's own corner is 0,0
    m.draw(c, 1, 0.016, { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 1 });
    expect(seen.ptr[0]!.x).toBeCloseTo(0.5, 5);
    expect(seen.ptr[0]!.y).toBeCloseTo(0.5, 5);
    m.draw(c, 1, 0.016, { x: 0.1, y: 0.125, tx: 0.1, ty: 0.125, a: 1 });
    expect(seen.ptr[1]!.x).toBeCloseTo(0, 5);
    expect(seen.ptr[1]!.y).toBeCloseTo(0, 5);
    // a pointer in a margin is held at the room's edge, never outside it
    m.draw(c, 1, 0.016, { x: 0.02, y: 0.98, tx: 0.02, ty: 0.98, a: 1 });
    expect(seen.ptr[2]!.x).toBe(0);
    expect(seen.ptr[2]!.y).toBe(1);
    m.enter!({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 1 }, 2);
    expect(seen.entered[0]!.x).toBeCloseTo(0.5, 5);
  });
});

/** Every box a miniature draws as a rounded rectangle, in the order drawn. */
const boxesOf = (calls: Call[]): number[][] => calls.filter((x) => x.n === 'roundRect').map((x) => (x.a as number[]).slice(0, 4));

describe('the miniatures that draw their own cards keep to the room', () => {
  const W = 1440, H = 810;
  const within = (b: number[], room: Inset): boolean => b[0]! >= room.left - 0.5 && b[0]! + b[2]! <= W - room.right + 0.5 && b[1]! >= room.top - 0.5 && b[1]! + b[3]! <= H - room.bottom + 0.5;
  it('The Styleguide: its rows, billboard and swatches sit in the room, not under Back or the arrows', () => {
    const m = styleguide(env);
    m.resize(W, H, 1, ROOM);
    const { c, calls } = recorder();
    m.draw(c, 0, 0.016, still);
    const boxes = boxesOf(calls);
    expect(boxes.length).toBeGreaterThan(6);
    for (const b of boxes) expect(within(b, ROOM), JSON.stringify(b)).toBe(true);
    for (const a of calls.filter((x) => x.n === 'arc')) {
      const [x, y, r] = a.a as number[];
      expect(x! - r!).toBeGreaterThanOrEqual(ROOM.left - 0.5);
      expect(y! + r!).toBeLessThanOrEqual(H - ROOM.bottom + 0.5);
    }
    for (const t of calls.filter((x) => x.n === 'fillText')) expect((t.a as [string, number, number])[2], String(t.a[0])).toBeGreaterThanOrEqual(ROOM.top - 0.5);
  });
  it('The Styleguide on the wall is as it was: no room, the rows start at the left margin', () => {
    const m = styleguide(env);
    m.resize(400, 300, 1);
    const { c, calls } = recorder();
    m.draw(c, 0, 0.016, still);
    const first = boxesOf(calls)[0]!;
    expect(first[0]).toBeCloseTo(Math.max(8, 400 * 0.06), 5);
  });
  it('Cheer and Chatter: the ticket card clears the arrow, the toast hangs under Back', () => {
    const m = cheer(env);
    m.resize(W, H, 1, ROOM);
    const { c, calls } = recorder();
    m.draw(c, 0, 0.016, still);
    const boxes = boxesOf(calls);
    expect(boxes.length).toBeGreaterThanOrEqual(3);
    // every card, the toast and the join tile; the QR frame and the buy button sit inside them
    for (const b of boxes.slice(0, 3)) expect(within(b, ROOM), JSON.stringify(b)).toBe(true);
  });
  it('The Portal: the caption hangs under Back and the counter, clear of them', () => {
    const m = portal(env);
    m.resize(W, H, 1, ROOM);
    const { c, calls } = recorder();
    m.draw(c, 0, 0.016, still);
    const cap = boxesOf(calls).find((b) => b[1]! >= ROOM.top - 0.5 && b[0]! >= ROOM.left - 0.5);
    expect(cap).toBeTruthy();
  });
});

describe('an open piece holds still, says try me, and keeps clear of its controls (wall.ts, lab-wall.css, LabWall.astro)', () => {
  const engine = read('src', 'lib', 'lab-wall', 'wall.ts');
  const css = read('src', 'styles', 'lab-wall.css');
  const page = read('src', 'components', 'LabWall.astro');
  it('wakes an open piece only once it is played: no timer plays it', () => {
    expect(engine).toMatch(/s\.open \? s\.played : !!s\.flight/);
    expect(engine).toMatch(/if \(s\.open\) refresh\(s, s\.played\)/);
    expect(engine).not.toMatch(/setTimeout\([^)]*play\(/);
  });
  it('plays it on a move over its face (a few px from where the pointer rested), a touch or a press, and on nothing else', () => {
    expect(engine).toMatch(/current\.face\.contains\(ev\.target\)/);
    expect(engine).toMatch(/Math\.hypot\(ev\.clientX - rest0\.x, ev\.clientY - rest0\.y\) >= 4\) play\(\)/);
    expect(engine).toMatch(/on\(window, 'pointerdown', \(ev\) => \{\s*if \(!overFace\(ev\)\) return;\s*play\(\);/);
    // a key plays nothing (no piece uses one)
    expect(engine.slice(engine.indexOf('function play()'), engine.indexOf('function play()') + 400)).not.toMatch(/key/i);
  });
  it('starts the piece it steps to still, with its chip', () => {
    expect(engine).toMatch(/holdStill\(n\)/);
    expect(engine).toMatch(/holdStill\(s\)/);
  });
  it('measures the room from where the controls are laid out and hands it to the miniature', () => {
    expect(engine).toMatch(/m\.resize\(s\.W, s\.H, s\.dpr, insetFor\(s\)\)/);
    expect(engine).toMatch(/s\.mini\.resize\(s\.W, s\.H, s\.dpr, insetFor\(s\)\)/);
    expect(engine).toMatch(/--lw-in-top/);
    expect(NO_INSET).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
  it('reads no move until the chip is fully in, and keeps the chip after the first move until the piece has said its verb', () => {
    // a move while the piece comes up only moves the place the pointer rests; the chip is not hidden by play()
    expect(engine).toMatch(/performance\.now\(\) < chipReadyAt\) \{ rest0\.x = ev\.clientX; rest0\.y = ev\.clientY; return; \}/);
    const play = engine.slice(engine.indexOf('function play()'), engine.indexOf('function play()') + 500);
    expect(play).not.toMatch(/lw-chip-show/);
    expect(engine).toMatch(/chipVerb\(D\.chipText\.textContent\) === 'press'\) hideChip\(\)/);
    expect(engine).toMatch(/>= CHIP_TRAVEL\) hideChip\(\)/);
    expect(engine).toMatch(/window\.setTimeout\(hideChip, CHIP_LINGER_MS\)/);
  });
  it('places the chip at the open piece\'s own size, not the tile\'s: it is placed before the flight starts', () => {
    const place = engine.slice(engine.indexOf('function placeChip()'), engine.indexOf('function placeChip()') + 700);
    expect(place).toMatch(/D\.el\.clientHeight - cardReserve/);
    expect(place).not.toMatch(/faceHeight\(/);
  });
  it('lays an open still out in the room the controls leave it, on the open tile', () => {
    expect(css).toMatch(/\.lw-tile\.lw-open \.lw-still \{[^}]*var\(--lw-in-left[^}]*object-fit: contain/);
    expect(engine).toMatch(/writeInset\(current\.el\)/);
    expect(engine).toMatch(/writeInset\(n\.el\)/);
  });
  it('shows the chip at every width and takes no touch with it', () => {
    expect(css).not.toMatch(/\.lw-try/);
    expect(page).not.toMatch(/data-lw="try"/);
    expect(page).toMatch(/data-lw="chip"/);
    expect(css).toMatch(/\.lw-door > \.lw-chip \{ pointer-events: none; \}/);
    const chip = css.slice(css.indexOf('.lw-chip {'), css.indexOf('}', css.indexOf('.lw-chip {')));
    expect(parseFloat(/font-size: (\d+)px/.exec(chip)![1]!)).toBeGreaterThanOrEqual(14);
    expect(chip).not.toMatch(/display: none/);
  });
  it('stops the pulse for reduced motion and for a piece that has been played', () => {
    expect(css).toMatch(/prefers-reduced-motion: no-preference\) \{\s*\.lw-door:not\(\.lw-played\) \.lw-chip\.lw-chip-show:not\(\.lw-chip-still\) \.lw-chip-dot::after \{ animation/);
    expect(css).toMatch(/@keyframes lw-chip-pulse/);
  });
  it('gives Back and the arrows a hit area of at least 44 by 44', () => {
    expect(css).toMatch(/\.lw-back::before, \.lw-arrow::before \{[^}]*width: max\(100%, 44px\); height: max\(100%, 44px\)/);
  });
  it('plays the tiles\' entrance once: after the List has shown, the wall has no entrance', () => {
    expect(css).toMatch(/\.lw-wall\.lw-seen \.lw-tile \{ animation: none; \}/);
    expect(page).toMatch(/classList\.add\('lw-seen'\)/);
  });

  it('puts Back, the previous arrow and the next piece\'s peek (which is Next) in one row of a thumb bar on a phone, every target 44px, inside the safe area (task 144, fix pass)', () => {
    const thumb = page.slice(page.indexOf('<div class="lw-thumb"'), page.indexOf('<div class="lw-bar"'));
    for (const hook of ['data-lw="back"', 'data-lw="count"', 'data-lw="prev"', 'data-lw="next"', 'data-lw="peek"', 'data-lw="peek-pic"', 'data-lw="peek-title"']) expect(thumb, hook).toContain(hook);
    // above 719px the wrapper takes no box of its own, so each control keeps its place on the door
    expect(css).toMatch(/\.lw-thumb \{ display: contents; \}/);
    const phone = css.slice(css.indexOf('@media (max-width: 719px) {'));
    expect(phone).toMatch(/\.lw-thumb \{[^}]*position: absolute;[^}]*bottom: 0;[^}]*env\(safe-area-inset-bottom/);
    expect(phone).toMatch(/\.lw-arrow \{[^}]*width: 44px; height: 44px/);
    expect(phone).toMatch(/\.lw-back \{[^}]*height: 44px/);
    // one row: Back, the previous arrow, the peek; the counter pill and the next arrow are gone from the bar
    expect(phone).toMatch(/--lw-thumb-h: calc\(60px \+ env\(safe-area-inset-bottom/);
    expect(phone).toMatch(/\.lw-thumb \{[^}]*grid-template-columns: auto 44px minmax\(0, 1fr\)/);
    expect(phone).toMatch(/\.lw-count, \.lw-next \{ display: none; \}/);
    expect(phone).toMatch(/\.lw-peek \{[^}]*grid-area: 1 \/ 3;[^}]*height: 44px/);
    expect(phone).toMatch(/\.lw-back \{[^}]*white-space: nowrap/);
    // the words' card sits above the bar, and the piece above the card
    expect(phone).toMatch(/\.lw-bar \{[^}]*bottom: calc\(var\(--lw-thumb-h\) \+ 10px\)/);
    expect(engine).toMatch(/D\.el\.clientHeight - D\.bar\.offsetTop/);
    // the counter is the pill's off a phone; on one the place leads the meta line
    expect(engine).not.toMatch(/lw-num/);
    const meta = engine.slice(engine.indexOf('function writeMeta'), engine.indexOf('function fillPeek'));
    expect(meta).toMatch(/isPhone \? placeOf\(s\) \+ ' · ' : ''/);
    // the peek is the next piece in the pool, and a tap on it steps
    expect(engine).toMatch(/stepTarget\(pool\(\), s, 1\)/);
    expect(engine).toMatch(/D\.peek\.addEventListener\('click', \(\) => step\(1\)\)/);
  });
  it('keeps one bar height on every short portrait window, and puts Back and the arrows in the card\'s right column on a phone on its side (fix pass)', () => {
    const phone = css.slice(css.indexOf('@media (max-width: 719px) {'));
    expect(phone).not.toMatch(/@media \(max-height: 600px\)/);
    const side = phone.slice(phone.indexOf('@media (max-height: 520px) and (min-width: 560px) {'));
    expect(side).toMatch(/grid-template-areas: 'meta acts' 'title acts' 'sum sum' 'ctl ctl'/);
    expect(side).toMatch(/\.lw-bar::after \{[^}]*grid-area: ctl/);
    // the summary keeps the card's whole width (the controls take a row of their own, not a column from it)
    expect(side).toMatch(/\.lw-sum \{[^}]*max-width: none/);
    expect(side).not.toMatch(/'sum ctl'/);
    expect(side).toMatch(/\.lw-thumb \{[^}]*background: none; border: 0;/);
    expect(side).toMatch(/\.lw-next \{ display: grid; grid-area: 1 \/ 3; \}/);
    expect(side).toMatch(/\.lw-peek \{ display: none; \}/);
  });
  it('narrows the view switch under 360 so the headline and the switch never meet (fix pass)', () => {
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.lw-toggle button \{ min-width: 60px; padding: 0 12px; \}/);
  });
  it('steps through the pieces in the phone wall\'s order on a phone (fix pass)', () => {
    const pool = engine.slice(engine.indexOf('const pool = '), engine.indexOf('const pool = ') + 400);
    expect(pool).toMatch(/isPhone \? p\.sort\(/);
    expect(pool).toMatch(/a\.wall\.y - b\.wall\.y/);
    expect(pool).toMatch(/a\.wall\.x - b\.wall\.x/);
  });
  it('gives Back no focus ring on a piece opened from a link or a pointer, until a key is pressed (fix pass)', () => {
    expect(css).toMatch(/\.lw-door\.lw-quiet :focus-visible \{ outline: none; \}/);
    expect(engine).toMatch(/D\.el\.classList\.toggle\('lw-quiet', !keyOpen\)/);
    expect(engine).toMatch(/keyOpen = true;\s*openTile\(s\);\s*keyOpen = false;/);
    expect(engine).toMatch(/D\.el\.classList\.remove\('lw-quiet'\)/);
  });
  it('lets the Portal ask for its chip at the top on a short face, so it never sits on its wordmark (fix pass)', () => {
    expect(engine).toMatch(/current\?\.mod\?\.hintAt\?\.\(w, h\)/);
    const portal = read('src', 'lib', 'lab-wall', 'minis', 'bdl-010.ts');
    expect(portal).toMatch(/export function hintAt\(_w: number, h: number\)/);
    expect(portal).toMatch(/h < SHORT_FACE \? \{ x: 1, y: 0 \} : null/);
  });
  it('closes a piece opened from a link onto the top of the wall on a phone (fix pass)', () => {
    expect(engine).toMatch(/if \(kept && isPhone && window\.scrollY > 0\) window\.scrollTo\(\{ top: 0, behavior: 'instant' \}\)/);
  });
  it('sets Talk to us as the site\'s secondary link: the link colour, underlined at rest, 44px tall at the narrow desktop (fix pass)', () => {
    const talk = css.slice(css.indexOf('.lw-talk {'), css.indexOf('}', css.indexOf('.lw-talk {')));
    expect(talk).toMatch(/color: var\(--link\); text-decoration: underline;/);
    expect(talk).toMatch(/text-underline-offset: 0\.2em; text-decoration-thickness: 1px/);
    const narrow = css.slice(css.indexOf('@media (min-width: 1101px) and (max-width: 1279px)'));
    expect(narrow.slice(0, narrow.indexOf('\n}'))).toMatch(/\.lw-talk \{ height: 44px; \}/);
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
