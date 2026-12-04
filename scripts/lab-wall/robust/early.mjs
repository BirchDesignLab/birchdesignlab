// early: a click, key or tap before the engine arrives is not lost
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/early.mjs).
import { URL, ok, wait, watch, context, ALL_JS, ENGINE_JS, untilLive, finish } from './lib.mjs';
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

await finish();
