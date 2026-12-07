// phone: a finger on a phone: a drag scrolls and does not follow a link, the middle tile wakes, a tap on it goes to its piece, the List
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone.mjs).
import { URL, ok, wait, shot, watch, context, data, state, bare, finish } from './lib.mjs';
// ---------- phone ----------
{
  const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, 'phone');
  await page.goto(URL);
  await wait(page, 2600);
  const rows = await data(page);
  const first = await state(page);
  const cdp = await ctx.newCDPSession(page);
  const touch = async (pts) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const p of pts.slice(1)) {
      await wait(page, p[2] || 16);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p[0], y: p[1] }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  ok(first.sx <= 0 && first.blank.length === 0, `phone first view: no sideways scroll (${first.sx}), blank=${first.blank}`);
  const y0 = await page.evaluate(() => scrollY);
  // the drag starts on the wall (the tiles are links): a finger that moves is a scroll, not a tap
  await touch([[200, 700], [200, 620, 16], [200, 540, 16], [200, 460, 16], [200, 400, 16]]);
  await wait(page, 900);
  const y1 = await page.evaluate(() => scrollY);
  ok(y1 > y0 + 100, `a finger drag scrolls the page (${y0} -> ${y1})`);
  ok(page.url() === URL, `and the drag did not follow a tile's link (${page.url()})`);
  await page.evaluate(() => window.scrollTo(0, 400));
  await wait(page, 600);
  const hot = await page.evaluate(() => { const t = document.querySelector('.lw-tile.lw-hot'); return t && { id: t.getAttribute('data-lw-id'), href: t.getAttribute('href') }; });
  ok(!!hot, 'a tile is awake near the middle of the screen: ' + (hot && hot.id));
  const c = await page.evaluate(() => { const t = document.querySelector('.lw-tile.lw-hot'); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(c.x, c.y);
  const there = hot && hot.href ? await page.waitForURL((u) => bare(u.pathname) === bare(hot.href), { waitUntil: 'commit', timeout: 15000 }).then(() => true, () => false) : false;
  ok(there, `a tap on the awake tile goes to its piece (${hot && hot.href}; ${page.url()})`);
  await page.goBack();
  await page.waitForSelector('.lw-tile[data-lw-id]', { timeout: 15000 });
  await wait(page, 1500);
  ok(page.url() === URL, `Back from it is a plain /lab/ (${page.url()})`);
  await page.click('[data-lw-view=list]');
  await wait(page, 900);
  const st = await state(page);
  ok(st.view === 'list' && st.sx <= 0 && rows.length > 0, 'phone List view, no sideways scroll ' + st.sx);
  await shot(page, 'list-390');
  await ctx.close();
}

await finish();
