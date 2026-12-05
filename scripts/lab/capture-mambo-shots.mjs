#!/usr/bin/env node
/**
 * Photograph the real Mardi Gras Mambo build for BDL-017: phone-size screens of the project's own page, taken from
 * its local dist/ (read only; nothing in the project is written, and its private/ folder is never read).
 *
 *   node scripts/lab/capture-mambo-shots.mjs [path/to/mardiGras]
 *
 * Needs the project's full build with its map (`npm run build` there, with the map files fetched) and Playwright
 * here. Runs Chrome on the GPU (the map is WebGL). Writes src/experiments/bdl-017/shots/app-*.png at 390 x 844 CSS
 * px, 2x, plus the route card SVG, and app-shots.json saying what each one is and how it was taken.
 *
 * How each is taken, and why it is true to the project:
 *   - The build is served as it is, from this script's own server. Only the address of the backend in
 *     data/site.json is changed, and only for the parade-day shots, the way the project's own scripts/ci/live.mjs
 *     does it; that check runs next to the project's real worker code (scripts/serve-fake-backend.mjs, storage in
 *     memory), and so does this.
 *   - The parade-day shots move the page's clock to the Gulf Coast Carnival Association parade's date, place the
 *     phone on its route, and seed two other people's sightings: demo data, labelled so on the Lab page.
 *   - The offline shots load the page, wait until its service worker has saved the core and the map, then turn the
 *     network off and open the screens from what the phone saved.
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = resolve(process.argv[2] || 'C:/git/mardiGras');
if (/[\\/]private([\\/]|$)/.test(SRC)) throw new Error('never read the private folder');
const dist = join(SRC, 'dist');
const OUT = join(ROOT, 'src/experiments/bdl-017/shots');
mkdirSync(OUT, { recursive: true });
const build = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8'));
if (build.map !== true) throw new Error('the build has no map: fetch the map files in the project and build again');
const siteConfig = JSON.parse(readFileSync(join(dist, 'data/site.json'), 'utf8'));
const PARADE = 'gcca', DATE = '2027-02-09';
const ON_ROUTE = { latitude: 30.39716, longitude: -88.88715, accuracy: 8 };

// ---- the page server: dist/ as built, "live" set only when a shot needs the backend ----
let liveAddress = null;
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.pmtiles': 'application/octet-stream' };
const page = createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  if (rel === '/data/site.json') { res.writeHead(200, { 'content-type': T['.json'], 'cache-control': 'no-store' }).end(JSON.stringify({ ...siteConfig, live: liveAddress })); return; }
  const file = resolve(join(dist, rel));
  if (!file.startsWith(dist + sep)) { res.writeHead(404).end(); return; }
  let body;
  try { body = readFileSync(file); } catch { res.writeHead(404).end(); return; }
  const head = { 'content-type': T[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    const a = +range[1], b = range[2] ? Math.min(+range[2], body.length - 1) : body.length - 1;
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': b - a + 1 }).end(body.subarray(a, b + 1));
  } else res.writeHead(200, { ...head, 'content-length': body.length }).end(body);
});
const listen = (srv, port = 0) => new Promise((r) => srv.listen(port, '127.0.0.1', () => r(srv.address().port)));
const pagePort = await listen(page);
const BASE = `http://localhost:${pagePort}/`;
const ORIGIN = BASE.slice(0, -1);

// ---- the project's real worker code, storage in memory ----
const freePort = async () => { const s = createServer(); const p = await listen(s); await new Promise((r) => s.close(r)); return p; };
const backPort = await freePort();
const LIVE = `http://127.0.0.1:${backPort}`;
const backend = spawn(process.execPath, ['scripts/serve-fake-backend.mjs', String(backPort), ORIGIN], { cwd: SRC, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, no) => { backend.stdout.on('data', (d) => { if (String(d).includes('fake backend on')) ok(); }); backend.on('exit', (c) => no(new Error('backend exited ' + c))); setTimeout(() => no(new Error('backend did not start')), 8000); });
const back = async (path, body) => (await fetch(LIVE + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify(body) } : {})).text();

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const made = [];
const W = 390, H = 844;
async function phone({ dark = false, clock = null, sw = 'block' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light', geolocation: ON_ROUTE, permissions: ['geolocation'], serviceWorkers: sw, reducedMotion: 'reduce' });
  if (clock) {
    const offset = Date.parse(`${clock}:00-06:00`) - Date.now();
    await ctx.addInitScript(`(() => { const R = Date, off = ${offset}; class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } globalThis.Date = D; })();`);
  }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('  page error:', e.message));
  return { ctx, p };
}
let loads = 0;
const open = async (p, hash) => { await p.goto(`${BASE}?load=${++loads}${hash}`); await p.waitForSelector('main h1, main h2', { timeout: 15000 }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500); };
const mapReady = (p) => p.waitForFunction(() => { const n = document.querySelector('[data-map-note]'); const c = document.querySelector('[data-map] canvas'); return c && n && !/Loading/.test(n.textContent); }, null, { timeout: 30000 }).then(() => p.waitForTimeout(2500));
const toTop = (p, sel, off = 0) => p.evaluate(([s, o]) => { const e = document.querySelector(s); scrollTo({ top: e.getBoundingClientRect().top + scrollY - o, behavior: 'instant' }); }, [sel, off]);
async function shot(p, name, what) {
  await p.waitForTimeout(400);
  const f = join(OUT, `app-${name}.png`);
  const buf = await p.screenshot();
  await sharp(buf).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 }).toFile(f);
  made.push({ name, what });
  console.log('shot', name);
}

try {
  // ---- planning: the list, a parade, a busy day, two parades, first time, bingo, dark ----
  {
    const { ctx, p } = await phone();
    await open(p, '#/');
    await shot(p, 'list', 'The parade list, opened on the project\'s build.');
    await open(p, `#/p/${PARADE}`);
    await shot(p, 'parade', 'The Gulf Coast Carnival Association parade\'s page: date, Confirmed, its source and the day it was checked.');
    await toTop(p, '[data-map-block]', 64);
    await mapReady(p);
    await toTop(p, '[data-map-block]', 64);
    await shot(p, 'map', 'The same parade\'s map: the route with arrows, boxed-in streets, closures, lots, the shortest-wait bands and walking rings.');
    await open(p, '#/day/2027-01-30');
    await shot(p, 'day', 'The day page for Sat, Jan 30, 2027: six parades in six towns on one timeline.');
    await open(p, '#/day/2027-01-30/gemini+jcca');
    await toTop(p, '.pair', 70).catch(() => {});
    await shot(p, 'pair', 'The two-parade check: both roll times, the gap, and an estimated drive between the towns.');
    await open(p, '#/bingo');
    for (const i of [0, 4, 8, 2]) await p.click(`.bingo-cell:nth-child(${i + 1})`);
    await shot(p, 'bingo', 'Throw bingo with a line ticked.');
    await open(p, '#/first-time');
    await shot(p, 'first-time', 'The first-timer card.');
    await open(p, `#/p/${PARADE}`);
    await p.click('[data-action="night"]');
    await p.waitForTimeout(600);
    await shot(p, 'night', 'Night mode on a parade page.');
    await ctx.close();
  }
  {
    const { ctx, p } = await phone({ dark: true });
    await open(p, `#/p/${PARADE}`);
    await toTop(p, '[data-map-block]', 64);
    await mapReady(p);
    await toTop(p, '[data-map-block]', 64);
    await shot(p, 'map-dark', 'The map in dark mode.');
    await ctx.close();
  }
  // ---- where I parked: save a spot, walk about a third of a mile south-west ----
  {
    const { ctx, p } = await phone();
    await open(p, '#/parked');
    await p.click('[data-action="park-here"]');
    await p.waitForTimeout(800);
    await ctx.setGeolocation({ latitude: 30.3935, longitude: -88.8915, accuracy: 9 });
    await open(p, '#/parked');
    await shot(p, 'parked', 'Where I parked, after a walk away from the saved spot.');
    await ctx.close();
  }
  // ---- the window sign ----
  {
    const { ctx, p } = await phone();
    await open(p, `#/p/${PARADE}/sign/30.3953,-88.8943`);
    await shot(p, 'sign', 'A window sign for a door on the route.');
    await ctx.close();
  }
  // ---- parade day: the live features, on a faked day, next to the real worker code ----
  {
    liveAddress = LIVE;
    const local = `${DATE}T13:30`;
    await back(`/day/${local}`);
    for (const miles of [0.9, 1.0]) await back('/sighting', { parade: PARADE, kind: 'front', miles });
    const { ctx, p } = await phone({ clock: local });
    await open(p, `#/p/${PARADE}`);
    await p.waitForFunction(() => /2 people saw the front/.test(document.querySelector('[data-sightings-list]')?.textContent || ''), null, { timeout: 15000 });
    await toTop(p, 'section.sightings', 16);
    await shot(p, 'live', 'Parade day, faked: two other people\'s sightings of the front, before your own tap. Demo data.');
    await p.click('[data-action="see-front"]');
    await p.waitForFunction(() => /You saw/.test(document.querySelector('[data-sightings-list]')?.textContent || ''), null, { timeout: 15000 });
    await p.click('[data-action="park-report"][data-state="full"]');
    await p.waitForTimeout(1200);
    await toTop(p, 'section.sightings', 16);
    await shot(p, 'live-sent', 'Parade day, faked: after your own tap. Demo data.');
    await toTop(p, '[data-map-block]', 64);
    await mapReady(p);
    await p.waitForFunction(() => !document.querySelector('.toast, [data-toast]')?.offsetParent, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(4000);
    await toTop(p, '[data-map-block]', 64);
    await shot(p, 'live-map', 'Parade day, faked: the sightings and a parking report on the map. Demo data.');
    await ctx.close();
    liveAddress = null;
  }
  // ---- offline: saved by the service worker, then opened with the network off ----
  {
    const { ctx, p } = await phone({ sw: 'allow' });
    await open(p, '#/');
    await p.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; if (!r.active) return false; const names = await caches.keys(); let map = false; for (const n of names) { const k = await (await caches.open(n)).keys(); if (k.some((q) => /band\.pmtiles/.test(q.url))) map = true; } return map; }, null, { timeout: 120000, polling: 1000 });
    await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector('main h1, main h2'); await p.waitForTimeout(800);
    const online = await p.evaluate(() => navigator.onLine);
    console.log('  offline now (navigator.onLine =', online, ')');
    await shot(p, 'offline-list', 'The parade list, opened with the network off, from what the phone saved.');
    await p.evaluate((h) => { location.hash = h; }, `#/p/${PARADE}`);
    await p.waitForTimeout(1200);
    await toTop(p, '[data-map-block]', 64);
    await mapReady(p);
    await toTop(p, '[data-map-block]', 64);
    await shot(p, 'offline-map', 'The parade\'s map, opened with the network off, from what the phone saved.');
    await p.evaluate(() => scrollTo(0, 0));
    await shot(p, 'offline-parade', 'The parade\'s page, opened with the network off, from what the phone saved.');
    await p.evaluate(() => { location.hash = '#/day/2027-01-30'; });
    await p.waitForTimeout(1200);
    await shot(p, 'offline-day', 'The day page for Sat, Jan 30, 2027, opened with the network off, from what the phone saved.');
    await p.evaluate(() => { location.hash = '#/bingo'; });
    await p.waitForTimeout(1200);
    await shot(p, 'offline-bingo', 'Throw bingo, opened with the network off, from what the phone saved.');
    await ctx.close();
  }
  copyFileSync(join(dist, `card/${PARADE}.svg`), join(OUT, `card-${PARADE}.svg`));
  made.push({ name: `card-${PARADE}.svg`, what: 'The route card the build writes for this parade, copied unchanged.' });
  writeFileSync(join(OUT, 'app-shots.json'), JSON.stringify({ from: 'scripts/lab/capture-mambo-shots.mjs', build: build.version, built: build.built, taken: new Date().toISOString().slice(0, 10), size: [W, H, 2], shots: made }, null, 1));
} finally {
  await browser.close();
  backend.kill();
  page.close();
}
