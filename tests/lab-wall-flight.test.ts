import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bezier, containBox, coverBox, edgeOffset, planFlight, relXf } from '../src/lib/lab-wall/wall';
import type { Box, Xf } from '../src/lib/lab-wall/wall';

/** Where a transform (origin top left) puts an element laid out at `laid`, under a parent that maps its laid box `pl` to `ps`. */
const apply = (laid: Box, x: Xf, pl: Box, ps: Box): Box => {
  const psx = ps.w / pl.w, psy = ps.h / pl.h;
  const lx = laid.x + x.tx, ly = laid.y + x.ty;
  return { x: ps.x + (lx - pl.x) * psx, y: ps.y + (ly - pl.y) * psy, w: laid.w * x.sx * psx, h: laid.h * x.sy * psy };
};
const close = (a: Box, b: Box, eps = 1e-6): void => {
  expect(a.x).toBeCloseTo(b.x, 4);
  expect(a.y).toBeCloseTo(b.y, 4);
  expect(a.w).toBeCloseTo(b.w, 4);
  expect(a.h).toBeCloseTo(b.h, 4);
  void eps;
};
const ID: Box = { x: 0, y: 0, w: 1, h: 1 };

describe('the flight easing', () => {
  it('reads cubic-bezier as CSS does', () => {
    const lin = bezier(0, 0, 1, 1);
    for (const u of [0, 0.1, 0.5, 0.9, 1]) expect(lin(u)).toBeCloseTo(u, 5);
    const out = bezier(0.2, 0.8, 0.2, 1);
    expect(out(0)).toBe(0);
    expect(out(1)).toBe(1);
    // an ease-out: most of the way there early, never past it, always going forward
    expect(out(0.25)).toBeGreaterThan(0.6);
    let last = 0;
    for (let i = 1; i <= 100; i++) { const v = out(i / 100); expect(v).toBeGreaterThanOrEqual(last - 1e-9); expect(v).toBeLessThanOrEqual(1 + 1e-9); last = v; }
  });
});

describe('a picture covers its box at its own aspect', () => {
  it('crops, never stretches, centred or from the top', () => {
    const clip = { x: 10, y: 20, w: 300, h: 100 };
    const tall = coverBox(1, clip, false);
    expect(tall.w).toBeCloseTo(300);
    expect(tall.h).toBeCloseTo(300);
    expect(tall.y).toBeCloseTo(20 - 100);
    expect(coverBox(1, clip, true).y).toBe(20);
    const wide = coverBox(6, clip, false);
    expect(wide.h).toBeCloseTo(100);
    expect(wide.w).toBeCloseTo(600);
    expect(wide.x).toBeCloseTo(10 - 150);
    // the box's own aspect: exactly the box
    close(coverBox(3, clip, false), clip);
  });
});

describe('a child placed through its parent', () => {
  it('lands where it is asked to, whatever the parent does', () => {
    const pl = { x: 0, y: 0, w: 1400, h: 900 }, ps = { x: 300, y: 200, w: 280, h: 220 };
    const cl = { x: 0, y: 0, w: 1400, h: 800 }, cs = { x: 260, y: 150, w: 360, h: 200 };
    close(apply(cl, relXf(pl, ps, cl, cs), pl, ps), cs);
  });
});

describe('the open flight', () => {
  // a 300 by 220 tile (its face 192 tall) flies open to fill a 1425 by 900 window, its face 800 tall there
  const from = { x: 500, y: 300, w: 300, h: 220 };
  const laid = { x: 0, y: 0, w: 1425, h: 900 };
  const plan = planFlight({ from, fromFaceH: 192, end: laid, laid, faceH: 800, contents: [{ ar: 300 / 192, top: false }, { ar: 4 / 3, top: true }, 'plain'], n: 30, ease: bezier(0.2, 0.8, 0.2, 1) });
  const faceLaid = { x: 0, y: 0, w: 1425, h: 800 };
  const at = (i: number) => {
    const tile = apply(laid, plan.tile[i]!, ID, ID);
    const face = apply(faceLaid, plan.face[i]!, laid, tile);
    const pics = plan.content.map((k) => apply(faceLaid, k[i]!, faceLaid, face));
    return { tile, face, pics };
  };
  it('starts on the tile and ends on the open piece', () => {
    const a = at(0), z = at(30);
    close(a.tile, from);
    close(a.face, { ...from, h: 192 });
    close(z.tile, laid);
    close(z.face, faceLaid);
  });
  it('starts each picture exactly where it was: the canvas on the face, the still from the top, the words their own size', () => {
    const a = at(0);
    close(a.pics[0]!, { ...from, h: 192 });
    close(a.pics[1]!, coverBox(4 / 3, { ...from, h: 192 }, true));
    expect(a.pics[2]!.w).toBeCloseTo(1425);
    expect(a.pics[2]!.h).toBeCloseTo(800);
  });
  it('never stretches a picture on the way, and always covers the face', () => {
    for (let i = 0; i <= 30; i++) {
      const { face, pics } = at(i);
      expect(pics[0]!.w / pics[0]!.h).toBeCloseTo(300 / 192, 4);
      expect(pics[1]!.w / pics[1]!.h).toBeCloseTo(4 / 3, 4);
      for (const p of pics.slice(0, 2)) {
        expect(p.x).toBeLessThanOrEqual(face.x + 1e-6);
        expect(p.x + p.w).toBeGreaterThanOrEqual(face.x + face.w - 1e-6);
        expect(p.h).toBeGreaterThanOrEqual(face.h - 1e-6);
      }
      // the words keep their size all the way
      expect(pics[2]!.w).toBeCloseTo(1425, 3);
    }
  });
  it('closes the same way back', () => {
    const back = planFlight({ from: laid, fromFaceH: 800, end: from, laid: from, faceH: 192, contents: [{ ar: 1425 / 800, top: false }], n: 20, ease: bezier(0.4, 0, 0.2, 1) });
    const fl = { ...from, h: 192 };
    const t0 = apply(from, back.tile[0]!, ID, ID), tz = apply(from, back.tile[20]!, ID, ID);
    close(t0, laid);
    close(tz, from);
    const f0 = apply(fl, back.face[0]!, from, t0);
    close(apply(fl, back.content[0]![0]!, fl, f0), { x: 0, y: 0, w: 1425, h: 800 });
  });
});

describe('a still that keeps to the room the controls leave it', () => {
  it('sits whole in its box, centred, at its own aspect', () => {
    const clip = { x: 10, y: 20, w: 300, h: 100 };
    close(containBox(3, clip), clip);
    const tall = containBox(1, clip);
    expect(tall.h).toBeCloseTo(100);
    expect(tall.w).toBeCloseTo(100);
    expect(tall.x).toBeCloseTo(10 + 100);
    const wide = containBox(6, clip);
    expect(wide.w).toBeCloseTo(300);
    expect(wide.h).toBeCloseTo(50);
    expect(wide.y).toBeCloseTo(20 + 25);
  });
  // a 300 by 220 tile (its face 192 tall) opens to a 1425 by 900 window (face 800); the room leaves 76 at the sides, 70 above and 60 below
  const from = { x: 500, y: 300, w: 300, h: 220 };
  const laid = { x: 0, y: 0, w: 1425, h: 900 };
  const inset = { top: 70, right: 76, bottom: 60, left: 76 };
  const faceLaid = { x: 0, y: 0, w: 1425, h: 800 };
  const room = { x: 76, y: 70, w: 1425 - 152, h: 800 - 130 };
  const ar = 1.6;
  const run = (o: Parameters<typeof planFlight>[0], i: number) => {
    const plan = planFlight(o);
    const tile = apply(o.laid, plan.tile[i]!, ID, ID);
    const face = apply({ ...o.laid, h: o.faceH }, plan.face[i]!, o.laid, tile);
    return { tile, face, pic: apply(o.room?.laid ? { x: inset.left, y: inset.top, w: o.laid.w - inset.left - inset.right, h: o.faceH - inset.top - inset.bottom } : { ...o.laid, h: o.faceH }, plan.content[0]![i]!, { ...o.laid, h: o.faceH }, face) };
  };
  const base = { fromFaceH: 192, faceH: 800, contents: [{ ar, top: true, room: true }], n: 30, ease: bezier(0.2, 0.8, 0.2, 1) };
  it('opens from the cover of the tile to whole in the room, where the CSS lays it out', () => {
    const o = { ...base, from, end: laid, laid, room: { inset, w0: 0, w1: 1, laid: true } };
    close(run(o, 0).pic, coverBox(ar, { ...from, h: 192 }, true));
    close(run(o, 30).pic, containBox(ar, room));
  });
  it('closes from whole in the room to the cover of the tile', () => {
    const o = { ...base, from: laid, fromFaceH: 800, faceH: 192, end: from, laid: from, room: { inset, w0: 1, w1: 0, laid: false } };
    close(run(o, 0).pic, containBox(ar, room));
    close(run(o, 30).pic, coverBox(ar, { ...from, h: 192 }, true));
  });
  it('a piece that is open already slides as it sits, in the room all the way', () => {
    const lo = { x: 1425, y: 0, w: 1425, h: 900 };
    const o = { ...base, from: lo, fromFaceH: 800, end: laid, laid, room: { inset, w0: 1, w1: 1, laid: true } };
    for (const i of [0, 10, 30]) {
      const f = run(o, i).face;
      const r = { x: f.x + inset.left, y: f.y + inset.top, w: f.w - inset.left - inset.right, h: f.h - inset.top - inset.bottom };
      close(run(o, i).pic, containBox(ar, r));
    }
  });
  it('never stretches the picture on the way', () => {
    for (const [w0, w1, laidIn] of [[0, 1, true], [1, 0, false]] as const) {
      const o = w0 === 0 ? { ...base, from, end: laid, laid, room: { inset, w0, w1, laid: laidIn } } : { ...base, from: laid, fromFaceH: 800, faceH: 192, end: from, laid: from, room: { inset, w0, w1, laid: laidIn } };
      for (let i = 0; i <= 30; i++) {
        const p = run(o, i).pic;
        expect(p.w / p.h).toBeCloseTo(ar, 3);
      }
    }
  });
  it('an unplaced picture (no room given) flies as it always did', () => {
    const o = { ...base, from, end: laid, laid };
    const a = planFlight(o), b = planFlight({ ...o, room: { inset, w0: 0, w1: 1, laid: true }, contents: [{ ar, top: true }] });
    expect(a.content[0]).toEqual(b.content[0]);
  });
});

describe('the chrome comes in from its nearest edge', () => {
  const vw = 1425, vh = 900;
  it('the bar from below, Back and the counter from above, the arrows from their sides', () => {
    expect(edgeOffset({ left: 0, top: 800, right: 1425, bottom: 900 }, vw, vh)).toEqual({ x: 0, y: 112 });
    expect(edgeOffset({ left: 16, top: 16, right: 220, bottom: 60 }, vw, vh)).toEqual({ x: 0, y: -72 });
    expect(edgeOffset({ left: 18, top: 376, right: 74, bottom: 432 }, vw, vh)).toEqual({ x: -86, y: 0 });
    expect(edgeOffset({ left: 1351, top: 376, right: 1407, bottom: 432 }, vw, vh)).toEqual({ x: 86, y: 0 });
  });
});

describe('the flight runs on the compositor (wall.ts, lab-wall.css)', () => {
  const engine = readFileSync(join(__dirname, '..', 'src', 'lib', 'lab-wall', 'wall.ts'), 'utf8');
  const css = readFileSync(join(__dirname, '..', 'src', 'styles', 'lab-wall.css'), 'utf8');
  it('animates transforms with the Web Animations API, and eases no geometry in the loop', () => {
    expect(engine).toMatch(/\.animate\(/);
    expect(engine).not.toMatch(/gsap/i);
    // the old per-frame ease toward a target: c.x += (tg.x - c.x) * k
    expect(engine).not.toMatch(/c\.x \+= \(tg\.x - c\.x\)/);
  });
  it('swaps the words with no CSS transition that could show them mid-swap', () => {
    expect(css).not.toMatch(/lw-swap/);
    const bar = css.slice(css.indexOf('.lw-bar {'), css.indexOf('}', css.indexOf('.lw-bar {')));
    expect(bar).not.toMatch(/transition/);
  });
});
