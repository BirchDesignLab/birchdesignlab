// no-engine: an engine that will not load, and a reload onto a piece with no engine
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/no-engine.mjs).
import { BASE, URL, ok, wait, shot, watch, context, data, labelOf, center, ENGINE_JS, finish } from './lib.mjs';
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

await finish();
