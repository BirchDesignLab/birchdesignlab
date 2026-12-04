// reload: a piece open across a reload: Back is never a dead press
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/reload.mjs).
import { BASE, URL, ok, wait, watch, context, data, labelOf, center, ENGINE_JS, finish } from './lib.mjs';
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

await finish();
