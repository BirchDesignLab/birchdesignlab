// early: a click, key or tap on a framed tile before the engine arrives goes to the piece
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/early.mjs).
import { URL, ok, wait, watch, context, data, bare, ALL_JS, untilLive, finish } from './lib.mjs';
// ---------- a click before the engine arrives is not lost ----------
// The first paint hangs framed, captioned tiles, and each live one is already a real link, so a click, tap or Enter on one
// before any script is here is the browser's own: it goes to the piece, and nothing is remembered for the engine to replay.
{
  const own = [];
  const held = async ({ w = 1440, h = 900, touch = false, tag }) => {
    const ctx = await context({ w, h, scheme: 'dark', touch });
    const page = await ctx.newPage();
    watch(page, tag, own);
    let release;
    const gate = new Promise((r) => (release = r));
    // a page that has gone on to a piece may no longer be there to continue the request: that is not a failure of the wall
    await page.route(ALL_JS, async (route) => { await gate; try { await route.continue(); } catch (e) { /* the page moved on */ } });
    await page.goto(URL, { waitUntil: 'commit' });
    await page.waitForSelector('.lw-tile[data-lw-id]', { state: 'attached' });
    await wait(page, 700);
    return { ctx, page, release };
  };
  const reached = (page, href) => page.waitForURL((u) => bare(u.pathname) === bare(href), { waitUntil: 'commit', timeout: 15000 }).then(() => true, () => false);
  /** The framed tiles whose middle is in the window and not covered, with the middle and the link they carry. */
  const framed = (page) => page.evaluate(() => [...document.querySelectorAll('.lw-tile[data-lw-id]')].map((t) => {
    const r = t.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return { id: t.getAttribute('data-lw-id'), href: t.getAttribute('href'), x, y, ok: y > 0 && y < innerHeight && x > 0 && x < innerWidth && !!top && t.contains(top) };
  }).filter((t) => t.ok));

  { // the first paint's tiles are links already
    const h = await held({ tag: 'early links' });
    const rows = await data(h.page);
    const shape = await h.page.evaluate(() => [...document.querySelectorAll('.lw-tile[data-lw-id]')].map((t) => ({ id: t.getAttribute('data-lw-id'), tag: t.tagName, href: t.getAttribute('href'), label: t.getAttribute('aria-label'), role: t.getAttribute('role') })));
    const why = [];
    for (const e of rows) {
      const t = shape.find((x) => x.id === e.id);
      if (!t) why.push(`${e.id} has no framed tile`);
      else if (e.href && (t.tag !== 'A' || t.href !== e.href || t.label !== 'Open ' + e.title || t.role !== null)) why.push(`${e.id}: ${JSON.stringify(t)}`);
      else if (!e.href && (t.tag === 'A' || t.href !== null || t.role !== null || t.label !== null)) why.push(`${e.id} has no page but is not a plain div: ${JSON.stringify(t)}`);
    }
    ok(shape.length === rows.length && why.length === 0, `early links: before any script every framed tile is a link to its piece, or a plain div where there is none (${shape.length} of ${rows.length})${why.length ? ': ' + why.join('; ') : ''}`);
    const tiles = await framed(h.page);
    ok(tiles.length >= 4, `early links: framed tiles are there before any script (${tiles.length} in the window)`);
    h.release();
    await h.ctx.close();
  }
  { // a mouse click on a framed tile goes to its piece with the scripts still held
    const h = await held({ tag: 'early click' });
    const tiles = await framed(h.page);
    const t = tiles[1] ?? tiles[0];
    const there = reached(h.page, t.href);
    await h.page.mouse.click(t.x, t.y);
    ok(await there, `early click: a click on ${t.id} before any script goes to ${t.href} (${h.page.url()})`);
    h.release();
    await h.ctx.close();
  }
  { // Tab to a framed tile and press Enter (Space does nothing on a link)
    const key = 'Enter';
    const h = await held({ tag: 'early key ' + key });
    let id = null;
    let href = null;
    for (let i = 0; i < 40 && !id; i++) {
      await h.page.keyboard.press('Tab');
      const a = await h.page.evaluate(() => ({ id: document.activeElement?.getAttribute('data-lw-id') ?? null, href: document.activeElement?.getAttribute('href') ?? null }));
      id = a.id; href = a.href;
    }
    ok(!!id && !!href, `early ${key}: Tab reaches a framed tile before the engine (${id})`);
    const there = reached(h.page, href);
    await h.page.keyboard.press(key);
    ok(id && (await there), `early ${key}: ${key} on ${id} goes to ${href} before any script (${h.page.url()})`);
    h.release();
    await h.ctx.close();
  }
  { // a tap on a phone
    const h = await held({ w: 390, h: 844, touch: true, tag: 'early tap' });
    const tiles = await framed(h.page);
    ok(tiles.length >= 1, `early tap: a framed tile is in the window at 390 (${tiles.length})`);
    const t = tiles[0];
    const there = reached(h.page, t.href);
    await h.page.touchscreen.tap(t.x, t.y);
    ok(await there, `early tap: a tap on ${t.id} before any script goes to ${t.href} (${h.page.url()})`);
    h.release();
    await h.ctx.close();
  }
  { // a middle click before the engine: the piece opens in a new tab, and the wall that mounts after it has nothing remembered to act on
    const h = await held({ tag: 'early middle click' });
    const rows = await data(h.page);
    const tiles = await framed(h.page);
    const t = tiles[0];
    const [tab] = await Promise.all([h.ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null), h.page.mouse.click(t.x, t.y, { button: 'middle' })]);
    ok(!!tab && (await reached(tab, t.href)), `early middle click: ${t.id} opens ${t.href} in a new tab (${tab ? tab.url() : 'no tab'})`);
    if (tab) await tab.close();
    h.release();
    await untilLive(h.page);
    await wait(h.page, 1500);
    const s = await h.page.evaluate(() => ({ path: location.pathname, hash: location.hash, early: document.querySelector('[data-lw=wall]')?.getAttribute('data-lw-early') ?? null, inert: [...document.querySelectorAll('.lw-tile')].filter((x) => x.inert).length, tiles: document.querySelectorAll('.lw-tile').length, live: !!document.querySelector('[data-lw-live]') }));
    ok(s.live && s.path === '/lab/' && s.hash === '' && s.early === null && s.inert === 0 && s.tiles === rows.length, 'early middle click: the wall is still on /lab/ once the engine mounts, with nothing remembered and nothing inert ' + JSON.stringify(s));
    await h.ctx.close();
  }
  if (own.length) console.log('     (console noise from pages that moved on before their scripts came:', own.length, 'lines)');
}

await finish();
