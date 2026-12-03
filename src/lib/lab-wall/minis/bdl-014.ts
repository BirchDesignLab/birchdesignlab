/**
 * BDL-014 Parallax: the piece's own hero, small. A stereo volume of Parallax terms drifts on a dark field, each eye drawn
 * warm (one model) or cool (the other) and added, so a term on the focus plane fuses to white and the rest split and
 * blur; the wordmark sits at one depth in the same volume. The pointer sets the focus plane, as it does on the page.
 * Ported from src/experiments/bdl-014/stage.js (the hero: vocabulary, depths, projection and colours are the page's).
 */
import { clamp, lerp, mulberry32 } from '../draw';
import type { Mini, MiniFactory } from '../types';
import { framed } from './shared';

export const hint = 'Move to pull focus';

const WARM = '#f5b041', COOL = '#5cc8f2', VOID = '#04080e', TEXT = '#e9eff6';
const ZMIN = 2.2, ZMAX = 10, ZC = (ZMIN + ZMAX) / 2;
const INV_NEAR = 1 / 2.6, INV_FAR = 1 / 9.6;
const tToZ = (t: number) => 1 / lerp(INV_NEAR, INV_FAR, t);
const TITLE_T = 0.36, TITLE_Z = tToZ(TITLE_T);
const DIFF_MAX = Math.max(Math.abs(INV_NEAR - 1 / TITLE_Z), Math.abs(INV_FAR - 1 / TITLE_Z));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const VOCAB: Array<[string, boolean]> = [
  ['builder', false], ['challenger', false], ['the crossing', false], ['frozen contract', false], ['mutant', false], ['probe', false],
  ['sealed reading', false], ['witness', false], ['ruling', false], ['receipt', false], ['ledger', false], ['settlement', false],
  ['precedent', false], ['consensus', false], ['blind', false], ['agreement', false], ['disagreement', false], ['evidence', false],
  ['clamp(x, lo, hi)', true], ['lo > hi', true], ['raise ValueError', true], ['clamp(5, 10, 1)', true],
  ['3 of 3 mutants caught', true], ['Verdict: ruled', true], ['claude -p', true], ['codex exec', true], ['parallax rule', true],
];
const SANS = '"Archivo Variable",Archivo,"Segoe UI",system-ui,sans-serif';
const MONO = '"JetBrains Mono Variable","JetBrains Mono","Cascadia Mono",Consolas,monospace';
const fontFor = (mono: boolean, px: number) => (mono ? '500 ' : '700 ') + px + 'px ' + (mono ? MONO : SANS);

/**
 * Pre-blurred word sprites, one set per eye colour, at the blur levels past the first: real defocus without per-frame
 * filters (as the page does). A term in focus (level 0) is set as text instead, so it is sharp at any size and pixel ratio.
 */
const FS = 30, LEVELS = [0, 4, 9];
let sprites: Array<Array<Array<HTMLCanvasElement | null>>> | null = null;
function buildSprites(): Array<Array<Array<HTMLCanvasElement | null>>> {
  const m = document.createElement('canvas').getContext('2d')!;
  const canFilter = 'filter' in m;
  return VOCAB.map(([t, mono]) => {
    m.font = fontFor(mono, FS);
    const tw = Math.ceil(m.measureText(t).width);
    return [WARM, COOL].map((col) => LEVELS.map((b) => {
      if (b === 0) return null;
      const pad = Math.ceil(b * 1.6 + 6), cv = document.createElement('canvas');
      cv.width = tw + pad * 2; cv.height = Math.ceil(FS * 1.3) + pad * 2;
      const x = cv.getContext('2d')!;
      x.font = fontFor(mono, FS); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
      const px = cv.width / 2, py = cv.height / 2;
      if (canFilter) { x.filter = `blur(${b / 2}px)`; x.fillText(t, px, py); }
      else { x.globalAlpha = 0.18; for (let j = 0; j < 12; j++) { const a = (j / 12) * Math.PI * 2; x.fillText(t, px + Math.cos(a) * b * 0.6, py + Math.sin(a) * b * 0.6); } }
      return cv;
    }));
  });
}

type P3 = { x: number; y: number; z: number };

/** The wordmark at a few blur levels (as a share of the most it blurs), pre-rendered per box so a frame only draws pictures. */
const MARK_LEVELS = [0, 0.5, 1];
interface Mark { core: HTMLCanvasElement[]; warm: HTMLCanvasElement[]; cool: HTMLCanvasElement[]; w: number; h: number }
function buildMark(W: number, wordPx: number, dpr: number): Mark {
  const h = Math.ceil(wordPx * 1.7), w = Math.ceil(W);
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = `850 ${wordPx}px ${SANS}`;
  const txt = 'parallax', track = wordPx * 0.025;
  const widths = [...txt].map((ch) => probe.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) - track * (txt.length - 1);
  const canFilter = 'filter' in probe;
  const one = (paint: (i: number) => string, blur: number, glow: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
    const x = cv.getContext('2d')!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.font = `850 ${wordPx}px ${SANS}`; x.textBaseline = 'alphabetic';
    if (canFilter && blur > 0.05) x.filter = `blur(${blur.toFixed(2)}px)`;
    let lx = (w - total) / 2;
    const y = h * 0.5 + wordPx * 0.32;
    for (let i = 0; i < txt.length; i++) {
      x.fillStyle = paint(i);
      if (glow) { x.shadowColor = paint(i); x.shadowBlur = wordPx * 0.25; }
      x.fillText(txt[i]!, lx, y);
      lx += widths[i]! - track;
    }
    return cv;
  };
  const most = wordPx * 0.085;
  const alt = (i: number) => (i % 2 ? WARM : COOL);
  return {
    core: MARK_LEVELS.map((l) => one(alt, l * most * 0.28, l < 0.25)),
    warm: MARK_LEVELS.map((l) => one(() => WARM, l * most * 0.2, false)),
    cool: MARK_LEVELS.map((l) => one(() => COOL, l * most * 0.2, false)),
    w, h,
  };
}

const factory: MiniFactory = (): Mini => {
  let W = 0, H = 0, DPR = 1, mark: Mark | null = null;
  const rnd = mulberry32(7);
  const words = VOCAB.map(() => ({ x: (rnd() * 2 - 1) * 4.6, y: (rnd() * 2 - 1) * 1.9, z: ZMIN + rnd() * (ZMAX - ZMIN) }));
  const dots: P3[] = Array.from({ length: 170 }, () => ({ x: (rnd() * 2 - 1) * 4.4, y: (rnd() * 2 - 1) * 2.4, z: ZMIN + rnd() * (ZMAX - ZMIN) }));
  const ring: P3[] = Array.from({ length: 121 }, (_, k) => { const an = (k / 120) * Math.PI * 2; return { x: Math.cos(an) * 3.1, y: Math.sin(an) * 0.55 + 0.25, z: ZC + Math.sin(an) * 3.4 }; });
  let tCur = TITLE_T, angle = 0.35, wordPx = 40;
  const rot = (p: P3, ca: number, sa: number): P3 => { const dz = p.z - ZC; return { x: p.x * ca - dz * sa, y: p.y, z: ZC + p.x * sa + dz * ca }; };

  /** The wordmark: crisp alternating letters on the plane, warm and cool copies split and blurred off it (as the page sets it). */
  function wordmark(c: CanvasRenderingContext2D, conv: number) {
    if (!mark && typeof document !== 'undefined') mark = buildMark(W, wordPx, DPR);
    if (!mark) return;
    const n = clamp((1 / conv - 1 / TITLE_Z) / DIFF_MAX, -1, 1), a = Math.abs(n);
    const d = n * wordPx * 0.085, f = 1 - 0.9 * smooth(0.015, 0.38, a), g = smooth(0, 0.18, a);
    // the blur level nearest to how far off the plane the title is
    let li = 0;
    MARK_LEVELS.forEach((l, i) => { if (Math.abs(l - a) < Math.abs(MARK_LEVELS[li]! - a)) li = i; });
    const y = H * 0.5 - mark.h * 0.5;
    c.save();
    if (g > 0.01) {
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = g * 0.9;
      c.drawImage(mark.warm[li]!, -d, y, mark.w, mark.h);
      c.drawImage(mark.cool[li]!, d, y, mark.w, mark.h);
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = f;
    c.drawImage(mark.core[li]!, 0, y, mark.w, mark.h);
    c.restore();
  }

  return {
    t0: 0,
    resize(w, h, dpr) {
      W = w; H = h; DPR = dpr || 1; mark = null;
      // the wordmark as wide as the page sets it against its hero: about three quarters of the width, never taller than a third of the box
      wordPx = Math.max(18, Math.min(W * 0.2, H * 0.34));
    },
    // rest: the focus plane on the title, so the wordmark is crisp and the field around it splits warm and cool
    rest() { tCur = TITLE_T; angle = 0.35; return 0; },
    draw(c, t, dt, p) {
      if (!sprites && typeof document !== 'undefined') sprites = buildSprites();
      const step = Math.min(dt, 0.1);
      // the pointer sets the plane across the box, as on the page; left alone it drifts slowly through the volume and back
      const want = p.a > 0.2 ? clamp((p.x - 0.06) / 0.88) : TITLE_T + Math.sin(t * 0.35) * 0.3;
      tCur += (want - tCur) * Math.min(1, step * 4.5);
      angle += step * 0.04;
      const conv = tToZ(tCur);
      const fl = Math.min(W, H * 1.6) * 0.62, E = 0.34, cx = W * 0.5, cy = H * 0.48;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      c.fillStyle = VOID; c.fillRect(0, 0, W, H);
      const rw = words.map((w, i) => ({ ...rot(w, ca, sa), i })).sort((a, b) => b.z - a.z);
      const rd = dots.map((d) => rot(d, ca, sa));
      const rr = ring.map((d) => rot(d, ca, sa));
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let eye = -1; eye <= 1; eye += 2) {
        const ex = (eye * E) / 2, col = eye < 0 ? WARM : COOL, ci = eye < 0 ? 0 : 1;
        c.fillStyle = col; c.strokeStyle = col;
        for (const q of rd) {
          const sx = cx + fl * ((q.x - ex) / q.z + ex / conv), sy = cy + (fl * q.y) / q.z;
          const B = Math.abs(fl * E * (1 / conv - 1 / q.z)) * 0.22, near = 1 - (q.z - ZMIN) / (ZMAX - ZMIN);
          const r0 = Math.max(0.7, 3.2 / q.z) * 1.2 + B * 1.1;
          c.globalAlpha = clamp((0.22 + 0.5 * near) / (1 + B * 0.5), 0.04, 1);
          c.fillRect(sx - r0 / 2, sy - r0 / 2, r0, r0);
        }
        c.globalAlpha = 0.3; c.lineWidth = 1; c.beginPath();
        rr.forEach((q, j) => { const qx = cx + fl * ((q.x - ex) / q.z + ex / conv), qy = cy + (fl * q.y) / q.z; if (j) c.lineTo(qx, qy); else c.moveTo(qx, qy); });
        c.stroke();
        if (!sprites) continue;
        for (const w of rw) {
          const wx = cx + fl * ((w.x - ex) / w.z + ex / conv), wy = cy + (fl * w.y) / w.z;
          const size = Math.max(8, (fl * 0.14) / w.z), Bw = Math.abs(fl * E * (1 / conv - 1 / w.z)) * 0.2;
          const wantB = (Bw * FS) / size;
          let li = 0, best = 1e9;
          LEVELS.forEach((lv, L) => { const dd = Math.abs(lv - wantB); if (dd < best) { best = dd; li = L; } });
          const spr = sprites[w.i]![ci]![li] ?? null;
          const nearW = 1 - (w.z - ZMIN) / (ZMAX - ZMIN);
          const dw = spr ? (spr.width * size) / FS : size * 4, dh = spr ? (spr.height * size) / FS : size;
          // a clear zone around the wordmark, as the page keeps one: terms fade as they reach it
          const gapY = Math.abs(wy - H * 0.5) - wordPx * 0.75, gapX = Math.abs(wx - W * 0.5) - W * 0.42;
          const cf = 0.05 + 0.95 * smooth(0, 18, Math.max(gapY, gapX, 0));
          c.globalAlpha = clamp((0.34 + 0.6 * nearW) / (1 + Bw * 0.06), 0.08, 1) * cf;
          if (c.globalAlpha < 0.03) continue;
          if (spr) c.drawImage(spr, wx - dw / 2, wy - dh / 2, dw, dh);
          else { c.font = fontFor(VOCAB[w.i]![1], size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(VOCAB[w.i]![0], wx, wy); }
        }
      }
      c.restore();
      wordmark(c, conv);
      // where the plane is: a thin rule and a word, while the pointer sets it
      if (p.a > 0.2) {
        const x = clamp(p.x) * W;
        c.save(); c.globalAlpha = 0.5 * p.a; c.strokeStyle = TEXT; c.setLineDash([2, 6]);
        c.beginPath(); c.moveTo(x + 0.5, H * 0.08); c.lineTo(x + 0.5, H * 0.92); c.stroke(); c.restore();
      }
    },
  };
};

// open, the field sits in the room the controls leave it (framed)
export default framed(factory);
