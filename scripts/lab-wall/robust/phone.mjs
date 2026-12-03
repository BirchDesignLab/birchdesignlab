// phone: a finger on a phone: drag, tap, swipe on the card, close
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone.mjs).
import { URL, ok, wait, shot, watch, context, data, rects, state, openRect, door, baseState, closed, setBaseline, setBaseState, finish } from './lib.mjs';
// ---------- phone ----------
{
  const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, 'phone');
  await page.goto(URL);
  await wait(page, 2600);
  const rows = await data(page);
  setBaseState(await state(page));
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
  setBaseline(await rects(page));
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

await finish();
