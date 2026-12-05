/**
 * BDL-015 Tare: the page's repeated pieces as HTML strings. Experiment.astro renders the first frame with them at build
 * time (so the page carries its proof with JavaScript off) and the stage re-renders with the same functions as the
 * visitor plays, so the two can never drift apart.
 */
import { colorAt, tempOf } from './heat';
import {
  CHOICE_AT, END, SESSIONS, SLIPS, ctxAt, eventsOf, modelName, tok, usd, NEXT,
  type Feed, type Frame, type Path,
} from './model';

export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = (t: number): string => `${((t / END) * 100).toFixed(2)}%`;
/** The feeds round a price under a cent to the cent (Tare's usd() would print $0.010, which reads as a typo at a glance). */
const cents = (n: number): string => (n < 0.01 ? '$0.01' : usd(n));

/* ---------------- the four feeds ---------------- */

export const feedHead = (f: Feed): string => `<span class="nm">${f.id}</span><small>${modelName(f.model)}</small>`;

/**
 * The feed's foot: its state, its context, and the next call; past the line, how far past (from the band's alarm row) in
 * place of the price. The band's buttons stay in the slip's manager log: on a feed they wrapped the foot to two lines.
 */
export const feedFoot = (f: Feed): string => {
  const cls = f.state === 'fresh' ? 'fresh' : f.state;
  const word = f.state === 'fresh' ? 'fresh from the handoff' : f.state;
  // the band's row: `352k · 52k past the line · Hand off · $0.13 · ...`; a raw count under 1k reads as noise on a feed
  const past = f.band ? f.band.split(' · ')[1]!.replace(/^\d{1,3} past/, 'just past') : '';
  const tail = f.band
    ? ` <span class="al"><span class="d">${esc(past)}</span></span>`
    : `<span class="nx"> · next call ${cents(f.next)}</span>`;
  return `<span class="s ${cls}">${word}</span><b>${tok(f.ctx)}</b>${tail}`;
};

/** The column without JavaScript: a plain bar at the context's height, in the colour its top would glow. */
export const feedFallback = (ctx: number, base: number): string => {
  const h = (1 - base - 0.06) * Math.min(ctx / 400_000, 1.04) * 100;
  return `bottom:${(base * 100).toFixed(1)}%;height:${h.toFixed(1)}%;background:linear-gradient(0deg, ${colorAt(0.35)}, ${colorAt(tempOf(ctx))})`;
};

/* ---------------- the timeline: four heat rows ---------------- */

/** One row's heat across the hour, as a CSS gradient; past `cut` (lane-b before you choose) the row is hatched. */
export const stripCss = (id: string, path: Path, cut: number | null): string => {
  const s = SESSIONS.find((x) => x.id === id)!;
  const stops: string[] = [];
  const to = cut ?? END;
  for (let m = 0; m <= to; m += 1) stops.push(`${colorAt(tempOf(ctxAt(s, m, path)) * (id === 'manager' ? 0.9 : 1))} ${pct(m)}`);
  if (cut !== null) stops.push(`#1a1624 ${pct(cut)}`, `#1a1624 100%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
};

/** Each row's marks: a lane's messages, the manager's wakes, the handoff or the crossing, and the merges. */
export const marks = (path: Path, chosen: boolean): Record<string, string> => {
  const out: Record<string, string> = { manager: '', 'lane-a': '', 'lane-b': '', 'lane-c': '' };
  const lane = (k: string) => (k[0] === 'a' ? 'lane-a' : k[0] === 'b' ? 'lane-b' : 'lane-c');
  for (const e of eventsOf(path)) {
    const later = e.t > CHOICE_AT;
    const onB = (e.kind === 'msg' && lane(e.key) === 'lane-b') || e.kind === 'handoff' || e.kind === 'cross' || (e.kind === 'merge' && e.lane === 'lane-b');
    if (later && onB && !chosen) continue;
    if (e.kind === 'msg') out[lane(e.key)] += `<i class="mk msg${e.urgent ? ' urg' : ''}" style="left:${pct(e.t)}"></i>`;
    if (e.kind === 'wake') out.manager += `<i class="mk wake" style="left:${pct(e.t)}"></i>`;
    if (e.kind === 'handoff') out['lane-b'] += `<span class="mk ho" style="left:${pct(e.t + 2.2)}"><span class="lg">handoff</span><span class="sh">H</span></span>`;
    if (e.kind === 'cross') out['lane-b'] += `<span class="mk cross" style="left:${pct(e.t)}">300k</span>`;
    if (e.kind === 'merge') out[e.lane] += `<span class="mk pr" style="left:${pct(e.t)}">PR</span>`;
  }
  if (!chosen) out['lane-b'] += `<span class="mk unk" style="left:${pct(CHOICE_AT)}">you choose</span>`;
  return out;
};

/** The row's value at the playhead, right of the strip. */
export const rowVal = (f: Feed): string => `${tok(f.ctx)}`;

/* ---------------- the lane message slip ---------------- */

const kv = (t: string): string => esc(t).replace(/^([A-Z]+:)/gm, '<span class="k">$1</span>');

/** The slip folded to its ASK and stamp, the whole message and the manager's turn behind one disclosure. */
export const slipHtml = (f: Frame, open: boolean): string => {
  if (!f.slip) {
    return `<span class="hd">${f.clock} UTC</span><p class="ask">The manager briefs three lanes, then sleeps. Nothing printed yet.</p>`;
  }
  const s = f.slip;
  const log = [...(f.band ? [`band: ${f.band}`] : []), ...(f.log.length ? f.log : [`manager ${f.awake ? 'awake' : 'asleep'}: ${f.inbox}`]), ...(f.board.length ? [`board: ${f.board[f.board.length - 1]}`] : [])];
  return `<span class="hd">${esc(s.head)}</span><p class="ask">${kv(s.ask)}</p><div class="stamp">${esc(s.stamp[0])}<small>${esc(s.stamp[1])}</small></div>`
    + `<details class="more"${open ? ' open' : ''}><summary>Read the whole message</summary><pre>${kv(s.text)}</pre>`
    + `<p class="lt">What the manager sees and does, in Tare's own lines:</p><ul class="mgr">${log.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>`;
};

/** The "you" row: a ring for each merge, and the fleet's thesis once there is one. */
export const youHtml = (merges: number): string =>
  merges ? `${'<span class="pr">PR</span>'.repeat(merges)}<span class="yt">You merged ${merges}. That is all you did.</span>` : '<span class="yt">You only merge. No pull request yet.</span>';

/* ---------------- flow ---------------- */

export const pslipHtml = (i: number): string => {
  const s = SLIPS[i % SLIPS.length]!;
  return `<h3>${s.name}</h3><p>${esc(s.what)}</p><pre>${esc(s.line)}</pre>`;
};
/** What a slip did to the next call on the poured 309k session. */
export const tallyRow = (i: number): string => {
  const s = SLIPS[i % SLIPS.length]!;
  const price = s.kind === 'kept' ? 'not priced' : s.kind === 'spent' ? `about ${usd(NEXT.warm)}, spent` : `${usd(NEXT.warm)}, not spent`;
  return `<li class="${s.kind}"><span class="n">${s.name}</span><span class="r">${esc(s.row)}</span><span class="p">${price}</span></li>`;
};
