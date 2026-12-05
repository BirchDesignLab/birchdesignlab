#!/usr/bin/env node
/**
 * Port the parts of Tare that BDL-015's page draws with, from the Tare repo, as plain JS modules.
 *
 * The page prices its demo session, prints its status lines and writes its fleet's messages with Tare's own code,
 * not a copy typed by hand. This script reads each source file at one git commit of the Tare repo (never the working
 * tree, so whatever branch is checked out there does not matter), cuts out the declarations the page needs, strips
 * their TypeScript types with the compiler's transpileModule, and writes one module per source file:
 *
 *   src/experiments/bdl-015/tare/prices.js     scripts/pricing/prices.json: the list price table, as Tare's shared/prices.ts builds it
 *   src/experiments/bdl-015/tare/scale.js      tare/hooks/shared/scale.ts: the 0-400k scale, the 300k line, the cache's cooling window
 *   src/experiments/bdl-015/tare/pricing.js    tare/hooks/features/usage-meter/pricing.ts: priceOf, callCost
 *   src/experiments/bdl-015/tare/format.js     tare/hooks/features/usage-meter/format.ts: usd, tok, dur, statusText, nextCallCost, handoffCost
 *   src/experiments/bdl-015/tare/gauge.js      tare/hooks/shared/gauge.ts: restText
 *   src/experiments/bdl-015/tare/inbox.js      tare/hooks/features/inbox-batcher/inbox.ts: digestText, bandText, statusText
 *   src/experiments/bdl-015/tare/board.js      tare/hooks/features/board/rows.ts: postLine
 *   src/experiments/bdl-015/tare/lane-message.js  tare/skills/lean-lane-message/SKILL.md: the message template
 *   src/experiments/bdl-015/tare/roles.js      tare/sdd/workflows/sdd-task.js: COMMON_ROLES, the seats and their models
 *   src/experiments/bdl-015/tare/scene.js      tare/hooks/features/look/themes/thermal/scene.ts: the camera's scale, bands, cold front, night colours
 *   src/experiments/bdl-015/tare/thermal.js    tare/hooks/features/look/themes/thermal/colors.ts: the Thermal look's day and night palettes
 *   src/experiments/bdl-015/tare/thermal.css   the same palettes as custom properties on the page's root (.tare)
 *   src/experiments/bdl-015/tare/source.js     which commit all of this came from, and its date
 *
 * Then it imports what it wrote and checks a few figures against the repo's own documented samples, so a change in
 * Tare that breaks the page fails here, not on the page.
 *
 * Re-runnable. Anything hand-edited in tare/ is overwritten: put lasting changes here.
 *
 *   node scripts/lab/port-tare.mjs [--repo C:/git/tare-ideas] [--ref master]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const REPO = arg('repo', 'C:/git/tare-ideas');
const REF = arg('ref', 'master');
const OUT = resolve(root, 'src/experiments/bdl-015/tare');

const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' });
const SHA = git('rev-parse', REF).trim();
const DATE = git('log', '-1', '--format=%cs', SHA).trim();
const show = (path) => git('show', `${SHA}:${path}`).replace(/\r\n/g, '\n');

/* ---------------- cutting declarations out of a source file ---------------- */

const STARTS = /^(export\s|const\s|let\s|function\s|type\s|interface\s|import\s|\/\/|\/\*\*)/;

/**
 * One top-level declaration by name, with the doc comment right above it: from its first line to the line before the
 * next top-level statement. Tare's sources are formatted (one statement starts at column 0), which is what makes a
 * line scan enough here.
 */
function decl(src, name) {
  const lines = src.split('\n');
  const head = new RegExp(`^(export\\s+)?(const|let|function)\\s+${name}\\b`);
  const at = lines.findIndex((l) => head.test(l));
  if (at < 0) throw new Error(`no declaration of ${name}`);
  let from = at;
  while (from > 0 && /^(\/\*\*|\s\*|\/\/)/.test(lines[from - 1])) from--;
  let to = at + 1;
  while (to < lines.length && !STARTS.test(lines[to])) to++;
  while (to > at + 1 && lines[to - 1].trim() === '') to--;
  return lines.slice(from, to).join('\n');
}

/** An object literal assigned to `name` anywhere in a file (indented is fine): `const NAME = { ... }`, braces balanced. */
function literal(src, name) {
  const at = src.search(new RegExp(`const\\s+${name}\\s*(:[^=]+)?=\\s*\\{`));
  if (at < 0) throw new Error(`no literal ${name}`);
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`unbalanced literal ${name}`);
}

const strip = (code) =>
  ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: false } }).outputText.trim();

const header = (from, what) => `// GENERATED by scripts/lab/port-tare.mjs from the Tare repo (github.com/BirchDesignLab/tare)
// at ${SHA.slice(0, 12)} (${DATE}): ${from}
// ${what}
// Do not edit: re-run the port script.
/* eslint-disable */
`;

function write(file, from, what, body) {
  writeFileSync(resolve(OUT, file), `${header(from, what)}\n${body.trim()}\n`);
  console.log('wrote', `src/experiments/bdl-015/tare/${file}`);
}

/** The named declarations of one TypeScript source, types stripped, in source order. */
function module(path, names, imports = '') {
  const src = show(path);
  const parts = names.map((n) => decl(src, n));
  return `${imports}\n${strip(parts.join('\n\n'))}`;
}

mkdirSync(OUT, { recursive: true });

/* ---------------- prices: the table, as shared/prices.ts builds it from prices.json ---------------- */

const prices = JSON.parse(show('scripts/pricing/prices.json'));
const re = (s) => `/${s.replace(/\//g, '\\/')}/`;
const row = (r) => {
  const p = (o) => `{ in: ${o.in}, out: ${o.out}, read: ${o.read}${o.over100k ? `, over100k: ${p(o.over100k)}` : ''} }`;
  return `  [${re(r.match)}, ${p(r)}],`;
};
write(
  'prices.js',
  'scripts/pricing/prices.json',
  'List prices per million tokens (input, output, cache read), first match wins; the same rows shared/prices.ts holds.',
  `/** ${prices.note} */
export const LIST_PRICES = [
${prices.rows.map(row).join('\n')}
];

/** What a model no row matches is priced as. */
export const FALLBACK = { in: ${prices.fallback.in}, out: ${prices.fallback.out}, read: ${prices.fallback.read} };
export const FALLBACK_NAME = ${JSON.stringify(prices.fallback.name)};

/** A bare family name to the model it is priced as. */
export const ALIASES = ${JSON.stringify(prices.aliases, null, 2)};`,
);

/* ---------------- the shared scale ---------------- */

write(
  'scale.js',
  'tare/hooks/shared/scale.ts',
  'The shared scale (0 to 400k, the line at 300k), the cache TTL and its cooling window, the pace to the line.',
  module('tare/hooks/shared/scale.ts', ['MINUTE', 'SCALE', 'LINE', 'fractionOf', 'ttlMs', 'coolingMs', 'warmthOf', 'growthPerCall', 'callsToLine']),
);

/* ---------------- the Thermal camera: its scale, bands, cold front and night colours ---------------- */

{
  const path = 'tare/hooks/features/look/themes/thermal/scene.ts';
  const src = show(path);
  const types = show('tare/hooks/features/look/types.ts');
  // the night block of the scene's style: the camera's colours (the light one before it is the paper's)
  const night = src.slice(src.indexOf('@media (prefers-color-scheme: dark){'));
  const fills = (re) => [...night.matchAll(re)].sort((a, b) => Number(a[1]) - Number(b[1])).map((m) => m[2]);
  const WARM = fills(/(?<!\.cooling )\.b(\d)\{fill:(#[0-9a-f]{6})\}/g);
  const COOLING = fills(/\.cooling \.b(\d)\{fill:(#[0-9a-f]{6})\}/g);
  const FRONT = fills(/\.cf \.c(\d)\{fill:(#[0-9a-f]{6})\}/g);
  const vars = Object.fromEntries([...night.slice(0, night.indexOf('}', night.indexOf('.th{'))).matchAll(/--(\w+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const wisp = /id="wg"><stop offset="0" stop-color="(#[0-9a-f]{6})"/.exec(src)?.[1];
  if (WARM.length !== 8 || FRONT.length !== 8 || COOLING.length !== 6 || !vars.g || !vars.ln || !vars.tk || !wisp) throw new Error('Thermal scene: colours not found');
  const imports = `import { fractionOf } from './scale.js'\n${strip(decl(types, 'COOLING_MS'))}`;
  write(
    'scene.js',
    path,
    "The Thermal camera by night: 0k at 76% of the height and 400k at 6%, one posterised band per 50k, the cold front's climb, and the night colours from the scene's style.",
    `${module(path, ['BASE', 'TOP', 'levelY', 'frontFraction', 'BAND_Y', 'DOT_R'], imports)}
export { BAND_Y, DOT_R };

/** The bands by night, coolest (0 to 50k) first; dulled while the cache cools (the top two keep their colour); the cold front's blues. */
export const WARM = ${JSON.stringify(WARM)};
export const COOLING = ${JSON.stringify(COOLING)};
export const FRONT = ${JSON.stringify(FRONT)};
/** Ground, the 300k line, the ticks, the reticle; the thermals' glow. */
export const NIGHT_SCENE = ${JSON.stringify({ ground: vars.g, line: vars.ln, tick: vars.tk, reticle: vars.rt, wisp })};`,
  );
}

/* ---------------- pricing ---------------- */

write(
  'pricing.js',
  'tare/hooks/features/usage-meter/pricing.ts',
  'A model call priced from its usage at list price; a cache write costs 1.25x input on a 5m TTL, 2x on 1h.',
  module('tare/hooks/features/usage-meter/pricing.ts', ['contextOf', 'priceOf', 'writeMultiplier', 'callCost'], "import { FALLBACK } from './prices.js'"),
);

/* ---------------- format: the meter's words ---------------- */

{
  const imports = `import { LINE } from './scale.js'
import { priceOf, writeMultiplier } from './pricing.js'
// statusText adds the month only when it is given a month view; the page gives none, so this is never reached.
const monthCost = () => 0`;
  write(
    'format.js',
    'tare/hooks/features/usage-meter/format.ts',
    'Figures as the meter prints them, the status entry, and the next call and handoff prices.',
    module(
      'tare/hooks/features/usage-meter/format.ts',
      ['MONTHS', 'thousands', 'tok', 'usd', 'pct', 'dur', 'monthName', 'rateLabel', 'average', 'mainContext', 'statusText', 'nextCallCost', 'handoffCost'],
      imports,
    ),
  );
}

/* ---------------- the gauge's words ---------------- */

write(
  'gauge.js',
  'tare/hooks/shared/gauge.ts',
  "The band's words at rest: where the context stands against the 300k line.",
  module('tare/hooks/shared/gauge.ts', ['kilo', 'restText', 'gaugeAlt'], "import { LINE } from './scale.js'"),
);

/* ---------------- inbox-batcher ---------------- */

write(
  'inbox.js',
  'tare/hooks/features/inbox-batcher/inbox.ts',
  "inbox-batcher's words: urgency, the digest turn, the band row and the manager's status segment.",
  module('tare/hooks/features/inbox-batcher/inbox.ts', ['isUrgent', 'ago', 'mins', 'digestText', 'dueAt', 'labels', 'bandText', 'statusText']),
);

/* ---------------- board ---------------- */

write(
  'board.js',
  'tare/hooks/features/board/rows.ts',
  'One board post as the line a session reads.',
  module('tare/hooks/features/board/rows.ts', ['ago', 'who', 'postLine']),
);

/* ---------------- the lane message ---------------- */

{
  const md = show('tare/skills/lean-lane-message/SKILL.md');
  const block = /## Format\s+```\n([\s\S]*?)\n```/.exec(md);
  if (!block) throw new Error('no Format block in lean-lane-message');
  const lines = block[1].split('\n');
  const fields = lines.map((l) => /^([A-Z]+):/.exec(l)?.[1]).filter(Boolean);
  const option = lines.find((l) => /^\s+1\. /.test(l));
  write(
    'lane-message.js',
    'tare/skills/lean-lane-message/SKILL.md',
    "The lane message's format, as the skill gives it: one structured message per stop.",
    `/** The template, verbatim. */
export const TEMPLATE = ${JSON.stringify(block[1])};

/** Its fields, in order. */
export const FIELDS = ${JSON.stringify(fields)};

/** How an option line is set: indent, number, the option, "(recommended)" on the first, then its consequence. */
export const OPTION_LINE = ${JSON.stringify(option)};`,
  );
}

/* ---------------- sdd's seats ---------------- */

{
  const js = show('tare/sdd/workflows/sdd-task.js');
  const roles = new Function(`return (${literal(js, 'COMMON_ROLES')})`)();
  write(
    'roles.js',
    'tare/sdd/workflows/sdd-task.js',
    "sdd-task's seats and the model and effort each runs on (COMMON_ROLES; the budget presets layer on top).",
    `export const COMMON_ROLES = ${JSON.stringify(roles, null, 2)};`,
  );
}

/* ---------------- the Thermal look's palettes ---------------- */

{
  const src = show('tare/hooks/features/look/themes/thermal/colors.ts');
  const pal = (name) => {
    const body = literal(src, name);
    return Object.fromEntries([...body.matchAll(/(\w+):\s*'(#[0-9a-f]{6})'/gi)].map((m) => [m[1], m[2]]));
  };
  const DAY = pal('DAY'), NIGHT = pal('NIGHT');
  for (const [n, p] of [['DAY', DAY], ['NIGHT', NIGHT]]) {
    for (const k of ['ground', 'card', 'ink', 'inkSoft', 'inkMuted', 'hair', 'accent', 'warm', 'cooling', 'cold', 'danger', 'good']) {
      if (!p[k]) throw new Error(`Thermal ${n} has no ${k}`);
    }
  }
  write(
    'thermal.js',
    'tare/hooks/features/look/themes/thermal/colors.ts',
    'Thermal, one of Tare\'s looks: night is the camera (violet-black, a heat ramp), day is thermal paper (warm paper, ink, one red).',
    `export const DAY = ${JSON.stringify(DAY, null, 2)};

export const NIGHT = ${JSON.stringify(NIGHT, null, 2)};`,
  );
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const props = (prefix, p) => Object.entries(p).map(([k, v]) => `  --${prefix}-${kebab(k)}: ${v};`).join('\n');
  writeFileSync(
    resolve(OUT, 'thermal.css'),
    `/* GENERATED by scripts/lab/port-tare.mjs from tare/hooks/features/look/themes/thermal/colors.ts at ${SHA.slice(0, 12)} (${DATE}).
   Thermal's palettes as custom properties on the page's root: --n-* by night (the camera), --d-* by day (the paper). */
.tare {
${props('n', NIGHT)}
${props('d', DAY)}
}
`,
  );
  console.log('wrote', 'src/experiments/bdl-015/tare/thermal.css');
}

/* ---------------- where it came from ---------------- */

write(
  'source.js',
  `${REF}`,
  'The commit the files beside this one were taken from.',
  `export const SOURCE = { repo: 'BirchDesignLab/tare', ref: ${JSON.stringify(REF)}, sha: ${JSON.stringify(SHA)}, date: ${JSON.stringify(DATE)} };`,
);

/* ---------------- check the port against the repo's own samples ---------------- */

const load = (f) => import(pathToFileURL(resolve(OUT, f)).href + `?t=${Date.now()}`);
const F = await load('format.js');
const G = await load('gauge.js');
const I = await load('inbox.js');
const B = await load('board.js');
const P = await load('prices.js');
const eq = (got, want, what) => {
  if (got !== want) throw new Error(`port check failed, ${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
// gauge.ts's own doc samples
eq(G.restText(214_000, 9), '214k of 300k · 86k to the line · ≈ 9 calls to the line', 'restText below the line');
eq(G.restText(332_000), '332k of 300k · 32k past the line', 'restText past the line');
// format.ts: usd under a cent keeps three places; the status entry past the line carries the mark
eq(F.usd(0.0096), '$0.010', 'usd under a cent');
eq(F.usd(1.98), '$1.98', 'usd');
const glance = { ledger: { engine: { ctxTokens: 332_000, costUsd: 4.1, rateLimits: [] }, last: { mainCosts: [0.07] }, totals: { cost: 4.1 } }, month: null, monthKey: '2026-12', budget: 0, isWorking: false, cacheLeftMs: 3 * 60_000 };
eq(F.statusText(glance), '332k ctx ▲ line · $0.07/call · session $4.10 · cache 3m', 'statusText past the line');
// the handoff probe's prices (scripts/probes/handoff-fork/RESULTS.md): Opus 5.5 read 1/20 of input
const opus = P.LIST_PRICES.find(([r]) => r.test('claude-opus-5-5'))[1];
eq(opus.read * 20, opus.in, 'Opus 5.5 cache read is 1/20 of input');
// inbox-batcher's status segment (docs/features/inbox-batcher.md: `inbox 2 held · digest 7m`)
const t0 = Date.UTC(2026, 11, 4, 14, 0);
const held = [{ label: 'lane-a', at: t0, text: 'x' }, { label: 'lane-b', at: t0 + 60_000, text: 'y' }];
eq(I.statusText(true, held, 10 * 60_000, t0 + 3 * 60_000), 'inbox 2 held · digest 7m', 'inbox status');
// board (README: `[12m ago] ruling · manager (main): Append-only.`)
eq(B.postLine({ at: t0, sessionId: 's1', label: 'manager', branch: 'main', kind: 'ruling', text: 'Append-only.' }, t0 + 12 * 60_000), '[12m ago] ruling · manager (main): Append-only.', 'board postLine');
// scene.ts's own header: "a 50k band is 8.75 percent and the 300k line sits at 23.5"
const S = await load('scene.js');
eq(S.levelY(300_000), 23.5, 'scene: the 300k line at 23.5%');
eq(S.BAND_Y[1] - S.BAND_Y[0], -8.75, 'scene: one band per 50k is 8.75%');
eq(S.frontFraction({ warmth: 'cooling', minutesToCold: 5.5 }), 0.5, 'scene: the front halfway with five minutes left');
console.log(`checked against Tare ${SHA.slice(0, 12)} (${DATE})`);
