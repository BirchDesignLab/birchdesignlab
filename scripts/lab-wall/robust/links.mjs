// links: links to a piece: open, Back, capitals, unknown ids, List remembered, the filter
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/links.mjs).
import { BASE, URL, ok, wait, shot, watch, context, data, labelOf, state, openRect, finish } from './lib.mjs';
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

await finish();
