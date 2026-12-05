#!/usr/bin/env node
/**
 * Copy the Year of the Tides engine and a small data subset out of the project repo (read-only source) into BDL-016.
 *
 *   node scripts/lab/port-tides.mjs [--src C:/git/yearOfTheTides] [--out <dir>]
 *
 * Default --out is src/experiments/bdl-016/engine/ (the Lab entry). The mockup rounds pointed it at
 * scripts/scratch/bdl-016/mockups/engine/. Re-run it when the project's engine or data changes, then review the diff:
 * everything under the output folder is overwritten.
 *
 * Copies, unchanged: app/src/{field,data,palette,sunprint,swatch}.js and app/vendor/tide-predictor.js (MIT), and the
 * page's serif, Gelasio (app/vendor/fonts/gelasio, roman and italic, with its OFL licence) into fonts/.
 * Writes, derived:
 *   photogram.js           the print shader from app/src/sunprint.js (its FRAG) with two additions. The light: a dose
 *                          texture (uD) of where the visitor's light has fallen, which darkens the unwashed coat to the
 *                          grey olive of exposed cyanotype; and uRise, which turns the developing front round so the wash
 *                          rises from the foot of the sheet like a tide (one line of the FRAG changes for it). And a
 *                          photogram mask: R, objects that shade the coat (it stays unexposed, then washes to paper);
 *                          G, the same shapes blurred, a thin deep keyline round them after the wash; B, a burn cut from
 *                          the small type's own letters, printed deeper right round them so they read over pale water.
 *   data/stations-7.json   the seven README stations, in stations.json's row shape
 *   data/harmonics-7.json  their constants only (harmonics.json is 514 KB; this is a few KB), same shape
 *   data/quarters-2027.json  new, first quarter, full and last quarter moons over 2027 (astronomy-engine, as sky.js)
 *   data/declination-2027.json  the moon's declination every 6 hours over 2027 (astronomy-engine, as sky.js)
 *   data/sweep-2027.json   per station: id, name, state, worst hourly difference after and before the #3 fix (ft)
 */
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const SRC = resolve(arg('src', 'C:/git/yearOfTheTides'));
const OUT = resolve(arg('out', join(root, 'src', 'experiments', 'bdl-016', 'engine')));

// The README's seven (scripts/readme/shots.mjs P), St. Louis Bay first: the default place and the page's example.
const SEVEN = [
  ['8747437', 'St. Louis Bay, Mississippi'], ['8410140', 'Eastport, Maine'], ['9455920', 'Anchorage, Alaska'],
  ['1612340', 'Honolulu, Hawaii'], ['9447130', 'Seattle, Washington'], ['8724580', 'Key West, Florida'], ['9414290', 'San Francisco, California'],
];

const FILES = ['app/src/field.js', 'app/src/data.js', 'app/src/palette.js', 'app/src/sunprint.js', 'app/src/swatch.js', 'app/vendor/tide-predictor.js',
  'app/vendor/fonts/gelasio/gelasio-latin-400.woff2', 'app/vendor/fonts/gelasio/gelasio-latin-400-italic.woff2', 'app/vendor/fonts/gelasio/OFL.txt'];
for (const f of FILES) {
  const to = join(OUT, f.replace(/^app\//, '').replace(/^vendor\/fonts\/gelasio\//, 'fonts/'));
  await mkdir(dirname(to), { recursive: true });
  await copyFile(join(SRC, f), to);
  console.log('copied', f);
}

// ---- the photogram shader: sunprint.js's FRAG, unchanged, plus the mask ----
const sp = await readFile(join(SRC, 'app/src/sunprint.js'), 'utf8');
const fragAt = sp.indexOf('const FRAG = (precision) => `');
const fragEnd = sp.indexOf('}`;', fragAt);
if (fragAt < 0 || fragEnd < 0) throw new Error('sunprint.js: FRAG not found; the port needs updating');
let frag = sp.slice(fragAt, fragEnd + 3);
const UNI = 'uniform float uDev, uMix, uScale;';
const END = '  gl_FragColor = vec4(col, 1.);';
const FY = 'float fy = uv.y + ';
if (!frag.includes(UNI) || !frag.includes(END) || !frag.includes(FY)) throw new Error('sunprint.js: FRAG changed shape; the port needs updating');
frag = frag
  .replace('const FRAG = (precision) =>', 'export const FRAG = (precision) =>')
  .replace(UNI, `${UNI}\nuniform sampler2D uM, uD; uniform float uWash, uHalo, uBurn, uRise;`)
  // uRise 1: the front runs from the foot of the sheet up (the wash coming in like a tide); 0: the project's own, top down
  .replace(FY, 'float fy = mix(uv.y, 1. - uv.y, uRise) + ')
  .replace(END, `  // ---- BDL-016 photogram (added by scripts/lab/port-tides.mjs) ----
  // R: an object lies here, so the coat never sees the sun; the wash (uWash) rinses that coat to bare paper.
  // G: the same shapes blurred, a thin deep keyline round each after the wash, so pale type holds on pale water.
  // B: a burn, the small type's own letters drawn thick and blurred a few px: the print goes deeper right round them.
  // D: the visitor's light so far. Where it has fallen on the coat that is not yet washed, the coat darkens to the grey
  // olive of exposed cyanotype, deepest where the water is low, so the year shows faintly before the wash turns it blue.
  // Round the small type (the burn channel) it stays clear, so dark words never sit on dark coat before the wash.
  float dose = texture2D(uD, uv).r * (1. - smoothstep(0., .22, p)) * (1. - clamp(texture2D(uM, gl_FragCoord.xy / uRes).b * 1.6, 0., 1.));
  vec3 latent = mix(paper, vec3(.34, .37, .29) * (.92 + .1 * grain), k);
  col = mix(col, latent, dose * (.22 + .72 * (1. - smoothstep(.12, .95, t))));
  vec4 m = texture2D(uM, gl_FragCoord.xy / uRes);
  float shade = m.r * cover;
  col = mix(col, mix(coat, paper, uWash), shade);
  float ring = clamp(m.g * 1.9 - m.r * 1.9, 0., 1.) * cover * uWash * uHalo;
  col = mix(col, DEEP * .92, ring * .82);
  float burn = clamp(m.b * uBurn, 0., 1.) * smoothstep(0., .22, p) * (1. - shade);
  col = mix(col, col * vec3(.24, .32, .52), burn); // more light, deeper print: the bands still show through, darker and bluer
${END}`);
const head = sp.slice(0, fragAt);
const take = (re, what) => { const m = head.match(re); if (!m) throw new Error(`sunprint.js: ${what} not found`); return m[0]; };
const shader = `// GENERATED by scripts/lab/port-tides.mjs from the Year of the Tides repo, app/src/sunprint.js. Do not edit here:
// re-run the port. The fragment shader is the project's print, unchanged, with the photogram mask added at its end.
import { palette } from './src/palette.js';

${take(/const P = palette\(\)[^\n]*\n/, 'palette constants')}${take(/const v3 = [^\n]*\n/, 'v3')}export ${take(/const VERT = [^\n]*\n/, 'VERT')}
${frag}
`;
await writeFile(join(OUT, 'photogram.js'), shader);
console.log('wrote photogram.js');

const json = async (p) => JSON.parse(await readFile(join(SRC, p), 'utf8'));
const st = await json('app/data/stations.json'), hm = await json('app/data/harmonics.json');
const ids = new Set(SEVEN.map(([id]) => id));
const rows = SEVEN.map(([id, label]) => { const r = st.stations.find((s) => s[0] === id); if (!r) throw new Error(`no station ${id}`); return [...r, label]; });
await mkdir(join(OUT, 'data'), { recursive: true });
await writeFile(join(OUT, 'data', 'stations-7.json'), JSON.stringify({ source: st.source, fetched: st.fetched, fields: [...st.fields, 'label'], stations: rows }));
const sub = Object.fromEntries(Object.entries(hm.stations).filter(([id]) => ids.has(id)));
await writeFile(join(OUT, 'data', 'harmonics-7.json'), JSON.stringify({ ...hm, stations: sub }));
console.log('stations', rows.length, 'harmonics', Object.keys(sub).length, 'fetched', hm.fetched);

// Moon quarters, 2027 plus a margin either side, as sky.js moonQuarters does it.
const A = await import(pathToFileURL(join(SRC, 'app', 'vendor', 'astronomy.js')).href);
const q = []; let m = A.SearchMoonQuarter(new Date(Date.UTC(2026, 11, 20)));
while (m.time.date.getTime() <= Date.UTC(2028, 0, 10)) { q.push([m.time.date.getTime(), m.quarter]); m = A.NextMoonQuarter(m); }
await writeFile(join(OUT, 'data', 'quarters-2027.json'), JSON.stringify(q));
console.log('quarters', q.length);

// The moon's declination, the north-south swing that sets the size of once-a-day tides (sky.js moonDeclinations, 6-hourly).
const D0 = Date.UTC(2026, 11, 25), STEP = 6 * 3600e3, dec = [];
for (let t = D0; t <= Date.UTC(2028, 0, 8); t += STEP) dec.push(+A.Equator(A.Body.Moon, new Date(t), new A.Observer(0, 0, 0), true, true).dec.toFixed(2));
await writeFile(join(OUT, 'data', 'declination-2027.json'), JSON.stringify({ t0: D0, step: STEP, dec }));
console.log('declination', dec.length);

// The accuracy sweep, after and before the fix (scripts/tides/out, tracked in the project repo).
const after = await json('scripts/tides/out/sweep-2027.json'), before = await json('scripts/tides/out/sweep-2027-before-fix.json');
const keyed = (j) => new Map((j.results || []).map((r) => [String(r.id), r]));
const A2 = keyed(after), B2 = keyed(before);
const pick = (r) => r.worst ?? r.worstAbs ?? r.maxAbs;
const sweep = [...A2.values()].map((r) => [String(r.id), r.name, r.state, +pick(r).toFixed(4), B2.has(String(r.id)) ? +pick(B2.get(String(r.id))).toFixed(4) : null]);
await writeFile(join(OUT, 'data', 'sweep-2027.json'), JSON.stringify({ about: after.about, fields: ['id', 'name', 'state', 'worstAfter', 'worstBefore'], rows: sweep }));
console.log('sweep rows', sweep.length);
