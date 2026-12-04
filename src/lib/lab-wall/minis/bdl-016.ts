/**
 * BDL-016 Year of the Tides: the page's first screen, small. The unexposed coat with the title laid on it; the pointer is
 * the sun, and while it rests on the tile the year develops down the sheet in Prussian blue, then the title lifts off and
 * leaves its shape in pale paper. Left alone and awake (a phone's middle tile) it runs the exposure slowly on its own.
 *
 * The print is the project's own small print, the picker swatch (engine/src/swatch.js: M2, S2, K1 and O1 at St. Louis Bay,
 * 2027, moon-day rows, its tone ramp and grain), so the tile shows the real year at that place, not a pattern.
 */
import { clamp } from '../draw';
import type { Mini, MiniFactory } from '../types';
import { framed } from './shared';
import { fourOf, skyAt, swatchField, toneOf, paintSwatch, ROW_MS } from '../../../experiments/bdl-016/engine/src/swatch.js';
import { yearSpan } from '../../../experiments/bdl-016/engine/src/field.js';
import { palette } from '../../../experiments/bdl-016/engine/src/palette.js';
import harmonics from '../../../experiments/bdl-016/engine/data/harmonics-7.json';
import spartan from '@fontsource-variable/league-spartan/files/league-spartan-latin-wght-normal.woff2?url';

export const hint = 'Rest on it to expose';

const COAT = '#d6db6b', OBJECT = '#1f2631', PAPER = '#ece6d8', DEEP = '#0a1e4a';
const FACE = '"League Spartan Variable","Arial Black",system-ui,sans-serif';
const STATION = { id: '8747437', tz: -6 };
let fontAsked = false;
function askFont(): void {
  if (fontAsked || typeof document === 'undefined' || typeof FontFace === 'undefined') return;
  fontAsked = true;
  const f = new FontFace('League Spartan Variable', `url(${spartan})`, { weight: '100 900' });
  document.fonts.add(f);
  f.load().catch(() => {});
}

/**
 * The St. Louis Bay year from January as the swatch prints it, `rows` moon-day rows by COLS, 0..1: the whole year (353
 * rows) on a tall tile, the first weeks on a short one, so a row stays about three pixels tall and never turns to pinstripes.
 */
const COLS = 96;
const fields = new Map<number, Float32Array>();
function yearField(rows: number): Float32Array {
  const have = fields.get(rows); if (have) return have;
  const h = harmonics as { names: string[]; stations: Record<string, number[]> };
  const four = fourOf(h.names, h.stations[STATION.id])!;
  const t0 = yearSpan(STATION, 2027).start;
  const f = swatchField(four, skyAt(t0 + Math.min(182, rows / 2) * ROW_MS), t0, rows, COLS);
  fields.set(rows, f);
  return f;
}

const factory: MiniFactory = (): Mini => {
  let W = 0, H = 0, DPR = 1, print: HTMLCanvasElement | null = null, coat: HTMLCanvasElement | null = null, fx: HTMLCanvasElement | null = null;
  let dev = 0, lift = 0, cycle = 0;

  function build(): void {
    const d = Math.min(2, DPR), m = 10, w = Math.max(2, Math.round((W + m * 2) * d)), h = Math.max(2, Math.round((H + m * 2) * d));
    // painted a little larger than the tile and cropped, so the coat's brushed edge falls outside: full bleed, as on the page
    const rows = Math.round(clamp((H + 20) / 3.2, 30, 353));
    const px = paintSwatch(yearField(rows), rows, COLS, w, h, toneOf(palette()), 3, d);
    const big = document.createElement('canvas'); big.width = w; big.height = h;
    big.getContext('2d')!.putImageData(new ImageData(px, w, h), 0, 0);
    print = document.createElement('canvas'); print.width = Math.round(W * d); print.height = Math.round(H * d);
    print.getContext('2d')!.drawImage(big, -m * d, -m * d);
    coat = document.createElement('canvas'); coat.width = print.width; coat.height = print.height;
    const g = coat.getContext('2d')!; g.fillStyle = COAT; g.fillRect(0, 0, coat.width, coat.height);
    const img = g.getImageData(0, 0, coat.width, coat.height), a = img.data;
    let s = 7; for (let i = 0; i < a.length; i += 4) { s = (s * 16807) % 2147483647; const k = 0.95 + 0.07 * (s / 2147483647); a[i] = a[i]! * k; a[i + 1] = a[i + 1]! * k; a[i + 2] = a[i + 2]! * k; }
    g.putImageData(img, 0, 0);
    fx = document.createElement('canvas'); fx.width = print.width; fx.height = print.height;
  }

  /** The title as the page sets it: two lines, caps, tight, left, about 60% of the width. */
  function title(c: CanvasRenderingContext2D, style: 'object' | 'paper', k: number): void {
    const size = Math.min(W * 0.13, H * 0.26), x = Math.max(12, W * 0.07), y0 = H * 0.42;
    c.save();
    c.font = `800 ${size}px ${FACE}`; c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.025}px`;
    const lines = ['YEAR OF', 'THE TIDES'];
    if (style === 'object') {
      c.globalAlpha = 1 - k; c.translate(-14 * k * (size / 120), -30 * k * (size / 120)); c.rotate(-0.02 * k);
      c.shadowColor = `rgba(20,24,10,${0.38 - 0.2 * k})`; c.shadowOffsetX = 5 + 20 * k; c.shadowOffsetY = 9 + 34 * k; c.shadowBlur = 6 + 20 * k;
      c.fillStyle = OBJECT;
    } else {
      c.globalAlpha = k; c.shadowColor = DEEP; c.shadowBlur = Math.max(4, size * 0.08); c.fillStyle = PAPER;
    }
    lines.forEach((l, i) => c.fillText(l, x, y0 + i * size * 0.88));
    c.restore();
  }

  return {
    resize(w, h, dpr) { W = w; H = h; DPR = dpr || 1; askFont(); print = null; },
    rest() { dev = 0; lift = 0; cycle = 0; return 0; },
    draw(c, _t, dt, p) {
      if (!print) build();
      const step = Math.min(dt, 0.1);
      if (p.driven) {
        // the pointer is the sun: resting on the tile exposes it; taken away, the sheet holds what it has
        if (p.a > 0.2 && dev < 1) dev = Math.min(1, dev + step / 2.6);
      } else {
        // awake on its own: expose, hold the print, wash back to the coat, rest, again (about 14 s round)
        cycle = (cycle + step) % 14;
        dev = cycle < 4 ? cycle / 4 : cycle < 10 ? 1 : cycle < 11.5 ? 1 - (cycle - 10) / 1.5 : 0;
      }
      lift = dev >= 1 ? Math.min(1, lift + step / 1.4) : Math.max(0, lift - step / 0.4);
      c.drawImage(coat!, 0, 0, W, H);
      if (dev > 0) {
        // the wet front runs down the sheet: behind it the print, ahead of it the coat
        const g = fx!.getContext('2d')!, fh = fx!.height, front = (dev * 1.3 - 0.15) * fh;
        g.globalCompositeOperation = 'copy'; g.drawImage(print!, 0, 0);
        g.globalCompositeOperation = 'destination-in';
        const gr = g.createLinearGradient(0, front - fh * 0.18, 0, front + fh * 0.04);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, fx!.width, fh);
        g.globalCompositeOperation = 'source-over';
        c.drawImage(fx!, 0, 0, W, H);
      }
      if (lift > 0) title(c, 'paper', lift);
      title(c, 'object', clamp(lift * 1.2));
    },
  };
};

export default framed(factory);
