/** BDL-010 The Portal: the frame crosses between schools. Ported from the mockup's spec-c.js. */
import { TAU, clamp, easeOut, rr } from '../draw';
import { NO_INSET } from '../types';
import type { HintAt, Inset, Mini, MiniFactory } from '../types';
import { SCHOOLS } from './shared';

export const hint = 'Move to cross styles';

/** A face shorter than this (px, open) sets its own wordmark where the chip's strip at the foot is: the chip goes to the top right, which holds only shapes. */
export const SHORT_FACE = 260;
export function hintAt(_w: number, h: number): HintAt | null {
  return h < SHORT_FACE ? { x: 1, y: 0 } : null;
}

type Portal = { to: number; t0: number; x: number; y: number };

/** Played on its own (no pointer or finger on it: the phone's middle tile, a focused tile), it holds a style this long
    before stepping to the next (#346: the wall's own wander once crossed a style about every 1.3s on phones). */
const AUTO_STEP = 7;

const factory: MiniFactory = (): Mini => {
  let W = 0, H = 0, I: Inset = NO_INSET, cur = 0, portal: Portal | null = null, nextAuto = AUTO_STEP;
  const go = (to: number, t: number, x: number, y: number) => { if (portal) cur = portal.to; portal = { to, t0: t, x, y }; };
  return {
    t0: 0,
    resize(w, h, _dpr, inset = NO_INSET) { W = w; H = h; I = inset; },
    // rest: one complete design style card (Bauhaus, which composes for wide and tall boxes alike), no crossing under way, at every size
    rest() { return 0; },
    draw(c, t, _dt, p) {
      const want = Math.min(5, Math.floor(p.x * 6));
      // the pointer chooses the style only when it is a real one: the wall's wander on an undriven tile is not a choice
      if (p.driven && p.a > 0.5) { const tgt = portal ? (portal as Portal).to : cur; if (want !== tgt) { go(want, t, p.x * W, p.y * H); nextAuto = t + AUTO_STEP; } }
      else if (t > nextAuto && !portal) { go((cur + 1) % 6, t, W * 0.5, H * 0.55); nextAuto = t + AUTO_STEP; }
      SCHOOLS[cur]!.d(c, W, H, t);
      const pt = portal as Portal | null;
      if (pt) {
        const u = clamp((t - pt.t0) / 1.0), r = easeOut(u) * Math.hypot(W, H);
        c.save(); c.beginPath(); c.arc(pt.x, pt.y, r, 0, TAU); c.clip(); SCHOOLS[pt.to]!.d(c, W, H, t); c.restore();
        c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - u)})`; c.lineWidth = 3; c.beginPath(); c.arc(pt.x, pt.y, r, 0, TAU); c.stroke();
        if (u >= 1) { cur = pt.to; portal = null; }
      }
      // caption and six ticks: the zones the pointer chooses between
      const now = portal as Portal | null;
      const shown = now ? now.to : cur, fs = clamp(H * 0.036, 10, 14);
      c.font = `${fs}px Marcellus, serif`; const label = `${shown + 1} / 6  ${SCHOOLS[shown]!.n}`;
      const lw = c.measureText(label).width + 22;
      // open, the caption hangs under Back and the counter, clear of them (the inset); the style card behind it runs full bleed
      const lx = Math.max(14, I.left), ly = Math.max(14, I.top);
      rr(c, lx, ly, lw, fs * 2.1, fs * 1.05); c.fillStyle = 'rgba(15,12,10,.62)'; c.fill();
      c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(label, lx + 11, ly + fs * 1.05 + 1);
      const ty = H - Math.max(12, I.bottom);
      for (let i = 0; i < 6; i++) { const zx = (i + 0.5) * (W / 6), on = i === shown; c.fillStyle = on ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.45)'; rr(c, zx - (on ? 14 : 7), ty, on ? 28 : 14, 3, 1.5); c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; }
    },
  };
};

export default factory;
