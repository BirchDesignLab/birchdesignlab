/**
 * BDL-015 Tare: the page's numbers and words. Pure (no DOM), so the page renders its first frame at build time from
 * the same code the stage runs in the browser.
 *
 * Every price, figure and line format here is Tare's own code, ported by scripts/lab/port-tare.mjs into ./tare/. What
 * is ours is the DEMO data those functions run on: one Opus 5.5 session poured call by call, and one invented fleet
 * afternoon. The page labels both as demo.
 *
 * Facts the fleet leans on (Tare repo):
 *   tare/skills/lean-manager/SKILL.md: run the manager on Sonnet, send a real ruling to a one-shot Opus subagent; "The
 *     lean target is a context of about 300k tokens: a fresh session whose state lives in files starts near 100k";
 *     hand over at a task or wave boundary; the developer merges every PR.
 *   docs/features/inbox-batcher.md and inbox-batcher/index.tsx: while the manager is idle a lane message is held; the
 *     held messages go as one digest when the oldest has waited 10 minutes or when 4 are held, and an urgent or
 *     blocked one delivers at once, taking everything held with it.
 *   docs/features/sdd.md: a clean task costs 4 agents.
 */
import { LIST_PRICES } from './tare/prices.js';
import { LINE, SCALE, MINUTE, growthPerCall, callsToLine, warmthOf } from './tare/scale.js';
import { callCost } from './tare/pricing.js';
import { tok, usd, dur, statusText, nextCallCost, handoffCost } from './tare/format.js';
import { restText } from './tare/gauge.js';
import { digestText, bandText, statusText as inboxStatusText, isUrgent } from './tare/inbox.js';
import { postLine } from './tare/board.js';
import { FIELDS, OPTION_LINE } from './tare/lane-message.js';
import { COMMON_ROLES } from './tare/roles.js';
import { SOURCE } from './tare/source.js';

export { LINE, SCALE, tok, usd, dur, restText, SOURCE };

export const OPUS = 'claude-opus-5-5';
export const SONNET = 'claude-sonnet-5-5';
export const HAIKU = 'claude-haiku-5-5';
type Model = typeof OPUS | typeof SONNET | typeof HAIKU;
const NAME: Record<Model, string> = { [OPUS]: 'Opus 5.5', [SONNET]: 'Sonnet 5.5', [HAIKU]: 'Haiku 5.5' };
export const modelName = (m: Model): string => NAME[m];

interface Price { in: number; out: number; read: number }
const rowOf = (m: string): Price => (LIST_PRICES as unknown as ReadonlyArray<readonly [RegExp, Price]>).find(([re]) => re.test(m))![1];
/** `$4` or `$0.10`, per million tokens. */
export const perM = (n: number): string => (n < 1 ? `$${n.toFixed(2)}` : `$${n}`);
export const rates = (m: Model): Price => rowOf(m);

/* ---------------- core: one Opus 5.5 session, poured call by call ---------------- */

// DEMO: each call's new tokens (written to a 1h cache) and its output are invented; the price of each is Tare's
// callCost on Tare's price table. 20 calls that end at 309k, past the 300k line.
const DEMO_CALLS: ReadonlyArray<readonly [number, number]> = [
  [27_100, 900], [6_200, 1_400], [11_800, 1_100], [9_400, 2_600], [14_200, 900], [21_000, 1_800], [8_300, 700],
  [17_600, 2_200], [12_400, 1_300], [9_900, 1_600], [24_800, 1_100], [13_100, 2_400], [10_700, 900], [16_300, 1_700],
  [11_200, 1_200], [19_500, 2_000], [12_900, 800], [15_400, 1_500], [8_800, 1_900], [9_400, 1_100],
];

export interface Call { n: number; read: number; wrote: number; output: number; ctx: number; cost: number; session: number; status: string; rest: string }

/** A ledger as much as statusText reads of one, for a session with these calls. */
const glance = (ctx: number, costs: number[], session: number, cacheLeftMs: number) => ({
  ledger: { engine: { ctxTokens: ctx, costUsd: session, rateLimits: [] }, last: { mainCosts: costs }, totals: { cost: session } },
  month: null, monthKey: '2026-12', budget: 0, isWorking: false, cacheLeftMs,
});

export const SESSION: Call[] = (() => {
  let ctx = 0, session = 0;
  const costs: number[] = [], ctxs: number[] = [];
  return DEMO_CALLS.map(([wrote, output], i) => {
    const read = ctx;
    const cost = callCost(LIST_PRICES, OPUS, { input_tokens: 0, cache_creation_input_tokens: wrote, cache_read_input_tokens: read, output_tokens: output }, '1h');
    ctx += wrote + output;
    session += cost;
    costs.push(cost); ctxs.push(ctx);
    return {
      n: i + 1, read, wrote, output, ctx, cost, session,
      status: statusText(glance(ctx, costs, session, 60 * MINUTE)),
      rest: restText(ctx, callsToLine(ctx, growthPerCall(ctxs.slice(-9)))),
    };
  });
})();

export const LAST = SESSION[SESSION.length - 1]!;
/** The next call on the poured session, warm and cold, and Tare's handoff estimate there. */
export const NEXT = nextCallCost(LIST_PRICES, OPUS, LAST.ctx, '1h') as { warm: number; cold: number };
export const HANDOFF = handoffCost(LIST_PRICES, OPUS, LAST.ctx) as number;

/**
 * The band's alarm rows, in the formats band.tsx documents at its head (JSX there, so written out here):
 *   over the line                    332k · 32k past the line · Hand off · $0.15 · Compact · Hide
 *   over the line, the cache cooling 332k · cools in 3:39 · Hand off · $0.15 (cold $2.60) · Compact · Hide
 */
export const lineRow = (model: Model, ctx: number): string =>
  `${tok(ctx)} · ${tok(ctx - LINE)} past the line · Hand off · ${usd(handoffCost(LIST_PRICES, model, ctx))} · Compact · Hide`;
export const mmss = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const coolingRow = (model: Model, ctx: number, leftMs: number): string =>
  `${tok(ctx)} · cools in ${mmss(leftMs)} · Hand off · ${usd(handoffCost(LIST_PRICES, model, ctx))} (cold ${usd(nextCallCost(LIST_PRICES, model, ctx, '1h').cold)}) · Compact · Hide`;

/** The poured session left idle `minutes` on a one-hour cache: what sits beside the prompt and what the band says. */
export const idleAt = (minutes: number) => {
  const left = (60 - minutes) * MINUTE;
  const warmth = warmthOf(left, '1h') as 'warm' | 'cooling' | 'cold';
  const beside = warmth === 'warm' ? [`cache ${dur(left)}`, `next ${usd(NEXT.warm)}`] : warmth === 'cooling' ? [`cache ${mmss(left)}`, `cold ${usd(NEXT.cold)}`] : ['cache cold', `cold ${usd(NEXT.cold)}`];
  const band = warmth === 'warm' ? lineRow(OPUS, LAST.ctx) : warmth === 'cooling' ? coolingRow(OPUS, LAST.ctx, left) : `Cold: the next call writes all ${tok(LAST.ctx)} to the cache again, about ${usd(NEXT.cold)}.`;
  return { warmth, beside, band, left };
};

/** The handoff probe, scripts/probes/handoff-fork/RESULTS.md: token counts measured once at 300k; prices are our arithmetic. */
export const PROBE = (() => {
  const fork = { read: 288_808, wrote: 13_261, output: 4_551, seconds: 41 };
  const cold = { read: 56_280, wrote: 245_786, output: 4 };
  const price = (u: { read: number; wrote: number; output: number }) =>
    callCost(LIST_PRICES, OPUS, { input_tokens: 0, cache_creation_input_tokens: u.wrote, cache_read_input_tokens: u.read, output_tokens: u.output }, '1h') as number;
  return { fork: { ...fork, cost: price(fork) }, cold: { ...cold, cost: price(cold) } };
})();

/* ---------------- flow: the slips, priced against the poured session ---------------- */

/** The README's sample lines, and what each did to the next call on the poured 309k session. */
export const SLIPS = [
  { name: 'papercut', what: 'An Edit that missed only by line endings is matched and applied, not retried.', line: 'papercut: old_string differed from the file only in line endings; matched one place and applied it', row: 'a retried Edit', kind: 'skipped' },
  { name: 'turf', what: 'Another live session touched the file you are about to build on.', line: 'turf: the session on lane-a touched src/a.ts 3m ago in this work tree: re-read it before building on it.', row: 'a build on a stale file, then a redo', kind: 'skipped' },
  { name: 'checks', what: 'Your tests ran when the turn ended, failed, and started one follow-up turn.', line: 'checks: `npm test` failed (exit 1); follow-up turn 1 of 1 started (it costs tokens you did not type).', row: 'the follow-up turn checks started', kind: 'spent' },
  { name: 'condense', what: 'A long passing run reaches the model as its head and tail.', line: '... 287 lines left out by tare condense; full output: ~/.claude/tare/condense/<session>/3.txt ...', row: '287 lines kept out of every later call', kind: 'kept' },
] as const;

/* ---------------- fleet: one DEMO afternoon, 14:00 to 15:00 ---------------- */

export const T0 = Date.UTC(2026, 11, 4, 14, 0);
export const END = 60;
export const CHOICE_AT = 40;
export const HOLD = 10; // inboxBatcherHoldMinutes default
export const MAX_HELD = 4; // inboxBatcherMaxHeld default
export type Path = 'handover' | 'keep';
export const clock = (m: number): string => new Date(T0 + m * MINUTE).toISOString().slice(11, 16);
const at = (m: number): number => T0 + m * MINUTE;

type Keys = ReadonlyArray<readonly [number, number]>;
export interface Session { id: string; model: Model; branch: string; keys: Keys; keep?: Keys }

/** Each session's context over the afternoon, in tokens, minute by value. Lanes start near 100k (lean-manager). */
export const SESSIONS: Session[] = [
  { id: 'manager', model: SONNET, branch: 'main', keys: [[0, 96e3], [14, 96e3], [14.5, 99e3], [27, 99e3], [27.5, 104e3], [43, 104e3], [43.5, 109e3], [60, 109e3]] },
  { id: 'lane-a', model: SONNET, branch: 'feat/parser-errors', keys: [[0, 100e3], [9, 128e3], [14.5, 128e3], [38, 196e3], [43.5, 196e3], [57, 240e3], [60, 240e3]] },
  { id: 'lane-b', model: OPUS, branch: 'feat/cache-key',
    keys: [[0, 100e3], [17, 138e3], [27.5, 138e3], [40, 285e3], [43.3, 285e3], [43.4, 101e3], [52, 129e3], [60, 129e3]],
    keep: [[0, 100e3], [17, 138e3], [27.5, 138e3], [40, 285e3], [43.5, 285e3], [48, 309e3], [54, 331e3], [60, 352e3]] },
  { id: 'lane-c', model: SONNET, branch: 'feat/fixtures', keys: [[0, 100e3], [14, 118e3], [14.5, 118e3], [33, 188e3], [43.5, 188e3], [60, 214e3]] },
];

const interp = (keys: Keys, m: number): number => {
  if (m <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i]!;
    if (m <= b) {
      const [a, va] = keys[i - 1]!;
      // a handover is a step: the old session holds its context until the fresh one starts, never anything between
      if (vb < va - 50e3) return m < b ? va : vb;
      return va + (vb - va) * ((m - a) / (b - a));
    }
  }
  return keys[keys.length - 1]![1];
};
export const ctxAt = (s: Session, m: number, path: Path): number => Math.round(interp(path === 'keep' && s.keep ? s.keep : s.keys, m));

/** The demo shas, 40 hex each, as the lane message's HEAD wants them. */
const HEAD: Record<string, string> = {
  'lane-a': '9b2d41c07e6f35a8d1c4e2b7f90a6d3c58e1b4a2',
  'lane-b': '4e1c9a27b0d35f8e6a1c2d94b7f03e58a6c1d2b9',
  'lane-c': 'c7f30e9a12b84d6f5e0a39c1d7b2e48f6a90c3d1',
};

interface Msg {
  lane: string; state: string; ask: string; options: ReadonlyArray<readonly [string, string]>; evidence: string; reply: string; replyKeep?: string; ruling?: boolean;
  stamp: readonly [string, string]; stampKeep?: readonly [string, string];
  /** the same message in plain words, as the page prints it on the slip: what happened, what it asks, its two options */
  said: string; asks: string; picks: readonly [string, string];
}
export const MSGS: Record<string, Msg> = {
  a1: { lane: 'lane-a', ask: 'finished, next job', state: 'task 3 done: parse errors carry line and column; 31 tests pass',
    options: [['Take task 4 next', 'same files; the plan marks it independent of lane-b'], ['Stop here', 'write the handoff now; task 4 waits']],
    evidence: 'docs/plans/parser.md#t3', reply: 'lane-a takes task 4.', stamp: ['TASK 4 NEXT', 'answered at the wake'],
    said: 'Task 3 is done: parse errors now say which line and column. 31 tests pass.', asks: 'What next?', picks: ['Take task 4 next', 'Stop here'] },
  c1: { lane: 'lane-c', ask: 'blocked', state: 'fixture server will not start; 0 of 12 integration tests ran',
    options: [['Kill the stale run on port 4102 and retry', 'nothing else uses that port'], ['Move this lane to port 4103', 'one line in the brief']],
    evidence: 'scripts/scratch/lane-c/server.log', reply: 'lane-c: the port is held by a stale run; kill it and retry.', stamp: ['KILL AND RETRY', 'answered at once'],
    said: 'Stuck: the test server will not start, so none of the 12 tests ran.', asks: 'Stuck. Which fix?', picks: ['Kill the old run and retry', 'Move to another port'] },
  b1: { lane: 'lane-b', ask: 'ruling needed', state: 'cache key moved to config; 31 tests pass, 1 fails (session reuse)',
    options: [['Key by repo and branch', 'reuse survives a rebase; one migration line'], ['Key by head sha', 'exact, but every commit starts cold']],
    evidence: 'test/cache.test.ts:88', reply: 'Ruling: key the cache by repo and branch.', ruling: true, stamp: ['DECIDED', 'repo and branch'],
    said: 'The cache key moved into the config. 31 tests pass, 1 fails.', asks: 'A decision, please.', picks: ['Key it by repo and branch', 'Key it by commit'] },
  c2: { lane: 'lane-c', ask: 'push request', state: 'task 7 done, reviewed and tested',
    options: [['Push and open the PR', 'the developer reviews it'], ['Hold the push', 'task 8 first']], evidence: 'git log -1 feat/fixtures', reply: 'Push approved.', stamp: ['APPROVED', 'you review it'],
    said: 'Task 7 is done, reviewed and tested.', asks: 'Can I send it up for review?', picks: ['Send it up', 'Hold it'] },
  a2: { lane: 'lane-a', ask: 'push request', state: 'tasks 3 and 4 done; 44 tests pass',
    options: [['Push and open the PR', 'the developer reviews it'], ['Hold the push', 'wait for the cache key']], evidence: 'git log -2 feat/parser-errors', reply: 'Push approved.', stamp: ['APPROVED', 'you review it'],
    said: 'Tasks 3 and 4 are done. 44 tests pass.', asks: 'Can I send them up for review?', picks: ['Send them up', 'Hold them'] },
  b2: { lane: 'lane-b', ask: 'push request', state: 'task 5 done, reviewed and tested; context 285k',
    options: [['Push, then hand over', 'a task boundary; a fresh lane-b starts from the handoff'], ['Push and keep going', 'task 6 on this context']],
    evidence: 'git log -1 feat/cache-key', reply: 'Push approved. Then write docs/handoffs/12-04-26-lane-b.md and stop.', replyKeep: 'Push approved. Take task 6.',
    stamp: ['APPROVED, HAND OFF', 'at the end of a task'], stampKeep: ['APPROVED, KEEP GOING', 'task 6 on 285k'],
    said: 'Task 5 is done, reviewed and tested. This conversation is at 285k tokens.', asks: 'Can I send it up?', picks: ['Send it, then hand off', 'Send it and keep going'] },
  b3: { lane: 'lane-b', ask: 'finished, next job', state: 'read the handoff; task 6 done; 12 tests pass',
    options: [['Take task 8', 'the next task the plan gives this lane'], ['Stop here', 'nothing else is ready']], evidence: 'docs/plans/parser.md#t6', reply: '', stamp: ['WAITING', 'the manager is asleep'],
    said: 'Read the handoff, then finished task 6 on a small conversation. 12 tests pass.', asks: 'What next?', picks: ['Take task 8', 'Stop here'] },
  a3: { lane: 'lane-a', ask: 'finished, next job', state: 'tasks 3 and 4 sent up; task 9 is next in the plan',
    options: [['Take task 9', 'same files as task 4'], ['Stop here', 'write the handoff now']], evidence: 'docs/plans/parser.md#t9', reply: '', stamp: ['WAITING', 'the manager is asleep'],
    said: 'Tasks 3 and 4 are sent up. Task 9 is next in the plan.', asks: 'What next?', picks: ['Take task 9', 'Stop here'] },
};

/** One option line, set the way lean-lane-message's template sets ` 1. <option> (recommended): <consequence>`. */
const optionLine = (i: number, [opt, then]: readonly [string, string]): string =>
  OPTION_LINE.replace('1.', `${i + 1}.`).replace('<option>', opt).replace(i === 0 ? '<consequence>' : ' (recommended)', i === 0 ? then : '').replace('<consequence>', then);

/** The whole lane message, its fields in the template's order. */
export const msgText = (key: string): string => {
  const m = MSGS[key]!;
  const v: Record<string, string> = { LANE: m.lane, BRANCH: SESSIONS.find((s) => s.id === m.lane)!.branch, HEAD: HEAD[m.lane]!, STATE: m.state, ASK: m.ask, EVIDENCE: m.evidence };
  return (FIELDS as string[]).map((f) => (f === 'OPTIONS' ? ['OPTIONS:', ...m.options.map((o, i) => optionLine(i, o))].join('\n') : `${f}: ${v[f]}`)).join('\n');
};

/** When each lane stops and sends its one message. b3 only exists if lane-b handed over. */
const SENDS: ReadonlyArray<{ t: number; key: string; path?: Path }> = [
  { t: 9, key: 'a1' }, { t: 14, key: 'c1' }, { t: 17, key: 'b1' }, { t: 33, key: 'c2' }, { t: 38, key: 'a2' }, { t: 40, key: 'b2' },
  { t: 52, key: 'b3', path: 'handover' }, { t: 57, key: 'a3' },
];

export type Ev =
  | { t: number; kind: 'brief' }
  | { t: number; kind: 'msg'; key: string; urgent: boolean }
  | { t: number; kind: 'wake'; keys: string[]; why: 'urgent' | 'due' | 'full' }
  | { t: number; kind: 'reply'; keys: string[] }
  | { t: number; kind: 'handoff' }
  | { t: number; kind: 'cross' }
  | { t: number; kind: 'end' };

/**
 * The afternoon as events, with inbox-batcher's rule run over the sends: a message is held while the manager sleeps;
 * the held messages go as one digest when the oldest has waited HOLD minutes or MAX_HELD are held; an urgent one
 * (isUrgent, Tare's own test) goes at once with everything held. The manager answers each wake half a minute later.
 */
export const events = (path: Path): Ev[] => {
  const out: Ev[] = [{ t: 0, kind: 'brief' }];
  let held: Array<{ key: string; t: number }> = [];
  const wake = (t: number, why: 'urgent' | 'due' | 'full') => {
    const keys = held.map((h) => h.key);
    out.push({ t, kind: 'wake', keys, why }, { t: t + 0.5, kind: 'reply', keys });
    held = [];
  };
  for (const s of SENDS.filter((x) => !x.path || x.path === path)) {
    if (held.length && held[0]!.t + HOLD <= s.t) wake(held[0]!.t + HOLD, 'due');
    const urgent = isUrgent(msgText(s.key)) as boolean;
    out.push({ t: s.t, kind: 'msg', key: s.key, urgent });
    held.push({ key: s.key, t: s.t });
    if (urgent) wake(s.t, 'urgent');
    else if (held.length >= MAX_HELD) wake(s.t, 'full');
  }
  if (held.length && held[0]!.t + HOLD <= END) wake(held[0]!.t + HOLD, 'due');
  if (path === 'handover') out.push({ t: 43.3, kind: 'handoff' });
  else {
    const b = SESSIONS[2]!;
    let m = CHOICE_AT;
    while (m < END && ctxAt(b, m, 'keep') <= LINE) m += 0.05;
    out.push({ t: Math.round(m * 100) / 100, kind: 'cross' });
  }
  out.push({ t: END, kind: 'end' });
  return out.sort((a, b) => a.t - b.t);
};
const EVENTS: Record<Path, Ev[]> = { handover: events('handover'), keep: events('keep') };
export const eventsOf = (path: Path): Ev[] => EVENTS[path];

/* ---------------- lane-b from 14:40: each path priced, call by call (demo arithmetic) ---------------- */

// DEMO arithmetic at list prices, on Tare's callCost: lane-b makes one main call a demo minute while it works, each
// reading the context it had and writing what it grew by, with 1k of output. On the hand-over path, the handoff is
// Tare's own estimate (handoffCost), and the fresh lane-b's first call writes its whole 101k start to a cold cache.
const OUT = 1_000;
const pathCalls = (path: Path): Array<{ t: number; cost: number }> => {
  const b = SESSIONS[2]!;
  const calls: Array<{ t: number; cost: number }> = [];
  const call = (read: number, wrote: number) =>
    callCost(LIST_PRICES, OPUS, { input_tokens: 0, cache_creation_input_tokens: Math.max(0, wrote), cache_read_input_tokens: read, output_tokens: OUT }, '1h') as number;
  if (path === 'keep') {
    for (let m = 44; m <= END; m++) { const prev = ctxAt(b, m - 1, 'keep'), now = ctxAt(b, m, 'keep'); calls.push({ t: m, cost: call(prev, now - prev - OUT) }); }
  } else {
    calls.push({ t: 43.3, cost: handoffCost(LIST_PRICES, OPUS, 285e3) as number });
    calls.push({ t: 44, cost: call(0, ctxAt(b, 44, 'handover')) });
    for (let m = 45; m <= END; m++) { const prev = ctxAt(b, m - 1, 'handover'), now = ctxAt(b, m, 'handover'); calls.push({ t: m, cost: call(prev, now - prev - OUT) }); }
  }
  return calls;
};
const PATH_CALLS: Record<Path, Array<{ t: number; cost: number }>> = { handover: pathCalls('handover'), keep: pathCalls('keep') };
/** What lane-b has spent since 14:40 at minute m on this path. */
export const pathSpent = (path: Path, m: number): number => PATH_CALLS[path].filter((c) => c.t <= m).reduce((s, c) => s + c.cost, 0);
/** lane-b's next call at the end of each path, from a warm cache. */
export const pathNext = (path: Path): number => nextCallCost(LIST_PRICES, OPUS, ctxAt(SESSIONS[2]!, END, path), '1h').warm as number;

/* ---------------- the whole fleet at one minute ---------------- */

export interface Feed { id: string; model: Model; ctx: number; state: string; next: number; over: boolean; band: string | null }
export interface Frame {
  m: number; clock: string; feeds: Feed[]; messages: number; wakes: number;
  held: string[]; awake: boolean; wakeIn: number | null; inbox: string; band: string | null; board: string[]; log: string[];
  last: Ev | null; slip: { head: string; said: string; asks: string; picks: readonly [string, string]; stamp: readonly [string, string] } | null; caption: string;
  spent: number; pathNext: number;
}

const heldItem = (key: string, t: number) => ({ key, label: MSGS[key]!.lane, at: at(t), text: msgText(key), urgent: isUrgent(msgText(key)) as boolean });

const stateOf = (id: string, m: number, path: Path, evs: Ev[]): string => {
  if (id === 'lane-b' && path === 'handover' && m >= 43.3 && m < 46) return 'fresh';
  const mine = evs.filter((e): e is Extract<Ev, { kind: 'msg' }> => e.kind === 'msg' && MSGS[e.key]!.lane === id);
  const last = mine[mine.length - 1];
  if (!last) return 'working';
  const answered = evs.some((e) => e.kind === 'reply' && e.keys.includes(last.key));
  if (!answered && MSGS[last.key]!.reply !== '') return last.urgent ? 'blocked' : 'waiting';
  if (!answered) return 'waiting';
  return 'working';
};

/** A session's name on the page, in plain words: the lanes are the manager's workers. */
export const who = (id: string): string => (id === 'manager' ? 'the manager' : `worker ${id.slice(-1).toUpperCase()}`);
/**
 * One sentence per beat, in plain words, for a visitor who has never run a manager session. Only the beats that change
 * the story get one (null for the rest), so each caption stays up long enough to read.
 */
export const captionOf = (e: Ev | null, path: Path): string | null => {
  if (!e || e.kind === 'brief') return 'The manager hands out three tasks and goes to sleep. Each worker starts small, near 100k.';
  switch (e.kind) {
    case 'msg': {
      if (e.urgent) return null; // the wake at the same minute says it
      if (e.key === 'a1') return 'Worker A finished a task and sent one short message. It waits; the manager sleeps on.';
      if (e.key === 'b1') return 'Worker B needs a decision. Its message waits too.';
      if (e.key === 'c2') return 'Workers C and A finish work that needs approving. Their messages wait.';
      if (e.key === 'b2') return 'Worker B finished a task at 285k tokens, close to the 300k line. Your call.';
      if (e.key === 'b3') return 'The fresh worker B finishes its next task on a small conversation.';
      return null;
    }
    case 'wake':
      return e.why === 'urgent' ? 'Worker C is stuck. Stuck skips the wait: the manager wakes at once and answers worker A too.' : null;
    case 'reply':
      if (e.keys.includes('b1')) return 'Ten minutes on, the manager wakes once and hands worker B’s question to a stronger model.';
      if (e.keys.includes('b2') && path === 'keep') return 'Approved. Worker B carries on in the same long conversation.';
      return null;
    case 'handoff': return 'Worker B hands off: a fresh worker B starts near 100k and reads the handoff first.';
    case 'cross': return 'Worker B crosses the 300k line. Every message now re-reads all of it.';
    case 'end': return '15:00. Three pieces of finished work wait for you to review. That is all the afternoon asked of you.';
  }
};

export const frameAt = (m: number, path: Path): Frame => {
  const evs = eventsOf(path).filter((e) => e.t <= m);
  let held: Array<{ key: string; t: number }> = [];
  let messages = 0, wakes = 0, lastWake: Extract<Ev, { kind: 'wake' }> | null = null, lastReply: Extract<Ev, { kind: 'reply' }> | null = null;
  for (const e of evs) {
    if (e.kind === 'msg') { messages++; held.push({ key: e.key, t: e.t }); }
    if (e.kind === 'wake') { wakes++; lastWake = e; held = held.filter((h) => !e.keys.includes(h.key)); }
    if (e.kind === 'reply') lastReply = e;
  }
  const now = at(m);
  const awake = !!lastWake && m - lastWake.t < 1.2;
  const items = held.map((h) => heldItem(h.key, h.t));
  const feeds: Feed[] = SESSIONS.map((s) => {
    const ctx = ctxAt(s, m, path);
    const state = s.id === 'manager' ? (awake ? 'awake' : 'asleep') : stateOf(s.id, m, path, evs);
    return { id: s.id, model: s.model, ctx, state, next: nextCallCost(LIST_PRICES, s.model, ctx, '1h').warm as number, over: ctx > LINE, band: ctx > LINE ? lineRow(s.model, ctx) : null };
  });
  // the manager's turn for the latest wake, in Tare's formats: the digest's head, get_usage, the one-shot ruling, each reply
  const log: string[] = [];
  if (lastWake && m - lastWake.t < 6) {
    const wakeItems = lastWake.keys.map((k) => heldItem(k, eventsOf(path).find((x) => x.kind === 'msg' && x.key === k)!.t));
    log.push((digestText(wakeItems, at(lastWake.t)) as string).split('\n\n')[0]!);
    if (lastWake.keys.includes('b2')) log.push(`get_usage(lane-b): ${tok(285e3)} context`);
    if (lastReply && lastReply.t >= lastWake.t) for (const k of lastReply.keys) {
      const g = MSGS[k]!;
      if (g.ruling) log.push(`Agent(tare:opus-low): one-shot ruling on ${g.lane}'s two options`);
      log.push(`SendMessage(${g.lane}): ${path === 'keep' && g.replyKeep ? g.replyKeep : g.reply}`);
    }
  }
  const BOARD = [
    { t: 27.5, at: at(27.5), sessionId: 'm', label: 'manager', branch: 'main', kind: 'ruling', text: 'Key the cache by repo and branch.' },
    ...(path === 'handover' ? [{ t: 43.3, at: at(43.3), sessionId: 'b', label: 'lane-b', branch: 'feat/cache-key', kind: 'done', text: 'handoff docs/handoffs/12-04-26-lane-b.md' }] : []),
  ];
  const board = BOARD.filter((p) => p.t <= m).map((p) => postLine(p, now) as string);
  // the slip in the printer: the latest message, held or answered, or the handoff
  const lastEv = evs[evs.length - 1] ?? null;
  const msgs = evs.filter((e): e is Extract<Ev, { kind: 'msg' }> => e.kind === 'msg');
  const lastMsg = msgs[msgs.length - 1];
  let slip: Frame['slip'] = null;
  const handoff = evs.find((e) => e.kind === 'handoff');
  if (handoff && m - handoff.t < 3) {
    slip = { head: `${clock(43.3)} · worker B hands off`, said: 'Worker B wrote what it knows into a handoff file and stopped.', asks: 'A fresh worker B starts near 100k and reads that file first.', picks: ['', ''], stamp: ['HANDED OFF', 'its notes in a file'] };
  } else if (lastMsg) {
    const g = MSGS[lastMsg.key]!;
    const answered = evs.some((e) => e.kind === 'reply' && e.keys.includes(lastMsg.key));
    const stamp = answered ? (path === 'keep' && g.stampKeep ? g.stampKeep : g.stamp) : lastMsg.urgent ? (['SENT AT ONCE', 'stuck skips the wait'] as const) : (['WAITING', 'the manager is asleep'] as const);
    slip = { head: `${clock(lastMsg.t)} · from ${who(g.lane)}`, said: g.said, asks: g.asks, picks: g.picks, stamp };
  }
  const captionEv = [...evs].reverse().find((e) => (e.kind !== 'end' || m >= END) && captionOf(e, path) !== null) ?? null;
  return {
    m, clock: clock(m), feeds, messages, wakes,
    held: held.map((h) => h.key), awake, wakeIn: held.length ? held[0]!.t + HOLD - m : null, inbox: inboxStatusText(true, items, HOLD * MINUTE, now) as string,
    band: items.length ? (bandText(items, HOLD * MINUTE, now) as string) : null,
    board, log, last: lastEv, slip, caption: captionOf(captionEv, path) ?? '',
    spent: m >= CHOICE_AT ? pathSpent(path, m) : 0, pathNext: pathNext(path),
  };
};

/* ---------------- seats ---------------- */

const MODEL_OF: Record<string, Model> = { haiku: HAIKU, sonnet: SONNET, opus: OPUS };
/** The seats a clean sdd-task run fills (docs/features/sdd.md: implementer, verifyHead, reviewer, gate) and the ruler, from COMMON_ROLES. */
export const SEATS = (['implementer', 'reviewer', 'ruler', 'gate', 'verifyHead'] as const).map((role) => {
  const r = (COMMON_ROLES as Record<string, { model: string; effort?: string }>)[role]!;
  const model = MODEL_OF[r.model]!;
  return { role, model, effort: r.effort ?? null, price: rates(model) };
});

/* ---------------- the hero and the meter: the poured session at any call ---------------- */

/** The session after n calls (0 to 20): its context, the next message's price, and Tare's status and band words. */
export const atCall = (n: number) => {
  const c = n > 0 ? SESSION[n - 1]! : null;
  const ctx = c ? c.ctx : 0;
  const next = nextCallCost(LIST_PRICES, OPUS, ctx, '1h') as { warm: number; cold: number };
  return { n, ctx, call: c, next, status: c ? c.status : '', rest: c ? c.rest : `0 of ${tok(LINE)} · ${tok(LINE)} to the line`, over: ctx > LINE, handoff: handoffCost(LIST_PRICES, OPUS, ctx) as number };
};

/** "What did this cost?" on the last reply: the last turn as costNote counts it, the cache reads summed over its calls. DEMO: the turn the mock shows, two calls (the Read, then the reply). */
export const LAST_TURN = (() => {
  const t = SESSION.slice(-2);
  const cost = t.reduce((s, c) => s + c.cost, 0), read = t.reduce((s, c) => s + c.read, 0);
  return { calls: t.length, cost, read, first: t[0]!.n, last: t[t.length - 1]!.n, text: `≈ ${usd(cost)} · ${t.length} calls · ${tok(read)} read from cache` };
})();

/** What the band's buttons leave behind on the demo: a fresh session from the handoff, or Claude Code's own compaction. DEMO sizes. */
export const AFTER = { handoff: 31_000, compact: 62_000 } as const;

/** Keep warm's price is the ping's: one warm read of the context (usage-meter/demos.ts prices it as nextCallCost(...).warm). */
export const KEEP_WARM = NEXT.warm;

/* ---------------- measured, from the Tare repo (not demo) ---------------- */

export const MEASURED = {
  /** docs/features/lean-gate.md: a headless session's first request, input tokens (Haiku 5.5). */
  gate: [['No gate', 53_000], ['lean-gate on', 38_900], ['and Artifact deferred', 27_100]] as ReadonlyArray<readonly [string, number]>,
  /** docs/features/papercut.md: of 228 "unexpected EOF" failures in 5,700 past transcripts, the length rule and the quote scan would have refused 210. */
  papercut: { caught: 210, of: 228, transcripts: 5_700, commands: 92_000 },
};

/* ---------------- the afternoon's payoff: what worker B spent from 14:40, each path ---------------- */

export const spendCurve = (path: Path): Array<readonly [number, number]> => {
  const out: Array<readonly [number, number]> = [];
  for (let m = CHOICE_AT; m <= END + 1e-9; m += 0.25) out.push([m, pathSpent(path, m)]);
  return out;
};

export { FEATURES, LEVEL_WORDS, type Feature, type Level } from './features';
