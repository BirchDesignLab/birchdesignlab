// motion-tablet: reduced motion, a tablet with a mouse, the capped wall edges at 1920
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/motion-tablet.mjs).
import { browser, ok, wait, watch, context, data, bare, center, settle, drawnNow, countRepaints, repaints, busy, finish } from './lib.mjs';
{ // prefers-reduced-motion: the wall works as it always has (drawn, woken by the mouse, a click goes to the piece)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('scheme', 'dark'); } catch (e) { /* storage blocked */ } });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, 'reduced motion');
  await settle(page);
  const rows = await data(page);
  let bad = [];
  for (const e of rows) { const st = await drawnNow(page, e.id); if (!st.up) bad.push(e.id); }
  ok(bad.length === 0, `reduced motion: every tile drawn${bad.length ? ': ' + bad.join(' ') : ''}`);
  const e = rows.find((x) => x.id === 'bdl-010' && x.href) || rows.find((x) => x.href);
  const c = await center(page, e.id);
  await page.mouse.move(c.x, c.y, { steps: 6 });
  await wait(page, 300);
  const woke = await repaints(page, 1000);
  ok(woke[e.id] >= 20, `reduced motion: a hovered tile wakes (${woke[e.id]} frames in 1s)`);
  const there = page.waitForURL((u) => bare(u.pathname) === bare(e.href), { waitUntil: 'commit', timeout: 15000 }).then(() => true, () => false);
  await page.mouse.click(c.x, c.y);
  ok(await there, `reduced motion: a click goes to the piece (${e.href}; ${page.url()})`);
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

await finish();
