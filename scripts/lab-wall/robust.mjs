// The careless-hand check for the Lab wall on /lab/. Run it after any change to the wall.
//
//   BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs
//   SHOTS=<dir> ...   also writes screenshots there (never into the repository unless you point it there)
//
// BASE is a built (npm run build, then npm run preview or any static server on dist/) or dev site; default
// http://localhost:4400. It drives real GPU Chromium (--use-angle=d3d11 --enable-gpu) the way a careless hand
// would: opening and closing pieces by the button, Esc and Back, a second click while the first is still
// opening, spamming the arrows, resizing and switching the scheme with a piece open, Wall/List/Wall at speed,
// links to a piece, a finger on a phone, a hidden tab, a slow connection, an engine that will not load.
// One line per check, "ok" or "FAIL"; the browser's console errors are printed at the end; exit code 1 on any FAIL.
// Takes a few minutes. Needs the repo's own playwright (npm install; npx playwright install chromium).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = (process.env.BASE || 'http://localhost:4400').replace(/\/$/, '');
const URL = BASE + '/lab/';
const SHOTS = process.env.SHOTS || '';
const ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ args: ARGS });
const errs = [];
let fails = 0;
const ok = (c, m) => {
  if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m);
};
const wait = (p, ms) => p.waitForTimeout(ms);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const watch = (page, tag, sink = errs) => {
  page.on('console', (m) => {
    if (m.type() === 'error') sink.push(`${tag} error: ${m.text()}`);
  });
  page.on('pageerror', (e) => sink.push(`${tag} pageerror: ${e.message}`));
};

/** A fresh browser context. `scheme` and `view` are stored before the page's own scripts run; `raf` counts animation frames. */
async function context({ w = 1440, h = 900, scheme = 'dark', touch = false, view = null, raf = false } = {}) {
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
const data = (page) => page.evaluate(() => JSON.parse(document.querySelector('[data-lw=data]').textContent));
const labelOf = (e) => 'Open ' + e.title;
const rects = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]])));
const dev = (a, b) => { let m = 0; for (const k of Object.keys(a)) if (b[k]) for (let i = 0; i < 4; i++) m = Math.max(m, Math.abs(a[k][i] - b[k][i])); return m; };

/** What is on screen now: the open piece, the overlay, the scroll lock, and which canvases (in view) are blank. */
const state = (page) => page.evaluate(() => {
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
const openRect = (page) => page.evaluate(() => {
  const t = document.querySelector('.lw-tile.lw-open');
  if (!t) return null;
  const r = t.getBoundingClientRect();
  const d = document.querySelector('.lw-door').getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height, vw: d.width, vh: d.height };
});
/** The page's scroll at the last center(): a piece opened from there must close back to it (closed(), scroll kept). */
let yOpen = 0;
const center = async (page, label) => {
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
const door = (page) => page.evaluate(() => {
  const count = document.querySelector('[data-lw=count]');
  const meta = document.querySelector('[data-lw=meta]');
  const pill = count.closest('.lw-count');
  return { count: count.textContent, meta: meta.textContent, pill: getComputedStyle(pill).display !== 'none', metaNum: !!meta.querySelector('.lw-num'), placeFirst: /^\d+ of \d+ · /.test(meta.textContent) };
});
/** The pieces in the order the phone wall shows them, top to bottom and left to right in a row: what the counter, the arrows and the peek step through on a phone (the page must be on the wall at a phone width). */
const phoneOrder = async (page) => {
  const rows = await data(page);
  const at = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop]])));
  return rows.filter((e) => at[labelOf(e)]).sort((a, b) => { const p = at[labelOf(a)], q = at[labelOf(b)]; return Math.abs(p[1] - q[1]) > 1 ? p[1] - q[1] : p[0] - q[0]; });
};

let baseline = null;
let baseState = null;
/** A piece is closed and everything is back where it was: no overlay, no scroll lock, scroll kept, focus on the tile. */
async function closed(page, tag, expectScrollY, expectFocus) {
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
const settle = async (page) => { await page.goto(URL); await wait(page, 2600); await page.mouse.move(1, 1); await wait(page, 500); };

// Held loads: some scripts (all of them, or only the engine) gated and then released, and the engine being live.
const ALL_JS = /\/_astro\/[^?]*\.js(\?|$)/;
const ENGINE_JS = /\/_astro\/wall\.[^?]*\.js(\?|$)/;
const liveNow = (page) => page.evaluate(() => !!document.querySelector('[data-lw-live]'));
const untilLive = (page) => page.waitForFunction(() => document.querySelector('[data-lw-live]'), null, { timeout: 30000 }).catch(() => {});

// ---------- every tile drawn, at both sizes, in both schemes ----------
/** One read of a tile's picture: its caption, what it draws with, and whether it is up (framed, drawn, faded in). */
const drawnNow = (page, label) => page.evaluate((label) => {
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
async function drawn(w, h, scheme, touch) {
  const ctx = await context({ w, h, scheme, touch });
  const page = await ctx.newPage();
  watch(page, `drawn ${w} ${scheme}`);
  await page.goto(URL);
  await wait(page, 2600);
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
await drawn(1440, 900, 'dark', false);
await drawn(1440, 900, 'light', false);
await drawn(390, 844, 'dark', true);
await drawn(390, 844, 'light', true);

// ---------- desktop ----------
{
  const ctx = await context({ raf: true });
  const page = await ctx.newPage();
  watch(page, 'desk');
  await settle(page);
  const rows = await data(page);
  const byId = (id) => rows.find((e) => e.id === id);
  const lbl = (id) => labelOf(byId(id));
  baseline = await rects(page);
  baseState = await state(page);
  ok(baseState.view === 'wall' && Object.keys(baseline).length === rows.length, `first view is the wall with a tile for every listed piece (${baseState.view})`);
  ok(baseState.sx <= 0, 'no horizontal scroll: ' + baseState.sx);
  const startHist = baseState.histLen;
  await page.evaluate(() => window.scrollTo({ top: 40, behavior: 'instant' }));
  await wait(page, 200);
  baseline = await rects(page);

  { // five pieces, opened and closed by the button, Esc and Back, mixed
    const pick = rows.slice(0, 5).map((e) => e.id);
    const how = ['button', 'esc', 'history', 'button', 'esc'];
    for (let i = 0; i < pick.length; i++) {
      const label = lbl(pick[i]);
      const c = await center(page, label);
      await page.mouse.move(c.x, c.y, { steps: 6 });
      await page.mouse.click(c.x, c.y);
      await wait(page, 1400);
      const r = await openRect(page);
      ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && Math.abs(r.x) < 2 && Math.abs(r.y) < 2, `open ${pick[i]} fills the window ${JSON.stringify(r)}`);
      const st = await state(page);
      ok(st.cur === label && st.hash === '#' + pick[i] && st.blank.length === 0 && st.locked && st.scrim, `open ${pick[i]} state ${st.cur} ${st.hash} blank=${st.blank}`);
      ok(st.histLen === startHist + 1, `one history entry pushed (${startHist} -> ${st.histLen})`);
      if (i === 0) await shot(page, 'open-desk');
      if (how[i] === 'button') await page.click('[data-lw=back]');
      else if (how[i] === 'esc') await page.keyboard.press('Escape');
      else await page.goBack();
      await closed(page, `close ${pick[i]} via ${how[i]}`, yOpen, label);
      const h = await page.evaluate(() => location.hash);
      ok(h === '', `hash cleared after ${how[i]} (${h})`);
      const hl = await page.evaluate(() => history.length);
      ok(hl === startHist + 1 || hl === startHist, `no stray entries left (${hl}, started ${startHist})`);
      await page.mouse.move(1, 1);
    }
  }
  { // a second tile clicked while the first is still opening
    // b first, then a: a's point is read after the last scroll, so the first click lands on it
    const b = await center(page, lbl(rows[3].id));
    const a = await center(page, lbl(rows[0].id));
    await page.mouse.move(a.x, a.y, { steps: 4 });
    await page.mouse.click(a.x, a.y);
    await wait(page, 120);
    await page.mouse.click(b.x, b.y);
    await wait(page, 150);
    await page.mouse.click(a.x + 5, a.y + 5);
    await wait(page, 1300);
    const st = await state(page);
    ok(st.cur === lbl(rows[0].id), `second click while opening ignored, still ${st.cur}`);
    await page.keyboard.press('Escape');
    await closed(page, 'after double click', yOpen);
    await page.mouse.move(1, 1);
  }
  { // double-click then Esc spam
    const a = await center(page, lbl(rows[1].id));
    await page.mouse.move(a.x, a.y, { steps: 4 });
    await page.mouse.dblclick(a.x, a.y);
    await wait(page, 300);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    await closed(page, 'dblclick + Esc spam', yOpen);
    await page.mouse.move(1, 1);
  }
  { // close and open again at once
    const a = await center(page, lbl(rows[2].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 900);
    await page.keyboard.press('Escape');
    await page.mouse.click(a.x, a.y);
    await wait(page, 100);
    await page.mouse.click(a.x, a.y);
    await wait(page, 1500);
    const st = await state(page);
    ok(st.cur === null || st.hash !== '', `close then click at once: ${st.cur} ${st.hash} hist=${st.histLen}`);
    if (st.cur) { await page.keyboard.press('Escape'); await wait(page, 1200); }
    await closed(page, 'after close+click', yOpen);
    await page.mouse.move(1, 1);
    const hl = await page.evaluate(() => history.length);
    ok(hl <= startHist + 2, `history not piling up (${hl})`);
  }
  { // stepping: arrows, buttons, wrap, twelve quick steps
    const a = await center(page, lbl(rows[0].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 1400);
    await page.keyboard.press('ArrowRight');
    await wait(page, 200);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await wait(page, 1400);
    let st = await state(page);
    ok(st.hash === '#' + rows[3].id, `3 right from ${rows[0].id} -> ${st.hash}`);
    const r = await openRect(page);
    ok(Math.abs(r.x) < 2 && Math.abs(r.w - r.vw) < 2, 'stepped tile settled full window');
    const cnt = await page.evaluate(() => document.querySelector('[data-lw=count]').textContent);
    ok(new RegExp(`^4 of ${rows.length}$`).test(cnt), 'counter reads ' + cnt);
    await page.keyboard.press('ArrowLeft');
    await wait(page, 100);
    await page.click('[data-lw=prev]');
    await wait(page, 100);
    await page.click('[data-lw=next]');
    await wait(page, 1400);
    st = await state(page);
    ok(st.hash === '#' + rows[2].id, `left, prev, next -> ${st.hash}`);
    for (let i = 0; i < 12; i++) { await page.keyboard.press('ArrowRight'); await wait(page, 40); }
    await wait(page, 1500);
    st = await state(page);
    ok(!!st.cur && st.blank.length === 0, `twelve quick rights lands on ${st.hash}, blank=${st.blank}`);
    const idNow = await page.evaluate(() => {
      const l = document.querySelector('.lw-tile.lw-open').getAttribute('aria-label');
      const d = JSON.parse(document.querySelector('[data-lw=data]').textContent);
      return d.find((e) => 'Open ' + e.title === l).id;
    });
    ok(st.hash.slice(1) === idNow, 'hash matches the piece after the spam');
    const expect12 = rows[(2 + 12) % rows.length].id;
    ok(idNow === expect12, `twelve steps from ${rows[2].id} land on ${expect12} (${idNow})`);
    const hl = await page.evaluate(() => history.length);
    ok(hl === startHist + 1, `stepping pushed nothing new (${hl})`);
    await page.click('[data-lw=back]');
    await closed(page, 'after stepping', yOpen);
    await page.mouse.move(1, 1);
  }
  { // the visit link and the "coming soon" mark
    const live = rows.find((e) => e.live && e.href);
    const soon = rows.find((e) => !e.live);
    if (live) {
      const a = await center(page, labelOf(live));
      await page.mouse.click(a.x, a.y);
      await wait(page, 1400);
      const v = await page.evaluate(() => {
        const x = document.querySelector('[data-lw=visit]');
        return { tag: x.tagName, href: x.getAttribute('href'), hidden: x.hidden, text: x.textContent.trim(), soon: document.querySelector('[data-lw=soon]').hidden, tryl: document.querySelector('[data-lw=chip-text]').textContent, meta: document.querySelector('[data-lw=meta]').textContent };
      });
      ok(v.tag === 'A' && v.href === live.href && !v.hidden && v.soon && v.text === 'Visit ' + live.title, 'visit link ' + JSON.stringify(v));
      ok(v.meta.includes(live.kindLabel + ' · ' + live.month + ' · ' + live.designation) && v.meta.endsWith(live.designation), 'meta line has the kind, the month and, last, the number: ' + v.meta);
      await page.keyboard.press('Escape');
      await closed(page, 'after visit check', yOpen);
      await page.mouse.move(1, 1);
    }
    if (soon) {
      const n = await center(page, labelOf(soon));
      await page.mouse.click(n.x, n.y);
      await wait(page, 1400);
      const s = await page.evaluate(() => ({ visit: document.querySelector('[data-lw=visit]').hidden, soon: document.querySelector('[data-lw=soon]').hidden, soonText: document.querySelector('[data-lw=soon]').textContent }));
      ok(s.visit && !s.soon && s.soonText === 'Coming soon', 'a piece that is not live has no link and says Coming soon ' + JSON.stringify(s));
      await page.keyboard.press('Escape');
      await closed(page, 'after coming soon', yOpen);
      await page.mouse.move(1, 1);
    }
  }
  { // the scheme switched with a piece open, and with the wall showing
    const label = lbl(rows[4].id);
    const a = await center(page, label);
    await page.mouse.click(a.x, a.y);
    await wait(page, 1300);
    const before = await page.evaluate(() => document.documentElement.dataset.scheme);
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 500);
    await shot(page, 'scheme-open');
    const after = await page.evaluate(() => document.documentElement.dataset.scheme);
    ok(after !== before, `scheme flipped while open: ${before} -> ${after}`);
    let st = await state(page);
    ok(st.blank.length === 0 && st.cur === label, 'the open piece survives the scheme flip');
    await page.keyboard.press('Escape');
    await closed(page, 'after scheme toggle', yOpen);
    await page.mouse.move(1, 1);
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 600);
    const back = await page.evaluate(() => document.documentElement.dataset.scheme);
    ok(back === before, 'scheme back on the wall: ' + back);
    st = await state(page);
    ok(st.blank.length === 0, 'the wall redrawn after the flip: blank=' + st.blank);
  }
  { // resize between desktop and phone with a piece open: the counter shows once, in the right place
    const a = await center(page, lbl(rows[5].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 1300);
    const N = rows.length;
    let d = await door(page);
    ok(d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && !d.placeFirst, 'desktop: the pill shows the counter, the meta line does not ' + JSON.stringify(d));
    await page.setViewportSize({ width: 390, height: 844 });
    await wait(page, 1100);
    d = await door(page);
    ok(!d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && d.placeFirst && d.meta.startsWith(d.count + ' · '), 'resized to 390: the counter is first in the card\'s meta line, once, and the pill is gone ' + JSON.stringify(d));
    let r = await openRect(page);
    // The door is the window less any scrollbar gutter (html keeps a stable gutter on /lab/), and the open tile fills the door.
    ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && r.vw > 390 - 20 && Math.abs(r.vh - 844) < 2, 'open tile resized to the phone window ' + JSON.stringify(r));
    await shot(page, 'resize-390-open');
    const stp = await state(page);
    ok(stp.sx <= 0 && stp.blank.length === 0, 'phone width, piece open: no sideways scroll, no blank ' + stp.sx);
    await page.keyboard.press('ArrowRight');
    await wait(page, 1200);
    d = await door(page);
    ok(!d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && d.placeFirst && d.meta.startsWith(d.count + ' · '), 'stepped at 390: still once, in the meta line ' + JSON.stringify(d));
    await page.setViewportSize({ width: 1440, height: 900 });
    await wait(page, 1100);
    d = await door(page);
    ok(d.pill && !d.metaNum && !/\d+ of \d+/.test(d.meta) && new RegExp(`^\\d+ of ${N}$`).test(d.count), 'back to 1440: the pill shows it once and the meta line does not ' + JSON.stringify(d));
    r = await openRect(page);
    ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && r.vw > 1440 - 20 && Math.abs(r.vh - 900) < 2, 'open tile back to the desktop window ' + JSON.stringify(r));
    await page.keyboard.press('Escape');
    await closed(page, 'after resize round trip', yOpen);
    await page.mouse.move(1, 1);
  }
  { // resize while closed
    await page.setViewportSize({ width: 1000, height: 700 });
    await wait(page, 800);
    await page.setViewportSize({ width: 1440, height: 900 });
    await wait(page, 1000);
    const now = await rects(page);
    ok(dev(baseline, now) < 3.5, 'the wall re-fits after a resize ' + dev(baseline, now).toFixed(1));
  }
  { // keyboard: Tab reaches every tile; the open piece keeps focus inside
    await page.goto(URL);
    await wait(page, 2000);
    await page.mouse.move(1, 1);
    const seen = [];
    for (let i = 0; i < rows.length + 30; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-label') || a.textContent.trim().slice(0, 14) || a.tagName; }));
    }
    const got = new Set(seen.filter((s) => s.startsWith('Open ')));
    ok(rows.every((e) => got.has(labelOf(e))), `Tab reaches every tile (${got.size} of ${rows.length})`);
    // keyboard focus is one ring (the tile's ::after, the same accent ring as hover), never a second outline, in both schemes
    for (const scheme of ['dark', 'light']) {
      await page.evaluate((sc) => { document.documentElement.setAttribute('data-scheme', sc); }, scheme);
      await page.mouse.move(1, 1);
      await page.evaluate(() => document.activeElement?.blur());
      for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.classList.contains('lw-tile'))); i++) await page.keyboard.press('Tab');
      await wait(page, 400);
      const ring = await page.evaluate(() => {
        const a = document.activeElement; if (!a.classList.contains('lw-tile')) return null;
        const cs = getComputedStyle(a), af = getComputedStyle(a, '::after');
        const hot = document.querySelectorAll('.lw-tile.lw-hot');
        return { ow: cs.outlineWidth, os: cs.outlineStyle, sh: af.boxShadow, op: af.opacity, hot: hot.length, hotIsFocus: hot.length === 1 && hot[0] === a };
      });
      ok(ring && (ring.os === 'none' || ring.ow === '0px') && /0px 0px 0px 2px/.test(ring.sh) && ring.op === '1' && ring.hotIsFocus, `keyboard focus is one 2px ring, no outline, and the focused tile is the one awake tile (${scheme}): ` + JSON.stringify(ring));
    }
    { // keyboard focus leads a resting pointer: hover one tile, Tab to another without moving the mouse; only the focused one is awake
      await page.evaluate(() => document.activeElement?.blur());
      const hc = await center(page, labelOf(rows[rows.length - 1]));
      await page.mouse.move(hc.x, hc.y, { steps: 4 });
      await wait(page, 500);
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const okTile = await page.evaluate((lab) => { const a = document.activeElement; return a?.classList.contains('lw-tile') && a.getAttribute('aria-label') !== lab; }, labelOf(rows[rows.length - 1]));
        if (okTile) break;
      }
      await wait(page, 400);
      const lead = await page.evaluate(() => { const a = document.activeElement; const hot = [...document.querySelectorAll('.lw-tile.lw-hot')]; return { focus: a?.getAttribute('aria-label'), hot: hot.map((t) => t.getAttribute('aria-label')) }; });
      ok(lead.hot.length === 1 && lead.hot[0] === lead.focus, 'keyboard focus leads a pointer resting on another tile: one awake tile, the focused one ' + JSON.stringify(lead));
    }
    await page.evaluate(() => document.querySelector('.lw-tile').focus());
    await page.keyboard.press('Enter');
    await wait(page, 1400);
    const first = await page.evaluate(() => document.querySelector('.lw-tile').getAttribute('aria-label'));
    let st = await state(page);
    ok(st.cur === first, 'Enter opens the focused tile ' + st.cur);
    const f = await page.evaluate(() => document.activeElement.getAttribute('data-lw'));
    ok(f === 'back', 'focus moves into the open piece: ' + f);
    const inDoor = () => page.evaluate(() => { const a = document.activeElement; return a.closest('[data-lw=door]') ? 'door' : a.tagName + '.' + a.className; });
    for (let i = 0; i < 9; i++) await page.keyboard.press('Tab');
    ok((await inDoor()) === 'door', 'Tab stays inside the open piece: ' + (await inDoor()));
    for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+Tab');
    ok((await inDoor()) === 'door', 'Shift+Tab stays inside the open piece: ' + (await inDoor()));
    await page.keyboard.press('Escape');
    await closed(page, 'keyboard open/close', undefined, first);
    await page.keyboard.press('Space');
    await wait(page, 1300);
    st = await state(page);
    ok(st.cur === first, 'Space opens the focused tile');
    // no pointer can start a piece opened from the keyboard, so it starts on its own once its chip has been read
    await wait(page, 3500);
    const kbPlayed = await page.evaluate(() => document.querySelector('[data-lw=door]')?.classList.contains('lw-played') ?? false);
    ok(kbPlayed, `a piece opened from the keyboard starts on its own (played ${kbPlayed})`);
    await page.keyboard.press('Escape');
    await closed(page, 'space open/close');
  }
  { // Wall, List, Wall: a tile clicked 100ms after the switch back sits above the scrim
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 200);
    await page.click('[data-lw-view=list]');
    await wait(page, 1000);
    let st = await state(page);
    ok(st.view === 'list', 'list view set');
    const vis = await page.evaluate(() => {
      const c = document.querySelector('.catalog');
      const w = document.querySelector('[data-lw=wall]');
      return { cat: getComputedStyle(c).display, wall: getComputedStyle(w).display, count: getComputedStyle(document.querySelector('.lab-page > .count')).display, cards: document.querySelectorAll('.catalog article').length };
    });
    ok(vis.cat !== 'none' && vis.wall === 'none' && vis.count !== 'none' && vis.cards === rows.length, 'list shows the catalog and its count and hides the wall ' + JSON.stringify(vis));
    await shot(page, 'list');
    for (const delay of [100, 30, 250]) {
      await page.click('[data-lw-view=wall]');
      await wait(page, delay);
      const spot = await page.evaluate(() => {
        const t = document.querySelectorAll('.lw-tile')[2];
        const r = t.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: Math.min(r.top + r.height / 2, innerHeight - 20), label: t.getAttribute('aria-label') };
      });
      await page.mouse.click(spot.x, spot.y);
      await wait(page, 1400);
      st = await state(page);
      const top = await page.evaluate(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        const t = e && e.closest('.lw-tile');
        return { tile: t ? t.getAttribute('aria-label') : null, el: e ? e.className || e.tagName : null };
      }, [720, 400]);
      ok(st.cur === spot.label && top.tile === spot.label, `Wall, List, Wall, a tile clicked ${delay}ms later: it opens and sits above the scrim (${st.cur}; at the middle: ${top.tile || top.el})`);
      await page.keyboard.press('Escape');
      await wait(page, 1200);
      await page.mouse.move(1, 1);
      await page.click('[data-lw-view=list]');
      await wait(page, 700);
    }
    await page.reload();
    await wait(page, 1500);
    st = await state(page);
    ok(st.view === 'list', 'reload keeps List');
    ok((await page.evaluate(() => document.querySelectorAll('.lw-tile').length)) === 0, 'List at load: the engine is not mounted, no tiles');
    await page.click('[data-lw-view=wall]');
    await wait(page, 2400);
    st = await state(page);
    ok(st.view === 'wall' && st.blank.length === 0, 'Wall returns, nothing blank');
    ok((await page.evaluate(() => document.querySelectorAll('.lw-tile').length)) === rows.length, 'a tile for every piece after loading the engine from List');
    for (let i = 0; i < 2; i++) { await page.click('[data-lw-view=list]'); await page.click('[data-lw-view=wall]'); }
    await wait(page, 1600);
    st = await state(page);
    ok(st.view === 'wall' && st.blank.length === 0, 'toggle spam settled');
    await page.mouse.move(1, 1);
    await wait(page, 600);
    await page.evaluate(() => window.scrollTo(0, 40));
    await wait(page, 300);
    const now = await rects(page);
    ok(dev(baseline, now) < 4, 'tiles back where they hang after the toggle spam ' + dev(baseline, now).toFixed(1));
  }
  { // the filter, in both views
    const kinds = rows.map((e) => e.kind);
    const nS = kinds.filter((k) => k === 'study').length;
    const nE = kinds.length - nS;
    const fl = () => page.evaluate(() => ({
      out: document.querySelectorAll('.lw-tile.lw-out').length,
      inert: [...document.querySelectorAll('.lw-tile')].filter((t) => t.inert).length,
      cards: [...document.querySelectorAll('.catalog article')].filter((c) => getComputedStyle(c).display !== 'none').length,
      cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null,
    }));
    if (nS > 0 && nE > 0) {
      { // task 142: the wall has no filter on it: not drawn, no box, nothing in the Tab order
        const wf = await page.evaluate(() => {
          const nav = document.querySelector('nav.filter');
          const cs = getComputedStyle(nav);
          const r = nav.getBoundingClientRect();
          return { view: document.documentElement.dataset.labView, display: cs.display, w: r.width, h: r.height, shown: [...nav.querySelectorAll('a')].some((a) => a.getClientRects().length > 0) };
        });
        ok(wf.view === 'wall' && wf.display === 'none' && wf.w === 0 && wf.h === 0 && !wf.shown, 'wall: the filter is not on the wall: not drawn, no box ' + JSON.stringify(wf));
        await page.evaluate(() => document.activeElement.blur());
        const tabs = [];
        for (let i = 0; i < rows.length + 30; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => { const a = document.activeElement; return a && a.closest && a.closest('nav.filter') ? 'filter:' + a.textContent.trim() : ''; })); }
        ok(tabs.every((x) => x === ''), 'wall: Tab never lands in the filter ' + tabs.filter(Boolean).join(','));
        await page.evaluate(() => document.activeElement.blur());
      }
      // The filter is the List's. The wall draws none, so a set picked on the List must not ride over to it unseen: Wall goes back to All.
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      let s = await fl();
      const lf = await page.evaluate(() => { const nav = document.querySelector('nav.filter'); const a = [...nav.querySelectorAll('a')]; return { display: getComputedStyle(nav).display, shown: a.every((x) => x.getClientRects().length > 0), h: Math.min(...a.map((x) => x.getBoundingClientRect().height)) }; });
      ok(lf.display !== 'none' && lf.shown && lf.h >= 44, 'list: the filter shows, three links, each at least 44px tall ' + JSON.stringify(lf));
      await page.click('nav.filter [data-set=study]');
      await wait(page, 600);
      s = await fl();
      ok(s.cards === nS, `list: Studies shows ${nS} cards ` + JSON.stringify(s));
      await page.click('[data-lw-view=wall]');
      await wait(page, 1500);
      s = await fl();
      ok(s.out === 0 && s.inert === 0, 'the wall shows every piece after a List filter: ' + JSON.stringify(s));
      const now = await rects(page);
      ok(dev(baseline, now) < 4, 'nothing re-laid after a List filter ' + dev(baseline, now).toFixed(1));
      const seen = [];
      await page.evaluate(() => document.activeElement.blur());
      for (let i = 0; i < rows.length + 24; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || '')); }
      const tabbed = [...new Set(seen.filter((x) => x.startsWith('Open ')))];
      ok(tabbed.length === rows.length, `Tab reaches all ${rows.length} pieces after a List filter: ${tabbed.length}`);
      await page.evaluate(() => document.activeElement.blur());
      await page.mouse.move(1, 1);
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      s = await fl();
      const allOn = await page.evaluate(() => document.querySelector('nav.filter [data-set=all]')?.getAttribute('aria-current') ?? document.querySelector('.catalog')?.dataset.filter ?? '');
      ok(s.cards === rows.length, `list: back from the wall, the List is on All too (${rows.length} cards, so the reset is visible, not hidden): ` + s.cards + ' ' + allOn);
      await page.click('[data-lw-view=wall]');
      await wait(page, 1500);
      s = await fl();
      ok(s.out === 0 && s.inert === 0, 'All brings everything back ' + JSON.stringify(s));
      { // first mount: remembered view List, a set picked before the engine arrives, then Wall: the wall still starts on All
        const c2 = await context({ w: 1440, h: 900, scheme: 'dark', view: 'list' });
        const p2 = await c2.newPage();
        watch(p2, 'filter first mount');
        await p2.goto(URL);
        await wait(p2, 900);
        await p2.click('nav.filter [data-set=study]');
        await wait(p2, 400);
        await p2.click('[data-lw-view=wall]');
        await wait(p2, 3000);
        const f2 = await p2.evaluate(() => ({ view: document.documentElement.dataset.labView, out: document.querySelectorAll('.lw-tile.lw-out').length, inert: [...document.querySelectorAll('.lw-tile')].filter((t) => t.inert).length, tiles: document.querySelectorAll('.lw-tile').length }));
        ok(f2.view === 'wall' && f2.tiles > 0 && f2.out === 0 && f2.inert === 0, 'first mount on the wall after a List filter: every piece shown ' + JSON.stringify(f2));
        await c2.close();
      }
      const st = await state(page);
      ok(st.sx <= 0, 'no sideways scroll after filtering: ' + st.sx);
    } else {
      ok(true, 'filter: the catalog has only one set, nothing to filter (skipped)');
    }
  }
  { // hover shows the number
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 300);
    const e = rows[1];
    const c = await center(page, labelOf(e));
    await page.mouse.move(c.x, c.y, { steps: 8 });
    await wait(page, 900);
    const cap = await page.evaluate(() => {
      const t = document.querySelector('.lw-tile.lw-hot');
      if (!t) return null;
      return { d: getComputedStyle(t.querySelector('.lw-d')).display, n: t.querySelector('.lw-d').textContent, t: t.querySelector('.lw-t').textContent, o: getComputedStyle(t.querySelector('.lw-o')).display };
    });
    ok(cap && cap.d === 'none' && cap.t === e.title && cap.o !== 'none', 'an awake tile shows its title and the Open mark, and no BDL number: ' + JSON.stringify(cap));
    await page.mouse.move(1, 1);
  }
  { // one hover signal: a hovered tile stays inside the wall and covers no neighbour; its neighbours do not move or dim
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 300);
    const all = await data(page);
    const bad = [];
    for (const e of all) {
      const c = await center(page, labelOf(e));
      if (!c) continue;
      await page.mouse.move(c.x, c.y, { steps: 6 });
      await wait(page, 700);
      const r = await page.evaluate((lab) => {
        const wall = document.querySelector('.lw-wall').getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.lw-tile')].filter((t) => !t.classList.contains('lw-out'));
        const t = tiles.find((x) => x.getAttribute('aria-label') === lab);
        if (!t || !t.classList.contains('lw-hot')) return { skip: true };
        const b = t.getBoundingClientRect();
        const edge = b.left < Math.max(0, wall.left) - 0.5 || b.right > Math.min(innerWidth, wall.right) + 0.5 || b.top < wall.top - 0.5 || b.bottom > wall.bottom + 0.5;
        const hit = [];
        for (const o of tiles) {
          if (o === t) continue;
          const cb = o.querySelector('.lw-cap').getBoundingClientRect();
          if (b.left < cb.right && b.right > cb.left && b.top < cb.bottom && b.bottom > cb.top) hit.push(o.getAttribute('aria-label'));
        }
        const moved = tiles.filter((o) => o !== t && /rotate[XY]\((?!0(\.0+)?deg)/.test(o.style.transform)).length;
        const dim = tiles.filter((o) => o !== t && parseFloat(o.querySelector('.lw-veil').style.opacity || '0') > 0.01).length;
        return { edge, hit, moved, dim, scale: b.width / t.offsetWidth };
      }, labelOf(e));
      // a tile that never goes hot is a failure, not a skip; on desktop the swell must actually show
      if (r.skip) { bad.push(e.id + ' never went hot'); continue; }
      if (r.edge || r.hit.length || r.moved || r.dim || !(r.scale > 1.005)) bad.push(e.id + ' ' + JSON.stringify(r));
    }
    ok(bad.length === 0, 'hover: every tile goes hot and swells, stays inside the wall, covers no neighbour caption, tilts and dims no neighbour' + (bad.length ? ': ' + bad.join(' ') : ''));
    await page.mouse.move(1, 1);
  }
  for (const fallback of [false, true]) { // whole titles: no .lw-t clips its text, with the web fonts loaded and with only the fallback
    for (const w of [1440, 390]) {
      const ctx = await context({ w, h: 900, scheme: 'dark', touch: w < 720 });
      const p2 = await ctx.newPage();
      watch(p2, 'titles', fallback ? [] : errs); // the fallback run aborts the font requests on purpose: their console errors are expected
      if (fallback) await p2.route(/\.woff2?(\?|$)/, (route) => route.abort());
      await p2.goto(URL, { waitUntil: 'load' });
      await p2.waitForSelector('.lw-tile .lw-t');
      await p2.evaluate(() => document.fonts.ready);
      await wait(p2, 800);
      const clip = await p2.evaluate(() => [...document.querySelectorAll('.lw-t')].filter((t) => t.scrollHeight > t.clientHeight).map((t) => t.textContent));
      ok(clip.length === 0, `no tile title clips its text (${fallback ? 'fallback font' : 'web fonts'}, ${w}px)${clip.length ? ': ' + clip.join(', ') : ''}`);
      await ctx.close();
    }
  }
  { // the loop: it stops when the tab is hidden, when the list shows and when the wall is scrolled away, and it resumes
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 500);
    const frames = async (ms) => { const a = await page.evaluate(() => window.__raf); await wait(page, ms); return (await page.evaluate(() => window.__raf)) - a; };
    const running = await frames(600);
    ok(running >= 10, `the loop runs on the wall (${running} frames in 600ms)`);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(page, 250);
    const hidden = await frames(700);
    ok(hidden <= 2, `the loop stops when the page is hidden (${hidden} frames in 700ms)`);
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(page, 250);
    const back = await frames(600);
    ok(back >= 10, `the loop resumes when the page is shown again (${back} frames in 600ms)`);
    // scrolled away: make the page tall enough that the wall can leave the window
    await page.evaluate(() => {
      const s = document.createElement('div');
      s.id = 'robust-spacer';
      s.style.cssText = 'height:4000px';
      document.querySelector('[data-lw=wall]').after(s);
    });
    await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-lw=wall]').getBoundingClientRect().bottom + scrollY + 600));
    await wait(page, 700);
    const away = await frames(700);
    ok(away <= 2, `the loop stops when the wall is scrolled away (${away} frames in 700ms)`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 500);
    const home = await frames(600);
    ok(home >= 10, `the loop resumes when the wall comes back (${home} frames in 600ms)`);
    await page.evaluate(() => document.getElementById('robust-spacer').remove());
    await page.click('[data-lw-view=list]');
    await wait(page, 800);
    const inList = await frames(600);
    ok(inList <= 2, `the loop sleeps in the List (${inList} frames in 600ms)`);
    await page.click('[data-lw-view=wall]');
    await wait(page, 900);
    const wallAgain = await frames(600);
    ok(wallAgain >= 10, `the loop runs again on the Wall (${wallAgain} frames in 600ms)`);
    // a hidden page with a piece open: the open piece sleeps too, and wakes
    const c = await center(page, lbl(rows[0].id));
    await page.mouse.click(c.x, c.y);
    await wait(page, 1300);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(page, 250);
    const openHidden = await frames(600);
    ok(openHidden <= 2, `the loop stops for a hidden page with a piece open (${openHidden})`);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await wait(page, 300);
    ok((await frames(600)) >= 10, 'and resumes with it open');
    await page.keyboard.press('Escape');
    await wait(page, 1200);
  }
  { // no lamp (binned 11-30-26, #340): no bulb in the header, no stored choice, no lamp layer, no shadows, no lifts, in the Wall and the List
    const probe = () => page.evaluate(() => ({
      bulbs: document.querySelectorAll('[data-lw=bulb], .lw-bulb').length,
      attr: document.documentElement.getAttribute('data-lab-lamp'),
      layers: document.querySelectorAll('.lw-lamp, .lw-pool, .lw-glide, .lw-cast, .lw-lift').length,
      lamped: document.querySelectorAll('.lw-lamped').length,
      tiles: document.querySelectorAll('.lw-tile').length,
    }));
    const none = (b) => b.bulbs === 0 && b.attr === null && b.layers === 0 && b.lamped === 0;
    await page.goto(URL);
    await wait(page, 2200);
    let b = await probe();
    ok(none(b) && b.tiles === rows.length, 'the Wall has no bulb, no lamp layer, no shadow and no lift ' + JSON.stringify(b));
    await page.click('[data-lw-view=list]');
    await wait(page, 700);
    b = await probe();
    ok(none(b), 'and the List has none either ' + JSON.stringify(b));
    await page.click('[data-lw-view=wall]');
    await wait(page, 1200);
    b = await probe();
    ok(none(b) && b.tiles === rows.length, 'and back on the Wall there is still none ' + JSON.stringify(b));
    await page.reload();
    await wait(page, 2200);
    b = await probe();
    ok(none(b) && b.tiles === rows.length, 'and none after a reload ' + JSON.stringify(b));
  }
  await ctx.close();
}

// ---------- the header on a phone has no bulb, in both schemes ----------
for (const scheme of ['light', 'dark']) {
  const ctx = await context({ w: 390, h: 844, scheme, touch: true });
  const page = await ctx.newPage();
  watch(page, `phone ${scheme}`);
  await page.goto(URL);
  await wait(page, 2200);
  const b = await page.evaluate(() => ({ bulbs: document.querySelectorAll('[data-lw=bulb], .lw-bulb').length, lamps: document.querySelectorAll('.lw-lamp').length, sw: document.querySelector('#theme-toggle').getBoundingClientRect().width > 0 }));
  ok(b.bulbs === 0 && b.lamps === 0 && b.sw, `no bulb and no lamp on a 390 ${scheme} touch viewport, the light/dark switch still in the header ` + JSON.stringify(b));
  await ctx.close();
}

// ---------- the nav on a phone: a tap on the edge of "Contact" goes to Contact ----------
// With no bulb the header's gaps are the site's own again: the nav links answer their own taps, to the last pixel.
for (const w of [390, 360]) {
  const ctx = await context({ w, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, `nav tap ${w}`);
  await page.goto(URL);
  await wait(page, 1800);
  const r = await page.evaluate(() => {
    const out = { links: 0, samples: 0, stray: 0, sw: 0, swSamples: 0 };
    // every point, half a pixel apart, across the whole box of each nav link and of the switch
    // (the links' 44px hit areas touch edge to edge, so a point within half a pixel of a shared edge belongs to either: the links are swept from a pixel in: a point is snapped to the pixel grid, so the pixel on a shared edge is either one's)
    const sweep = (el, f, edge = 0.01) => {
      const b = el.getBoundingClientRect();
      for (let x = b.left + edge; x < b.right - edge + 0.01; x += 0.5) for (let y = b.top + 0.01; y < b.bottom; y += 0.5) f(document.elementFromPoint(x, y));
    };
    for (const a of document.querySelectorAll('header nav a')) {
      out.links++;
      sweep(a, (e) => { out.samples++; if (!a.contains(e)) out.stray++; }, 1.01);
    }
    const t = document.querySelector('#theme-toggle');
    sweep(t, (e) => { out.swSamples++; if (!(e && t.contains(e))) out.sw++; });
    return out;
  });
  ok(r.links === 4 && r.samples > 400 && r.stray === 0, `nav ${w}: every point of every nav link answers with that link (${r.samples} points over ${r.links} links; other ${r.stray})`);
  ok(r.sw === 0 && r.swSamples > 100, `nav ${w}: every point of the light/dark switch answers with the switch (${r.swSamples} points; other ${r.sw})`);
  const edge = await page.evaluate(() => { const a = [...document.querySelectorAll('header nav a')].find((x) => x.textContent.trim() === 'Contact'); const b = a.getBoundingClientRect(); return { x: b.right - 0.5, y: b.top + b.height / 2 }; });
  await Promise.all([page.waitForURL(/\/contact\/?$/, { timeout: 8000 }).catch(() => {}), page.touchscreen.tap(edge.x, edge.y)]);
  ok(/\/contact\/?$/.test(page.url()), `nav ${w}: a tap on the right edge of "Contact" goes to Contact (${page.url()})`);
  await ctx.close();
}

// ---------- links to a piece ----------
{
  const ctx = await context();
  const page = await ctx.newPage();
  watch(page, 'links');
  await page.goto(URL);
  await wait(page, 2000);
  const rows = await data(page);
  const id = rows.find((e) => e.id === 'bdl-007') ? 'bdl-007' : rows[0].id;
  const e = rows.find((x) => x.id === id);
  const away = BASE + '/about/';
  const here = () => page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, view: document.documentElement.dataset.labView, hist: history.length, locked: document.documentElement.classList.contains('lw-locked') }));

  await page.goto(away);
  await wait(page, 600);
  await page.goto(`${URL}#${id}`);
  await wait(page, 2600);
  let s = await here();
  ok(s.cur === labelOf(e) && s.path === '/lab/' && s.hash === '#' + id && s.locked, `a link to ${id} opens that piece, its hash kept in the bar ` + JSON.stringify(s));
  await shot(page, 'hash-open');
  const r = await openRect(page);
  ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2, 'the linked piece fills the window');
  await page.goBack();
  await wait(page, 900);
  ok(page.url() === away, `Back from a linked piece leaves /lab/ the way the visitor came (${page.url()})`);

  await page.goto(`${URL}#${id.toUpperCase()}`);
  await wait(page, 2600);
  s = await here();
  ok(s.cur === labelOf(e) && s.hash === '#' + id, 'the id in capitals opens it too, the hash in the bar as the piece names it ' + JSON.stringify(s));

  await page.goto(away);
  await wait(page, 600);
  await page.goto(`${URL}#${id}`);
  await wait(page, 2600);
  await page.keyboard.press('Escape');
  await wait(page, 1300);
  s = await here();
  ok(s.cur === null && !s.locked && s.hash === '' && s.path === '/lab/', `Esc closes a linked piece and clears the hash, on plain /lab/ ` + JSON.stringify(s));
  await page.goBack();
  await wait(page, 900);
  ok(page.url() === away, 'Back after closing it leaves /lab/ too');

  await page.goto(`${URL}#nope`);
  await wait(page, 2600);
  s = await here();
  const st = await state(page);
  ok(s.cur === null && s.hash === '' && st.view === 'wall' && !st.locked, 'an unknown id: the wall, nothing open, the hash gone ' + JSON.stringify(s));
  await page.goto(away);
  await wait(page, 500);
  await page.goto(`${URL}#nope`);
  await wait(page, 2400);
  await page.goBack();
  await wait(page, 900);
  ok(page.url() === away, 'Back after an unknown id leaves /lab/ in one press');

  // with List remembered, a link still opens the piece, over the wall, for that visit only
  await page.goto(away);
  await page.evaluate(() => localStorage.setItem('lab-view', 'list'));
  const listed = rows.find((x) => x.id === 'bdl-012') ?? rows[1];
  await page.goto(`${URL}#${listed.id}`);
  await wait(page, 2600);
  s = await here();
  const stored = await page.evaluate(() => localStorage.getItem('lab-view'));
  ok(s.cur === labelOf(listed) && s.view === 'wall' && stored === 'list', `with List remembered, a link opens ${listed.id} over the wall and leaves the choice alone ` + JSON.stringify({ ...s, stored }));
  const pressed = await page.evaluate(() => [...document.querySelectorAll('[data-lw-view]')].map((b) => b.dataset.lwView + ':' + b.getAttribute('aria-pressed')).join(' '));
  ok(pressed === 'wall:true list:false', 'the toggle shows Wall for that visit: ' + pressed);
  await page.keyboard.press('Escape');
  await wait(page, 1300);
  await page.goto(URL);
  await wait(page, 1500);
  s = await here();
  ok(s.view === 'list', 'a plain /lab/ after it is the List again');
  await page.goto(away);
  await wait(page, 500);
  await page.goto(`${URL}#nope`);
  await wait(page, 1500);
  s = await here();
  ok(s.view === 'list' && s.hash === '', 'an unknown id with List remembered stays on the List, the hash gone');
  await page.evaluate(() => localStorage.removeItem('lab-view'));
  await ctx.close();

  // a link to a piece the filter would hide opens it, with the filter set to All
  const ctx2 = await context();
  await ctx2.addInitScript(() => {
    const mo = new MutationObserver((m, o) => {
      const c = document.querySelector('.catalog');
      if (c) { c.dataset.filter = 'study'; o.disconnect(); }
    });
    mo.observe(document, { childList: true, subtree: true });
  });
  const p2 = await ctx2.newPage();
  watch(p2, 'links filter');
  const exp = rows.find((x) => x.kind === 'experiment');
  const hasStudy = rows.some((x) => x.kind === 'study');
  if (exp && hasStudy) {
    await p2.goto(`${URL}#${exp.id}`);
    await wait(p2, 2600);
    const f = await p2.evaluate(() => ({ filter: document.querySelector('.catalog').dataset.filter, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, current: document.querySelector('.filter a[aria-current]')?.dataset.set, out: document.querySelectorAll('.lw-tile.lw-out').length }));
    ok(f.cur === labelOf(exp) && f.filter === 'all' && f.current === 'all' && f.out === 0, `a link to a piece outside the filter opens it with the filter set to All ` + JSON.stringify(f));
  }
  await ctx2.close();
}

// ---------- an engine that will not load ----------
{
  const own = [];
  const ctx = await context();
  await ctx.route('**/_astro/wall.*.js', (route) => route.abort());
  const page = await ctx.newPage();
  watch(page, 'no engine', own);
  await page.goto(URL);
  await wait(page, 2500);
  const s = await page.evaluate(() => ({ view: document.documentElement.dataset.labView, tiles: document.querySelectorAll('.lw-tile').length, cards: [...document.querySelectorAll('.catalog article')].filter((c) => getComputedStyle(c).display !== 'none').length, wall: getComputedStyle(document.querySelector('[data-lw=wall]')).display, pressed: document.querySelector('[data-lw-view=list]').getAttribute('aria-pressed') }));
  ok(s.view === 'list' && s.tiles === 0 && s.cards > 0 && s.wall === 'none' && s.pressed === 'true', 'the engine will not load: the page falls back to the list ' + JSON.stringify(s));
  const stored = await page.evaluate(() => localStorage.getItem('lab-view'));
  ok(stored !== 'list', 'and the failure is not remembered as a choice (' + stored + ')');
  await shot(page, 'no-engine');
  await ctx.close();
}

// ---------- a piece open across a reload: Back is never a dead press ----------
// Open a piece (an entry is pushed at /lab/#id), reload: the piece is open again on that same entry. Closing it, by the
// button, Esc or Back, shows the wall at /lab/, and from there one more Back leaves /lab/. Every start is from another
// page, so "leaves" can be seen.
{
  const ctx = await context();
  const page = await ctx.newPage();
  watch(page, 'reload open');
  const away = BASE + '/about/';
  await page.goto(URL);
  await wait(page, 2000);
  const rows = await data(page);
  const piece = rows[2];
  const next = rows[3];
  const here = () => page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, locked: document.documentElement.classList.contains('lw-locked'), hist: history.length, view: document.documentElement.dataset.labView }));
  const openIt = async (e) => {
    await page.goto(away);
    await wait(page, 500);
    await page.goto(URL);
    await wait(page, 2200);
    await page.mouse.move(1, 1);
    const c = await center(page, labelOf(e));
    await page.mouse.click(c.x, c.y);
    await wait(page, 1300);
  };
  for (const how of ['button', 'esc', 'back']) {
    await openIt(piece);
    const h0 = (await here()).hist;
    await page.reload();
    await wait(page, 2600);
    let s = await here();
    ok(s.cur === labelOf(piece) && s.hash === '#' + piece.id && s.locked && s.hist === h0, `reload with a piece open (closed by ${how} after): it is open again on the same entry ` + JSON.stringify(s));
    if (how === 'button') await page.click('[data-lw=back]');
    else if (how === 'esc') await page.keyboard.press('Escape');
    else await page.goBack();
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && !s.locked && s.path === '/lab/' && s.hash === '' && s.view === 'wall', `reload, then ${how}: the wall at plain /lab/ ` + JSON.stringify(s));
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `reload, then ${how}, then Back: one press leaves /lab/, not a dead press or a second /lab/ entry (${page.url()})`);
  }
  { // open, step, reload, step, reload, close: the entry follows the piece the whole way
    await openIt(piece);
    await page.keyboard.press('ArrowRight');
    await wait(page, 1200);
    await page.reload();
    await wait(page, 2600);
    let s = await here();
    ok(s.cur === labelOf(next) && s.hash === '#' + next.id, `open, step, reload: the stepped piece is open again ` + JSON.stringify(s));
    await page.keyboard.press('ArrowLeft');
    await wait(page, 1200);
    await page.reload();
    await wait(page, 2600);
    s = await here();
    ok(s.cur === labelOf(piece) && s.hash === '#' + piece.id, `then step back, reload: that piece is open again ` + JSON.stringify(s));
    await page.click('[data-lw=back]');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.path === '/lab/' && s.hash === '', 'then close: the wall at plain /lab/ ' + JSON.stringify(s));
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `then Back leaves /lab/ in one press (${page.url()})`);
  }
  { // Forward from the wall opens it again, and Back and the button still agree
    await openIt(piece);
    await page.reload();
    await wait(page, 2600);
    await page.goBack();
    await wait(page, 1200);
    let s = await here();
    ok(s.cur === null && s.path === '/lab/' && s.hash === '', 'reload, then Back from the open piece: it closes, the wall at /lab/ ' + JSON.stringify(s));
    await page.goForward();
    await wait(page, 1500);
    s = await here();
    ok(s.cur === labelOf(piece) && s.hash === '#' + piece.id, 'then Forward: the piece is open again ' + JSON.stringify(s));
    await page.click('[data-lw=back]');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.hash === '', 'then the button closes it ' + JSON.stringify(s));
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `and Back leaves /lab/ (${page.url()})`);
  }
  { // a link has no entry of its own: one Back leaves, even after a reload
    await page.goto(away);
    await wait(page, 500);
    await page.goto(`${URL}#${piece.id}`);
    await wait(page, 2400);
    await page.reload();
    await wait(page, 2400);
    const s = await here();
    ok(s.cur === labelOf(piece) && s.path === '/lab/' && s.hash === '#' + piece.id, 'a linked piece, reloaded: open again with its hash kept (the link had no entry of its own) ' + JSON.stringify(s));
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `and one Back leaves /lab/ (${page.url()})`);
  }
  // The entry the page pushed for a piece, reloaded onto, with the engine not yet here and the visitor choosing the List
  // first: the page steps off that entry onto the wall's own, so no press of Back is dead (left in place it would only
  // drop the hash and change nothing on screen), and the Wall chosen afterwards opens nothing.
  {
    await openIt(piece);
    let release;
    const gate = new Promise((r) => (release = r));
    await page.route(ENGINE_JS, async (route) => { await gate; await route.continue(); });
    await page.reload({ waitUntil: 'commit' });
    await wait(page, 1500);
    await page.click('[data-lw-view=list]');
    await wait(page, 1500);
    let s = await here();
    ok(s.cur === null && s.path === '/lab/' && s.hash === '' && s.view === 'list' && !s.locked, 'reload onto a piece, the List before the engine: the List at plain /lab/, its entry left behind ' + JSON.stringify(s));
    await page.click('[data-lw-view=wall]');
    release();
    await wait(page, 2600);
    s = await here();
    ok(s.cur === null && s.path === '/lab/' && s.hash === '' && s.view === 'wall' && !s.locked, 'then the Wall: shown, nothing open, no hash left in the bar ' + JSON.stringify(s));
    await page.unroute(ENGINE_JS);
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `and one Back leaves /lab/, not a dead press (${page.url()})`);
  }
  // Back (and then Forward) on the reloaded entry while the engine is still on its way: the engine finds the entry the
  // visitor is on. After Back it is the wall's own, so nothing opens and no copy of the piece's entry is written over it
  // (the entries would read away, piece, piece); after Forward it is the piece's again, and the piece rides it.
  for (const route of ['Back', 'Back then Forward']) {
    await openIt(piece);
    let release;
    const gate = new Promise((r) => (release = r));
    await page.route(ENGINE_JS, async (route) => { await gate; await route.continue(); });
    await page.reload({ waitUntil: 'commit' });
    await wait(page, 1500);
    // The page has not finished loading (the engine is held), so the history is driven from inside it: goBack() would wait for a load that has not come.
    await page.evaluate(() => history.back());
    await wait(page, 600);
    if (route !== 'Back') {
      await page.evaluate(() => history.forward());
      await wait(page, 600);
    }
    release();
    await wait(page, 2600);
    await page.unroute(ENGINE_JS);
    const focusOf = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? null);
    let s = await here();
    if (route === 'Back') {
      ok(s.cur === null && !s.locked && s.path === '/lab/' && s.hash === '' && s.view === 'wall', `reload onto a piece, ${route} before the engine: the wall at plain /lab/, nothing open ` + JSON.stringify(s));
      await page.goForward();
      await wait(page, 1500);
      s = await here();
      ok(s.cur === labelOf(piece) && s.hash === '#' + piece.id && s.locked, `then Forward: the piece's own entry opens it (not a copy of it under the wall's) ` + JSON.stringify(s));
    } else {
      ok(s.cur === labelOf(piece) && s.hash === '#' + piece.id && s.locked, `reload onto a piece, ${route} before the engine: the piece is open on its own entry ` + JSON.stringify(s));
    }
    await page.click('[data-lw=back]', { timeout: 3000 }).catch(() => {}); // a piece that never opened is a FAIL above, not a crash
    await wait(page, 1400);
    s = await here();
    const f = await focusOf();
    ok(s.cur === null && !s.locked && s.path === '/lab/' && s.hash === '' && f === labelOf(piece), `reload, ${route}, then the button: the wall at plain /lab/, focus back on the tile (${f}) ` + JSON.stringify(s));
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `and one Back leaves /lab/ (${page.url()})`);
  }
  await ctx.close();
}

// ---------- the same reload, and the engine never comes ----------
{
  const own = [];
  const ctx = await context();
  const page = await ctx.newPage();
  watch(page, 'reload open, no engine', own);
  const away = BASE + '/about/';
  await page.goto(URL);
  await wait(page, 2000);
  const piece = (await data(page))[2];
  await page.goto(away);
  await wait(page, 500);
  await page.goto(URL);
  await wait(page, 2200);
  await page.mouse.move(1, 1);
  const c = await center(page, labelOf(piece));
  await page.mouse.click(c.x, c.y);
  await wait(page, 1300);
  await page.route(ENGINE_JS, (route) => route.abort());
  await page.reload();
  await wait(page, 2200);
  const s = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, view: document.documentElement.dataset.labView, tiles: document.querySelectorAll('.lw-tile').length, locked: document.documentElement.classList.contains('lw-locked') }));
  ok(s.path === '/lab/' && s.hash === '' && s.view === 'list' && s.tiles === 0 && !s.locked, 'reload onto a piece, the engine fails outright: the List at plain /lab/, nothing open, its entry left behind ' + JSON.stringify(s));
  await page.unroute(ENGINE_JS);
  await page.goBack();
  await wait(page, 1000);
  ok(page.url() === away, `and one Back leaves /lab/, not a dead press (${page.url()})`);
  if (own.length) console.log('     (expected console noise from the failed engine:', own.length, 'lines)');
  await ctx.close();
}

// ---------- a click before the engine arrives is not lost ----------
// The first paint hangs framed, captioned tiles; a click, tap, Enter or Space on one before the engine is here is
// remembered (the last wins), and that piece opens through the normal path as soon as the engine mounts.
{
  const own = [];
  const held = async ({ w = 1440, h = 900, touch = false, scripts = ALL_JS, view = null, tag, hash = '' }) => {
    const ctx = await context({ w, h, scheme: 'dark', touch, view });
    const page = await ctx.newPage();
    watch(page, tag, own);
    let release;
    let fail = false;
    const gate = new Promise((r) => (release = r));
    await page.route(scripts, async (route) => { await gate; if (fail) await route.abort(); else await route.continue(); });
    await page.goto(URL + hash, { waitUntil: 'commit' });
    await page.waitForSelector('.lw-tile[data-lw-id]', { state: 'attached' });
    await wait(page, 700);
    return { ctx, page, release, abort: () => { fail = true; release(); } };
  };
  /** The framed tiles whose middle is in the window, with the middle. */
  const framed = (page) => page.evaluate(() => [...document.querySelectorAll('.lw-tile[data-lw-id]')].map((t) => {
    const r = t.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return { id: t.getAttribute('data-lw-id'), x, y, ok: y > 0 && y < innerHeight && x > 0 && x < innerWidth && !!top && t.contains(top) };
  }).filter((t) => t.ok));
  const open = (page) => page.evaluate(() => ({ cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, hash: location.hash, hist: history.length, focus: document.activeElement?.getAttribute('data-lw') ?? null, view: document.documentElement.dataset.labView, early: document.querySelector('[data-lw=wall]')?.getAttribute('data-lw-early') ?? null, tiles: document.querySelectorAll('.lw-tile').length }));
  const titleOf = async (page, id) => 'Open ' + (await page.evaluate((id) => document.querySelector(`.lw-tile[data-lw-id="${id}"] .lw-t`).textContent, id));

  for (const same of [false, true]) { // a link, then a click on a framed tile before the engine: closing the clicked piece never opens the linked one or leaves the page
    const link = 'bdl-010';
    const h = await held({ tag: 'early click on a link', hash: '#' + link });
    const tiles = await framed(h.page);
    const pick = tiles.find((x) => (same ? x.id === link : x.id !== link));
    if (!pick) { ok(false, `early click on a link (${same ? 'same' : 'other'} piece): no framed tile to click`); await h.ctx.close(); continue; }
    await h.page.mouse.click(pick.x, pick.y);
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1800);
    const s = await open(h.page);
    ok(s.cur === (await titleOf(h.page, pick.id)) && s.hash === '#' + pick.id, `early click on a link (${same ? 'same' : 'other'} piece): the clicked piece opens ` + JSON.stringify(s));
    await h.page.keyboard.press('Escape');
    await wait(h.page, 1800);
    const c = await open(h.page);
    ok(c.cur === null && c.hash === '' && (await h.page.evaluate(() => location.pathname)).endsWith('/lab/'), `early click on a link (${same ? 'same' : 'other'} piece): Esc closes it, no hash left, nothing else opens, still on /lab/ ` + JSON.stringify(c));
    await h.ctx.close();
  }
  { // a mouse click, then a later click on another tile: the last wins; Back closes it
    const h = await held({ tag: 'early click' });
    const tiles = await framed(h.page);
    ok(tiles.length >= 4, `early click: framed tiles are there before any script (${tiles.length} in the window)`);
    const roles = await h.page.evaluate(() => [...document.querySelectorAll('.lw-tile[data-lw-id]')].every((t) => t.getAttribute('role') === 'button' && t.getAttribute('tabindex') === '0'));
    ok(roles, 'early click: every framed tile already has role=button and tabindex=0');
    const h0 = (await open(h.page)).hist;
    await h.page.mouse.click(tiles[0].x, tiles[0].y);
    await h.page.mouse.click(tiles[1].x, tiles[1].y);
    const mem = await open(h.page);
    ok(mem.early === tiles[1].id && mem.cur === null, `early click: the last click is remembered, nothing is open yet (${mem.early})`);
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1800);
    const s = await open(h.page);
    ok(s.cur === (await titleOf(h.page, tiles[1].id)) && s.hash === '#' + tiles[1].id && s.hist === h0 + 1 && s.focus === 'back' && s.early === null, 'early click: when the engine arrives the last piece clicked opens, its entry pushed, focus on Back ' + JSON.stringify(s));
    await h.page.goBack();
    await wait(h.page, 1200);
    const b = await open(h.page);
    ok(b.cur === null && b.hash === '', 'early click: Back closes it ' + JSON.stringify(b));
    const again = await framed(h.page);
    await h.page.mouse.click(again[0].x, again[0].y);
    await wait(h.page, 1300);
    const c = await open(h.page);
    ok(c.cur === (await titleOf(h.page, again[0].id)) && c.hist === h0 + 1, 'early click: after mount a click opens a piece once, as ever ' + JSON.stringify(c));
    await h.ctx.close();
  }
  for (const key of ['Enter', 'Space']) { // Tab to a framed tile and press the key
    const h = await held({ tag: 'early key ' + key });
    let id = null;
    for (let i = 0; i < 40 && !id; i++) {
      await h.page.keyboard.press('Tab');
      id = await h.page.evaluate(() => document.activeElement?.getAttribute('data-lw-id') ?? null);
    }
    ok(!!id, `early ${key}: Tab reaches a framed tile before the engine`);
    // Tab brings a tile below the fold into view, and html scrolls smoothly (base.css): read only once that scroll is over
    const still = () => h.page.evaluate(() => new Promise((done) => {
      let last = scrollY, same = 0, n = 0;
      const step = () => { n++; if (scrollY === last) same++; else { same = 0; last = scrollY; } if (same >= 10 || n > 300) done(scrollY); else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }));
    const y0 = await still();
    await h.page.keyboard.press(key);
    await wait(h.page, 200);
    const y1 = await still();
    ok(y1 === y0, `early ${key}: the page does not scroll (${y0} -> ${y1})`);
    const h0 = (await open(h.page)).hist;
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1800);
    const s = await open(h.page);
    ok(id && s.cur === (await titleOf(h.page, id)) && s.hash === '#' + id && s.hist === h0 + 1 && s.focus === 'back', `early ${key}: that piece opens when the engine arrives ` + JSON.stringify(s));
    await h.page.keyboard.press('Escape');
    await wait(h.page, 1300);
    const f = await h.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null);
    ok(f === (await titleOf(h.page, id)) || f === s.cur, `early ${key}: closing it puts focus back on the tile (${f})`);
    await h.ctx.close();
  }
  { // a tap on a phone
    const h = await held({ w: 390, h: 844, touch: true, tag: 'early tap' });
    const tiles = await framed(h.page);
    ok(tiles.length >= 1, `early tap: a framed tile is in the window at 390 (${tiles.length})`);
    const t = tiles[0];
    const h0 = (await open(h.page)).hist;
    await h.page.touchscreen.tap(t.x, t.y);
    await wait(h.page, 200);
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1800);
    const s = await open(h.page);
    ok(s.cur === (await titleOf(h.page, t.id)) && s.hash === '#' + t.id && s.hist === h0 + 1, 'early tap: the tapped piece opens when the engine arrives ' + JSON.stringify(s));
    await h.ctx.close();
  }
  { // the engine fails outright: the list shows and nothing opens
    const h = await held({ scripts: ENGINE_JS, tag: 'early click, no engine' });
    const tiles = await framed(h.page);
    const h0 = (await open(h.page)).hist;
    await h.page.mouse.click(tiles[0].x, tiles[0].y);
    h.abort();
    await wait(h.page, 2500);
    const s = await open(h.page);
    const list = await h.page.evaluate(() => [...document.querySelectorAll('.catalog article')].filter((c) => getComputedStyle(c).display !== 'none').length);
    ok(s.view === 'list' && s.cur === null && s.hash === '' && s.early === null && s.tiles === 0 && s.hist === h0 && list > 0, 'early click, engine failed: the list shows and nothing opens ' + JSON.stringify({ ...s, list }));
    await h.ctx.close();
  }
  { // a click, then the List, then the Wall again before the engine: the click is let go
    const h = await held({ scripts: ENGINE_JS, tag: 'early click then List' });
    await wait(h.page, 800);
    const tiles = await framed(h.page);
    await h.page.mouse.click(tiles[0].x, tiles[0].y);
    await h.page.click('[data-lw-view=list]');
    await wait(h.page, 400);
    await h.page.click('[data-lw-view=wall]');
    await wait(h.page, 400);
    const h0 = (await open(h.page)).hist;
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1500);
    const s = await open(h.page);
    ok(s.cur === null && s.hash === '' && s.view === 'wall' && s.hist === h0 && s.early === null, 'early click, then List, then Wall: the click is not carried across ' + JSON.stringify(s));
    await h.ctx.close();
  }
  if (own.length) console.log('     (expected console noise from the failed engine:', own.length, 'lines)');
}

// ---------- slow load ----------
{
  const ctx = await context();
  await ctx.addInitScript(() => {
    window.__samples = [];
    const t0 = performance.now();
    const take = () => {
      const w = document.querySelector('[data-lw=wall]');
      const f = document.querySelector('footer');
      if (w && f && getComputedStyle(w).display !== 'none') {
        const r = w.getBoundingClientRect();
        const fr = f.getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.lw-tile')];
        window.__samples.push({
          t: Math.round(performance.now() - t0), h: Math.round(r.height * 10) / 10, left: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10,
          below: Math.round((fr.top - r.bottom) * 10) / 10, bottom: Math.round((r.bottom + scrollY) * 10) / 10, tiles: tiles.length,
          captioned: tiles.filter((x) => (x.querySelector('.lw-t') || {}).textContent).length,
          drawn: document.querySelectorAll('.lw-drawn').length,
        });
      }
    };
    const loop = () => { take(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const page = await ctx.newPage();
  watch(page, 'slow');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) });
  await page.goto(URL, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__samples && window.__samples.some((s) => s.drawn > 0), null, { timeout: 60000 }).catch(() => {});
  await wait(page, 4000);
  const samples = await page.evaluate(() => window.__samples);
  const first = samples[0];
  const firstTiles = samples.find((s) => s.tiles > 0);
  const firstDrawn = samples.find((s) => s.drawn > 0);
  ok(!!first && !!firstTiles && !!firstDrawn, `slow load: samples taken, tiles appear, pictures appear (${samples.length} samples)`);
  if (first && firstTiles && firstDrawn) {
    // The box is sized from what sits above it, so a late web font that reflows the sentence above moves its top and
    // its height together: its lower edge, and the footer under it, stay where they are. What must never change is the
    // box when the engine takes over: from the moment the tiles are there to the last picture, one height.
    const hs = samples.map((s) => s.h);
    const mounted = samples.filter((s) => s.t >= firstTiles.t).map((s) => s.h);
    const spanM = Math.max(...mounted) - Math.min(...mounted);
    const bots = samples.map((s) => s.bottom);
    const spanB = Math.max(...bots) - Math.min(...bots);
    if (spanM > 1 || spanB > 1) { let last = ''; for (const x of samples) { const k = [x.h, x.bottom, x.below, x.tiles].join('|'); if (k !== last) { console.log('     sample', JSON.stringify(x)); last = k; } } }
    ok(spanM <= 1, `slow load: the wall box does not change height when the engine mounts, nor while the pictures fade in (${Math.min(...mounted)} to ${Math.max(...mounted)})`);
    ok(spanB <= 1, `slow load: the wall's lower edge never moves, from first paint to the last picture (${Math.min(...bots)} to ${Math.max(...bots)}; the height ${Math.min(...hs)} to ${Math.max(...hs)} follows the top as a web font arrives)`);
    const bs = samples.map((s) => s.below);
    ok(Math.max(...bs) - Math.min(...bs) <= 1, `slow load: what sits below the wall does not move relative to it (${Math.min(...bs)} to ${Math.max(...bs)})`);
    const ls = samples.map((s) => s.left + ':' + s.w);
    ok(new Set(ls).size === 1, `slow load: the wall box keeps its width and its full-bleed edge (${[...new Set(ls)].join(', ')})`);
    // Never an empty box: the very first frame the wall shows already has every tile framed and captioned, before any script has arrived.
    ok(first.tiles > 0 && first.captioned === first.tiles && first.drawn === 0, `slow load: the first frame the wall shows already holds framed, captioned tiles (${first.tiles} tiles, ${first.captioned} captioned, at ${first.t}ms)`);
    ok(firstTiles.t < firstDrawn.t && firstTiles.captioned === firstTiles.tiles && firstTiles.drawn === 0, `slow load: framed, captioned tiles come first (${firstTiles.t}ms), then the pictures fade in (${firstDrawn.t}ms; the box was there at ${first.t}ms)`);
  }
  await ctx.close();
}

// ---------- a web font that lands after the wall was measured ----------
// The slow load above hits this only now and then: the page measures the wall with the fallback face, in which the
// intro's sentence can take two lines where the web font takes one, and the font lands at some point after. Here it is
// made to happen every time: the web fonts and some scripts are held, and each case releases them in the order it
// wants. The wall's top must really have moved, or the case tested nothing, and the wall's lower edge must not, at any
// read: at the start of each frame (requestAnimationFrame, where anything in the frame first sees the layout) and after
// the frame is painted (a task of its own, which can fall between a face being put to use and any script hearing of it).
// The wall's box is the row the page leaves it (lab-wall.css), so the layout that moves the top moves the height with
// it and no read can meet the old height: a single stale read, in any run, is a FAIL, whichever order the fonts and the
// engine arrive in.
const LATE_RUNS = Math.max(1, Number(process.env.LATE_RUNS) || 16);

/** A load of /lab/ with the web fonts and the scripts matching `scripts` held. `run(page, { fonts, scripts })` releases them in the order the case wants; what the page saw of the wall comes back. */
async function lateLoad({ w, view = null, scripts: re = ALL_JS, tag, run }) {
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
      window.__late.push({ when, top: Math.round((r.top + scrollY) * 10) / 10, bottom: Math.round((r.bottom + scrollY) * 10) / 10, live: el.hasAttribute('data-lw-live') });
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
  await ctx.close();
  const tops = s.map((x) => x.top);
  const first = s.length ? s[0].bottom : 0;
  const last = s.length ? s[s.length - 1].bottom : 0;
  const bottoms = s.map((x) => x.bottom);
  const span = s.length ? Math.max(...bottoms) - Math.min(...bottoms) : 0;
  const stale = s.filter((x) => Math.abs(x.bottom - last) > 1).length;
  return { seen, samples: s.length, live: s.some((x) => x.live), moved: s.length ? Math.max(...tops) - Math.min(...tops) : 0, first, last, span, stale };
}
/** What is asserted of every run of a late-font case: the top really moved, and the lower edge never did, at any read (max - min <= 1). */
const lateOk = (r) => r.samples > 0 && r.live && r.moved >= 10 && r.span <= 1;
const lateWhy = (r) => `${r.samples} reads, top moved ${r.moved}px, edge ${r.first} to ${r.last}, widest spread ${r.span}px, ${r.stale} stale read${r.stale === 1 ? '' : 's'}`;
/** Several runs of one case: each must hold. */
async function lateRuns(n, tag, load) {
  const runs = [];
  for (let i = 0; i < n; i++) runs.push(await load(`${tag} #${i}`));
  return { runs, held: runs.filter(lateOk).length, n };
}

for (const w of [1440, 1280]) {
  // the fonts land first, then the scripts
  const a = await lateLoad({ w, tag: 'late font ' + w, run: async (page, g) => {
    await wait(page, 400);
    g.fonts();
    await wait(page, 800);
    const heldLive = await liveNow(page);
    g.scripts();
    await untilLive(page);
    await wait(page, 600);
    return { heldLive };
  } });
  // Since task 142 the head (headline, sentence, the view row) takes the same lines in the fallback face and in the web face, so the
  // top has nothing to move when the fonts land at these widths: this case asks only that the lower edge held at every read. The cases
  // below that still ask for a top that moves are the waived ones (#338).
  ok(!a.seen.heldLive && a.samples > 0 && a.live && a.span <= 1, `late font ${w}: fonts landed while the engine was held, then it mounted; the lower edge held at every read (${lateWhy(a)})`);

  // the engine first, then the fonts: the box follows its top without anyone measuring again
  const b = await lateRuns(LATE_RUNS, `late font engine-first ${w}`, (tag) => lateLoad({ w, tag, run: async (page, g) => {
    await wait(page, 400);
    g.scripts();
    await untilLive(page);
    await wait(page, 300);
    const liveBefore = await liveNow(page);
    g.fonts();
    await wait(page, 1200);
    return { liveBefore };
  } }));
  const liveFirst = b.runs.filter((r) => r.seen.liveBefore).length;
  const moved = b.runs.filter((r) => r.moved >= 10).length;
  ok(liveFirst === b.n && moved === b.n, `late font ${w}, engine first: the engine was live before the fonts landed and the top moved, in ${liveFirst} and ${moved} of ${b.n} runs`);
  ok(b.held === b.n, `late font ${w}, engine first: the lower edge never moves at any read, in every run (${b.held} of ${b.n} runs; ${b.runs.filter((r) => !lateOk(r)).map(lateWhy).join('; ') || 'none out of line'})`);
}

// ---------- the held box on every path into the wall view ----------
// Nothing used to refit the box for a late font when the wall was reached from the List before the engine arrived, or
// came back after a trip to the List. The fonts and the engine are held (the first script runs), the fonts land, then
// the engine: the wall's lower edge, and so the footer under it, stays where it was from the moment the wall shows.
for (const path of ['List stored, then Wall', 'Wall, List, Wall']) {
  const r = await lateRuns(Math.max(2, Math.ceil(LATE_RUNS / 2)), 'held box ' + path, (tag) => lateLoad({ w: 1440, view: path === 'List stored, then Wall' ? 'list' : null, scripts: ENGINE_JS, tag, run: async (page, g) => {
    await wait(page, 1500);
    if (path !== 'Wall, List, Wall') await page.click('[data-lw-view=wall]');
    else { await page.click('[data-lw-view=list]'); await wait(page, 300); await page.click('[data-lw-view=wall]'); }
    await wait(page, 400);
    g.fonts();
    await wait(page, 900);
    const heldLive = await liveNow(page);
    g.scripts();
    await untilLive(page);
    await wait(page, 700);
    return { heldLive };
  } }));
  ok(r.runs.every((x) => !x.seen.heldLive) && r.held === r.n, `held box (${path}): the fonts landed while the engine was held, the top moved, and the lower edge held at every read to the engine mounting (${r.held} of ${r.n} runs; ${r.runs.filter((x) => !lateOk(x)).map(lateWhy).join('; ') || 'none out of line'})`);
}

// ---------- phone ----------
{
  const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, 'phone');
  await page.goto(URL);
  await wait(page, 2600);
  const rows = await data(page);
  baseState = await state(page);
  const cdp = await ctx.newCDPSession(page);
  const touch = async (pts) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const p of pts.slice(1)) {
      await wait(page, p[2] || 16);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p[0], y: p[1] }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  ok(baseState.sx <= 0 && baseState.blank.length === 0, `phone first view: no sideways scroll (${baseState.sx}), blank=${baseState.blank}`);
  const y0 = await page.evaluate(() => scrollY);
  await touch([[200, 700], [200, 620, 16], [200, 540, 16], [200, 460, 16], [200, 400, 16]]);
  await wait(page, 900);
  const y1 = await page.evaluate(() => scrollY);
  ok(y1 > y0 + 100, `a finger drag scrolls the page (${y0} -> ${y1})`);
  await page.evaluate(() => window.scrollTo(0, 400));
  await wait(page, 600);
  baseline = await rects(page);
  const yS = await page.evaluate(() => scrollY);
  const t0 = await page.evaluate(() => { const t = document.querySelector('.lw-tile.lw-hot'); return t && t.getAttribute('aria-label'); });
  ok(!!t0, 'a tile is awake near the middle of the screen: ' + t0);
  const c = await page.evaluate(() => { const t = document.querySelector('.lw-tile.lw-hot'); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(c.x, c.y);
  await wait(page, 1500);
  let st = await state(page);
  ok(st.cur === t0, 'a tap opens the tile: ' + st.cur);
  const r = await openRect(page);
  ok(Math.abs(r.w - 390) < 2 && Math.abs(r.h - 844) < 2, 'the phone piece fills the window ' + JSON.stringify(r));
  const faceH = await page.evaluate(() => document.querySelector('.lw-tile.lw-open .lw-face').getBoundingClientRect().height);
  ok(faceH < 844 - 100, 'the picture leaves room for the card ' + faceH);
  const d = await door(page);
  ok(!d.pill && !d.metaNum && /^\d+ of \d+$/.test(d.count) && d.placeFirst && d.meta.startsWith(d.count + ' · '), 'the card\'s meta line says "n of N" first, once, and no pill is in the bar ' + JSON.stringify(d));
  const first = st.cur;
  await touch([[300, 300], [250, 305, 16], [190, 305, 16], [120, 310, 16], [80, 310, 16]]);
  await wait(page, 1200);
  st = await state(page);
  ok(st.cur === first, 'a swipe on the piece does not step: ' + st.cur);
  const barY = () => page.evaluate(() => document.querySelector('[data-lw=bar]').getBoundingClientRect().top + 24);
  let by = await barY();
  await touch([[300, by], [250, by + 2, 16], [190, by + 2, 16], [120, by + 4, 16], [80, by + 4, 16]]);
  await wait(page, 1300);
  st = await state(page);
  ok(st.cur !== first && st.cur !== null, 'a swipe left on the card steps to the next: ' + st.cur);
  by = await barY();
  await touch([[80, by], [140, by + 2, 16], [220, by + 2, 16], [300, by + 4, 16]]);
  await wait(page, 1300);
  st = await state(page);
  ok(st.cur === first, 'a swipe right on the card steps back: ' + st.cur);
  await touch([[200, 200], [200, 260, 30], [200, 330, 30]]);
  await wait(page, 600);
  st = await state(page);
  ok(st.cur === first, 'a vertical drag does not step');
  await shot(page, 'open-390');
  await page.click('[data-lw=back]');
  await closed(page, 'phone close', yS, first);
  await touch([[200, 600], [200, 500, 16], [200, 400, 16], [200, 300, 16]]);
  await wait(page, 700);
  const y2 = await page.evaluate(() => scrollY);
  ok(y2 > yS + 50, 'the page scrolls again after closing: ' + y2);
  await page.click('[data-lw-view=list]');
  await wait(page, 900);
  st = await state(page);
  ok(st.view === 'list' && st.sx <= 0 && rows.length > 0, 'phone List view, no sideways scroll ' + st.sx);
  await shot(page, 'list-390');
  await ctx.close();
}

// ---------- the wall at rest: nothing draws unless something wakes it ----------
/** Counts, per tile, the animation frames in which anything was drawn on its canvas (window.__n by tile id). */
const countRepaints = (ctx) => ctx.addInitScript(() => {
  window.__frame = 0;
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => orig((t) => { window.__frame++; cb(t); });
  const P = CanvasRenderingContext2D.prototype;
  for (const m of ['fillRect', 'drawImage', 'fillText', 'fill', 'stroke']) {
    const o = P[m];
    P[m] = function (...a) { const c = this.canvas; if (c && c.isConnected && c.__lf !== window.__frame) { c.__lf = window.__frame; c.__n = (c.__n || 0) + 1; } return o.apply(this, a); };
  }
});
const repaints = async (page, ms) => {
  const read = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lw-tile')].map((t) => [t.getAttribute('data-lw-id'), (t.querySelector('canvas') || {}).__n || 0])));
  const a = await read();
  await wait(page, ms);
  const b = await read();
  return Object.fromEntries(Object.keys(b).map((k) => [k, b[k] - (a[k] || 0)]));
};
const busy = (d) => Object.entries(d).filter(([, n]) => n > 0).map(([k, n]) => k + ':' + n);
for (const scheme of ['dark', 'light']) {
  const ctx = await context({ scheme });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, `rest ${scheme}`);
  await settle(page);
  await wait(page, 1200);
  const still = await repaints(page, 3000);
  ok(busy(still).length === 0, `${scheme}: at rest, no tile repaints in 3s${busy(still).length ? ': ' + busy(still).join(' ') : ''}`);
  const rows = await data(page);
  const lit = rows.find((e) => e.id === 'bdl-012') || rows[0];
  const c = await center(page, labelOf(lit));
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await wait(page, 300);
  const woke = await repaints(page, 1000);
  ok(woke[lit.id] >= 20, `${scheme}: the tile under the mouse wakes and repaints (${lit.id}: ${woke[lit.id]} frames in 1s)`);
  await page.mouse.move(1, 1, { steps: 4 });
  await wait(page, 1500);
  const again = await repaints(page, 2000);
  ok(busy(again).length === 0, `${scheme}: the pointer gone, it settles back to rest and stops drawing${busy(again).length ? ': ' + busy(again).join(' ') : ''}`);
  if (scheme === 'dark') {
    // no pointer: nothing wanders in to wake a tile, so the wall stays at rest
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await wait(page, 4500);
    const one = await repaints(page, 2000);
    const awake = busy(one);
    ok(awake.length === 0, `${scheme}: with no pointer every tile stays at rest and none repaints (${awake.join(' ')})`);
  }
  await ctx.close();
}
// ---------- nothing darkens, and there is no lamp layer (the lamp was binned 11-30-26, #340) ----------
for (const scheme of ['dark', 'light']) {
  const ctx = await context({ scheme });
  const page = await ctx.newPage();
  watch(page, `no lamp ${scheme}`);
  await settle(page);
  await wait(page, 1200);
  // the pointer where the bulb used to be: nothing answers there, and no tile is hovered
  await page.mouse.move(1380, 40, { steps: 8 });
  await wait(page, 800);
  const filters = await page.evaluate(() => [...document.querySelectorAll('.lw-tile, .lw-tile *')].filter((e) => getComputedStyle(e).filter !== 'none').map((e) => e.className || e.tagName));
  ok(filters.length === 0, `${scheme}: no tile and nothing in a tile has a filter (nothing darkens) ${filters.slice(0, 4).join(' ')}`);
  const st = await page.evaluate(() => ({
    dusk: document.querySelectorAll('.lw-dusk').length,
    blends: [...document.querySelectorAll('.lw-wall, .lw-wall *')].filter((e) => getComputedStyle(e).mixBlendMode !== 'normal').length,
    layers: document.querySelectorAll('.lw-lamp, .lw-pool, .lw-glide, .lw-cast, .lw-lift').length,
    bulb: document.querySelectorAll('[data-lw=bulb]').length,
    hot: document.querySelectorAll('.lw-tile.lw-hot').length,
    glow: getComputedStyle(document.documentElement).getPropertyValue('--lw-glow').trim(),
  }));
  ok(st.dusk === 0 && st.blends === 0 && st.layers === 0 && st.bulb === 0 && st.hot === 0, `${scheme}: no dusk layer, no blend mode, no lamp layer, no bulb, nothing hot ${JSON.stringify(st)}`);
  ok(st.glow === '255 222 160', `${scheme}: --lw-glow is still defined for the List's lit Portal card (${st.glow})`);
  await ctx.close();
}
{ // waking from rest: a hovered tile plays on from its rest frame, it never wipes it in one frame (a replay leaves through its own fade)
  const ctx = await context({ scheme: 'dark' });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, 'wake from rest');
  await settle(page);
  await wait(page, 1200);
  const rows = await data(page);
  // The pieces whose hover leaves the picture as it was, so any big one-frame change is a jump. Cheer and Chatter and the Drawing Set
  // replay on a touch (their cards and arrows must leave through their own fade, never vanish). The rest answer the pointer with a
  // fast change by design and are only reported: the Portal irises to the next design style, the Field Guide's slices follow it,
  // the two menus scroll under it, and the Styleguide lights the touched chip.
  const KEEPS = ['bdl-005', 'bdl-013', 'bdl-012', 'bdl-007', 'bdl-003', 'bdl-001'];
  const jumps = [];
  const report = [];
  for (const e of rows) {
    // a still tile (a piece with no miniature: BDL-014, BDL-006) has no canvas and nothing to wake; one of KEEPS must have one
    if (!(await page.evaluate((id) => !!document.querySelector(`.lw-tile[data-lw-id="${id}"] canvas`), e.id))) {
      report.push(`${e.id} still`);
      if (KEEPS.includes(e.id)) jumps.push(`${e.id} (no canvas)`);
      continue;
    }
    const c = await center(page, labelOf(e));
    await page.mouse.move(1, 1);
    await wait(page, 1300);
    const quiet = await repaints(page, 300);
    if (quiet[e.id] > 0) { await wait(page, 1200); }
    // every frame, the share of the tile's pixels that moved by more than a small step since the frame before (the rest frame first)
    await page.evaluate((id) => {
      const cv = document.querySelector(`.lw-tile[data-lw-id="${id}"] canvas`);
      const s = document.createElement('canvas'); s.width = 160; s.height = Math.max(1, Math.round(160 * cv.height / Math.max(1, cv.width)));
      const sc = s.getContext('2d', { willReadFrequently: true });
      const grab = () => { sc.clearRect(0, 0, s.width, s.height); sc.drawImage(cv, 0, 0, s.width, s.height); return sc.getImageData(0, 0, s.width, s.height).data; };
      let prev = grab();
      const w = window.__wake = { worst: 0, frames: 0, run: true };
      const step = () => {
        if (!w.run) return;
        const d = grab(); let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.max(Math.abs(d[i] - prev[i]), Math.abs(d[i + 1] - prev[i + 1]), Math.abs(d[i + 2] - prev[i + 2])) > 24) n++;
        w.worst = Math.max(w.worst, n / (d.length / 4)); w.frames++; prev = d;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, e.id);
    await page.mouse.move(c.x, c.y);
    await wait(page, 600);
    const r = await page.evaluate(() => { window.__wake.run = false; return window.__wake; });
    report.push(`${e.id} ${(r.worst * 100).toFixed(1)}%`);
    // The share is of the tile's own pixels, and a piece's hover answer is one size whatever the tile is: the Bark Engine's reads 5.5% on
    // a 116px tile and 7.8% on a 101px one (the head's headline, task 142, took the wall's top from 164 to 245px at 1440 by 900). A wipe
    // is most of the tile in one frame, so the line stays well under that.
    if (KEEPS.includes(e.id) && (r.frames < 10 || r.worst > 0.1)) jumps.push(`${e.id} (${(r.worst * 100).toFixed(1)}% of the tile in one frame, ${r.frames} frames)`);
  }
  ok(jumps.length === 0, `a hovered tile plays on from its rest frame with no jump: ${KEEPS.join(' ')} (worst frame, every tile: ${report.join(', ')})${jumps.length ? ': ' + jumps.join(' ') : ''}`);
  await ctx.close();
}
// ---------- the flight keeps its pace on a slow machine ----------
// Opening and closing run on the compositor (wall.ts, the flight): at 4x CPU throttle the Field Guide and the Portal still
// open in at least 24 animation frames (frames in which the tile's box on screen moved), and no task over 100ms starts
// while the tile flies (from the click or the key until its flight has finished). The piece's first full-size frame is
// drawn after that, once it has landed: its length is reported, not judged.
async function pace(id) {
  const ctx = await context({ scheme: 'dark' });
  await ctx.addInitScript(() => {
    window.__lt = [];
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* no long task timing */ }
  });
  const page = await ctx.newPage();
  watch(page, `pace ${id}`);
  await settle(page);
  const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const x = g && g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none'; });
  const c = await page.evaluate((id) => { const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`); t.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await wait(page, 600);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await wait(page, 300);
  // every animation frame from the press until the tile has no flight running: whether its box on screen moved
  const sample = () => page.evaluate((id) => {
    const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`);
    const f = window.__fl = { moved: 0, t0: performance.now(), end: 0, lt0: window.__lt.length, done: false, began: false };
    let last = '';
    const step = () => {
      const now = performance.now() - f.t0;
      const r = t.getBoundingClientRect();
      const k = [r.left, r.top, r.width, r.height].map((v) => v.toFixed(1)).join(',');
      if (last && k !== last) f.moved++;
      last = k;
      const flying = t.getAnimations().some((a) => a.playState === 'running');
      if (flying) f.began = true;
      if ((f.began && !flying) || now > 4000) { f.end = now; f.done = true; return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, id);
  const read = () => page.evaluate(() => {
    const f = window.__fl;
    const lt = window.__lt.slice(f.lt0).map((e) => ({ at: e.t - f.t0, d: e.d }));
    const during = lt.filter((e) => e.at >= -5 && e.at < f.end);
    const after = lt.filter((e) => e.at >= f.end && e.at < f.end + 400);
    return { frames: f.moved, ms: Math.round(f.end), worst: Math.round(Math.max(0, ...during.map((e) => e.d))), long: during.length, land: Math.round(Math.max(0, ...after.map((e) => e.d))) };
  });
  await sample();
  await page.mouse.click(c.x, c.y);
  await page.waitForFunction(() => window.__fl.done, null, { timeout: 20000 });
  await wait(page, 600);
  const open = await read();
  await wait(page, 600);
  await sample();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__fl.done, null, { timeout: 20000 });
  await wait(page, 600);
  const shut = await read();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ctx.close();
  return { gpu, open, shut };
}
for (const id of ['bdl-011', 'bdl-010']) {
  const r = await pace(id);
  const say = (x) => `${x.frames} frames in ${x.ms}ms, longest task ${x.worst}ms (${x.long} over 50ms), first landed frame ${x.land}ms`;
  ok(/NVIDIA|AMD|Intel|Apple/i.test(r.gpu) && !/SwiftShader/i.test(r.gpu), `pace ${id}: on the GPU (${r.gpu})`);
  ok(r.open.frames >= 24 && r.open.worst <= 100, `pace ${id}: at 4x CPU it opens in at least 24 frames with no task over 100ms in flight (${say(r.open)})`);
  ok(r.shut.frames >= 12 && r.shut.worst <= 100, `pace ${id}: at 4x CPU it closes smoothly with no task over 100ms in flight (${say(r.shut)})`);
}

{ // prefers-reduced-motion: the wall works as it always has (drawn, woken by the mouse, opened and closed)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('scheme', 'dark'); } catch (e) { /* storage blocked */ } });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, 'reduced motion');
  await settle(page);
  const rows = await data(page);
  let bad = [];
  for (const e of rows) { const st = await drawnNow(page, labelOf(e)); if (!st.up) bad.push(e.id); }
  ok(bad.length === 0, `reduced motion: every tile drawn${bad.length ? ': ' + bad.join(' ') : ''}`);
  const e = rows.find((x) => x.id === 'bdl-010') || rows[0];
  const c = await center(page, labelOf(e));
  await page.mouse.move(c.x, c.y, { steps: 6 });
  await wait(page, 300);
  const woke = await repaints(page, 1000);
  ok(woke[e.id] >= 20, `reduced motion: a hovered tile wakes (${woke[e.id]} frames in 1s)`);
  await page.mouse.click(c.x, c.y);
  await wait(page, 1300);
  const st = await state(page);
  ok(st.cur === labelOf(e) && st.door, `reduced motion: a click opens the piece (${st.cur})`);
  await page.keyboard.press('Escape');
  await wait(page, 1300);
  const st2 = await state(page);
  ok(st2.cur === null && !st2.door, 'reduced motion: Esc closes it');
  await ctx.close();
}

{ // a tablet with a mouse: the wall is taller than the window, and with no pointer on it every tile stays at rest
  for (const [w, h] of [[1024, 768], [820, 1180]]) {
    const ctx = await context({ w, h, scheme: 'dark' });
    await countRepaints(ctx);
    const page = await ctx.newPage();
    watch(page, `tablet ${w}`);
    await settle(page);
    await wait(page, 1200);
    const a = await page.evaluate(() => ({ tall: document.querySelector('.lw-wall').getBoundingClientRect().height > innerHeight, layers: document.querySelectorAll('.lw-lamp, .lw-cast, .lw-lift').length, bulb: document.querySelectorAll('[data-lw=bulb]').length }));
    ok(a.tall && a.layers === 0 && a.bulb === 0, `tablet ${w}x${h}: the wall is taller than the window, with no lamp layer and no bulb ${JSON.stringify(a)}`);
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await wait(page, 5200);
    const still = await repaints(page, 3000);
    ok(busy(still).length === 0, `tablet ${w}x${h}: with no pointer on it no tile repaints in 3s${busy(still).length ? ': ' + busy(still).join(' ') : ''}`);
    await ctx.close();
  }
}
{ // the capped wall's edges fade into the page at 1920 and there only
  for (const [w, want] of [[1920, true], [1440, false]]) {
    const ctx = await context({ w, h: 1000, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, `edge ${w}`);
    await settle(page);
    const m = await page.evaluate(() => { const wl = document.querySelector('.lw-wall'); const r = wl.getBoundingClientRect(); return { bg: getComputedStyle(wl, '::before').maskImage, l: r.left, w: r.width }; });
    ok(want ? m.bg.includes('linear-gradient') && m.l > 100 : m.bg === 'none', `${w}: the wall's colour ${want ? 'fade out at the capped wall edges' : 'have no mask when the wall fills the window'} (wall ${m.l.toFixed(0)}..${(m.l + m.w).toFixed(0)}, mask ${m.bg.slice(0, 24)})`);
    await ctx.close();
  }
}

// ---------- an open piece says "try me": still until the first input, a chip, room for the controls ----------
// Task 14. An opened piece shows its open frame and holds it until the visitor moves over it, touches it or presses on it;
// a small chip inside the piece says what to do and goes once the visitor has done it (a press for a piece that is clicked or
// touched, a stretch of travel for one that is moved over, or a while after the first move); Back, the counter and the arrows never
// cover what the piece draws (wall.ts, measureInset: the room is written on the door as --lw-in-*); Back and the arrows
// have a hit area of at least 44 by 44; and the tiles' entrance plays once, not again on every switch back from the List.
{
  /** The open piece, its chip and its controls, as they are on screen now. */
  const openState = (page) => page.evaluate(() => {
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
  const hits = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  /** A fingerprint of the open piece's canvas (null for a piece with none), to tell a frame that moved from one that did not. */
  const frameHash = (page) => page.evaluate(() => {
    const c = document.querySelector('.lw-tile.lw-open canvas.lw-drawn:not(.lw-shot)');
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 2166136261;
    for (let i = 0; i < d.length; i += 7) h = Math.imul(h ^ d[i], 16777619) >>> 0;
    return h;
  });
  const openFirst = async (page, rows, touch = false) => {
    const c = await center(page, labelOf(rows[0]));
    if (touch) await page.touchscreen.tap(c.x, c.y);
    else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
    await wait(page, 1700);
    return c;
  };

  { // open-still: every piece, opened and stepped to, holds still for five seconds with no input; the chip is up and the piece is not played
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'try open-still');
    await settle(page);
    const rows = await data(page);
    await openFirst(page, rows);
    const moved = [], noChip = [], played = [];
    for (let i = 0; i < rows.length; i++) {
      const a = await frameHash(page);
      await wait(page, 5000);
      const b = await frameHash(page);
      const st = await openState(page);
      if (a !== b) moved.push(st.id);
      if (!(st.chip.op > 0.95 && st.chip.text)) noChip.push(st.id);
      if (st.played) played.push(st.id);
      if (i < rows.length - 1) { await page.keyboard.press('ArrowRight'); await wait(page, 1700); }
    }
    ok(moved.length === 0, `open-still: ${rows.length} pieces, five seconds each with no input, no frame moved${moved.length ? ': ' + moved.join(' ') : ''}`);
    ok(noChip.length === 0, `open-still: the chip is up, with words, on every piece${noChip.length ? ': ' + noChip.join(' ') : ''}`);
    ok(played.length === 0, `open-still: none counts as played without an input${played.length ? ': ' + played.join(' ') : ''}`);
    await ctx.close();
  }

  { // first-input: a move over the piece plays it and the chip goes; a move over the bar or Back does not
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'try first-input');
    await settle(page);
    const rows = await data(page);
    for (const id of ['bdl-012', 'bdl-007']) {
      const e = rows.find((x) => x.id === id);
      const c = await center(page, labelOf(e));
      await page.mouse.move(c.x, c.y, { steps: 5 });
      await page.mouse.click(c.x, c.y);
      await wait(page, 1700);
      let st = await openState(page);
      ok(st.chip.op > 0.95 && !st.played, `first-input ${id}: open, the chip is up (${st.chip.text})`);
      const h0 = await frameHash(page);
      // over Back, the arrow and the bar: not the piece
      // (one jump each: a path across the piece would be a move over it)
      await page.mouse.move(120, 40);
      await page.mouse.move(1380, 404);
      await page.mouse.move(700, 860);
      await wait(page, 600);
      st = await openState(page);
      ok(!st.played && st.chip.op > 0.95, `first-input ${id}: a move over Back, an arrow and the bar does not play it`);
      // a few px of drift where the pointer rested is not a move
      await page.mouse.move(c.x + 1, c.y + 1);
      await wait(page, 300);
      ok(!(await openState(page)).played, `first-input ${id}: a pixel of drift is not a move`);
      // over the piece: it plays
      await page.mouse.move(c.x - 150, c.y - 80, { steps: 6 });
      await page.mouse.move(c.x + 150, c.y + 80, { steps: 6 });
      await wait(page, 700);
      st = await openState(page);
      const h1 = await frameHash(page);
      await wait(page, 500);
      const h2 = await frameHash(page);
      ok(st.played, `first-input ${id}: a move over the piece plays it (played ${st.played})`);
      ok(h1 !== h0 && h1 !== h2, `first-input ${id}: it is running (frames differ ${h0} ${h1} ${h2})`);
      if (id === 'bdl-012') {
        // a piece that is clicked: the move that played it did not say "click", so the chip stays until the press
        ok(st.chip.op > 0.95, `first-input ${id}: a click piece keeps its chip after the first move (${st.chip.text}, chip ${st.chip.op})`);
        // inside the piece, clear of the arrows (the tile's own place on the wall may be anywhere)
        const mid = { x: (st.content.l + st.content.r) / 2, y: (st.content.t + st.content.b) / 2 };
        await page.mouse.move(mid.x - 60, mid.y - 40, { steps: 6 });
        await page.mouse.move(mid.x + 40, mid.y + 40, { steps: 6 });
        await wait(page, 500);
        ok((await openState(page)).chip.op > 0.95, `first-input ${id}: 60px of travel is not a click, the chip is still up`);
        await page.mouse.down();
        await page.mouse.up();
        await wait(page, 700);
        ok((await openState(page)).chip.op < 0.05, `first-input ${id}: a press on the piece takes the chip away`);
      } else {
        ok(st.chip.op < 0.05, `first-input ${id}: a piece that is moved over loses its chip after 60px of travel (chip ${st.chip.op})`);
      }
      await page.keyboard.press('Escape');
      await wait(page, 1300);
      await page.mouse.move(1, 1);
    }
    // stepping on starts the next piece still, with its chip
    const a = await center(page, labelOf(rows[3]));
    await page.mouse.move(a.x, a.y, { steps: 4 });
    await page.mouse.click(a.x, a.y);
    await wait(page, 1700);
    await page.mouse.move(a.x - 100, a.y, { steps: 5 });
    await wait(page, 500);
    ok((await openState(page)).played, 'first-input: the open piece is played after a move');
    await page.keyboard.press('ArrowRight');
    await wait(page, 1700);
    const nx = await openState(page);
    ok(!nx.played && nx.chip.op > 0.95, `first-input: the piece stepped to starts still, with its chip (${nx.id}, played ${nx.played}, chip ${nx.chip.op})`);
    await ctx.close();
  }

  { // chip-life: a nudge while the piece comes up plays nothing and costs no chip; a small move plays it and the chip stays a while, then goes
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'try chip-life');
    await settle(page);
    const rows = await data(page);
    for (const [id, nudgeAt] of [['bdl-012', 150], ['bdl-013', 900]]) {
      const c = await center(page, labelOf(rows.find((x) => x.id === id)));
      await page.mouse.move(c.x, c.y, { steps: 5 });
      await page.mouse.click(c.x, c.y);
      await wait(page, nudgeAt);
      await page.mouse.move(c.x + 8, c.y + 3);
      await wait(page, 1900 - nudgeAt);
      let st = await openState(page);
      ok(!st.played && st.chip.op > 0.95, `chip-life ${id}: a nudge ${nudgeAt}ms into the open plays nothing and the chip is up (played ${st.played}, chip ${st.chip.op})`);
      // the first move after that: it plays, and the chip stays a while
      await page.mouse.move(c.x + 30, c.y + 10, { steps: 4 });
      await wait(page, 900);
      st = await openState(page);
      ok(st.played && st.chip.op > 0.95, `chip-life ${id}: a first move plays it and the chip is still up a second later (played ${st.played}, chip ${st.chip.op})`);
      await wait(page, 2400);
      st = await openState(page);
      ok(st.chip.op < 0.05, `chip-life ${id}: and it goes on its own a few seconds after (chip ${st.chip.op})`);
      await page.keyboard.press('Escape');
      await wait(page, 1300);
      await page.mouse.move(1, 1);
      await wait(page, 300);
    }
    await ctx.close();
  }

  { // first-input on a touch screen: a tap on the piece plays it
    const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, 'try first-input touch');
    await settle(page);
    const rows = await data(page);
    const e = rows.find((x) => x.id === 'bdl-012');
    const c = await center(page, labelOf(e));
    await page.touchscreen.tap(c.x, c.y);
    await wait(page, 1700);
    let st = await openState(page);
    ok(st.chip.op > 0.95 && !st.played && /^Touch|^Drag|^Click/.test(st.chip.text), `first-input touch: open, the chip is up and speaks to a finger (${st.chip.text})`);
    await page.touchscreen.tap(st.content.l + 40, st.content.t + 200);
    await wait(page, 700);
    st = await openState(page);
    ok(st.played && st.chip.op < 0.05, `first-input touch: a tap on the piece plays it and the chip fades (played ${st.played}, chip ${st.chip.op})`);
    await ctx.close();
  }

  // try-chip and insets: every piece at each size, the chip on screen, readable, whole, covered by nothing, and the controls clear of the room the piece keeps
  for (const [w, h, chipToo, tag] of [[1440, 900, true, '1440'], [1024, 768, false, '1024'], [900, 700, true, '900'], [820, 1180, false, '820'], [390, 844, true, '390']]) {
    for (const scheme of chipToo ? ['dark', 'light'] : ['dark']) {
      const touch = w < 720;
      const ctx = await context({ w, h, scheme, touch });
      const page = await ctx.newPage();
      watch(page, `try ${tag} ${scheme}`);
      await settle(page);
      const rows = await data(page);
      await openFirst(page, rows, touch);
      const bad = { chip: [], covered: [], inside: [], insets: [], bar: [], hit: [], text: [], pic: [] };
      for (let i = 0; i < rows.length; i++) {
        const st = await openState(page);
        const id = st.id;
        if (chipToo) {
          const k = st.chip;
          // the dot pulses until the first input (and never for a still, whose chip stays); the built CSS must still carry the rule
          if (!(k.op > 0.95 && k.fs >= 14 && k.contrast >= 4.5 && k.text.length >= 8 && k.pe === 'none' && k.pulse === (st.still ? 'none' : 'lw-chip-pulse'))) bad.chip.push(`${id} (${k.op} ${k.fs}px ${k.contrast.toFixed(1)}:1 "${k.text}" ${k.pe} ${k.pulse})`);
          if (/—|–/.test(k.text)) bad.text.push(id);
          if (Object.entries(st.ctl).some(([, r]) => hits(k.box, r)) || hits(k.box, st.bar)) bad.covered.push(id);
          const c = st.content;
          // every piece, a still too, keeps the strip at the foot of its room for the chip (so the chip covers nothing it draws)
          const lane = { t: c.b, b: st.face.b };
          if (k.box.l < c.l - 1 || k.box.r > c.r + 1 || k.box.t < lane.t - 1 || k.box.b > lane.b + 1) bad.inside.push(`${id} chip ${k.box.l | 0},${k.box.t | 0},${k.box.r | 0},${k.box.b | 0} strip ${c.l | 0},${lane.t | 0},${c.r | 0},${lane.b | 0}`);
        }
        // the controls never cover the room the piece keeps
        const room = st.content;
        for (const [name, r] of Object.entries(st.ctl)) if (hits(room, r)) bad.insets.push(`${id} ${name}`);
        // and what a still actually draws is inside that room, so no control and no chip is over the picture (this reads the picture, not the room)
        if (st.pic) {
          const p = st.pic;
          const pb = { l: p.l, t: p.t, r: p.r, b: p.b };
          const over = Object.entries(st.ctl).filter(([, r]) => hits(pb, r)).map(([k]) => k);
          if (hits(pb, st.chip.box)) over.push('chip');
          if (hits(pb, st.bar)) over.push('bar');
          if (p.ofit !== 'contain' || over.length || p.l < room.l - 1 || p.r > room.r + 1 || p.t < room.t - 1 || p.b > room.b + 1) bad.pic.push(`${id} (${p.ofit}) ${over.join('+')} pic ${p.l | 0},${p.t | 0},${p.r | 0},${p.b | 0} room ${room.l | 0},${room.t | 0},${room.r | 0},${room.b | 0}`);
        }
        if (hits(room, st.bar) || st.face.b > st.bar.t + 1) bad.bar.push(id);
        if (i < rows.length - 1) {
          await page.keyboard.press('ArrowRight');
          await wait(page, 1500);
        }
      }
      const where = `${tag} ${scheme}`;
      if (chipToo) {
        ok(bad.chip.length === 0, `try-chip ${where}: the chip is up, at least 14px, 4.5:1, pulsing (a still: not), takes no touch, on all ${rows.length} pieces${bad.chip.length ? ': ' + bad.chip.join('; ') : ''}`);
        ok(bad.text.length === 0, `try-chip ${where}: no dash in its words${bad.text.length ? ': ' + bad.text.join(' ') : ''}`);
        ok(bad.covered.length === 0, `try-chip ${where}: no control or bar covers it${bad.covered.length ? ': ' + bad.covered.join(' ') : ''}`);
        ok(bad.inside.length === 0, `try-chip ${where}: it sits whole in its own strip at the foot of the piece, under what the piece draws (a still's too)${bad.inside.length ? ': ' + bad.inside.join('; ') : ''}`);
      }
      ok(bad.pic.length === 0, `insets ${where}: a still's picture sits whole in the room: no control, chip or bar over what it draws${bad.pic.length ? ': ' + bad.pic.join('; ') : ''}`);
      ok(bad.insets.length === 0, `insets ${where}: no control's box meets the room the piece keeps, on all ${rows.length} pieces${bad.insets.length ? ': ' + bad.insets.join('; ') : ''}`);
      ok(bad.bar.length === 0, `insets ${where}: the bar is under the piece's face, never over it${bad.bar.length ? ': ' + bad.bar.join(' ') : ''}`);
      if (w === 1440 || w === 390) await shot(page, `try-open-${tag}-${scheme}`);
      // targets: Back and the arrows take a press anywhere in 44 by 44 around their centre
      if (scheme === 'dark' && (w === 1440 || w === 390)) {
        const t = await page.evaluate(() => {
          const out = {};
          for (const k of ['back', 'prev', 'next']) {
            const el = document.querySelector(`[data-lw=${k}]`);
            if (getComputedStyle(el).display === 'none') continue; // the phone's bar has no next arrow: the peek is Next (checked with the bar)
            const r = el.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            let n = 0, all = 0;
            for (const dx of [-21, 0, 21]) for (const dy of [-21, 0, 21]) { all++; const e = document.elementFromPoint(cx + dx, cy + dy); if (e && e.closest('button, a') === el) n++; }
            out[k] = { n, all, w: Math.round(r.width), h: Math.round(r.height) };
          }
          return out;
        });
        ok(Object.values(t).every((x) => x.n === x.all), `targets ${tag}: Back and both arrows take a press anywhere in 44 by 44 about their centre ${JSON.stringify(t)}`);
      }
      await ctx.close();
    }
  }

  // click-open: every piece opened the way a visitor opens it (a click on its tile from the wall, the pointer resting there), at once and again after a
  // resize: the chip is whole in the strip at the foot of the room, over nothing the piece draws, and a still's picture keeps to its room
  for (const [w, h, scheme] of [[1440, 900, 'dark'], [900, 700, 'dark'], [900, 700, 'light'], [390, 844, 'dark'], [820, 1180, 'dark']]) {
    const touch = w < 720;
    const ctx = await context({ w, h, scheme, touch });
    const page = await ctx.newPage();
    watch(page, `try click-open ${w} ${scheme}`);
    await settle(page);
    const rows = await data(page);
    const bad = [];
    for (const e of rows) {
      const c = await center(page, labelOf(e));
      if (touch) await page.touchscreen.tap(c.x, c.y);
      else { await page.mouse.move(c.x, c.y, { steps: 4 }); await page.mouse.click(c.x, c.y); }
      await wait(page, 1900);
      const st = await openState(page);
      if (!st) { bad.push(`${e.id} did not open`); continue; }
      const k = st.chip.box, cc = st.content;
      const why = [];
      if (!(st.chip.op > 0.95)) why.push('no chip');
      if (k.l < cc.l - 1 || k.r > cc.r + 1 || k.t < cc.b - 1 || k.b > st.face.b + 1) why.push(`chip ${k.l | 0},${k.t | 0},${k.r | 0},${k.b | 0} not in strip ${cc.l | 0},${cc.b | 0},${cc.r | 0},${st.face.b | 0}`);
      if (st.pic && (hits({ l: st.pic.l, t: st.pic.t, r: st.pic.r, b: st.pic.b }, k) || Object.values(st.ctl).some((r) => hits({ l: st.pic.l, t: st.pic.t, r: st.pic.r, b: st.pic.b }, r)))) why.push('picture under a control or the chip');
      if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
      if (e === rows[0] || e.id === 'bdl-006') await shot(page, `try-click-open-${w}-${scheme}-${e.id}`);
      await page.keyboard.press('Escape');
      await wait(page, 1300);
      if (!touch) await page.mouse.move(1, 1);
      await wait(page, 200);
    }
    ok(bad.length === 0, `click-open ${w}x${h} ${scheme}: all ${rows.length} pieces, opened by a click on their tile, show the chip whole in the strip and nothing over what they draw${bad.length ? ': ' + bad.join('; ') : ''}`);
    await ctx.close();
  }

  { // reduced motion: the chip is there and does not pulse
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('scheme', 'dark'); } catch (e) { /* storage blocked */ } });
    const page = await ctx.newPage();
    watch(page, 'try reduced');
    await settle(page);
    const rows = await data(page);
    await openFirst(page, rows);
    const st = await openState(page);
    ok(st.chip.op > 0.95 && st.chip.pulse === 'none', `reduced motion: the chip is up and does not pulse (${st.chip.op}, ${st.chip.pulse})`);
    await ctx.close();
  }

  { // list-wall: the tiles' entrance plays on the first load, and not again when the wall comes back from the List
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'try list-wall');
    await page.goto(URL);
    const first = await page.evaluate(() => [...document.querySelectorAll('.lw-tile')].filter((t) => getComputedStyle(t).animationName === 'lw-rise').length);
    await wait(page, 2600);
    await page.mouse.move(1, 1);
    const n = await page.evaluate(() => document.querySelectorAll('.lw-tile').length);
    ok(first === n && n > 0, `list-wall: the entrance is there on the first load (${first} of ${n} tiles)`);
    for (let k = 0; k < 2; k++) {
      await page.click('[data-lw-view=list]');
      await wait(page, 700);
      await page.click('[data-lw-view=wall]');
      // read at once: an animation that restarts has its first frame here
      const back = await page.evaluate(() => {
        const t = [...document.querySelectorAll('.lw-tile')];
        return { css: t.filter((x) => getComputedStyle(x).animationName !== 'none').length, running: t.filter((x) => x.getAnimations().some((a) => a.animationName === 'lw-rise')).length, n: t.length, op: Math.min(...t.map((x) => Number(getComputedStyle(x).opacity))) };
      });
      ok(back.css === 0 && back.running === 0 && back.op > 0.99, `list-wall: Wall, List, Wall (round ${k + 1}): no tile's entrance plays again ${JSON.stringify(back)}`);
      await wait(page, 500);
    }
    await ctx.close();
  }
}

// ---------- "Talk to us" in the open bar, and the hash kept for a linked piece ----------
// Task 145. The open piece's bar has a quiet text link to /contact/ beside Visit: in the door's Tab loop, inside the bar, never over
// the piece's room or the chip, at 1440, 900 and 390; it steps with the bar's words. A piece opened from a link (/lab/#bdl-010)
// keeps its hash in the bar while it is open (replaceState), a step updates it, and closing clears it, so one Back still leaves
// /lab/; an edit of the hash to another listed piece opens that piece, and to anything else closes the open one.
{
  const talkState = (page) => page.evaluate(() => {
    const talk = document.querySelector('.lw-bar [data-lw=talk]');
    const visit = document.querySelector('.lw-bar [data-lw=visit]');
    const door = document.querySelector('.lw-door');
    const tile = document.querySelector('.lw-tile.lw-open');
    if (!talk || !tile) return null;
    const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const px = (n) => parseFloat(door.style.getPropertyValue(n));
    const face = box(tile.querySelector('.lw-face'));
    const dw = door.clientWidth;
    const content = { l: px('--lw-in-left'), t: face.t + px('--lw-in-top'), r: dw - px('--lw-in-right'), b: face.b - px('--lw-in-bottom') };
    const ts = getComputedStyle(talk), vs = getComputedStyle(visit);
    return {
      text: talk.textContent.trim(), href: talk.getAttribute('href'), inActs: !!talk.closest('.lw-acts'), inBar: !!talk.closest('[data-lw=bar]'),
      rect: box(talk), bar: box(document.querySelector('[data-lw=bar]')), chip: box(document.querySelector('[data-lw=chip]')), content,
      vw: innerWidth, vh: innerHeight, size: ts.fontSize, visitSize: vs.fontSize, bg: ts.backgroundColor, deco: ts.textDecorationLine,
      op: Number(getComputedStyle(talk.closest('.lw-acts')).opacity), h: talk.getBoundingClientRect().height, color: ts.color, linkColor: (() => { const probe = document.createElement('span'); probe.style.color = 'var(--link)'; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; })(), thick: ts.textDecorationThickness, offset: ts.textUnderlineOffset,
    };
  });
  const hitsBox = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

  for (const [w, h, touch] of [[1440, 900, false], [1180, 800, false], [900, 700, false], [390, 844, true]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch });
    const page = await ctx.newPage();
    watch(page, `talk ${w}`);
    await settle(page);
    const rows = await data(page);
    const bad = [];
    for (const e of [rows.find((r) => r.id === 'bdl-010') ?? rows[0], rows[rows.length - 1]]) {
      const c = await center(page, labelOf(e));
      if (touch) await page.touchscreen.tap(c.x, c.y);
      else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
      await wait(page, 2200);
      const st = await talkState(page);
      if (!st) { bad.push(`${e.id}: no open piece or no link`); continue; }
      const why = [];
      if (st.text !== 'Talk to us') why.push(`reads "${st.text}"`);
      if (st.href !== '/contact/') why.push(`href ${st.href}`);
      if (!st.inActs || !st.inBar) why.push('not in the bar actions');
      if (st.op < 0.99) why.push(`faded (${st.op})`);
      if (st.size !== st.visitSize) why.push(`size ${st.size} vs Visit ${st.visitSize}`);
      if (st.bg !== 'rgba(0, 0, 0, 0)') why.push(`filled (${st.bg})`);
      const r = st.rect;
      if (r.l < -1 || r.t < -1 || r.r > st.vw + 1 || r.b > st.vh + 1) why.push('outside the window');
      if (r.l < st.bar.l - 1 || r.r > st.bar.r + 1 || r.t < st.bar.t - 1 || r.b > st.bar.b + 1) why.push('outside the bar');
      if (hitsBox(r, st.chip)) why.push('over the chip');
      if (hitsBox(r, st.content)) why.push('over the piece room');
      if (st.h < 44 - 0.5) why.push(`only ${st.h}px tall`);
      if (st.deco !== 'underline') why.push(`not underlined at rest (${st.deco})`);
      if (st.color !== st.linkColor) why.push(`colour ${st.color}, the link colour is ${st.linkColor}`);
      if (st.thick !== '1px') why.push(`underline ${st.thick}`);
      if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
      if (e === rows[0] || e.id === 'bdl-010') await shot(page, `talk-${w}`);
      await page.keyboard.press('Escape');
      await wait(page, 1300);
      if (!touch) await page.mouse.move(1, 1);
      await wait(page, 200);
    }
    ok(bad.length === 0, `talk ${w}x${h}: "Talk to us" is in the bar, links to /contact/, reads as a link at rest (underlined, the link colour), is 44px tall, is quieter than Visit, and covers neither the piece room nor the chip${bad.length ? ': ' + bad.join('; ') : ''}`);
    await ctx.close();
  }

  { // the Tab loop, and the words stepping with the piece
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'talk tab');
    await settle(page);
    const rows = await data(page);
    const c = await center(page, labelOf(rows[0]));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, 2200);
    const seq = [];
    let decoAtTalk = null;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => { const a = document.activeElement; return { n: a?.getAttribute('data-lw') ?? a?.tagName ?? null, deco: a ? getComputedStyle(a).textDecorationLine : '' }; });
      seq.push(at.n);
      if (at.n === 'talk') decoAtTalk = at.deco;
    }
    const t = seq.indexOf('talk');
    ok(t >= 0 && seq[t + 1] === 'back' && seq.slice(t + 1).includes('talk'), `talk tab: Tab reaches "Talk to us" and wraps from it to Back, the loop never leaves the door (${seq.join(' > ')})`);
    ok(decoAtTalk === 'underline', `talk tab: focus shows it underlined (${decoAtTalk})`);
    // a step: the bar's actions (Talk to us among them) fade out and in with the other words, never showing mid-change
    await page.evaluate(() => {
      const acts = document.querySelector('.lw-acts');
      const talk = document.querySelector('[data-lw=talk]');
      window.__talk = { min: 1, hrefs: new Set(), on: true };
      const tick = () => {
        if (!window.__talk.on) return;
        window.__talk.min = Math.min(window.__talk.min, Number(getComputedStyle(acts).opacity));
        window.__talk.hrefs.add(talk.getAttribute('href'));
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.keyboard.press('ArrowRight');
    await wait(page, 1200);
    const sw = await page.evaluate(() => { window.__talk.on = false; return { min: window.__talk.min, hrefs: [...window.__talk.hrefs] }; });
    ok(sw.min < 0.05 && sw.hrefs.length === 1 && sw.hrefs[0] === '/contact/', `talk step: the actions (with Talk to us) go out of sight before the words change, and the link never changes (${JSON.stringify(sw)})`);
    await ctx.close();
  }

  { // a cold load of a link keeps its hash while the piece is open; one Back after closing leaves /lab/
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'hash kept');
    const away = BASE + '/about/';
    const here = () => page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, hist: history.length, locked: document.documentElement.classList.contains('lw-locked') }));
    await page.goto(away);
    await wait(page, 600);
    await page.goto(URL);
    await wait(page, 1500);
    const rows = await data(page);
    const a = rows.find((r) => r.id === 'bdl-010') ?? rows[2];
    await page.goto(away);
    await wait(page, 600);
    const h0 = await page.evaluate(() => history.length);
    await page.goto(`${URL}#${a.id}`);
    await wait(page, 2600);
    let s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id && s.locked && s.hist === h0 + 1, `hash kept: a cold load of #${a.id} opens it with the hash still in the bar, one entry for the load ${JSON.stringify(s)}`);
    await page.keyboard.press('ArrowRight');
    await wait(page, 1500);
    s = await here();
    const b = rows[(rows.findIndex((r) => r.id === a.id) + 1) % rows.length];
    ok(s.cur === labelOf(b) && s.hash === '#' + b.id && s.hist === h0 + 1, `hash kept: a step puts the next piece's hash in the bar, no new entry ${JSON.stringify(s)}`);
    await shot(page, 'hash-kept-step');
    await page.keyboard.press('Escape');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.hash === '' && s.path === '/lab/' && s.hist === h0 + 1 && !s.locked, `hash kept: closing clears the hash, on the same entry ${JSON.stringify(s)}`);
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `hash kept: one Back after closing leaves /lab/ (${page.url()})`);

    // a piece opened from the wall still pushes, and closes as before
    await page.goto(URL);
    await wait(page, 2400);
    const h1 = await page.evaluate(() => history.length);
    const c = await center(page, labelOf(a));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, 2000);
    s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id && s.hist === h1 + 1, `hash kept: a wall open still pushes its entry ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.hash === '' && s.hist === h1 + 1, `hash kept: and closes back to the wall's own entry ${JSON.stringify(s)}`);

    // an edit of the hash: to another listed piece (it opens), to nothing here (it closes)
    await page.goto(away);
    await wait(page, 600);
    await page.goto(`${URL}#${a.id}`);
    await wait(page, 2600);
    const other = rows.find((r) => r.id === 'bdl-012' && r.id !== a.id) ?? rows[rows.length - 1];
    await page.evaluate((id) => { location.hash = id; }, other.id);
    await wait(page, 1800);
    s = await here();
    ok(s.cur === labelOf(other) && s.hash === '#' + other.id && s.locked, `hash kept: editing the hash to #${other.id} while open opens that piece ${JSON.stringify(s)}`);
    await shot(page, 'hash-kept-edit');
    await page.evaluate(() => { location.hash = 'nope'; });
    await wait(page, 1600);
    s = await here();
    ok(s.cur === null && !s.locked, `hash kept: editing it to a hash that names nothing here closes the piece ${JSON.stringify(s)}`);
    await page.evaluate(() => { location.hash = ''; });
    await wait(page, 600);
    // with nothing open, an edit to a listed piece opens it, and the button closes it back
    await page.evaluate((id) => { location.hash = id; }, a.id);
    await wait(page, 2000);
    s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id, `hash kept: with nothing open, editing the hash to #${a.id} opens it ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    s = await here();
    ok(s.cur === null && s.hash === '' && !s.locked, `hash kept: and Esc closes it, the hash gone ${JSON.stringify(s)}`);
    await ctx.close();
  }

  // Back onto a link's own entry (after an edit and a close) reopens the piece, but Esc must close it on /lab/, never leave the page
  for (const edit of ['bdl-012', 'nope']) {
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'hash kept back');
    const away = BASE + '/about/';
    await page.goto(away);
    await wait(page, 600);
    await page.goto(`${URL}#bdl-010`);
    await wait(page, 2600);
    await page.evaluate((h) => { location.hash = h; }, edit);
    await wait(page, 1800);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    await page.goBack();
    await wait(page, 2200);
    let s = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null }));
    ok(s.path === '/lab/' && s.hash === '#bdl-010' && s.cur !== null, `hash kept: link, edit to #${edit}, Esc, Back reopens the linked piece on /lab/ ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    s = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null }));
    ok(s.path === '/lab/' && s.hash === '' && s.cur === null, `hash kept: and Esc closes it on /lab/, the page is not left (edit #${edit}) ${JSON.stringify(s)}`);
    await ctx.close();
  }
}

// ---------- head and controls (task 142) ----------
// The wall has a visible headline ("The Lab") and its sentence, one quiet text row for Wall / List beside the hint, no filter on the
// wall, and no tracked capitals in the wall's words or the open piece's. The open piece's meta line ends with the BDL number.
{
  const words = (page) => page.evaluate(() => {
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const sty = (sel, found) => { const el = found || document.querySelector(sel); if (!el) return null; const s = cs(el); return { sel, tt: s.textTransform, ls: s.letterSpacing, ff: s.fontFamily.split(',')[0].replace(/['"]/g, '').trim(), fs: parseFloat(s.fontSize) }; };
    return [
      sty('.lw-tile .lw-k'), sty('.lw-tile .lw-d'), sty('.lw-tile .lw-o'), sty('.lw-meta'), sty('.lw-count'), sty('.lw-back'), sty('.lw-chip'),
      sty('.lw-visit'), sty('.lw-talk'), ...[...document.querySelectorAll('.lw-toggle button')].map((b) => sty('.lw-toggle button ' + b.textContent.trim(), b)),
    ].filter(Boolean);
  });
  const tracked = (rows) => rows.filter((r) => r.tt === 'uppercase' || r.tt === 'capitalize' || !(r.ls === 'normal' || parseFloat(r.ls) === 0) || !/^Spectral/.test(r.ff)).map((r) => `${r.sel} ${r.tt} ${r.ls} ${r.ff}`);

  for (const [w, h, touch, scheme] of [[1440, 900, false, 'dark'], [1440, 900, false, 'light'], [900, 700, false, 'dark'], [390, 844, true, 'dark'], [360, 780, true, 'dark'], [320, 568, true, 'dark']]) {
    const ctx = await context({ w, h, scheme, touch });
    const page = await ctx.newPage();
    watch(page, `head ${w} ${scheme}`);
    await settle(page);
    const hd = await page.evaluate(() => {
      const h1 = document.querySelector('.lw-h1'), p = document.querySelector('.lab-page > .intro p'), hint = document.querySelector('[data-lw=hint]');
      const tog = document.querySelector('.lw-toggle'), wall = document.querySelector('[data-lw=wall]');
      const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const hs = getComputedStyle(h1);
      const rg = document.createRange(); rg.selectNodeContents(h1);
      const text = rg.getBoundingClientRect();
      const bs = [...tog.querySelectorAll('button')].map((b) => { const s = getComputedStyle(b); return { t: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), bg: s.backgroundColor, bw: s.borderTopWidth, ls: s.letterSpacing, tt: s.textTransform, deco: s.textDecorationLine, ring: s.boxShadow, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }; });
      const intro = document.querySelector('.lab-page > .intro');
      return {
        view: document.documentElement.dataset.labView, h1: { text: h1.textContent.trim(), fs: parseFloat(hs.fontSize), box: box(h1), textR: text.right, textT: text.top, textB: text.bottom, clip: hs.clipPath, pos: hs.position }, p: p.textContent.trim(), pb: box(p),
        introDigits: /\d/.test(intro.textContent), hint: box(hint), tog: box(tog), togBorder: getComputedStyle(tog).borderTopWidth, introBox: box(intro), role: tog.getAttribute('role'), bs, wall: box(wall), sx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const why = [];
    if (hd.view !== 'wall') why.push('view ' + hd.view);
    if (hd.h1.text !== 'The Lab' || hd.h1.box.w < 80 || hd.h1.box.h < 30 || hd.h1.clip !== 'none' || hd.h1.pos === 'absolute') why.push('headline not shown ' + JSON.stringify(hd.h1));
    { const want = w >= 1440 ? 48 : w >= 720 ? Math.min(48, Math.max(40, 1.48 * w / 100 + 26.72)) : 36; if (Math.abs(hd.h1.fs - want) > 1) why.push(`headline ${hd.h1.fs}px, wanted about ${want.toFixed(0)}`); }
    if (hd.p !== 'Websites and software, designed and built on the Mississippi Gulf Coast.' || hd.pb.t < hd.h1.box.b - 1) why.push('the sentence is not under the headline');
    if (hd.introDigits) why.push('a count in the head');
    if (hd.role !== 'group' || hd.bs.map((b) => b.t + ':' + b.pressed).join(' ') !== 'Wall:true List:false') why.push('view row ' + JSON.stringify(hd.bs));
    for (const b of hd.bs) {
      if (b.bg !== 'rgba(0, 0, 0, 0)') why.push(`${b.t} filled (${b.bg})`);
      if (!(b.ls === 'normal' || parseFloat(b.ls) === 0) || b.tt !== 'none') why.push(`${b.t} tracked or capitals (${b.ls} ${b.tt})`);
      if (b.h < 44 - 0.5 || b.w < 44 - 0.5) why.push(`${b.t} hit area ${b.w}x${b.h}`);
      if (b.deco.includes('underline')) why.push(`${b.t}: underlined`);
      if ((/rgba\(0, 0, 0, 0\)/.test(b.ring)) === (b.pressed === 'true')) why.push(`${b.t}: the current one is not the only one with a stronger hairline (${b.ring})`);
    }
    // the headline's words end before the switch begins, at every width (the box of the headline is the column's, so the words themselves are measured)
    if (hd.h1.textR > hd.tog.l - 8 && hd.h1.textB > hd.tog.t && hd.h1.textT < hd.tog.b) why.push(`the headline's words (to ${hd.h1.textR.toFixed(0)}) run into the switch (from ${hd.tog.l.toFixed(0)})`);
    if (hd.togBorder !== '1px') why.push(`the switch has no hairline outline (${hd.togBorder})`);
    // the switch is on the headline's row at the right (one place in both views), the hint has a line of its own under the sentence, the wall right under it
    const rowMid = (hd.tog.t + hd.tog.b) / 2, h1Mid = (hd.h1.box.t + hd.h1.box.b) / 2;
    if (Math.abs(rowMid - h1Mid) > 8) why.push(`the switch is not on the headline's row (${rowMid.toFixed(0)} vs ${h1Mid.toFixed(0)})`);
    if (Math.abs(hd.tog.r - hd.hint.r) > 1.5) why.push(`the switch is not at the right of the column (${hd.tog.r.toFixed(0)} vs ${hd.hint.r.toFixed(0)})`);
    if (hd.hint.t < hd.pb.b - 1 || Math.abs(hd.hint.l - hd.pb.l) > 1.5) why.push(`the hint is not on its own line under the sentence (${hd.hint.t.toFixed(0)} vs ${hd.pb.b.toFixed(0)})`);
    if (hd.wall.t < hd.hint.b - 1 || hd.wall.t - hd.hint.b > 40) why.push(`the wall is not right under the hint (${hd.wall.t.toFixed(0)} vs ${hd.hint.b.toFixed(0)})`);
    if (hd.sx > 0) why.push('sideways scroll ' + hd.sx);
    ok(why.length === 0, `head ${w}x${h} ${scheme}: headline and sentence shown, the switch outlined on the headline's row, the hint on its own line${why.length ? ': ' + why.join('; ') : ''}`);
    if (scheme === 'dark' || w === 1440) await shot(page, `head-${w}-${scheme}`);

    // tile captions: sentence case in the body face, no tracking
    const cap = tracked((await words(page)).filter((r) => /lw-(k|d|o)\b|toggle/.test(r.sel)));
    ok(cap.length === 0, `caps ${w} ${scheme}: tile captions and the view row are sentence case in Spectral, untracked${cap.length ? ': ' + cap.join('; ') : ''}`);

    // the open piece: the bar, the count pill, Back, the chip, Visit and Talk
    const rows = await data(page);
    const live = rows.find((r) => r.id === 'bdl-010' && r.live) ?? rows.find((r) => r.live);
    const c = await center(page, labelOf(live));
    if (touch) await page.touchscreen.tap(c.x, c.y);
    else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
    await wait(page, 2400);
    const dws = await words(page);
    const bad = tracked(dws.filter((r) => /^\.lw-(meta|count|back|chip|visit|talk)$/.test(r.sel)));
    ok(bad.length === 0 && dws.filter((r) => /^\.lw-(meta|count|back|chip|visit|talk)$/.test(r.sel)).length === 6, `caps ${w} ${scheme}: the open bar's meta line, the count pill, Back, the chip, Visit and Talk are sentence case in Spectral, untracked${bad.length ? ': ' + bad.join('; ') : ''}`);
    const meta = await page.evaluate(() => {
      const m = document.querySelector('[data-lw=meta]'), id = m.querySelector('.lw-id'), hint = document.querySelector('[data-lw=hint]');
      return { text: m.textContent, last: m.lastElementChild === id && m.lastChild === id, id: id ? id.textContent : null, color: getComputedStyle(m).color, idColor: id ? getComputedStyle(id).color : null, keys: getComputedStyle(document.querySelector('.lw-keys')).color, hintColor: getComputedStyle(hint).color };
    });
    // on a phone the piece's place leads the line ("1 of 12 · "); off a phone nothing does
    const lead = /^\d+ of \d+ · /.test(meta.text);
    ok(meta.text.endsWith(live.designation) && meta.id === live.designation && meta.last && lead === touch && meta.text.replace(/^\d+ of \d+ · /, '').startsWith(live.kindLabel + ' · ' + live.month),
      `meta ${w} ${scheme}: the BDL number ends the line, after the kind and the month${touch ? ', and the place leads it' : ''}: ${meta.text}`);
    ok(meta.color === meta.idColor && meta.color === meta.hintColor, `meta ${w} ${scheme}: the whole line, the number included, is in the muted colour (${meta.color} / ${meta.idColor} / ${meta.hintColor})`);
    if (w === 1440 && scheme === 'dark') await shot(page, 'caps-open-1440');
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await ctx.close();
  }

  { // one head for both views: the headline, its sentence and the switch have the same boxes and sizes in Wall and in List, at every width, and switching moves none of them
    for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [900, 1100, false], [390, 844, true], [320, 568, true]]) {
      const ctx = await context({ w, h, scheme: 'dark', touch });
      const page = await ctx.newPage();
      watch(page, `one head ${w}`);
      await settle(page);
      const read = () => page.evaluate(() => {
        const bx = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10); };
        const h1 = document.querySelector('.lw-h1'), p = document.querySelector('.lab-page > .intro p'), tog = document.querySelector('.lw-toggle');
        return { view: document.documentElement.dataset.labView, h1: bx(h1), h1fs: getComputedStyle(h1).fontSize, p: bx(p), pfs: getComputedStyle(p).fontSize, tog: bx(tog), btns: [...tog.querySelectorAll('button')].map(bx) };
      });
      const wallV = await read();
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      const listV = await read();
      await shot(page, `one-head-${w}-list`);
      await page.click('[data-lw-view=wall]');
      await wait(page, 900);
      const again = await read();
      const same = (a, b) => JSON.stringify([a.h1, a.h1fs, a.p, a.pfs, a.tog, a.btns]) === JSON.stringify([b.h1, b.h1fs, b.p, b.pfs, b.tog, b.btns]);
      ok(wallV.view === 'wall' && listV.view === 'list' && same(wallV, listV) && same(wallV, again), `one head ${w}x${h}: the headline (${wallV.h1fs}), the sentence (${wallV.pfs}) and the switch (${wallV.tog.join(' x ')}) are the same boxes in Wall, List and Wall again${same(wallV, listV) ? '' : ': ' + JSON.stringify([wallV, listV])}`);
      await ctx.close();
    }
  }

  { // the filter is the List's: the wall has none, the List keeps it working (the full pass is in "the filter, in both views")
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark', view: 'list' });
    const page = await ctx.newPage();
    watch(page, 'head list');
    await settle(page);
    const st = await page.evaluate(() => ({ view: document.documentElement.dataset.labView, nav: getComputedStyle(document.querySelector('nav.filter')).display, h1: document.querySelector('.lw-h1').getBoundingClientRect().height, toggle: [...document.querySelectorAll('.lw-toggle button')].map((b) => b.getAttribute('aria-pressed')).join(' ') }));
    ok(st.view === 'list' && st.nav !== 'none' && st.h1 > 30 && st.toggle === 'false true', 'head: the List shows its headline, its filter and the view row with List current ' + JSON.stringify(st));
    await shot(page, 'head-list-1440');
    await page.click('[data-lw-view=wall]');
    await wait(page, 1200);
    const nav = await page.evaluate(() => getComputedStyle(document.querySelector('nav.filter')).display);
    ok(nav === 'none', 'head: back on the wall the filter is gone again');
    await ctx.close();
  }
}

// ---------- arriving from a link (fix pass) ----------
// A piece opened from a shared link (or a pointer) shows no focus ring on Back before the visitor's first key; one opened from the
// keyboard keeps it. Closing a piece that a link opened leaves a phone visitor at the top of the wall.
{
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch });
    const page = await ctx.newPage();
    watch(page, `arrival ${w}`);
    await page.goto(URL + '#bdl-010');
    await wait(page, 3000);
    const ring = () => page.evaluate(() => { const b = document.querySelector('[data-lw=back]'); const cs = getComputedStyle(b); return { focused: document.activeElement === b, outline: cs.outlineStyle, w: cs.outlineWidth, open: !!document.querySelector('.lw-tile.lw-open') }; });
    let r = await ring();
    ok(r.open && r.focused && r.outline === 'none', `arrival ${w}: a cold load of a link opens the piece with Back focused and no ring on it (${JSON.stringify(r)})`);
    await page.keyboard.press('Tab');
    await wait(page, 200);
    const after = await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { n: a.getAttribute('data-lw'), outline: cs.outlineStyle }; });
    ok(after.outline === 'solid', `arrival ${w}: the first key brings the ring back on what Tab reaches (${JSON.stringify(after)})`);
    await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    const sy = await page.evaluate(() => ({ y: scrollY, hash: location.hash }));
    ok(sy.hash === '' && (w > 500 ? true : sy.y === 0), `arrival ${w}: closed, the hash is gone${w > 500 ? '' : ' and a phone visitor is at the top of the wall (' + sy.y + ')'}`);
    await ctx.close();
  }
  { // a piece opened from the keyboard keeps the ring on Back
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'arrival keyboard');
    await settle(page);
    await page.evaluate(() => document.querySelector('.lw-tile').focus());
    await page.keyboard.press('Enter');
    await wait(page, 2200);
    const r = await page.evaluate(() => { const b = document.querySelector('[data-lw=back]'); const cs = getComputedStyle(b); return { focused: document.activeElement === b, outline: cs.outlineStyle, fv: b.matches(':focus-visible') }; });
    ok(r.focused && r.fv && r.outline === 'solid', `arrival keyboard: a piece opened with Enter keeps the ring on Back (${JSON.stringify(r)})`);
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await ctx.close();
  }
}

// ---------- the phone (task 144) ----------
// The phone map hangs the featured pieces, and the large and medium ones, full width and the small ones two to a row (the hang, #152),
// and the first paint (the inline script, reserve.ts) hangs the same boxes the engine does. The open piece's Back, counter and arrows are
// one thumb bar at the foot of the window with a peek of the next piece under them: every target 44px, inside the window, under the
// words' card and so under the piece room and the chip; the peek names the next piece and a tap on it steps there. The site header on
// /lab/ is one line under 480px and every other page's is as it was.
{
  const LEADS = ['bdl-010', 'bdl-014', 'bdl-005']; // the featured row (12-03-26, #152): full width on the phone
  const hitsBox = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const tileBoxes = (page, sel) => page.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(sel)].map((t) => [t.getAttribute('data-lw-id') || t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]])), sel);

  for (const [w, h] of [[390, 844], [360, 780]]) {
    { // the first paint equals the mounted wall, and the hang is the lead pieces full width with the rest two-up
      const own = [];
      const ctx = await context({ w, h, scheme: 'dark', touch: true });
      const page = await ctx.newPage();
      watch(page, `phone hang ${w}`, own);
      let release;
      const gate = new Promise((r) => (release = r));
      await page.route(ALL_JS, async (route) => { await gate; await route.continue(); });
      await page.goto(URL, { waitUntil: 'commit' });
      await page.waitForSelector('.lw-tile[data-lw-id]', { state: 'attached' });
      await wait(page, 700);
      const reserved = await tileBoxes(page, '.lw-tile[data-lw-id]');
      const wallH0 = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetHeight);
      release();
      await untilLive(page);
      await wait(page, 1500);
      const mounted = await tileBoxes(page, '.lw-tile');
      const wallH1 = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetHeight);
      const rows = await data(page);
      // both are keyed differently (the first by id, the engine's by caption), so match through the data
      const titleOf = Object.fromEntries(rows.map((e) => [e.id, 'Open ' + e.title]));
      let worst = 0;
      for (const e of rows) {
        const a = reserved[e.id], b = mounted[e.id] || mounted[titleOf[e.id]];
        if (!a || !b) { worst = Infinity; continue; }
        for (let i = 0; i < 4; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
      }
      ok(Object.keys(reserved).length === rows.length && worst <= 1 && Math.abs(wallH0 - wallH1) <= 1, `phone ${w}: the first paint's tiles are where the engine puts them (worst ${worst}px over ${rows.length} tiles; the wall ${wallH0} to ${wallH1})`);
      const wallW = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetWidth);
      // which pieces span the width is the hang's call (src/lib/lab-wall/hang.ts): the featured, large and medium pieces, and a
      // small one that has no partner; the page carries the map it made
      const phoneMap = await page.evaluate(() => JSON.parse(document.querySelector('[data-lw=hang]').textContent).phone);
      const why = [];
      for (const e of rows) {
        const b = mounted[e.id] || mounted[titleOf[e.id]];
        const full = Math.abs(b[2] - (wallW - 12)) <= 1;
        const wide = phoneMap.cells[e.id] && phoneMap.cells[e.id][2] === phoneMap.cols;
        if (wide && !full) why.push(`${e.id} (full width in the hang) is ${b[2]}px of ${wallW}`);
        if (!wide && b[2] > wallW / 2) why.push(`${e.id} (half a row in the hang) is ${b[2]}px of ${wallW}`);
      }
      ok(why.length === 0 && LEADS.every((id) => phoneMap.cells[id]?.[2] === phoneMap.cols), `phone ${w}: the pieces the hang spans across the phone are full width (the Portal and the featured among them) and every other piece is half a row${why.length ? ': ' + why.join('; ') : ''}`);
      ok(own.length === 0 || own.every((x) => !/pageerror/.test(x)), `phone ${w}: no page error while the engine arrives`);
      await ctx.close();
    }

    { // the thumb bar, on every piece: one row, inside the window, 44px, under the card, the peek is Next and names the next piece in the phone wall's order, the counter leads the card's meta line
      const ctx = await context({ w, h, scheme: 'dark', touch: true });
      const page = await ctx.newPage();
      watch(page, `thumb ${w}`);
      await settle(page);
      const rows = await phoneOrder(page);
      const read = () => page.evaluate(() => {
        const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const door = document.querySelector('.lw-door');
        const tile = document.querySelector('.lw-tile.lw-open');
        if (!tile) return null;
        const px = (n) => parseFloat(door.style.getPropertyValue(n));
        const face = box(tile.querySelector('.lw-face'));
        const peek = document.querySelector('[data-lw=peek]');
        const pic = document.querySelector('[data-lw=peek-pic]');
        const ctl = {};
        for (const k of ['back', 'prev', 'peek']) ctl[k] = box(document.querySelector(`[data-lw=${k}]`));
        return {
          nextDisplay: getComputedStyle(document.querySelector('[data-lw=next]')).display, pillDisplay: getComputedStyle(document.querySelector('.lw-count')).display, meta: document.querySelector('[data-lw=meta]').textContent,
          backLines: Math.round(document.querySelector('[data-lw=back] span').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('[data-lw=back] span')).lineHeight)),
          ctl, thumb: box(document.querySelector('[data-lw=thumb]')), bar: box(document.querySelector('[data-lw=bar]')), chip: box(document.querySelector('[data-lw=chip]')), face,
          content: { l: px('--lw-in-left'), t: face.t + px('--lw-in-top'), r: door.clientWidth - px('--lw-in-right'), b: face.b - px('--lw-in-bottom') },
          vw: innerWidth, vh: innerHeight, now: tile.getAttribute('aria-label'), counter: document.querySelector('[data-lw=count]').textContent,
          peekTitle: document.querySelector('[data-lw=peek-title]').textContent, peekLabel: peek.getAttribute('aria-label'), peekVisible: getComputedStyle(peek).display !== 'none',
          pic: { h: pic.getBoundingClientRect().height, loaded: pic.complete && pic.naturalWidth > 0, src: pic.getAttribute('src') },
          pe: getComputedStyle(peek).pointerEvents,
        };
      });
      const c0 = await center(page, labelOf(rows[0]));
      await page.touchscreen.tap(c0.x, c0.y);
      await wait(page, 2200);
      const bad = [];
      for (let i = 0; i < rows.length; i++) {
        const st = await read();
        if (!st) { bad.push(`step ${i}: nothing open`); break; }
        const e = rows[i];
        const next = rows[(i + 1) % rows.length];
        if (st.now !== labelOf(e)) bad.push(`step ${i}: open is ${st.now}, wanted ${labelOf(e)}`);
        const why = [];
        for (const [k, r] of Object.entries(st.ctl)) {
          if (r.l < -0.5 || r.t < -0.5 || r.r > st.vw + 0.5 || r.b > st.vh + 0.5) why.push(`${k} outside the window`);
          if (r.h < 44 - 0.5) why.push(`${k} ${r.h.toFixed(1)}px tall`);
          if ((k === 'prev' || k === 'back') && r.w < 44 - 0.5) why.push(`${k} ${r.w.toFixed(1)}px wide`);
          if (k === 'peek' && r.w < 100) why.push(`the peek is only ${r.w.toFixed(0)}px wide`);
          if (hitsBox(r, st.content) || hitsBox(r, st.chip) || hitsBox(r, st.bar)) why.push(`${k} over the room, the chip or the card`);
          if (r.t < st.bar.b - 0.5) why.push(`${k} is not under the card`);
        }
        if (st.bar.t < st.face.b - 0.5 || st.face.b > st.thumb.t) why.push('the card or the bar reaches into the piece');
        { const tops = Object.values(st.ctl).map((r) => r.t); if (Math.max(...tops) - Math.min(...tops) > 1.5 || st.thumb.h > 62) why.push(`the bar is not one row (tops ${tops.map((n) => n.toFixed(0)).join(' ')}, ${st.thumb.h.toFixed(0)}px tall)`); }
        if (st.nextDisplay !== 'none' || st.pillDisplay !== 'none') why.push(`the next arrow (${st.nextDisplay}) or the pill (${st.pillDisplay}) is still in the bar`);
        if (st.backLines !== 1) why.push(`Back wraps to ${st.backLines} lines`);
        if (!st.meta.startsWith(`${i + 1} of ${rows.length} · `)) why.push(`the meta line is "${st.meta}", wanted it to open "${i + 1} of ${rows.length}"`);
        if (!st.peekVisible || st.peekTitle !== next.title) why.push(`peek says "${st.peekTitle}", the next is "${next.title}"`);
        if (!st.peekLabel || !st.peekLabel.endsWith(next.title)) why.push(`peek label "${st.peekLabel}"`);
        if (st.pic.h < 30 || !st.pic.loaded || !st.pic.src) why.push(`peek picture ${st.pic.h}px tall, src ${st.pic.src}`);
        if (!/^\d+ of \d+$/.test(st.counter)) why.push(`counter "${st.counter}"`);
        if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
        if (i === 0 || e.id === 'bdl-006' || e.id === 'bdl-012') await shot(page, `thumb-${w}-${e.id}`);
        if (i < rows.length - 1) {
          // a tap on the peek steps to the piece it names (the last step, from the end of the list, goes the other way round, checked below)
          const p = st.ctl.peek;
          await page.touchscreen.tap((p.l + p.r) / 2, (p.t + p.b) / 2);
          await wait(page, 1500);
        }
      }
      ok(bad.length === 0, `thumb bar ${w}x${h}: on all ${rows.length} pieces the bar is one row (Back, previous, the peek as Next), 44px, in the window, under the words' card (clear of the room and the chip), the counter leads the meta line, and a tap on the peek steps to the piece it names in the phone wall's order${bad.length ? ': ' + bad.join('; ') : ''}`);
      { // the peek of the last piece is the first, and a tap wraps; the arrows and Back still work from the bar
        const last = await read();
        const p = last.ctl.peek;
        await page.touchscreen.tap((p.l + p.r) / 2, (p.t + p.b) / 2);
        await wait(page, 1500);
        let st = await read();
        ok(st.now === labelOf(rows[0]) && st.counter === `1 of ${rows.length}` && st.meta.startsWith(`1 of ${rows.length} · `), `thumb bar ${w}: the peek of the last piece is the top tile, which reads "1 of ${rows.length}", and a tap wraps (${st.now} ${st.counter})`);
        const n = st.ctl.peek;
        await page.touchscreen.tap((n.l + n.r) / 2, (n.t + n.b) / 2);
        await wait(page, 1500);
        st = await read();
        ok(st.now === labelOf(rows[1]), `thumb bar ${w}: the peek is Next and steps (${st.now})`);
        const pv = st.ctl.prev;
        await page.touchscreen.tap((pv.l + pv.r) / 2, (pv.t + pv.b) / 2);
        await wait(page, 1500);
        st = await read();
        ok(st.now === labelOf(rows[0]), `thumb bar ${w}: the previous arrow steps back (${st.now})`);
        const b = st.ctl.back;
        await page.touchscreen.tap((b.l + b.r) / 2, (b.t + b.b) / 2);
        await wait(page, 1500);
        const s2 = await state(page);
        ok(s2.cur === null && !s2.locked, `thumb bar ${w}: Back in the bar closes the piece (${s2.cur})`);
      }
      await ctx.close();
    }
  }

  { // a short window (an iPhone SE on its side, a 568px-tall phone): the bar is still one row (or, on its side, Back and the arrows sit in the card's right column), the piece keeps a face, and the chip stays on it, clear of the card and of the Portal's own words
    for (const [w, h] of [[667, 375], [640, 360], [375, 548], [320, 568]]) {
      const ctx = await context({ w, h, scheme: 'dark', touch: true });
      const page = await ctx.newPage();
      watch(page, `short ${w}x${h}`);
      await settle(page);
      const rows = await phoneOrder(page);
      const side = w > h;
      // the top tile (the Portal) is taller than a window on its side: its top is brought to the window's top and it is tapped just under it
      await page.evaluate((label) => { [...document.querySelectorAll('.lw-tile')].find((x) => x.getAttribute('aria-label') === label).scrollIntoView({ block: 'start', behavior: 'instant' }); }, labelOf(rows[0]));
      await wait(page, 300);
      await page.touchscreen.tap(w / 2, 70);
      await wait(page, 2200);
      const bad = [];
      let minFace = Infinity;
      for (let i = 0; i < rows.length; i++) {
        const st = await page.evaluate(() => {
          const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
          const tile = document.querySelector('.lw-tile.lw-open');
          if (!tile) return null;
          const ctl = {};
          for (const k of ['back', 'prev']) ctl[k] = box(document.querySelector(`[data-lw=${k}]`));
          if (getComputedStyle(document.querySelector('[data-lw=next]')).display !== 'none') ctl.next = box(document.querySelector('[data-lw=next]'));
          if (getComputedStyle(document.querySelector('[data-lw=peek]')).display !== 'none') ctl.peek = box(document.querySelector('[data-lw=peek]'));
          const cv = tile.querySelector('canvas'), kr = document.querySelector('[data-lw=chip]').getBoundingClientRect();
          let dark = null;
          if (cv && cv.width > 1) {
            const cr = cv.getBoundingClientRect(), k = cv.width / cr.width;
            const x0 = Math.max(0, Math.floor((kr.left - cr.left) * k)), y0 = Math.max(0, Math.floor((kr.top - cr.top) * k)), x1 = Math.min(cv.width, Math.ceil((kr.right - cr.left) * k)), y1 = Math.min(cv.height, Math.ceil((kr.bottom - cr.top) * k));
            dark = 0;
            if (x1 > x0 && y1 > y0) { const d = cv.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 50 && d[i + 1] < 50 && d[i + 2] < 50 && d[i + 3] > 200) dark++; }
          }
          return { dark, acts: box(document.querySelector('.lw-acts')), sum: box(document.querySelector('[data-lw=sum]')), backLines: Math.round(document.querySelector('[data-lw=back] span').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('[data-lw=back] span')).lineHeight)), now: tile.getAttribute('aria-label'), face: box(tile.querySelector('.lw-face')), bar: box(document.querySelector('[data-lw=bar]')), thumb: box(document.querySelector('[data-lw=thumb]')), chip: box(document.querySelector('[data-lw=chip]')), ctl, peek: getComputedStyle(document.querySelector('[data-lw=peek]')).display, vw: innerWidth, vh: innerHeight };
        });
        if (!st) { bad.push(`step ${i}: nothing open`); break; }
        const why = [];
        minFace = Math.min(minFace, st.face.h);
        if (st.face.h < 100) why.push(`the face is ${st.face.h.toFixed(0)}px tall`);
        if (st.chip.t < st.face.t - 0.5 || st.chip.b > st.face.b + 0.5) why.push(`the chip (${st.chip.t.toFixed(0)}-${st.chip.b.toFixed(0)}) is outside the face (${st.face.t.toFixed(0)}-${st.face.b.toFixed(0)})`);
        if (hitsBox(st.chip, st.bar)) why.push('the chip is over the card');
        if (st.bar.t < st.face.b - 0.5 || st.face.b > st.thumb.t) why.push('the card or the bar reaches into the piece');
        for (const [k, r] of Object.entries(st.ctl)) {
          if (r.l < -0.5 || r.t < -0.5 || r.r > st.vw + 0.5 || r.b > st.vh + 0.5) why.push(`${k} outside the window`);
          if (r.h < 43.5 || r.w < 43.5) why.push(`${k} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`);
        }
        if (side) {
          // on its side: no bar, Back and the arrows in the card's right column under Visit and Talk to us
          if (st.peek !== 'none' || !st.ctl.next) why.push('the peek is there, or the next arrow is not');
          for (const [k, r] of Object.entries(st.ctl)) if (r.l < st.bar.l - 0.5 || r.r > st.bar.r + 0.5 || r.t < st.bar.t - 0.5 || r.b > st.bar.b + 0.5) why.push(`${k} is outside the card`);
          // Back is in the last row of the card, below Visit and Talk to us and under them (their columns overlap), and the summary above it has the card's whole width
          if (st.ctl.back.t < st.acts.b - 1 || st.ctl.back.l > st.acts.r || st.ctl.next.r < st.acts.l) why.push('Back and the arrows are not under Visit and Talk to us');
          if (st.sum.r < st.bar.r - 40) why.push(`the summary is narrowed (to ${st.sum.r.toFixed(0)} of the card's ${st.bar.r.toFixed(0)})`);
          if (st.ctl.back.t < st.sum.b - 1) why.push('Back is over the summary');
        } else {
          if (st.peek === 'none' || !st.ctl.peek || st.ctl.next) why.push('the peek is not the Next button, or the next arrow is still there');
          if (st.thumb.h > 62) why.push(`the bar is ${st.thumb.h.toFixed(0)}px tall`);
        }
        if (st.backLines !== 1) why.push(`Back wraps to ${st.backLines} lines`);
        // the Portal (the top tile on a phone): its chip is clear of the wordmark the piece draws, which a face this short sets low on the card
        if (i === 0 && rows[0].id === 'bdl-010' && st.face.h < 260 && st.dark !== null && st.dark > 12) why.push(`the chip is over the Portal's own words (${st.dark} dark pixels under it)`);
        if (why.length) bad.push(`${rows[i].id}: ${why.join(', ')}`);
        if (i === 0) await shot(page, `short-${w}x${h}`);
        await page.keyboard.press('ArrowRight');
        await wait(page, 1400);
      }
      ok(bad.length === 0, `short window ${w}x${h}: on all ${rows.length} pieces the face keeps at least 100px (least ${minFace.toFixed(0)}), the chip is on the face and clear of the card and of the Portal's wordmark, the bar is one row (or Back and the arrows are in the card's right column), the controls are 44px and in the window${bad.length ? ': ' + bad.join('; ') : ''}`);
      await ctx.close();
    }
  }

  { // the header: on /lab/ under 480px the links are 14px with a 44px hit area each, on one line with the wordmark (which wraps to its two lines) and the switch, and under 360 on a line of their own; every other page's header as it was
    for (const [w, h] of [[390, 844], [360, 780], [320, 568], [479, 800]]) {
      const ctx = await context({ w, h, scheme: 'dark', touch: true });
      const page = await ctx.newPage();
      watch(page, `header ${w}`);
      await page.goto(URL);
      await wait(page, 1800);
      const r = await page.evaluate(() => {
        const bx = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const links = [...document.querySelectorAll('header nav a')];
        const parts = [document.querySelector('header .wordmark'), ...links, document.getElementById('theme-toggle')].map(bx);
        const mid = (p) => (p.t + p.b) / 2;
        return { links: links.map((a) => ({ ...bx(a), fs: parseFloat(getComputedStyle(a).fontSize), text: a.textContent })), parts, spread: Math.max(...parts.map(mid)) - Math.min(...parts.map(mid)), rowSpread: Math.max(...links.map((a) => mid(bx(a)))) - Math.min(...links.map((a) => mid(bx(a)))), right: Math.max(...parts.map((p) => p.r)), hh: document.querySelector('header').getBoundingClientRect().height, sx: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      const why = [];
      for (const l of r.links) {
        if (l.h < 43.5 || l.w < 43.5) why.push(`${l.text} hit area ${l.w.toFixed(0)}x${l.h.toFixed(0)}`);
        if (l.fs < 14) why.push(`${l.text} is ${l.fs}px type`);
        if (l.l < -0.5 || l.r > w + 0.5) why.push(`${l.text} outside the window`);
      }
      if (r.rowSpread > 2) why.push(`the links are not in one row (${r.rowSpread.toFixed(1)}px apart)`);
      if (w >= 360 && r.spread > 12) why.push(`the wordmark, the links and the switch are not on one line (${r.spread.toFixed(1)}px)`);
      if (r.right > w + 0.5 || r.sx > 0) why.push(`outside the window (right ${r.right.toFixed(0)}, sideways ${r.sx})`);
      ok(why.length === 0, `header /lab/ ${w}: four 14px links with 44px hit areas, ${w >= 360 ? 'on one line with the wordmark and the switch' : 'on a line of their own'}, inside the window (header ${r.hh.toFixed(0)}px)${why.length ? ': ' + why.join('; ') : ''}`);
      if (w !== 479) await shot(page, `header-lab-${w}`);
      await ctx.close();
    }
    const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, 'header other pages');
    const seen = [];
    for (const path of ['/', '/about/', '/lab/experiments/']) {
      await page.goto(BASE + path);
      await wait(page, 1200);
      seen.push(await page.evaluate((path) => ({ path, hh: Math.round(document.querySelector('header').getBoundingClientRect().height), first: getComputedStyle(document.querySelector('header .wordmark .wm-line')).display, nav: getComputedStyle(document.querySelector('header nav')).display, sheet: [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => /data-zone="lab"\] header|data-zone=lab\] header/.test(r.cssText)); } catch (e) { return false; } }) }), path));
    }
    ok(seen.every((x) => x.first === 'block' && x.nav === 'grid' && x.hh > 90 && !x.sheet), `header other pages at 390: still the two-line wordmark and the two-by-two links, and the one-line rule is not on them ${JSON.stringify(seen)}`);
    await ctx.close();
  }
}

if (errs.length) {
  for (const e of errs) console.log('FAIL console', e);
  fails += errs.length;
} else console.log('ok   no console errors');
console.log(fails ? `${fails} FAILED` : 'ALL OK');
await browser.close();
process.exit(fails ? 1 : 0);
