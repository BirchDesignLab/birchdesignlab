// The careless-hand check for the Lab wall on /lab/. Run it after any change to the wall.
//
//   BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs           the quick run: the wall's core
//   BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs --full    every check (or FULL=1); before a PR that touches the wall
//   SUITES=desktop,late ...   only these suites (names below; --list prints them with what each covers)
//   JOBS=<n> ...              suites run side by side in this many browsers (default: the cores less four, at most 12); the timing-sensitive ones run alone first
//   LATE_RUNS=<n> ...         runs per late-font case (16 in the full run, 3 in the quick one)
//   SHOTS=<dir> ...           also writes screenshots there (never into the repository unless you point it there)
//
// BASE is a built (npm run build, then npm run preview or any static server on dist/) or dev site; default
// http://localhost:4400. It drives real GPU Chromium (--use-angle=d3d11 --enable-gpu) the way a careless hand
// would. Every tile is a real link (a div where a piece has no page), so a click, Enter, a middle click or a tap goes to
// the piece, before the engine arrives as after it, and a finger's drag does not follow a link. An old /lab/#bdl-012 link is
// sent on to the piece before the first paint (a hash naming no piece is left alone), and nothing of the old overlay is left
// in the page. Around that: Wall/List/Wall at speed, the filter, hover and the awake tile, every tile drawn, the first paint's
// framed tiles and the held box, a web font that lands late, a slow connection, an engine that will not load, a phone.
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
// `env`: what the quick run changes for that suite. `weight`: about how many seconds it takes alone, longest started first (measured
// 12-03-26 in the one-file script; the suites edited when the wall's overlay was removed carry estimates, so they only order the queue).
const SUITES = [
  { name: 'drawn-desk', weight: 24, quick: true, what: "every tile drawn at 1440, dark and light" },
  { name: 'drawn-phone', weight: 25, quick: true, what: "every tile drawn at 390, dark and light" },
  { name: 'desktop', weight: 40, quick: true, what: "every tile a link to its piece (a div where there is none), no overlay left, click, Enter and middle click go to the piece, the scheme, resizes, Tab and the focus ring" },
  { name: 'desktop-b', weight: 62, what: "Wall/List/Wall at speed, the entrance playing once, the filter in both views, hover, whole titles, the loop, no lamp" },
  { name: 'header-phone', weight: 16, what: "the phone header has no bulb; a tap on the edge of Contact goes to Contact" },
  { name: 'links', weight: 30, quick: true, what: "old /lab/#bdl-0xx links go to the piece (capitals, every piece, List remembered); a hash naming no piece is left alone" },
  { name: 'no-engine', weight: 6, what: "an engine that will not load: the page falls back to the List" },
  { name: 'early', weight: 25, quick: true, what: "a click, key or tap on a framed tile before the engine arrives goes to the piece; a middle click leaves nothing remembered" },
  { name: 'slow', weight: 5, quick: true, alone: true, what: "a slow connection: the first paint holds framed tiles and the box never moves" },
  { name: 'late', weight: 72, quick: true, env: { LATE_RUNS: '3' }, what: "a web font that lands after the wall was measured (LATE_RUNS runs per case)" },
  { name: 'held-box', weight: 63, quick: true, env: { LATE_RUNS: '3' }, what: "the held box on every path into the wall view (LATE_RUNS / 2 runs per path)" },
  { name: 'phone', weight: 15, quick: true, what: "a finger on a phone: a drag scrolls and follows no link, a tap on the awake tile goes to its piece, the List" },
  { name: 'portal-phone', weight: 24, quick: true, what: "on a phone the Portal tile waits for the visitor: ten seconds with no input, at most one slow step (#346)" },
  { name: 'rest', weight: 69, what: "the wall at rest draws nothing; nothing darkens; a hovered tile wakes with no jump" },
  { name: 'motion-tablet', weight: 30, what: "reduced motion, a tablet with a mouse, the capped wall edges at 1920" },
  { name: 'head', weight: 50, what: "the head and controls (task 142): headline, switch, caps, one head in both views" },
  { name: 'phone-hang', weight: 10, quick: true, what: "the phone (task 144): the first paint hangs the boxes the engine does; the lead pieces full width, the rest half a row" },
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
