/**
 * BDL-016 Year of the Tides: the page's first screen, small. The unexposed coat with the title laid on it; the pointer is
 * the sun, and while it rests on the tile the year develops down the sheet in Prussian blue, then the title lifts off and
 * leaves its shape in pale paper. Left alone and awake (a phone's middle tile) it runs the exposure slowly on its own.
 * At rest it is the page's first screen in small: the coat, the title, the strip of moons down the right edge, and the
 * sun low left with its hint beside it.
 *
 * The print is the project's own small print, the picker swatch (engine/src/swatch.js: M2, S2, K1 and O1 at Eastport,
 * 2027, moon-day rows, its tone ramp and grain), so the tile shows the real year at that place, not a pattern.
 */
import { clamp } from '../draw';
import type { Mini, MiniFactory } from '../types';
import { fourOf, skyAt, swatchField, toneOf, paintSwatch, ROW_MS } from '../../../experiments/bdl-016/engine/src/swatch.js';
import { yearSpan } from '../../../experiments/bdl-016/engine/src/field.js';
import { palette } from '../../../experiments/bdl-016/engine/src/palette.js';
import harmonics from '../../../experiments/bdl-016/engine/data/harmonics-7.json';
import spartan from '@fontsource-variable/league-spartan/files/league-spartan-latin-wght-normal.woff2?url';

/** The words beside the sun while the sheet is bare (sunMark). */
const hint = 'Rest on it to expose';

const COAT = '#d6db6b', OBJECT = '#1f2631', PAPER = '#ece6d8', DEEP = '#0a1e4a';
const FACE = '"League Spartan Variable","Arial Black",system-ui,sans-serif', MONO = '"IBM Plex Mono",ui-monospace,Consolas,monospace';
const SUN = '#ffe7a8';
const STATION = { id: '8410140', tz: -5 }; // Eastport, Maine: the page's opening coast (coast.js START)
let fontAsked: Promise<unknown> | null = null;
function askFont(): Promise<unknown> {
  if (fontAsked) return fontAsked;
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return (fontAsked = Promise.resolve());
  const f = new FontFace('League Spartan Variable', `url(${spartan})`, { weight: '100 900' });
  document.fonts.add(f);
  return (fontAsked = f.load().catch(() => {}));
}
// the tile's rest frame is drawn once, as soon as this module arrives, and nothing asks for it again: so the module waits
// for the title's face (or a second and a half) before it hands the wall its miniature, and the rest frame is never set
// in a fallback face
await Promise.race([askFont(), new Promise((r) => setTimeout(r, 1500))]);

/**
 * The Eastport year from January as the swatch prints it, `rows` moon-day rows by COLS, 0..1: the whole year (353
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

  /** A strip far wider than tall (the desktop wall's long tile) sets the title on one line and the sun at its foot right. */
  const wide = (): boolean => W > H * 3.2;
  /** The title as the page sets it: two lines (one on a long strip), caps, tight, left. */
  function title(c: CanvasRenderingContext2D, style: 'object' | 'paper', k: number): void {
    const one = wide(), size = one ? Math.min(H * 0.44, W * 0.075) : Math.min(W * 0.13, H * 0.26), x = Math.max(12, W * (one ? 0.035 : 0.07)), y0 = one ? H * 0.5 + size * 0.34 : H * 0.42;
    c.save();
    c.font = `800 ${size}px ${FACE}`; c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-size * 0.025}px`;
    const lines = one ? ['YEAR OF THE TIDES'] : ['YEAR OF', 'THE TIDES'];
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

  /** The strip of moons down the right edge, new and full by turns: objects on the coat, so they lift with the title. */
  function moons(c: CanvasRenderingContext2D, k: number): void {
    if (k >= 1) return;
    const r = clamp(H * 0.022, 3, 5), x = W - Math.max(14, Math.min(26, W * 0.025)), step = Math.max(r * 4.2, 14), n = Math.floor((H - 24) / step);
    c.save(); c.globalAlpha = 1 - k; c.shadowColor = 'rgba(20,24,10,.35)'; c.shadowOffsetX = 1.5; c.shadowOffsetY = 3; c.shadowBlur = 3;
    for (let i = 0; i < n; i++) {
      const y = 12 + step * (i + 0.5); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
      if (i % 2) { c.lineWidth = Math.max(1.5, r * 0.45); c.strokeStyle = OBJECT; c.stroke(); } else { c.fillStyle = OBJECT; c.fill(); }
    }
    c.restore();
  }

  /** The sun, low left (low right on a long strip), and while the sheet is bare the hint beside it. */
  function sunMark(c: CanvasRenderingContext2D, d: number): void {
    const r = clamp(H * 0.1, 9, 24), one = wide();
    const cx = one ? W - Math.max(14, Math.min(26, W * 0.025)) - 30 - r : Math.max(12, W * 0.07) + r, cy = H - r - Math.max(10, H * 0.06);
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
    g.addColorStop(0, '#fff8dc'); g.addColorStop(0.3, '#fff8dc'); g.addColorStop(0.36, SUN); g.addColorStop(0.55, SUN); g.addColorStop(1, 'rgba(255,231,168,0)');
    c.save(); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 1.4, 0, Math.PI * 2); c.fill();
    c.lineWidth = 1.2; c.strokeStyle = d > 0.35 ? 'rgba(244,239,227,.7)' : 'rgba(31,38,49,.55)'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
    const a = clamp(1 - d * 3);
    if (a > 0) {
      const fs = clamp(H * 0.065, 9, 12);
      c.globalAlpha = a; c.font = `500 ${fs}px ${MONO}`; c.textBaseline = 'middle'; c.fillStyle = OBJECT;
      if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${fs * 0.06}px`;
      const t = hint.toUpperCase();
      if (one) { c.textAlign = 'right'; c.fillText(t, cx - r * 1.5 - 6, cy); } else { c.textAlign = 'left'; c.fillText(t, cx + r * 1.5 + 6, cy); }
    }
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
      moons(c, clamp(lift * 1.2));
      title(c, 'object', clamp(lift * 1.2));
      sunMark(c, dev);
    },
  };
};

export default factory;
