/**
 * BDL-015 Tare: sessions drawn as a thermal camera sees heat. Each session is a column whose height is its context on
 * Tare's shared scale (0 to 400k, the line at 300k) and whose temperature is that same context against the line: the
 * column turns yellow as it reaches the line and white past it. A scalar field at low resolution, mapped through an
 * iron colormap and scaled up smoothly, so every pixel is a chart of the numbers it is given.
 *
 * Used by the page's stage (the hero camera, the four feeds) and by the wall miniature.
 */
import { LINE, SCALE } from './tare/scale.js';

/** One column: centre x and width as shares of the frame, its context in tokens, dim for a sleeping session. */
export interface Col { x: number; w: number; ctx: number; dim?: boolean }

// the iron colormap: ground, indigo, violet, red, orange, yellow (the line), white-hot (past it)
const STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0, [14, 11, 24]], [0.18, [43, 16, 92]], [0.38, [128, 28, 118]], [0.58, [222, 64, 48]], [0.74, [255, 150, 34]], [0.86, [255, 214, 80]], [1, [255, 246, 220]],
];
const LUT = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1]![0]) k++;
    const [a, ca] = STOPS[k]!, [b, cb] = STOPS[k + 1]!;
    const f = Math.min(1, Math.max(0, (t - a) / (b - a)));
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = ca[c]! + (cb[c]! - ca[c]!) * f;
  }
  return lut;
})();

export const colorAt = (t: number): string => {
  const i = Math.max(0, Math.min(255, Math.round(t * 255))) * 3;
  return `rgb(${LUT[i]},${LUT[i + 1]},${LUT[i + 2]})`;
};
/** Context to temperature: the 300k line sits at 0.86 (yellow); past it the column heads for white within 60k. */
export const tempOf = (ctx: number): number => (ctx <= LINE ? 0.12 + 0.74 * (ctx / LINE) : Math.min(1, 0.86 + 0.14 * ((ctx - LINE) / 60_000)));
/** The scale bar's fill: at each height, the colour a column that tall would glow at its top. */
export const rampCss = (dir = '0deg'): string =>
  `linear-gradient(${dir}, ${[0, 50e3, 100e3, 150e3, 200e3, 250e3, 300e3, 330e3, 360e3, 400e3].map((v) => `${colorAt(tempOf(v))} ${((v / SCALE) * 100).toFixed(1)}%`).join(', ')})`;

/** Where a context sits in the frame, 0 at the top, given the frame's bottom margin. */
export const topOf = (ctx: number, base: number): number => 1 - (base + (1 - base - 0.06) * Math.min(ctx / SCALE, 1.04));

/** The field for these columns, painted into `img` (W by H). */
function paint(img: ImageData, cols: readonly Col[], base: number, noise: Float32Array): void {
  const { width: W, height: H, data: d } = img;
  const usable = 1 - base - 0.06;
  const cs = cols.map((c) => ({ top: base + usable * Math.min(c.ctx / SCALE, 1.04), t: tempOf(c.ctx) * (c.dim ? 0.55 : 1), x: c.x, hw: c.w / 2 }));
  for (let y = 0; y < H; y++) {
    const fy = 1 - (y + 0.5) / H; // 0 at the bottom
    for (let x = 0; x < W; x++) {
      const fx = (x + 0.5) / W;
      let v = 0.04;
      for (const c of cs) {
        const dx = Math.max(0, Math.abs(fx - c.x) - c.hw * 0.55) / (c.hw * 0.9);
        const gx = Math.exp(-dx * dx * 2.2);
        if (gx < 0.01) continue;
        let gy: number;
        if (fy < base) gy = Math.exp(-(((base - fy) / 0.05) ** 2)) * 0.6;
        else if (fy <= c.top) gy = 0.72 + 0.28 * ((fy - base) / Math.max(c.top - base, 1e-3));
        else gy = Math.exp(-(((fy - c.top) / 0.035) ** 2));
        v = Math.max(v, c.t * gx * gy);
      }
      v = Math.min(1, Math.max(0, v + noise[y * W + x]!));
      const i = Math.round(v * 255) * 3, o = (y * W + x) * 4;
      d[o] = LUT[i]!; d[o + 1] = LUT[i + 1]!; d[o + 2] = LUT[i + 2]!; d[o + 3] = 255;
    }
  }
}

const noiseOf = (n: number): Float32Array => {
  const out = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; out[i] = (seed / 2147483647 - 0.5) * 0.035; }
  return out;
};

/**
 * A low-resolution field you draw into any 2D context: `field.draw(ctx2d, cols, x, y, w, h)`. It keeps its buffer
 * between frames and rebuilds it only when the size changes.
 */
export function makeField(res = 0.25, base = 0.08) {
  let off: HTMLCanvasElement | null = null, octx: CanvasRenderingContext2D | null = null, img: ImageData | null = null, noise = noiseOf(0);
  let W = 0, H = 0;
  return {
    base,
    topY: (ctx: number) => topOf(ctx, base),
    /** x, y, w, h in the context's units; cw, ch the same box in CSS px, which sets the field's resolution. */
    draw(c: CanvasRenderingContext2D, cols: readonly Col[], x: number, y: number, w: number, h: number, cw = w, ch = h) {
      const nw = Math.max(8, Math.round(cw * res)), nh = Math.max(8, Math.round(ch * res));
      if (!off) { off = document.createElement('canvas'); octx = off.getContext('2d'); }
      if (nw !== W || nh !== H) { W = nw; H = nh; off.width = W; off.height = H; img = octx!.createImageData(W, H); noise = noiseOf(W * H); }
      paint(img!, cols, base, noise);
      octx!.putImageData(img!, 0, 0);
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(off, x, y, w, h);
    },
  };
}

/** A field that fills one canvas element, sized to the element's box (call size() when the box changes). */
export function makeHeat(canvas: HTMLCanvasElement, { res = 0.25, base = 0.08 }: { res?: number; base?: number } = {}) {
  const c = canvas.getContext('2d')!;
  const field = makeField(res, base);
  let cw = 0, ch = 0;
  const size = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cw = r.width; ch = r.height;
    canvas.width = Math.max(2, Math.round(r.width * dpr));
    canvas.height = Math.max(2, Math.round(r.height * dpr));
  };
  size();
  return {
    size,
    base,
    topY: field.topY,
    draw: (cols: readonly Col[]) => field.draw(c, cols, 0, 0, canvas.width, canvas.height, cw, ch),
  };
}
