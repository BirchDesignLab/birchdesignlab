/**
 * BDL-015 Tare: the page's pour, small. One session rises as a thermal column to Tare's dashed 300k line and glows
 * past it, then splits into four cool columns on the same scale: a manager and three lanes, all under the
 * line. Drawn with the page's own heat field (src/experiments/bdl-015/heat.ts) on the same 0 to 400k scale.
 */
import { clamp } from '../draw';
import type { Mini, MiniFactory } from '../types';
import { framed } from './shared';
import { makeField, type Col } from '../../../experiments/bdl-015/heat';

export const hint = 'Tap to pour';

const GROUND = '#0b0912', INK = '#f3eef8', SOFT = '#c6bdd4', LINE_INK = '#ff4d6d';
const PX = 'VT323,Consolas,"Cascadia Mono",monospace';
const POURED = 309_100, LINE = 300_000;
const FLEET = [96_000, 100_000, 100_000, 100_000];
const NAMES = ['manager', 'lane-a', 'lane-b', 'lane-c'];
const SPOTS = [0.17, 0.39, 0.61, 0.83];
// one cycle: pour 0-3s, held past the line to 4.6s, split to 5.6s, held as four to 9s, gone by 9.6s
const POUR = 3, HOLD = 4.6, SPLIT = 5.6, FOUR = 9, CYCLE = 9.6;
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;

const factory: MiniFactory = (): Mini => {
  let W = 0, H = 0, tc = 0;
  const field = makeField(0.22, 0.1);
  /** The columns at time s into a cycle, and how bright the labels are. */
  const at = (s: number): { cols: Col[]; split: number; fade: number; ctx: number } => {
    // the pour comes in calls: the level steps up twenty times, as the page's Pour does
    const ctx = s < POUR ? (Math.floor((s / POUR) * 20) / 20) * POURED : POURED;
    const split = s < HOLD ? 0 : ease((s - HOLD) / (SPLIT - HOLD));
    const fade = s < FOUR ? 1 : 1 - clamp((s - FOUR) / (CYCLE - FOUR));
    // in a box much wider than tall the columns keep their shape and gather in the middle, as they would in a squarer one
    const u = W > 0 ? Math.min(1, (2.2 * H) / W) : 1;
    const w1 = 0.22 * u, w4 = 0.15 * u;
    const cols: Col[] = split <= 0
      ? [{ x: 0.5, w: w1, ctx: ctx * fade }]
      : FLEET.map((f, i) => ({ x: 0.5 + (SPOTS[i]! - 0.5) * u * split, w: w1 - (w1 - w4) * split, ctx: (ctx + (f - ctx) * split) * fade }));
    return { cols, split, fade, ctx };
  };
  return {
    t0: 0,
    resize(w, h) { W = w; H = h; },
    // rest: the poured session held just past the line, its figure above it
    rest() { tc = 0; return 3.8; },
    enter(_p, t) { const s = (((t - tc) % CYCLE) + CYCLE) % CYCLE; if (s > POUR) tc = t; },
    draw(c, t) {
      const s = (((t - tc) % CYCLE) + CYCLE) % CYCLE;
      const { cols, split, fade } = at(s);
      c.fillStyle = GROUND; c.fillRect(0, 0, W, H);
      field.draw(c, cols, 0, 0, W, H);
      // the 300k line, dashed, across the frame
      const ly = field.topY(LINE) * H;
      c.save(); c.strokeStyle = LINE_INK; c.globalAlpha = 0.9; c.lineWidth = 1.5; c.setLineDash([6, 5]);
      c.beginPath(); c.moveTo(0, Math.round(ly) + 0.5); c.lineTo(W, Math.round(ly) + 0.5); c.stroke(); c.restore();
      const fs = clamp(Math.round(H * 0.085), 13, 24);
      c.font = `${fs}px ${PX}`; c.textBaseline = 'bottom';
      c.fillStyle = '#ffb8c4'; c.textAlign = 'left'; c.fillText('300k line', 8, ly - 3);
      // each column's figure at its top, its name at its foot
      c.textAlign = 'center';
      c.globalAlpha = fade;
      for (const [i, col] of cols.entries()) {
        // while the four still overlap their figures would pile up: they show once the columns part
        if (col.ctx < 1000 || (split > 0 && split < 0.5)) continue;
        const ty = field.topY(col.ctx) * H - 6;
        c.fillStyle = INK; c.font = `${fs}px ${PX}`;
        c.fillText(`${Math.round(col.ctx / 1000)}k`, col.x * W, ty);
        if (split > 0.6 && Math.min(W, 2.2 * H) * 0.2 > 56) { c.fillStyle = SOFT; c.font = `${Math.round(fs * 0.8)}px ${PX}`; c.fillText(NAMES[i]!, col.x * W, H - 4); }
      }
      c.globalAlpha = 1;
    },
  };
};

// open, the camera sits in the room the controls leave it (framed)
export default framed(factory);
