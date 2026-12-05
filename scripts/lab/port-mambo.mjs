#!/usr/bin/env node
/**
 * Port the real Biloxi route and its facts out of the Mardi Gras Mambo repo into the Lab as BDL-017.
 *
 * Source: a checkout of github.com/BirchDesignLab/mardiGrasMambo (read only; this never reads its private/
 * folder). It needs the repo's local street extract (.cache/osm/streets-ms-coast.json, made by its own
 * scripts), its local build (dist/, from `npm run build`) and, for the four offline screenshots, the output
 * of its phone check (ci-out/, from `node scripts/ci/phone.mjs`). Outputs:
 *   src/experiments/bdl-017/data/mambo.json    route, legs, corners, season, the two parades, the offline facts
 *   src/experiments/bdl-017/data/streets.json  the street map as SVG paths in metres (server side only: the
 *                                              page renders it once into its HTML and every map reuses it)
 *   src/experiments/bdl-017/data/live.json     the street pieces the live tracer needs (loaded on demand)
 *   src/experiments/bdl-017/route-line.mjs     the project's lib/route-line.mjs, unchanged, with a header
 *   src/experiments/bdl-017/shots/*.png        the phone check's own offline screenshots, resized
 *   src/lib/lab-wall/minis/bdl-017-route.ts    the route, projected and small, for the wall miniature
 *
 * What it does, and why:
 *   - Runs the project's own tracer (lib/route-line.mjs) on the project's own street extract, leg by leg,
 *     the way scripts/trace-routes.mjs feeds it, and fails unless the result matches the committed
 *     data/routes/biloxi-main.geojson point for point. Leg by leg gives each leg's slice of the line.
 *   - Trims the street map to the Biloxi route's box (route-defs bbox), clips each street to it and
 *     simplifies it to about 1.5 m, then writes it in whole metres east and south of the box's corner.
 *   - For "Change one word": every street that meets Porter Avenue inside the box and that the tracer can
 *     reach becomes an option for the last leg's end, with its traced length.
 *   - Measures the offline core the way scripts/ci/budget.mjs does (gzip level 9 of the service worker's
 *     PRECACHE list) and lists the extras with their hashes from dist/sw.js.
 *   - The street data is OpenStreetMap's (ODbL); the attribution travels in mambo.json and on the page.
 *
 * Re-runnable: run again after the project's data or build changes and review the diff.
 *
 *   node scripts/lab/port-mambo.mjs [path/to/mardiGras]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = resolve(process.argv[2] || 'C:/git/mardiGras');
const OUT = join(ROOT, 'src/experiments/bdl-017');
const at = (p) => join(SRC, p);
if (/[\\/]private([\\/]|$)/.test(SRC)) throw new Error('never read the private folder');
const imp = (p) => import(pathToFileURL(at(p)).href);
const J = (p) => JSON.parse(readFileSync(at(p), 'utf8'));

const { buildLine } = await imp('lib/route-line.mjs');
const { streetsNamed, applyAliases, namesWithAliases, bridgeGaps } = await imp('lib/osm-pbf.mjs');
const { routeStreetNames } = await imp('lib/street-data.mjs');
const { legSpans, spanText } = await imp('lib/along.mjs');
const { season } = await imp('lib/season.mjs');
const { currentSeasonYear } = await imp('lib/view-model.mjs');
const { dayHash } = await imp('lib/links.mjs');

const def = J('data/route-defs.json').routes['biloxi-main'];
const committed = J('data/routes/biloxi-main.geojson');
const extract = J('.cache/osm/streets-ms-coast.json');
const parades = J('data/parades.json');
const site = J('data/site.json');
const build = J('dist/build.json');

// ---- the tracer, as scripts/trace-routes.mjs feeds it ----
const waysFor = (d) => bridgeGaps(applyAliases(streetsNamed(extract.streets, namesWithAliases(routeStreetNames(d), def.aliases), def.bbox), def.aliases), def.bridgeGapsMetres);
const ways = waysFor(def);
const full = buildLine(def, ways);
const same = JSON.stringify(full.coordinates) === JSON.stringify(committed.geometry.coordinates);
console.log('trace matches the committed line:', same, `${full.coordinates.length} points, ${full.lengthMiles.toFixed(2)} mi`);
if (!same) throw new Error('the traced line differs from data/routes/biloxi-main.geojson; re-trace in the project first');
const legs = def.legs.map((leg, i) => {
  const before = i === 0 ? 1 : buildLine({ ...def, legs: def.legs.slice(0, i) }, ways).coordinates.length;
  const upto = buildLine({ ...def, legs: def.legs.slice(0, i + 1) }, ways).coordinates.length;
  return { along: leg.along, to: leg.to, miles: +full.legs[i].lengthMiles.toFixed(2), from: before - 1, until: upto - 1 };
});

// ---- the projection: metres east and south of the box's north-west corner ----
const line = full.coordinates;
let rw = 180, re = -180, rs = 90, rn = -90;
for (const [lo, la] of line) { rw = Math.min(rw, lo); re = Math.max(re, lo); rs = Math.min(rs, la); rn = Math.max(rn, la); }
// the route's box, widened, then held to the route definition's own bbox [s, w, n, e]
const [bs, bw, bn, be] = def.bbox;
const box = { w: Math.max(bw, rw - (re - rw) * 0.9), e: Math.min(be, re + (re - rw) * 0.9), s: Math.max(bs, rs - (rn - rs) * 3), n: Math.min(bn, rn + (rn - rs) * 3) };
const LAT0 = (box.s + box.n) / 2, K = Math.cos((LAT0 * Math.PI) / 180), MPD = 111320;
const proj = { w: box.w, n: box.n, k: +(K * MPD).toFixed(3), m: MPD };
const px = ([lo, la]) => [(lo - box.w) * K * MPD, (box.n - la) * MPD];
const size = px([box.e, box.s]).map((v) => Math.round(v));
const r1 = (v) => Math.round(v * 10) / 10;
const lineM = line.map((c) => px(c).map(r1));
console.log('map box', size.join(' x '), 'm');

// ---- the streets: clipped to the box, simplified, as relative SVG paths in whole metres ----
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, fd = tol;
    const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > fd) { fd = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const inside = ([x, y]) => x >= -60 && y >= -60 && x <= size[0] + 60 && y <= size[1] + 60;
function runs(geom) {
  const pts = geom.map(px), out = []; let cur = [];
  pts.forEach((p, i) => {
    const near = inside(p) || (i > 0 && inside(pts[i - 1])) || (i < pts.length - 1 && inside(pts[i + 1]));
    if (near) cur.push(p); else if (cur.length) { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  return out.filter((r) => r.length > 1);
}
function pathD(runList) {
  let d = '';
  for (const r of runList) {
    const s = simplify(r, 1.5).map(([x, y]) => [Math.round(x), Math.round(y)]);
    let [lx, ly] = s[0]; d += `M${lx} ${ly}`;
    let first = true;
    for (const [x, y] of s.slice(1)) {
      const dx = x - lx, dy = y - ly; if (!dx && !dy) continue;
      d += (first ? 'l' : ' ') + dx + ' ' + dy; first = false; lx = x; ly = y;
    }
  }
  return d.replace(/ -/g, '-');
}
const ALIAS = Object.fromEntries(Object.entries(def.aliases ?? {}).flatMap(([k, v]) => v.map((a) => [a.toLowerCase(), k.toLowerCase()])));
const canon = (n) => ALIAS[n.toLowerCase()] || n.toLowerCase();
const named = [def.start.street, def.start.cross, ...def.legs.map((l) => l.along)];
const hiNames = [...new Set(named.map((n) => n.toLowerCase()))];
const allRuns = [], hiRuns = Object.fromEntries(hiNames.map((n) => [n, []]));
let kept = 0;
for (const st of extract.streets) {
  const r = runs(st.geometry);
  if (!r.length) continue;
  kept++;
  allRuns.push(...r);
  const c = canon(st.name || '');
  if (hiRuns[c]) hiRuns[c].push(...r);
}
const streets = { size, attribution: committed.properties.attribution + ', Open Database License', all: pathD(allRuns), hi: Object.fromEntries(hiNames.map((n) => [n, pathD(hiRuns[n])])) };
console.log('streets in the box:', kept, `${(streets.all.length / 1024).toFixed(0)} KB of path`);

// ---- each stretch, the corners, the words along ----
const corners = [{ a: def.start.street, b: def.start.cross, at: lineM[0] }, ...legs.map((l) => ({ a: l.along, b: l.to, at: lineM[l.until] }))];
const spans = legSpans(full.legs).map(spanText);

// ---- the season, and the two parades this route carries ----
const src = (k) => ({ id: k, ...parades.sources[k] });
const today = build.built.slice(0, 10);
const seasonRows = season(parades, currentSeasonYear(parades, today));
const onRoute = parades.parades.filter((p) => p.route?.group === 'biloxi-main').map((p) => p.id);
const two = onRoute.map((id) => { const p = parades.parades.find((x) => x.id === id); const y = p.years[String(currentSeasonYear(parades, today))]; return { id, name: p.name, city: p.city, date: y.date, time: y.time, status: y.status, checked: y.checked, note: y.note || '', sources: y.sources.map(src).map(({ name, kind }) => ({ name, kind })) }; })
  .sort((a, b) => (a.date < b.date ? 1 : -1));
console.log('parades on this route:', two.map((p) => `${p.id} ${p.date}`).join(', '));

// ---- what a phone saves, from the project's local dist/ (measured the way scripts/ci/budget.mjs does) ----
const sw = readFileSync(at('dist/sw.js'), 'utf8');
const pre = JSON.parse(sw.match(/const PRECACHE = (\[.*?\]);/)[1]).map((p) => (p === './' ? 'index.html' : p));
const extra = JSON.parse(sw.match(/const EXTRA = (\[.*?\]);/s)[1]);
const core = [...new Set(pre)].map((p) => ({ p, gz: gzipSync(readFileSync(at(join('dist', p))), { level: 9 }).length }));
const coreKB = +(core.reduce((a, c) => a + c.gz, 0) / 1024).toFixed(1);
const offline = {
  built: build.built, budgetKB: 120, coreFiles: core.length, coreKB, coreNames: core.map((c) => c.p),
  extra: extra.map(([p, h]) => ({ p, h: h.slice(0, 12), bytes: statSync(at(join('dist', p))).size })),
};
console.log('offline core', coreKB, 'KB,', core.length, 'files; built', build.built);

// ---- the screens scripts/ci/phone.mjs opens with the server stopped, and which it photographs ----
const perDay = Object.groupBy(seasonRows, (r) => r.date);
const busiestDay = Object.keys(perDay).sort((a, b) => perDay[b].length - perDay[a].length || (a < b ? -1 : 1))[0];
const ciWalk = [
  { label: 'The parade list', hash: '#/', shot: 'offline-list' },
  { label: 'A parade page', hash: '#/p/' + seasonRows[0].id, shot: 'offline-parade' },
  { label: 'A day page', hash: dayHash(busiestDay), shot: 'offline-day' },
  { label: 'Throw bingo', hash: '#/bingo', shot: null },
  { label: 'The first-timer card', hash: '#/first-time', shot: 'offline-first-time' },
  { label: 'About', hash: '#/about', shot: null },
];
// the phone check's own pictures, if it has run: copied smaller, never edited
mkdirSync(join(OUT, 'shots'), { recursive: true });
mkdirSync(join(OUT, 'data'), { recursive: true });
let shotDate = null;
for (const w of ciWalk.filter((x) => x.shot)) {
  const from = at(`ci-out/${w.shot}.png`);
  if (!existsSync(from)) throw new Error(`missing ${from}: run node scripts/ci/phone.mjs in the project first`);
  shotDate = statSync(from).mtime.toISOString().slice(0, 10);
  await sharp(from).resize({ width: 600 }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(join(OUT, 'shots', `${w.shot}.png`));
}
console.log('offline screenshots copied, taken', shotDate);
// the README's own picture of the Biloxi route in the app (boxed-in streets, walking rings), copied smaller
await sharp(at('.github/readme/map.png')).resize({ width: 600 }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(join(OUT, 'shots', 'readme-map.png'));

// ---- what the line works out, from the project's own build (dist/data/routes.json): boxed-in streets, places to sit ----
const built = J('dist/data/routes.json')['biloxi-main'].properties;
const boxedIn = { review: built.boxedIn.review, metres: built.boxedIn.metres, streets: built.boxedIn.streets.map((s) => s.map((c) => px(c).map(r1))) };
const sitDown = built.sitDown.places.map((p) => ({ name: p.name, kind: p.kind, at: px(p.at).map(r1) }));

// ---- the live tracer: the project's lib/route-line.mjs unchanged, and the pieces it needs ----
writeFileSync(join(OUT, 'route-line.mjs'),
  '// Copied unchanged from github.com/BirchDesignLab/mardiGrasMambo lib/route-line.mjs (MIT) by scripts/lab/port-mambo.mjs.\n' + readFileSync(at('lib/route-line.mjs'), 'utf8'));
const lastAlong = def.legs.at(-1).along;
const alongNodes = new Set(ways.filter((x) => x.name.toLowerCase() === lastAlong.toLowerCase()).flatMap((x) => x.nodes));
const crossNames = [...new Set(extract.streets.filter((st) => st.name && st.name !== lastAlong && st.nodes.some((nd) => alongNodes.has(nd))
  && st.geometry.some(([lo, la]) => la >= bs && la <= bn && lo >= bw && lo <= be)).map((st) => st.name))];
const options = [];
for (const name of crossNames) {
  const d2 = { ...def, legs: [...def.legs.slice(0, -1), { along: lastAlong, to: name }] };
  try { const r = buildLine(d2, waysFor(d2)); options.push({ name, miles: +r.legs.at(-1).lengthMiles.toFixed(2) }); } catch { /* the tracer cannot reach it */ }
}
options.sort((a, b) => a.miles - b.miles);
const usable = options.filter((o) => o.miles >= 0.1);
console.log('last-leg options:', usable.map((o) => `${o.name} ${o.miles}`).join(', '));
const liveWays = waysFor({ ...def, legs: [...def.legs, ...usable.map((o) => ({ along: lastAlong, to: o.name }))] });
writeFileSync(join(OUT, 'data/live.json'), JSON.stringify({ def: { start: def.start, legs: def.legs, aliases: def.aliases ?? {}, bbox: def.bbox, bridgeGapsMetres: def.bridgeGapsMetres }, ways: liveWays }));

// ---- mambo.json: everything the page draws and says, but the street map ----
const out = {
  lifted: 'scripts/lab/port-mambo.mjs from github.com/BirchDesignLab/mardiGrasMambo',
  attribution: streets.attribution,
  proj, size,
  def: { start: def.start, legs: def.legs, year: def.year, review: def.review, note: def.note },
  line: lineM, lengthMiles: +full.lengthMiles.toFixed(2), legs, spans, corners,
  options: usable, boxedIn, sitDown,
  offline, ciWalk, shotDate,
  season: seasonRows.map((r) => ({ id: r.id, name: r.name, city: r.city, date: r.date, time: r.time, usual: r.timeIsUsual, status: r.status, fromSlot: !r.sources.length, note: r.note || '', src: r.sources.map((k) => ({ kind: parades.sources[k]?.kind, name: parades.sources[k]?.name })) })),
  checked: [...new Set(seasonRows.map((r) => r.checked).filter(Boolean))].sort(),
  two,
  site: { name: site.name, origin: site.origin, live: site.live },
};
mkdirSync(join(OUT, 'data'), { recursive: true });
writeFileSync(join(OUT, 'data/mambo.json'), JSON.stringify(out));
writeFileSync(join(OUT, 'data/streets.json'), JSON.stringify(streets));

// ---- the wall miniature: the line on a 0..1000 box, its breaks, and the nearest streets, coarse ----
const pad = 0.16;
const [lx0, ly0] = px([rw, rn]), [lx1, ly1] = px([re, rs]);
const span = Math.max(lx1 - lx0, ly1 - ly0) * (1 + pad * 2);
const ox = (lx0 + lx1) / 2 - span / 2, oy = (ly0 + ly1) / 2 - span / 2;
const m = ([x, y]) => [Math.round(((x - ox) / span) * 1000), Math.round(((y - oy) / span) * 1000)];
const near = allRuns.map((r) => simplify(r, span / 160).map(m)).filter((r) => r.some(([x, y]) => x > -100 && y > -100 && x < 1100 && y < 1100) && r.length > 1);
const wallTs = `/**
 * GENERATED by scripts/lab/port-mambo.mjs: the Biloxi main parade route from the Mardi Gras Mambo repo, projected onto a
 * 0..1000 box (metres, north up), with the point where each stretch ends and the streets around it, coarse. Street data
 * ${streets.attribution}. Re-run the port script rather than editing here.
 */
export const LINE: ReadonlyArray<readonly [number, number]> = ${JSON.stringify(lineM.map(m))};
export const LEGS: ReadonlyArray<{ along: string; until: number }> = ${JSON.stringify(legs.map((l) => ({ along: l.along, until: l.until })))};
export const STREETS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = ${JSON.stringify(near)};
`;
writeFileSync(join(ROOT, 'src/lib/lab-wall/minis/bdl-017-route.ts'), wallTs);
console.log('wrote', ['data/mambo.json', 'data/streets.json', 'data/live.json', 'route-line.mjs', 'shots/'].map((f) => `${f} ${existsSync(join(OUT, f)) && statSync(join(OUT, f)).isFile() ? (statSync(join(OUT, f)).size / 1024).toFixed(0) + ' KB' : ''}`).join(', '), `; wall ${(wallTs.length / 1024).toFixed(0)} KB`);
