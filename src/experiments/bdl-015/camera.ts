/**
 * BDL-015 Tare: the thermal camera the page is drawn on. Tare's own Thermal look by night (./tare/scene.js, ported from
 * tare/hooks/features/look/themes/thermal/scene.ts): the shared 0 to 400k scale, one posterised band per 50k in the
 * scene's colours, the cold front climbing from the floor in its blues, the 300k line in its cream. On top of the
 * scene's language the page adds a camera's: sensor grain, halftone in each band, a bloom when a message lands, haze
 * over anything past the line, and a scan that sweeps a column floor to top each time a message re-reads it.
 *
 * Each session is a body: a column whose height is its conversation in tokens. Canvas 2D, drawn on demand by the stage.
 */
import { WARM, COOLING, FRONT, DOT_R, NIGHT_SCENE } from './tare/scene.js';
import { LINE, SCALE } from './tare/scale.js';

export interface Body {
  /** centre and width, as fractions of the canvas width */
  x: number; w: number;
  /** the conversation, in tokens */
  ctx: number;
  /** the cold front, 0 (warm) to 1 (cold); `dull` is the cooling stage's muted bands */
  front?: number; dull?: boolean;
  /** a message's scan, 0 (floor) to 1 (top), or below 0 for none */
  scan?: number;
  /** a bloom, 0 to 1, when a message lands or the body wakes */
  flare?: number;
  /** a flash, 0 to 1, that whites the whole body out (a cold resume re-igniting it) */
  flash?: number;
  /** the figure over its top and the name under its foot */
  tag?: string; name?: string; sub?: string;
  /** see-through (a body leaving or arriving) */
  alpha?: number;
  /** where each message ends, in tokens: a thin seam across the column per message, so it reads as a stack of them */
  cuts?: number[];
  /** no rising haze over the crown: the hero keeps still, so its column reads as a measure, not a lamp */
  calm?: boolean;
}
export interface Geometry { top: number; base: number }
export interface Extra { x: number; y: number; r: number; color: string; alpha: number }

const G = NIGHT_SCENE.ground;
const PX = 'VT323, Consolas, monospace';
const BAND = 50_000;

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A tile of sensor grain: soft value noise, made once. */
const grainTile = (size: number, seed: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  let s = seed;
  for (let i = 0; i < size * size; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s >>> 24) & 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
};

/** Halftone for band k: dots on a 45-degree grid, bigger as the band runs hotter (the scene's DOT_R). */
const dotTile = (k: number, scale: number): HTMLCanvasElement => {
  const cell = Math.max(5, Math.round(6 * scale));
  const c = document.createElement('canvas');
  c.width = c.height = cell;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(11,9,18,0.34)';
  const r = DOT_R[k]! * scale * 0.9;
  g.beginPath(); g.arc(cell / 2, cell / 2, r, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.arc(cell, 0, r, 0, Math.PI * 2); g.arc(0, cell, r, 0, Math.PI * 2); g.arc(cell, cell, r, 0, Math.PI * 2); g.fill();
  return c;
};

export function makeCamera(canvas: HTMLCanvasElement, opts: { phone?: () => boolean } = {}) {
  const c = canvas.getContext('2d', { alpha: false })!;
  let W = 0, H = 0, dpr = 1;
  let geo: Geometry = { top: 0.1, base: 0.8 };
  const grains = [grainTile(192, 7), grainTile(192, 91), grainTile(192, 433)];
  let dots: CanvasPattern[] = [];

  const size = () => {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, opts.phone?.() ? 1.25 : 1.5);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    dots = DOT_R.map((_, k) => c.createPattern(dotTile(k, 1), 'repeat')!);
  };
  /** The y of a conversation of `ctx` tokens, in CSS pixels. */
  const yOf = (ctx: number): number => {
    const top = geo.top * H, base = geo.base * H;
    return base - (base - top) * Math.min(1.02, Math.max(0, ctx / SCALE));
  };
  /** The conversation at a height: the inverse of yOf. */
  const ctxAtY = (y: number): number => {
    const top = geo.top * H, base = geo.base * H;
    return ((base - y) / (base - top)) * SCALE;
  };

  /** One body's outline: a column with a rounded crown. */
  const shape = (x: number, w: number, yTop: number, yBase: number) => {
    const r = Math.min(w * 0.42, (yBase - yTop) * 0.5, 40);
    c.beginPath();
    c.moveTo(x - w / 2, yBase);
    c.lineTo(x - w / 2, yTop + r);
    c.quadraticCurveTo(x - w / 2, yTop, x - w / 2 + r, yTop);
    c.lineTo(x + w / 2 - r, yTop);
    c.quadraticCurveTo(x + w / 2, yTop, x + w / 2, yTop + r);
    c.lineTo(x + w / 2, yBase);
    c.closePath();
  };

  const drawBody = (b: Body, t: number) => {
    if (b.ctx < 500) return;
    const x = b.x * W, w = Math.max(6, b.w * W);
    const base = yOf(0), level = yOf(b.ctx);
    const front = b.front ?? 0;
    const frontY = base - front * (base - level);
    const top = Math.min(7, Math.floor((b.ctx - 1) / BAND));
    const alpha = b.alpha ?? 1;
    c.save();
    c.globalAlpha = alpha;
    // the glow around the body: its hottest band, wider when a message lands
    const glowCol = front >= 0.999 ? FRONT[Math.min(7, top)]! : WARM[top]!;
    c.shadowColor = hexA(glowCol, 0.55 + 0.35 * (b.flare ?? 0));
    c.shadowBlur = (16 + 46 * (b.flare ?? 0)) * (b.ctx > LINE ? 1.5 : 1);
    shape(x, w, level, base);
    c.fillStyle = WARM[0]!;
    c.fill();
    c.shadowBlur = 0;
    c.clip();
    // the bands, one per 50k, each in its colour: warm above the front, the front's blues below it
    for (let k = 0; k <= top; k++) {
      const y0 = yOf((k + 1) * BAND), y1 = yOf(k * BAND);
      const yTop = Math.max(level, y0);
      const warm = b.dull && k < COOLING.length ? COOLING[k]! : WARM[k]!;
      if (frontY > yTop) { c.fillStyle = warm; c.fillRect(x - w / 2, yTop, w, Math.min(y1, frontY) - yTop + 0.5); }
      if (frontY < y1) { c.fillStyle = FRONT[k]!; const fy = Math.max(yTop, frontY); c.fillRect(x - w / 2, fy, w, y1 - fy + 0.5); }
      c.fillStyle = dots[k]!;
      c.fillRect(x - w / 2, yTop, w, y1 - yTop);
    }
    // the edges run cooler than the core, as a body does on a sensor
    const edge = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    edge.addColorStop(0, 'rgba(11,9,18,0.55)'); edge.addColorStop(0.22, 'rgba(11,9,18,0)');
    edge.addColorStop(0.78, 'rgba(11,9,18,0)'); edge.addColorStop(1, 'rgba(11,9,18,0.55)');
    c.fillStyle = edge; c.fillRect(x - w / 2, level, w, base - level);
    // past the line the crown burns white
    if (b.ctx > LINE && front < 1) {
      const over = Math.min(1, (b.ctx - LINE) / 60_000);
      const lineY = yOf(LINE);
      const hot = c.createLinearGradient(0, level, 0, lineY + (base - lineY) * 0.25);
      hot.addColorStop(0, hexA('#fffaf0', 0.95 * (1 - front)));
      hot.addColorStop(0.45, hexA(WARM[7]!, (0.55 + 0.4 * over) * (1 - front)));
      hot.addColorStop(1, hexA(WARM[7]!, 0));
      c.fillStyle = hot; c.fillRect(x - w / 2, level, w, base - level);
    }
    // a message's scan: a bright row sweeping floor to top, its trail fading below it
    if (b.scan !== undefined && b.scan >= 0 && b.scan <= 1) {
      const sy = base - b.scan * (base - level);
      const trail = c.createLinearGradient(0, sy, 0, sy + Math.min(140, (base - level) * 0.5));
      trail.addColorStop(0, 'rgba(255,248,226,0.55)'); trail.addColorStop(1, 'rgba(255,248,226,0)');
      c.fillStyle = trail; c.fillRect(x - w / 2, sy, w, Math.min(140, base - sy));
      c.fillStyle = 'rgba(255,252,240,0.95)'; c.fillRect(x - w / 2, sy - 1.5, w, 3);
    }
    // one seam per message: the column is the messages, stacked
    if (b.cuts?.length) {
      c.fillStyle = 'rgba(11,9,18,0.62)';
      for (const k of b.cuts) { if (k >= b.ctx - 1500) continue; c.fillRect(x - w / 2, Math.round(yOf(k)) - 1, w, 2); }
    }
    if (b.flash) { c.fillStyle = `rgba(255,250,236,${b.flash})`; c.fillRect(x - w / 2, level, w, base - level); }
    c.restore();
    // haze over a body past the line: thermals rising off its crown
    if (b.ctx > LINE && front < 1 && !b.calm) {
      c.save();
      c.globalAlpha = alpha * (1 - front);
      for (let i = 0; i < 4; i++) {
        const p = ((t / (2.8 + i * 0.7)) + i * 0.31) % 1;
        const hx = x + (i - 1.5) * w * 0.24 + Math.sin(t * 1.3 + i) * w * 0.05;
        const hy = level - p * Math.min(120, (level - yOf(SCALE)) + 70);
        const rx = w * (0.1 + 0.05 * i), ry = 26 + 14 * i;
        const gr = c.createRadialGradient(hx, hy, 0, hx, hy, ry);
        gr.addColorStop(0, hexA(NIGHT_SCENE.wisp, 0.34 * Math.sin(p * Math.PI)));
        gr.addColorStop(1, hexA(NIGHT_SCENE.wisp, 0));
        c.fillStyle = gr;
        c.beginPath(); c.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  };

  const labels = (b: Body, fs: number) => {
    if (b.ctx < 500 || (b.alpha ?? 1) < 0.3) return;
    const x = b.x * W;
    c.save();
    c.globalAlpha = b.alpha ?? 1;
    c.textAlign = 'center';
    if (b.tag) {
      c.font = `${fs}px ${PX}`; c.textBaseline = 'bottom';
      c.fillStyle = '#fff8e8'; c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 6;
      c.fillText(b.tag, x, yOf(b.ctx) - 8);
    }
    c.shadowBlur = 0;
    if (b.name) {
      c.font = `${Math.round(fs * 0.82)}px ${PX}`; c.textBaseline = 'top';
      c.fillStyle = '#d9d0e6'; c.fillText(b.name, x, yOf(0) + 10);
    }
    if (b.sub) {
      c.font = `${Math.round(fs * 0.72)}px ${PX}`; c.textBaseline = 'top';
      c.fillStyle = '#9fc4dc'; c.fillText(b.sub, x, yOf(0) + 10 + fs * 0.9);
    }
    c.restore();
  };

  return {
    size,
    yOf,
    ctxAtY,
    get W() { return W; },
    get H() { return H; },
    setGeometry(g: Geometry) { geo = g; },
    /**
     * One frame. `crossed` sets the line flickering; `spot` is the spot meter's crosshair (CSS pixels) or null;
     * `extras` are small hot dots (messages in flight); `scaleBar` draws the HUD's palette bar at the right edge.
     */
    draw(bodies: Body[], t: number, o: { spot?: { x: number; y: number } | null; extras?: Extra[]; scaleBar?: boolean; fs?: number; lineLabel?: string } = {}) {
      const fs = o.fs ?? 22;
      c.fillStyle = G; c.fillRect(0, 0, W, H);
      const base = yOf(0), lineY = yOf(LINE);
      // the scale: a faint rule every 50k, ticks at both edges, as the scene draws them
      c.fillStyle = hexA(NIGHT_SCENE.tick, 0.16);
      for (let k = 1; k <= 8; k++) { if (k === 6) continue; c.fillRect(0, Math.round(yOf(k * BAND)), W, 1); }
      c.fillStyle = hexA(NIGHT_SCENE.tick, 0.5);
      for (let k = 1; k <= 8; k++) { if (k === 6) continue; const y = Math.round(yOf(k * BAND)); c.fillRect(0, y, 7, 1); c.fillRect(W - 7, y, 7, 1); }
      c.fillStyle = hexA(NIGHT_SCENE.tick, 0.22); c.fillRect(0, Math.round(base), W, 1);
      for (const b of bodies) drawBody(b, t);
      // the 300k line: cream, steady while nothing has crossed it; flickering hot once something has
      const crossed = bodies.some((b) => b.ctx > LINE && (b.front ?? 0) < 1 && (b.alpha ?? 1) > 0.5);
      const flick = crossed ? 0.72 + 0.28 * Math.sin(t * 17) * Math.sin(t * 5.3) : 0.8;
      c.fillStyle = G; c.fillRect(0, Math.round(lineY) - 2, W, 4);
      c.fillStyle = crossed ? `rgba(255,${Math.round(150 + 90 * flick)},${Math.round(150 * flick)},${flick})` : hexA(NIGHT_SCENE.line, flick);
      c.fillRect(0, Math.round(lineY) - 1, W, 2);
      c.beginPath(); c.moveTo(0, lineY - 7); c.lineTo(11, lineY); c.lineTo(0, lineY + 7); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(W, lineY - 7); c.lineTo(W - 11, lineY); c.lineTo(W, lineY + 7); c.closePath(); c.fill();
      for (const e of o.extras ?? []) {
        if (e.alpha <= 0) continue;
        const g = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 3);
        g.addColorStop(0, hexA(e.color, e.alpha)); g.addColorStop(0.35, hexA(e.color, e.alpha * 0.6)); g.addColorStop(1, hexA(e.color, 0));
        c.fillStyle = g; c.beginPath(); c.arc(e.x, e.y, e.r * 3, 0, Math.PI * 2); c.fill();
      }
      for (const b of bodies) labels(b, fs);
      // the HUD's palette bar: the bands up the right edge, with 0, the line and 400k
      if (o.scaleBar) {
        const bx = W - 30;
        for (let k = 0; k < 8; k++) { c.fillStyle = WARM[k]!; c.fillRect(bx, yOf((k + 1) * BAND), 9, yOf(k * BAND) - yOf((k + 1) * BAND)); }
        c.font = `${Math.round(fs * 0.78)}px ${PX}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#c6bdd4';
        c.fillText('400k tokens', bx - 8, yOf(SCALE)); c.fillText('200k', bx - 8, yOf(200_000)); c.fillText('100k', bx - 8, yOf(100_000)); c.fillText('0', bx - 8, base);
        c.fillStyle = NIGHT_SCENE.line; c.fillText(o.lineLabel ?? '300k line', bx - 8, lineY - 14);
      }
      // the sensor's grain: a slow loop over three tiles
      c.save();
      c.globalAlpha = 0.07; c.globalCompositeOperation = 'overlay';
      const tile = grains[Math.floor(t * 3) % 3]!;
      const ox = -((t * 11) % 192), oy = -((t * 7) % 192);
      for (let y = oy; y < H; y += 192) for (let x = ox; x < W; x += 192) c.drawImage(tile, x, y);
      c.restore();
      // the spot meter: a crosshair where the pointer is, and what the camera reads there
      const hit = o.spot ? bodies.find((b) => Math.abs(o.spot!.x - b.x * W) <= (b.w * W) / 2 && o.spot!.y >= yOf(b.ctx) && o.spot!.y <= base && (b.alpha ?? 1) > 0.5) : null;
      if (o.spot && hit) {
        const { x, y } = o.spot;
        c.save();
        c.strokeStyle = '#fff8e8'; c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x - 14, y); c.lineTo(x - 5, y); c.moveTo(x + 5, y); c.lineTo(x + 14, y);
        c.moveTo(x, y - 14); c.lineTo(x, y - 5); c.moveTo(x, y + 5); c.lineTo(x, y + 14);
        c.stroke();
        c.font = `${Math.round(fs * 0.86)}px ${PX}`; c.textAlign = 'left'; c.textBaseline = 'middle';
        const k = Math.max(0, Math.min(7, Math.floor(ctxAtY(y) / BAND)));
        const txt = `this band: ${k * 50}k to ${(k + 1) * 50}k tokens`;
        const tx = x + 18 + c.measureText(txt).width > W - 40 ? x - 18 - c.measureText(txt).width : x + 18;
        c.fillStyle = 'rgba(11,9,18,0.75)'; c.fillRect(tx - 4, y - 11, c.measureText(txt).width + 8, 22);
        c.fillStyle = '#fff8e8'; c.fillText(txt, tx, y + 1);
        c.restore();
      }
    },
  };
}
export type Camera = ReturnType<typeof makeCamera>;
