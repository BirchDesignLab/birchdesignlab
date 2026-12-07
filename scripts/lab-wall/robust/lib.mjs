// Shared by every suite of the Lab wall's careless-hand check: the browser, ok(), the page readers and the held-load helpers.
// scripts/lab-wall/robust.mjs runs the suites; each is its own process, so the state kept here (the fail count, the console
// errors) is one suite's.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

export const BASE = (process.env.BASE || 'http://localhost:4400').replace(/\/$/, '');
export const URL = BASE + '/lab/';
export const SHOTS = process.env.SHOTS || '';
export const ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

export const browser = await chromium.launch({ args: ARGS });
export const errs = [];
export let fails = 0;
export const ok = (c, m) => {
  if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m);
};
export const wait = (p, ms) => p.waitForTimeout(ms);
export const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
export const watch = (page, tag, sink = errs) => {
  page.on('console', (m) => {
    if (m.type() === 'error') sink.push(`${tag} error: ${m.text()}`);
  });
  page.on('pageerror', (e) => sink.push(`${tag} pageerror: ${e.message}`));
};

/** A fresh browser context. `scheme` and `view` are stored before the page's own scripts run; `raf` counts animation frames. */
export async function context({ w = 1440, h = 900, scheme = 'dark', touch = false, view = null, raf = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
  await ctx.addInitScript(([s, v]) => {
    try { localStorage.setItem('scheme', s); if (v) localStorage.setItem('lab-view', v); } catch (e) { /* storage blocked */ }
  }, [scheme, view]);
  if (raf) {
    await ctx.addInitScript(() => {
      window.__raf = 0;
      const orig = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => orig((t) => { window.__raf++; cb(t); });
    });
  }
  return ctx;
}

// ---------- reading the page ----------
// Tiles are looked up by data-lw-id, which every tile carries (a live piece's is a link with an aria-label too; one that is not live is a plain div with neither).
export const data = (page) => page.evaluate(() => JSON.parse(document.querySelector('[data-lw=data]').textContent));
export const rects = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('data-lw-id'), [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]])));
export const dev = (a, b) => { let m = 0; for (const k of Object.keys(a)) if (b[k]) for (let i = 0; i < 4; i++) m = Math.max(m, Math.abs(a[k][i] - b[k][i])); return m; };
/** A path with its trailing slash dropped, so /lab/bdl-012 and /lab/bdl-012/ compare equal. */
export const bare = (p) => p.replace(/\/+$/, '') || '/';

/** What is on screen now: how many tiles are inert, the hash, any sideways scroll, which canvases (in view) are blank, the history length and the view. */
export const state = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const blank = [];
  for (const t of document.querySelectorAll('.lw-tile')) {
    const c = t.querySelector('canvas');
    if (!c || c.width < 4) continue;
    const r = t.getBoundingClientRect();
    if (r.bottom < -100 || r.top > innerHeight + 100) continue;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    const stp = Math.max(4, ((d.length / 4 / 400) | 0) * 4);
    for (let i = 0; i < d.length; i += stp) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
    if (seen.size < 2) blank.push(t.getAttribute('data-lw-id'));
  }
  return {
    inert: [...document.querySelectorAll('.lw-tile')].filter((t) => t.inert).length,
    hash: location.hash, sx: root.scrollWidth - root.clientWidth, blank, histLen: history.length, view: root.dataset.labView,
  };
});
/** The middle of a tile, scrolled into view (not past what the window needs), as page coordinates for the mouse or a tap. */
export const center = async (page, id) => page.evaluate((id) => {
  const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`);
  t.scrollIntoView({ block: 'nearest', behavior: 'instant' }); // instant: html scrolls smoothly, and the rect is read at once
  const r = t.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, id);
/**
 * The wall after a load, at rest: the engine live, the fonts in, no tile still in its entrance and every picture in the window faded
 * in, then 300ms more. This was a fixed 2.6s; on a local build the wall gets there in about 0.7s. The old wait stays as the ceiling,
 * so a page that never gets there (the List remembered: no engine, no tiles) waits exactly as long as it did.
 */
export const settled = (page, ceiling = 2600) => page.waitForFunction(() => {
  if (!document.querySelector('[data-lw-live]') || document.fonts.status !== 'loaded') return false;
  const tiles = [...document.querySelectorAll('.lw-tile')];
  if (!tiles.length || tiles.some((t) => t.getAnimations().some((a) => a.playState === 'running'))) return false;
  for (const t of tiles) {
    const r = t.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue;
    const pic = t.querySelector('canvas, .lw-still');
    if (pic && !(pic.classList.contains('lw-drawn') && parseFloat(getComputedStyle(pic).opacity) > 0.99)) return false;
  }
  return true;
}, null, { polling: 'raf', timeout: ceiling }).then(() => page.waitForTimeout(300), () => {});
export const settle = async (page) => { await page.goto(URL); await settled(page); await page.mouse.move(1, 1); await wait(page, 500); };

// Held loads: some scripts (all of them, or only the engine) gated and then released, and the engine being live.
export const ALL_JS = /\/_astro\/[^?]*\.js(\?|$)/;
export const ENGINE_JS = /\/_astro\/wall\.[^?]*\.js(\?|$)/;
export const liveNow = (page) => page.evaluate(() => !!document.querySelector('[data-lw-live]'));
export const untilLive = (page) => page.waitForFunction(() => document.querySelector('[data-lw-live]'), null, { timeout: 30000 }).catch(() => {});

// ---------- every tile drawn, at both sizes, in both schemes ----------
/** One read of a tile's picture: its caption, what it draws with, and whether it is up (framed, drawn, faded in). */
export const drawnNow = (page, id) => page.evaluate((id) => {
  const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`);
  const c = t.querySelector('canvas');
  const img = t.querySelector('.lw-still');
  const cap = t.querySelector('.lw-t').textContent;
  if (img) return { cap, kind: 'still', up: img.classList.contains('lw-drawn') && parseFloat(getComputedStyle(img).opacity) > 0.99 };
  if (!c) return { cap, kind: 'plain', up: true };
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  const stp = Math.max(4, ((d.length / 4 / 400) | 0) * 4);
  for (let i = 0; i < d.length; i += stp) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
  return { cap, kind: 'canvas', up: seen.size >= 2 && c.classList.contains('lw-drawn') && parseFloat(getComputedStyle(c).opacity) > 0.99 };
}, id);
export async function drawn(w, h, scheme, touch) {
  const ctx = await context({ w, h, scheme, touch });
  const page = await ctx.newPage();
  watch(page, `drawn ${w} ${scheme}`);
  await page.goto(URL);
  await settled(page);
  const rows = await data(page);
  let bad = [];
  for (const e of rows) {
    await center(page, e.id);
    await wait(page, 700);
    // A tile scrolled to from far away (the hang puts the first piece in the catalog's order at the foot of a phone's wall)
    // starts drawing only once it is on screen and fades in over 0.7s, so it gets a few more reads before it is called blank.
    let st;
    for (let tries = 0; tries < 6; tries++) {
      st = await drawnNow(page, e.id);
      if (st.up || st.cap !== e.title) break;
      await wait(page, 400);
    }
    if (!st.up || st.cap !== e.title) bad.push(e.id + ' ' + JSON.stringify(st));
  }
  ok(bad.length === 0, `every tile drawn at ${w} ${scheme}${bad.length ? ': ' + bad.join('; ') : ` (${rows.length} tiles, framed, captioned, picture faded in)`}`);
  const st = await state(page);
  ok(st.sx <= 0, `${w} ${scheme}: no sideways scroll (${st.sx})`);
  await shot(page, `wall-${w}-${scheme}`);
  await ctx.close();
}

// ---------- a web font that lands after the wall was measured ----------
// The slow load (slow.mjs) hits this only now and then: the page measures the wall with the fallback face, in which the
// intro's sentence can take two lines where the web font takes one, and the font lands at some point after. Here it is
// made to happen every time: the web fonts and some scripts are held, and each case releases them in the order it
// wants. The wall's top must really have moved, or the case tested nothing, and the wall's lower edge must not, at any
// read: at the start of each frame (requestAnimationFrame, where anything in the frame first sees the layout) and after
// the frame is painted (a task of its own, which can fall between a face being put to use and any script hearing of it).
// The wall's box is the row the page leaves it (lab-wall.css), so the layout that moves the top moves the height with
// it and no read can meet the old height: a single stale read, in any run, is a FAIL, whichever order the fonts and the
// engine arrive in.
// That is the desktop wall that fits one window. A desktop hang taller than DESK_FILL_ROWS scrolls (hang.ts, its map
// has a row ratio): its height comes from its width, so it moves down the page with its top, and what must hold at every
// read is its height and every tile's box inside it (offsetLeft/Top/Width/Height: the layout, not the reveal's
// transforms). Each load reads the regime from the page's own hang block.
export const LATE_RUNS = Math.max(1, Number(process.env.LATE_RUNS) || 16);

/** A load of /lab/ with the web fonts and the scripts matching `scripts` held. `run(page, { fonts, scripts })` releases them in the order the case wants; what the page saw of the wall comes back. */
export async function lateLoad({ w, view = null, scripts: re = ALL_JS, tag, run }) {
  const ctx = await context({ w, h: 900, scheme: 'dark', view });
  await ctx.addInitScript(() => {
    // Since the presentation work of 12-03-26 the intro's sentence takes one line in both faces, so a font that lands no
    // longer moves the wall's top and these cases would test nothing (top moved 0px, on main too). The reflow is made here
    // instead: the sentence stands 24px taller (as two lines once did) until the web fonts have landed, and drops back in
    // the task that tells the page they have, so the top rises 24px when it used to.
    window.__late = [];
    const st = document.createElement('style');
    st.textContent = 'html.lw-late-face .intro p { padding-top: 24px; }';
    const arm = () => { const de = document.documentElement; if (!de) return false; de.classList.add('lw-late-face'); de.appendChild(st); return true; };
    if (!arm()) { const mo = new MutationObserver(() => { if (arm()) mo.disconnect(); }); mo.observe(document, { childList: true }); }
    document.fonts.addEventListener('loadingdone', () => document.documentElement.classList.remove('lw-late-face'));
    const read = (when) => {
      const el = document.querySelector('[data-lw=wall]');
      if (!el || getComputedStyle(el).display === 'none') return;
      const r = el.getBoundingClientRect();
      // (a framed tile from the first paint keeps its data-lw-id when the engine adopts it; one the engine builds itself, on a
      // path that skipped the first paint, carries the same id)
      const tiles = [...el.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('data-lw-id'), t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]);
      window.__late.push({ when, top: Math.round((r.top + scrollY) * 10) / 10, bottom: Math.round((r.bottom + scrollY) * 10) / 10, height: Math.round(r.height * 10) / 10, tiles, live: el.hasAttribute('data-lw-live') });
    };
    const loop = () => { read('frame'); setTimeout(() => read('painted'), 0); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const page = await ctx.newPage();
  watch(page, tag);
  let fonts, scripts;
  const fontGate = new Promise((r) => (fonts = r));
  const scriptGate = new Promise((r) => (scripts = r));
  await page.route(/\.woff2?(\?|$)/, async (route) => { await fontGate; await route.continue(); });
  await page.route(re, async (route) => { await scriptGate; await route.continue(); });
  await page.goto(URL, { waitUntil: 'commit' });
  await page.waitForSelector('[data-lw=wall]', { state: 'attached' });
  const seen = await run(page, { fonts, scripts });
  const s = await page.evaluate(() => window.__late);
  // the regime: the map this window gets has a row ratio exactly when the wall's height follows its width (it scrolls)
  const scrolls = await page.evaluate(() => {
    try {
      const m = JSON.parse(document.querySelector('[data-lw=hang]').textContent);
      const k = innerWidth < 720 ? 'phone' : innerWidth < 1100 ? 'tablet' : 'desk';
      return m[k].ratio !== null;
    } catch (e) { return null; }
  });
  await ctx.close();
  const tops = s.map((x) => x.top);
  const first = s.length ? s[0].bottom : 0;
  const last = s.length ? s[s.length - 1].bottom : 0;
  const bottoms = s.map((x) => x.bottom);
  const span = s.length ? Math.max(...bottoms) - Math.min(...bottoms) : 0;
  const stale = s.filter((x) => Math.abs(x.bottom - last) > 1).length;
  const heights = s.map((x) => x.height);
  const hFirst = s.length ? s[0].height : 0;
  const hLast = s.length ? s[s.length - 1].height : 0;
  const hSpan = s.length ? Math.max(...heights) - Math.min(...heights) : 0;
  // each tile's widest spread of its box across the reads it was laid out in (a box of no size is not laid out yet)
  const boxes = new Map();
  for (const x of s) for (const [id, ...b] of x.tiles) if (b[2] > 0 && b[3] > 0) boxes.set(id, [...(boxes.get(id) ?? []), b]);
  let tileSpan = 0, worst = '';
  for (const [id, bs] of boxes) for (let i = 0; i < 4; i++) {
    const v = bs.map((b) => b[i]);
    const d = Math.max(...v) - Math.min(...v);
    if (d > tileSpan) { tileSpan = d; worst = id; }
  }
  const hStale = s.filter((x) => Math.abs(x.height - hLast) > 1).length;
  return { seen, samples: s.length, live: s.some((x) => x.live), moved: s.length ? Math.max(...tops) - Math.min(...tops) : 0, first, last, span, stale, scrolls, hFirst, hLast, hSpan, hStale, tiles: boxes.size, tileSpan, worst };
}
/**
 * What holds while a late font moves the top, in the wall's regime: in one window the lower edge never moves, at any read
 * (max - min <= 1); in a wall that scrolls its height and every tile's box never change, at any read, while it moves with
 * its top. An unread regime (no hang block) fails.
 */
export const lateHolds = (r) => (r.scrolls === null ? false : r.scrolls ? r.tiles > 0 && r.hSpan <= 1 && r.tileSpan <= 1 : r.span <= 1);
/** What a case asserts holds, in words, for the wall this run saw. */
export const lateWhat = (r) => (r.scrolls ? 'the wall scrolls: its height and every tile held while it moved with its top' : 'the lower edge held');
/** What is asserted of every run of a late-font case: the top really moved, and what must hold did, at every read. */
export const lateOk = (r) => r.samples > 0 && r.live && r.moved >= 10 && lateHolds(r);
export const lateWhy = (r) => r.scrolls
  ? `scrolls; ${r.samples} reads, top moved ${r.moved}px, height ${r.hFirst} to ${r.hLast}, widest spread ${r.hSpan}px, ${r.hStale} stale read${r.hStale === 1 ? '' : 's'}; ${r.tiles} tiles, widest tile spread ${r.tileSpan}px${r.worst ? ' (' + r.worst + ')' : ''}`
  : `${r.scrolls === null ? 'regime unread; ' : ''}${r.samples} reads, top moved ${r.moved}px, edge ${r.first} to ${r.last}, widest spread ${r.span}px, ${r.stale} stale read${r.stale === 1 ? '' : 's'}`;
/** Several runs of one case: each must hold. */
export async function lateRuns(n, tag, load) {
  const runs = [];
  for (let i = 0; i < n; i++) runs.push(await load(`${tag} #${i}`));
  return { runs, held: runs.filter(lateOk).length, n };
}

// ---------- the wall at rest: nothing draws unless something wakes it ----------
/** Counts, per tile, the animation frames in which anything was drawn on its canvas (window.__n by tile id). */
export const countRepaints = (ctx) => ctx.addInitScript(() => {
  window.__frame = 0;
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => orig((t) => { window.__frame++; cb(t); });
  const P = CanvasRenderingContext2D.prototype;
  for (const m of ['fillRect', 'drawImage', 'fillText', 'fill', 'stroke']) {
    const o = P[m];
    P[m] = function (...a) { const c = this.canvas; if (c && c.isConnected && c.__lf !== window.__frame) { c.__lf = window.__frame; c.__n = (c.__n || 0) + 1; } return o.apply(this, a); };
  }
});
export const repaints = async (page, ms) => {
  const read = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('data-lw-id'), (t.querySelector('canvas') || {}).__n || 0])));
  const a = await read();
  await wait(page, ms);
  const b = await read();
  return Object.fromEntries(Object.keys(b).map((k) => [k, b[k] - (a[k] || 0)]));
};
export const busy = (d) => Object.entries(d).filter(([, n]) => n > 0).map(([k, n]) => k + ':' + n);

/** The end of a suite: under the runner, the console errors and the fail count go to it; run alone, the suite reports as the one script did. */
export async function finish() {
  if (process.env.ROBUST_CHILD) {
    for (const e of errs) console.log('CONSOLE ' + e);
    console.log('DONE ' + fails);
  } else {
    if (errs.length) {
      for (const e of errs) console.log('FAIL console', e);
      fails += errs.length;
    } else console.log('ok   no console errors');
    console.log(fails ? `${fails} FAILED` : 'ALL OK');
  }
  await browser.close();
  process.exit(fails ? 1 : 0);
}
