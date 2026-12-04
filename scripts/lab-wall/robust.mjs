// The careless-hand check for the Lab wall on /lab/. Run it after any change to the wall.
//
//   BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs           the quick run: the wall's core, about 70 seconds
//   BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs --full    every check (or FULL=1), about 2.5 minutes; before a PR that touches the wall
//   SUITES=desktop,late ...   only these suites (names below; --list prints them with what each covers)
//   JOBS=<n> ...              suites run side by side in this many browsers (default: the cores less four, at most 12); the timing-sensitive ones run alone first
//   LATE_RUNS=<n> ...         runs per late-font case (16 in the full run, 3 in the quick one)
//   SHOTS=<dir> ...           also writes screenshots there (never into the repository unless you point it there)
//
// BASE is a built (npm run build, then npm run preview or any static server on dist/) or dev site; default
// http://localhost:4400. It drives real GPU Chromium (--use-angle=d3d11 --enable-gpu) the way a careless hand
// would: opening and closing pieces by the button, Esc and Back, a second click while the first is still
// opening, spamming the arrows, resizing and switching the scheme with a piece open, Wall/List/Wall at speed,
// links to a piece, a finger on a phone, a hidden tab, a slow connection, an engine that will not load.
// One line per check, "ok" or "FAIL"; the browsers' console errors are printed at the end; exit code 1 on any FAIL.
// Each suite is its own file under robust/ (helpers in robust/lib.mjs) and runs in its own node process and browser,
// so suites share nothing; one can be run alone: BASE=... node scripts/lab-wall/robust/<suite>.mjs.
// Needs the repo's own playwright (npm install; npx playwright install chromium).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { availableParallelism } from 'node:os';

const HERE = join(dirname(fileURLToPath(import.meta.url)), 'robust');

// In the order the checks print. `quick`: in the default run. `alone`: timing-sensitive, so it runs with no other suite beside it.
// `env`: what the quick run changes for that suite. `weight`: seconds it took alone in the one-file script (12-03-26), longest started first.
const SUITES = [
  { name: 'drawn-desk', weight: 24, quick: true, what: "every tile drawn at 1440, dark and light" },
  { name: 'drawn-phone', weight: 25, quick: true, what: "every tile drawn at 390, dark and light" },
  { name: 'desktop', weight: 64, quick: true, what: "open and close by the button, Esc and Back, double clicks, stepping, the scheme and resizes with a piece open, the keyboard" },
  { name: 'desktop-b', weight: 68, what: "Wall/List/Wall at speed, the filter in both views, hover, whole titles, the loop, no lamp" },
  { name: 'header-phone', weight: 16, what: "the phone header has no bulb; a tap on the edge of Contact goes to Contact" },
  { name: 'links', weight: 29, what: "links to a piece: open, Back, capitals, unknown ids, List remembered, the filter" },
  { name: 'no-engine', weight: 12, what: "an engine that will not load, and a reload onto a piece with no engine" },
  { name: 'reload', weight: 98, what: "a piece open across a reload: Back is never a dead press" },
  { name: 'early', weight: 38, quick: true, what: "a click, key or tap before the engine arrives is not lost" },
  { name: 'slow', weight: 5, quick: true, alone: true, what: "a slow connection: the first paint holds framed tiles and the box never moves" },
  { name: 'late', weight: 72, quick: true, env: { LATE_RUNS: '3' }, what: "a web font that lands after the wall was measured (LATE_RUNS runs per case)" },
  { name: 'held-box', weight: 63, quick: true, env: { LATE_RUNS: '3' }, what: "the held box on every path into the wall view (LATE_RUNS / 2 runs per path)" },
  { name: 'phone', weight: 15, quick: true, what: "a finger on a phone: drag, tap, swipe on the card, close" },
  { name: 'portal-phone', weight: 24, quick: true, what: "on a phone the Portal tile waits for the visitor: ten seconds with no input, at most one slow step (#346)" },
  { name: 'rest', weight: 69, what: "the wall at rest draws nothing; nothing darkens; a hovered tile wakes with no jump" },
  { name: 'pace', weight: 15, alone: true, what: "the flight keeps its pace at 4x CPU throttle" },
  { name: 'motion-tablet', weight: 36, what: "reduced motion, a tablet with a mouse, the capped wall edges at 1920" },
  { name: 'try-still', weight: 88, what: "try me: every piece, opened and stepped to, holds still five seconds with its chip up" },
  { name: 'try-input', weight: 43, what: "try me: the first input plays a piece and takes the chip; chip life; a tap on a touch screen" },
  { name: 'try-chip-a', weight: 76, what: "try me: the chip and the insets on every piece at 1440, 1024 and 820" },
  { name: 'try-chip-b', weight: 76, what: "try me: the chip and the insets on every piece at 900 and 390" },
  { name: 'try-click-a', weight: 100, what: "try me: every piece opened by a click on its tile, at 1440 and 900 dark" },
  { name: 'try-click-b', weight: 100, what: "try me: every piece opened by a click (a tap) on its tile, at 900 light and 390" },
  { name: 'try-click-c', weight: 50, what: "try me: every piece opened by a click on its tile, at 820 by 1180" },
  { name: 'try-end', weight: 10, what: "try me: reduced motion keeps the chip still; the entrance plays once, not again from the List" },
  { name: 'talk', weight: 98, what: "\"Talk to us\" in the open bar, and the hash kept for a linked piece" },
  { name: 'head', weight: 73, what: "the head and controls (task 142): headline, switch, caps, meta line, one head in both views" },
  { name: 'arrival', weight: 15, what: "arriving from a link: no ring on Back until a key, a phone visitor back at the top" },
  { name: 'phone-hang', weight: 10, quick: true, what: "the phone (task 144): the first paint hangs the boxes the engine does; the lead pieces full width, the rest half a row" },
  { name: 'phone-thumb', weight: 53, what: "the phone (task 144): the thumb bar and the peek on every piece, at 390 and 360" },
  { name: 'phone-short', weight: 91, what: "the phone (task 144): short windows and a phone on its side" },
  { name: 'phone-header', weight: 12, what: "the phone (task 144): the /lab/ header under 480px, and every other page as it was" },
];

const argv = process.argv.slice(2);
if (argv.includes('--list')) {
  for (const s of SUITES) console.log(`${s.name.padEnd(16)} ${s.quick ? 'quick' : '     '} ${s.alone ? 'alone' : '     '}  ${s.what}`);
  process.exit(0);
}
const FULL = argv.includes('--full') || /^(1|true|yes)$/i.test(process.env.FULL || '');
const only = (process.env.SUITES || '').split(',').map((s) => s.trim()).filter(Boolean);
const unknown = only.filter((n) => !SUITES.some((s) => s.name === n));
if (unknown.length) { console.error(`unknown suite ${unknown.join(', ')}; --list names them`); process.exit(2); }
const picked = SUITES.filter((s) => (only.length ? only.includes(s.name) : FULL || s.quick));
const JOBS = Math.max(1, Number(process.env.JOBS) || Math.min(12, availableParallelism() - 4));
const quickEnv = (s) => (FULL || only.length ? {} : s.env || {});

const t0 = Date.now();
const secs = (ms) => (ms / 1000).toFixed(0) + 's';
console.log(`${FULL ? 'full' : only.length ? 'selected' : 'quick'} run: ${picked.map((s) => s.name).join(', ')} (${JOBS} at a time)`);

/** One suite in its own process. Resolves with what it printed, its console errors and how long it took. */
function run(s) {
  return new Promise((done) => {
    const started = Date.now();
    const env = { ...process.env, ...quickEnv(s), ROBUST_CHILD: '1' };
    const p = spawn(process.execPath, [join(HERE, s.file || s.name + '.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      const lines = out.split(/\r?\n/).filter((l) => l.length);
      const cons = lines.filter((l) => l.startsWith('CONSOLE ')).map((l) => l.slice(8));
      const said = lines.filter((l) => !l.startsWith('CONSOLE ') && !l.startsWith('DONE '));
      const finished = lines.some((l) => l.startsWith('DONE '));
      if (!finished) said.push(`FAIL suite ${s.name} stopped before its end (exit ${code}): ${err.trim().split(/\r?\n/).slice(-6).join(' | ') || 'no output'}`);
      done({ s, said, cons, ms: Date.now() - started });
    });
  });
}

// The timing-sensitive suites first, one at a time, while the machine is quiet (pace measured a 141ms task when it ran straight
// after the pool); then the rest side by side, a pool of JOBS. Output is printed suite by suite in
// the table's order as soon as every suite before it has finished, so the lines read in the same order every run.
const results = new Map();
let shown = 0;
const flush = () => {
  while (shown < picked.length && results.has(picked[shown].name)) {
    const r = results.get(picked[shown].name);
    console.log(`---- ${r.s.name} (${secs(r.ms)})`);
    for (const l of r.said) console.log(l);
    shown++;
  }
};
for (const s of picked.filter((x) => x.alone)) { results.set(s.name, await run(s)); flush(); }
const free = picked.filter((s) => !s.alone);
const queue = [...free].sort((a, b) => (b.weight || 0) - (a.weight || 0)); // the longest first, so the pool ends together
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) { const s = queue.shift(); results.set(s.name, await run(s)); flush(); }
}));
flush();

const all = [...results.values()];
const fails = all.reduce((n, r) => n + r.said.filter((l) => l.startsWith('FAIL')).length, 0);
const errs = all.flatMap((r) => r.cons);
if (errs.length) for (const e of errs) console.log('FAIL console', e);
else console.log('ok   no console errors');
const total = fails + errs.length;
console.log(`time: ${secs(Date.now() - t0)} (${all.map((r) => `${r.s.name} ${secs(r.ms)}`).join(', ')})`);
console.log(total ? `${total} FAILED` : 'ALL OK');
process.exit(total ? 1 : 0);
