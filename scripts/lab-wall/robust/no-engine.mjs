// no-engine: an engine that will not load: the page falls back to the List
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/no-engine.mjs).
import { URL, ok, wait, shot, watch, context, finish } from './lib.mjs';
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

await finish();
