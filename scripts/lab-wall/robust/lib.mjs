// Shared by every suite of the Lab wall's careless-hand check: the browser, ok(), the page readers and the held-load helpers.
// scripts/lab-wall/robust.mjs runs the suites; each is its own process, so the state kept here (the fail count, the console
// errors, the wall's resting boxes) is one suite's.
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
export const data = (page) => page.evaluate(() => JSON.parse(document.querySelector('[data-lw=data]').textContent));
export const labelOf = (e) => 'Open ' + e.title;
export const rects = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]])));
export const dev = (a, b) => { let m = 0; for (const k of Object.keys(a)) if (b[k]) for (let i = 0; i < 4; i++) m = Math.max(m, Math.abs(a[k][i] - b[k][i])); return m; };

/** What is on screen now: the open piece, the overlay, the scroll lock, and which canvases (in view) are blank. */
export const state = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const open = document.querySelector('.lw-tile.lw-open');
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
    if (seen.size < 2) blank.push(t.getAttribute('aria-label'));
  }
  return {
    cur: open ? open.getAttribute('aria-label') : null,
    scrim: document.querySelector('.lw-scrim').classList.contains('lw-on'),
    door: document.querySelector('.lw-door').classList.contains('lw-on'),
    locked: root.classList.contains('lw-locked'),
    inert: document.querySelectorAll('[inert]').length,
    hash: location.hash, sx: root.scrollWidth - root.clientWidth, blank, histLen: history.length, view: root.dataset.labView,
  };
});
export const openRect = (page) => page.evaluate(() => {
  const t = document.querySelector('.lw-tile.lw-open');
  if (!t) return null;
  const r = t.getBoundingClientRect();
  const d = document.querySelector('.lw-door').getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height, vw: d.width, vh: d.height };
});
/** The page's scroll at the last center(): a piece opened from there must close back to it (closed(), scroll kept). */
export let yOpen = 0;
export const center = async (page, label) => {
  const c = await page.evaluate((label) => {
    const t = [...document.querySelectorAll('.lw-tile')].find((x) => x.getAttribute('aria-label') === label);
    t.scrollIntoView({ block: 'nearest', behavior: 'instant' }); // instant: html scrolls smoothly, and the rect is read at once
    const r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, sy: scrollY };
  }, label);
  yOpen = c.sy;
  return c;
};
/** The words of the open piece: the count pill, the meta line, and whether the pill is showing. */
export const door = (page) => page.evaluate(() => {
  const count = document.querySelector('[data-lw=count]');
  const meta = document.querySelector('[data-lw=meta]');
  const pill = count.closest('.lw-count');
  return { count: count.textContent, meta: meta.textContent, pill: getComputedStyle(pill).display !== 'none', metaNum: !!meta.querySelector('.lw-num'), placeFirst: /^\d+ of \d+ · /.test(meta.textContent) };
});
/** The pieces in the order the phone wall shows them, top to bottom and left to right in a row: what the counter, the arrows and the peek step through on a phone (the page must be on the wall at a phone width). */
export const phoneOrder = async (page) => {
  const rows = await data(page);
  const at = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop]])));
  return rows.filter((e) => at[labelOf(e)]).sort((a, b) => { const p = at[labelOf(a)], q = at[labelOf(b)]; return Math.abs(p[1] - q[1]) > 1 ? p[1] - q[1] : p[0] - q[0]; });
};

export let baseline = null;
export let baseState = null;
/** A piece is closed and everything is back where it was: no overlay, no scroll lock, scroll kept, focus on the tile. */
export async function closed(page, tag, expectScrollY, expectFocus) {
  await wait(page, 1300);
  const st = await state(page);
  const now = await rects(page);
  const d = baseline ? dev(baseline, now) : 0;
  ok(st.cur === null && !st.scrim && !st.door && !st.locked && st.inert === baseState.inert && d < 3.5,
    `${tag}: back at rest ${JSON.stringify({ cur: st.cur, scrim: st.scrim, door: st.door, locked: st.locked, inert: st.inert, dev: +d.toFixed(1) })}`);
  if (expectScrollY !== undefined) {
    const y = await page.evaluate(() => scrollY);
    ok(Math.abs(y - expectScrollY) < 2, `${tag}: scroll kept (${y})`);
  }
  if (expectFocus) {
    const f = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));
    ok(f === expectFocus, `${tag}: focus on the tile (${f})`);
  }
  return st;
}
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
export const drawnNow = (page, label) => page.evaluate((label) => {
  const t = [...document.querySelectorAll('.lw-tile')].find((x) => x.getAttribute('aria-label') === label);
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
}, label);
export async function drawn(w, h, scheme, touch) {
  const ctx = await context({ w, h, scheme, touch });
  const page = await ctx.newPage();
  watch(page, `drawn ${w} ${scheme}`);
  await page.goto(URL);
  await settled(page);
  const rows = await data(page);
  let bad = [];
  for (const e of rows) {
    const label = labelOf(e);
    await center(page, label);
    await wait(page, 700);
    // A tile scrolled to from far away (the hang puts the first piece in the catalog's order at the foot of a phone's wall)
    // starts drawing only once it is on screen and fades in over 0.7s, so it gets a few more reads before it is called blank.
    let st;
    for (let tries = 0; tries < 6; tries++) {
      st = await drawnNow(page, label);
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
      // path that skipped the first paint, is known by its name)
      const tiles = [...el.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('data-lw-id') || t.getAttribute('aria-label'), t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]);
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

// ---------- an open piece says "try me": still until the first input, a chip, room for the controls ----------
// Task 14. An opened piece shows its open frame and holds it until the visitor moves over it, touches it or presses on it;
// a small chip inside the piece says what to do and goes once the visitor has done it (a press for a piece that is clicked or
// touched, a stretch of travel for one that is moved over, or a while after the first move); Back, the counter and the arrows never
// cover what the piece draws (wall.ts, measureInset: the room is written on the door as --lw-in-*); Back and the arrows
// have a hit area of at least 44 by 44; and the tiles' entrance plays once, not again on every switch back from the List.

/** The open piece, its chip and its controls, as they are on screen now. */
export const openState = (page) => page.evaluate(() => {
  const door = document.querySelector('.lw-door');
  const tile = document.querySelector('.lw-tile.lw-open');
  if (!tile) return null;
  const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  const shown = (el) => getComputedStyle(el).display !== 'none';
  const chip = document.querySelector('[data-lw=chip]');
  const cs = getComputedStyle(chip);
  const px = (n) => parseFloat(door.style.getPropertyValue(n));
  const rgba = (css) => { const c = document.createElement('canvas').getContext('2d'); c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const fg = rgba(cs.color), bg = rgba(cs.backgroundColor);
  const hi = Math.max(lum(fg), lum(bg)), lo = Math.min(lum(fg), lum(bg));
  const face = box(tile.querySelector('.lw-face'));
  const dw = door.clientWidth;
  const inset = { t: px('--lw-in-top'), r: px('--lw-in-right'), b: px('--lw-in-bottom'), l: px('--lw-in-left') };
  const ctl = {};
  for (const k of ['back', 'prev', 'next']) ctl[k] = box(document.querySelector(`[data-lw=${k}]`));
  const countBox = document.querySelector('[data-lw=count]').parentElement;
  if (shown(countBox)) ctl.count = box(countBox);
  // what a still draws: its picture sits whole in the img's box (object-fit: contain), so the drawn box is the aspect-fitted one
  let pic = null;
  const img = tile.querySelector('img.lw-still');
  if (img && img.naturalWidth) {
    const r = img.getBoundingClientRect(), ar = img.naturalWidth / img.naturalHeight, ofit = getComputedStyle(img).objectFit;
    const w = Math.min(r.width, r.height * ar), h = w / ar;
    pic = { ofit, l: r.left + (r.width - w) / 2, t: r.top + (r.height - h) / 2, r: r.left + (r.width + w) / 2, b: r.top + (r.height + h) / 2 };
  }
  return {
    pic,
    id: location.hash.slice(1), played: door.classList.contains('lw-played'), still: !tile.querySelector('canvas'),
    chip: { text: chip.textContent.trim(), op: Number(cs.opacity), fs: parseFloat(cs.fontSize), box: box(chip), contrast: (hi + 0.05) / (lo + 0.05), pe: cs.pointerEvents, pulse: getComputedStyle(chip.querySelector('.lw-chip-dot'), '::after').animationName },
    face, dw, inset, content: { l: inset.l, t: face.t + inset.t, r: dw - inset.r, b: face.b - inset.b }, ctl, bar: box(document.querySelector('[data-lw=bar]')),
  };
});
export const hits = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
/** A fingerprint of the open piece's canvas (null for a piece with none), to tell a frame that moved from one that did not. */
export const frameHash = (page) => page.evaluate(() => {
  const c = document.querySelector('.lw-tile.lw-open canvas.lw-drawn:not(.lw-shot)');
  if (!c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 7) h = Math.imul(h ^ d[i], 16777619) >>> 0;
  return h;
});
export const openFirst = async (page, rows, touch = false) => {
  const c = await center(page, labelOf(rows[0]));
  if (touch) await page.touchscreen.tap(c.x, c.y);
  else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
  await wait(page, 1700);
  return c;
};

/** Setters for the wall's resting boxes and state, which closed() compares against (a suite cannot assign an imported binding). */
export const setBaseline = (b) => { baseline = b; };
export const setBaseState = (s) => { baseState = s; };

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
