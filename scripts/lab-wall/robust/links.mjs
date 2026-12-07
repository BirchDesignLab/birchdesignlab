// links: old /lab/#bdl-0xx links go to the piece (capitals too, every piece, List remembered); a hash naming no piece is left alone
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/links.mjs).
import { BASE, URL, ok, wait, shot, watch, context, data, bare, finish } from './lib.mjs';
// ---------- old links to a piece ----------
// /lab/#bdl-012 was the address of an open piece. A script in the head now sends it on to the piece's own page with
// location.replace, before the first paint, so the wall is not left as a history entry: one Back leaves for wherever the visitor came from.
// A hash that names no listed piece is left alone: the wall shows and the hash stays in the bar.
{
  const ctx = await context();
  const page = await ctx.newPage();
  watch(page, 'links');
  await page.goto(URL);
  await wait(page, 2000);
  const rows = await data(page);
  const live = rows.filter((e) => e.href);
  const e = live.find((x) => x.id === 'bdl-012') ?? live[0];
  const away = BASE + '/about/';
  const here = () => page.evaluate(() => ({ path: location.pathname, hash: location.hash, view: document.documentElement.dataset.labView, tiles: document.querySelectorAll('.lw-tile').length, hist: history.length }));
  const reached = (p, x) => p.waitForURL((u) => bare(u.pathname) === bare(x.href), { waitUntil: 'commit', timeout: 15000 }).then(() => true, () => false);
  /** From /about/, follow `/lab/#hash`: where it ended, and the history length before and after. Each follow first leaves the
      page on a fresh entry with nothing ahead of it (a Back before would leave entries ahead, and a new entry drops them, so the
      count would not tell a push from a replace). */
  const follow = async (hash, to) => {
    await page.goto(BASE + '/');
    await page.goto(away);
    await wait(page, 400);
    const h0 = (await here()).hist;
    await page.goto(`${URL}#${hash}`, { waitUntil: 'commit' });
    const landed = to ? await reached(page, to) : false;
    await page.waitForLoadState('domcontentloaded');
    return { landed, h0, h1: (await here()).hist, url: page.url() };
  };

  let r = await follow(e.id, e);
  ok(r.landed && r.h1 === r.h0 + 1, `/lab/#${e.id} ends on ${e.href}, one entry added (not the wall and then the piece): ${r.url}, history ${r.h0} to ${r.h1}`);
  await shot(page, 'old-link');
  await page.goBack();
  await wait(page, 900);
  ok(page.url() === away, `Back from a linked piece leaves for where the visitor came from, not for the wall (${page.url()})`);

  r = await follow(e.id.toUpperCase(), e);
  ok(r.landed && r.h1 === r.h0 + 1, `/lab/#${e.id.toUpperCase()} (capitals) ends on ${e.href} too: ${r.url}, history ${r.h0} to ${r.h1}`);

  { // every listed piece: its old link ends on its own page
    const wrong = [];
    for (const x of live) {
      await page.goto(`${URL}#${x.id}`, { waitUntil: 'commit' });
      if (!(await reached(page, x))) wrong.push(`${x.id} -> ${page.url()} (wanted ${x.href})`);
    }
    ok(wrong.length === 0, `every listed piece's old link goes to its page (${live.length} links)${wrong.length ? ': ' + wrong.join('; ') : ''}`);
  }

  { // a hash naming no piece: the wall, the hash left in the bar, one Back leaves
    await page.goto(away);
    await wait(page, 400);
    await page.goto(`${URL}#nonsense`);
    await wait(page, 2400);
    const s = await here();
    const wall = await page.evaluate(() => getComputedStyle(document.querySelector('[data-lw=wall]')).display !== 'none');
    ok(s.path === '/lab/' && s.hash === '#nonsense' && s.view === 'wall' && wall && s.tiles === rows.length, `/lab/#nonsense is left alone: the wall shows with every tile, the hash stays ` + JSON.stringify({ ...s, wall }));
    await page.goBack();
    await wait(page, 900);
    ok(page.url() === away, 'Back after an unknown hash leaves /lab/ in one press');
  }

  // with List remembered, an old link still goes to the piece and leaves the choice alone; a plain /lab/ is the List again
  await page.goto(away);
  await page.evaluate(() => localStorage.setItem('lab-view', 'list'));
  const listed = live.find((x) => x.id === 'bdl-007') ?? live[1] ?? live[0];
  r = await follow(listed.id, listed);
  const stored = await page.evaluate(() => localStorage.getItem('lab-view'));
  ok(r.landed && stored === 'list', `with List remembered, /lab/#${listed.id} still goes to ${listed.href} and leaves the choice alone (${r.url}, stored ${stored})`);
  await page.goto(URL);
  await wait(page, 1500);
  let s = await here();
  ok(s.view === 'list', 'a plain /lab/ after it is the List again');
  await page.goto(away);
  await wait(page, 400);
  await page.goto(`${URL}#nonsense`);
  await wait(page, 1500);
  s = await here();
  ok(s.view === 'list' && s.hash === '#nonsense', `an unknown hash with List remembered stays on the List, the hash left in the bar (${s.view} ${s.hash})`);
  await page.evaluate(() => localStorage.removeItem('lab-view'));
  await ctx.close();
}

await finish();
