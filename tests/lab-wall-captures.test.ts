// #143: the three site pieces open to their real captured pages; the tile keeps its drawn miniature.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CAPTURE_IDS, captureInfo, captureSrc } from '../src/lib/lab-wall/captures';
import { withCapture } from '../src/lib/lab-wall/minis/shared';
import type { CaptureView, Mini, MiniEnv, Pointer } from '../src/lib/lab-wall/types';

const ROOT = join(__dirname, '..');
const SITE_PIECES = ['bdl-005', 'bdl-008', 'bdl-009'];

describe('the captured pages', () => {
  it('covers the three site pieces, on desk and phone', () => {
    expect([...CAPTURE_IDS].sort()).toEqual(SITE_PIECES);
    for (const id of SITE_PIECES) for (const d of ['desk', 'phone'] as const) expect(captureInfo(id, d), `${id} ${d}`).not.toBeNull();
  });

  it('describes every chunk it ships, and the chunks add up to the page', () => {
    for (const id of SITE_PIECES) for (const d of ['desk', 'phone'] as const) {
      const info = captureInfo(id, d)!;
      const sum = info.chunks.reduce((a, b) => a + b, 0);
      expect(Math.abs(sum - info.h), `${id} ${d}`).toBeLessThanOrEqual(1);
      info.chunks.forEach((_, n) => {
        const file = join(ROOT, 'public', captureSrc(id, d, n));
        expect(existsSync(file), file).toBe(true);
        // WebP stops at 16383 px a side and iOS will not draw a picture much taller than a few thousand: chunks stay short
        expect(info.chunks[n] * info.dpr, `${id} ${d} ${n}`).toBeLessThanOrEqual(2048 * 1.125 + 1);
        expect(statSync(file).size, file).toBeLessThan(400 * 1024);
      });
      expect(existsSync(join(ROOT, 'public', captureSrc(id, d, info.chunks.length)))).toBe(false);
    }
  });

  it('wires each site piece through withCapture and keeps the chip on the open page', () => {
    for (const id of SITE_PIECES) {
      const src = readFileSync(join(ROOT, 'src', 'lib', 'lab-wall', 'minis', `${id}.ts`), 'utf8');
      expect(src, id).toMatch(new RegExp(`export default withCapture\\('${id}'`));
      expect(src, id).toMatch(/export const hint = 'Move to scroll';/);
    }
  });
});

/** A 2D context that records what was drawn and ignores the rest. */
function fakeCtx(): CanvasRenderingContext2D & { log: string[] } {
  const log: string[] = [];
  const target: Record<string, unknown> = { log, globalAlpha: 1 };
  return new Proxy(target, {
    get(t, k: string) {
      if (k in t) return t[k];
      return (...args: unknown[]) => { log.push(k + (k === 'drawImage' ? ':' + String((args[0] as { id?: string })?.id ?? '') : '')); };
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D & { log: string[] };
}

function fakeEnv(loaded: () => boolean): MiniEnv {
  const pic = { id: 'chunk', naturalWidth: 10 } as unknown as HTMLImageElement;
  const view: CaptureView = { w: 1280, h: 4000, chunks: [1400, 1400, 1200], img: () => (loaded() ? pic : null) };
  return { img: () => null, capture: () => view };
}

function ownMini(): Mini & { draws: number } {
  const m = { draws: 0, t0: 0, resize() {}, draw() { m.draws++; }, rest() { return 0; } };
  return m;
}

const P: Pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 0 };
const OPEN = { top: 60, right: 12, bottom: 60, left: 60 };

describe('withCapture', () => {
  it('leaves the tile its own miniature, capture or not', () => {
    const own = ownMini();
    const m = withCapture('bdl-008', () => own)(fakeEnv(() => true));
    m.resize(300, 200, 1);
    m.rest?.('desktop');
    const c = fakeCtx();
    m.draw(c, 0, 0.016, P);
    expect(own.draws).toBe(1);
    expect(c.log.filter((l) => l === 'drawImage:chunk')).toHaveLength(0);
  });

  it('opens on its own miniature until the capture lands, then shows the page', () => {
    let loaded = false;
    const own = ownMini();
    const m = withCapture('bdl-008', () => own)(fakeEnv(() => loaded));
    m.resize(1000, 700, 1, OPEN);
    m.rest?.('open');
    const c1 = fakeCtx();
    m.draw(c1, 0, 0, P);
    expect(own.draws).toBe(1);
    expect(c1.log).not.toContain('drawImage:chunk');

    loaded = true;
    // at rest (dt 0) the page shows whole the moment it is here
    const c2 = fakeCtx();
    m.draw(c2, 0, 0, P);
    expect(own.draws).toBe(1);
    expect(c2.log).toContain('drawImage:chunk');
  });

  it('crossfades a playing piece from its miniature to the page', () => {
    let loaded = false;
    const own = ownMini();
    const m = withCapture('bdl-009', () => own)(fakeEnv(() => loaded));
    m.resize(1000, 700, 1, OPEN);
    m.rest?.('open');
    m.draw(fakeCtx(), 0, 0.016, P);
    loaded = true;
    m.draw(fakeCtx(), 0.1, 0.1, P);
    expect(own.draws).toBe(2); // still under the page while it fades in
    for (let i = 0; i < 5; i++) m.draw(fakeCtx(), 0.2 + i * 0.1, 0.1, P);
    const before = own.draws;
    m.draw(fakeCtx(), 1, 0.1, P);
    expect(own.draws).toBe(before); // faded in: the miniature is no longer drawn
  });

  it('draws only the chunks in view', () => {
    const own = ownMini();
    const m = withCapture('bdl-005', () => own)(fakeEnv(() => true));
    m.resize(1000, 700, 1, OPEN);
    m.rest?.('open');
    const c = fakeCtx();
    m.draw(c, 0, 0, P);
    // at the top of a 3-chunk page in a box ~630 px tall, only the first chunk is in view
    expect(c.log.filter((l) => l === 'drawImage:chunk')).toHaveLength(1);
  });
});
