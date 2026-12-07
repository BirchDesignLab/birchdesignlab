// desktop: every tile is a link and goes to its piece (click, Enter, middle click), no door left over, the scheme and resizes, the keyboard (desktop-b has the rest of the desktop pass)
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/desktop.mjs).
import { URL, ok, wait, shot, watch, context, data, rects, dev, state, bare, center, settle, finish } from './lib.mjs';
// ---------- desktop ----------
// A tile for a live piece is a real link (an a with the piece's href and an aria-label); one that is not live is a plain div.
// Nothing opens in the page: there is no overlay, no counter, no arrows, and nothing is made inert.
{
  const ctx = await context();
  const page = await ctx.newPage();
  watch(page, 'desk');
  await settle(page);
  const rows = await data(page);
  const live = rows.filter((e) => e.href);
  const base = await state(page);
  let baseline = await rects(page);
  ok(base.view === 'wall' && Object.keys(baseline).length === rows.length, `first view is the wall with a tile for every listed piece (${base.view})`);
  ok(base.sx <= 0, 'no horizontal scroll: ' + base.sx);
  await page.evaluate(() => window.scrollTo({ top: 40, behavior: 'instant' }));
  await wait(page, 200);
  baseline = await rects(page);

  { // every tile is a link to its piece, or a plain div when it has none; and nothing of the old overlay is in the page
    const shape = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('.lw-tile')].map((t) => ({ id: t.getAttribute('data-lw-id'), tag: t.tagName, href: t.getAttribute('href'), label: t.getAttribute('aria-label'), role: t.getAttribute('role'), tab: t.getAttribute('tabindex') }));
      const gone = ['.lw-door', '[data-lw=door]', '.lw-scrim', '.lw-open', '.lw-ghosts', '.lw-keys', '[data-lw=chip]', '[data-lw=count]', '[data-lw=meta]', '[data-lw=bar]', '[data-lw=back]', '[data-lw=prev]', '[data-lw=next]', '[data-lw=peek]', '[data-lw=thumb]', '[data-lw=visit]', '[data-lw=talk]'];
      return { tiles, left: gone.filter((s) => document.querySelector(s)), locked: document.documentElement.classList.contains('lw-locked') };
    });
    const why = [];
    if (shape.tiles.length !== rows.length) why.push(`${shape.tiles.length} tiles for ${rows.length} pieces`);
    for (const e of rows) {
      const t = shape.tiles.find((x) => x.id === e.id);
      if (!t) { why.push(`${e.id} has no tile with its data-lw-id`); continue; }
      if (e.href) {
        if (t.tag !== 'A' || t.href !== e.href || t.label !== 'Open ' + e.title || t.role !== null) why.push(`${e.id} should be a link to ${e.href} labelled "Open ${e.title}": ${JSON.stringify(t)}`);
      } else if (t.tag === 'A' || t.href !== null || t.role !== null || t.tab !== null || t.label !== null) why.push(`${e.id} has no page, so it should be a plain div with no role, label or tabindex: ${JSON.stringify(t)}`);
    }
    ok(why.length === 0, `every tile is a link to its piece (${live.length} of ${rows.length}), a plain div where there is no page${why.length ? ': ' + why.join('; ') : ''}`);
    ok(shape.left.length === 0 && !shape.locked, `nothing of the old overlay is in the page, and the page is not scroll-locked${shape.left.length ? ': ' + shape.left.join(' ') : ''}`);
    ok(base.inert === 0, `no tile is inert on the wall (${base.inert})`);
  }
  { // the scheme switched with the wall showing: nothing goes blank
    const before = await page.evaluate(() => document.documentElement.dataset.scheme);
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 600);
    const after = await page.evaluate(() => document.documentElement.dataset.scheme);
    ok(after !== before, `scheme flipped on the wall: ${before} -> ${after}`);
    let st = await state(page);
    ok(st.blank.length === 0, 'the wall redrawn after the flip: blank=' + st.blank);
    await shot(page, 'scheme-flip');
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 600);
    const back = await page.evaluate(() => document.documentElement.dataset.scheme);
    st = await state(page);
    ok(back === before && st.blank.length === 0, `scheme back: ${back}, blank=${st.blank}`);
  }
  { // resizes: no sideways scroll at a phone width or a narrow desktop, nothing blank, and the wall re-fits where it hung
    for (const [w, h] of [[390, 844], [1000, 700], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await wait(page, 1000);
      const st = await state(page);
      ok(st.sx <= 0 && st.blank.length === 0 && (await page.evaluate(() => document.querySelectorAll('.lw-tile').length)) === rows.length, `resized to ${w}: no sideways scroll (${st.sx}), every tile still there, blank=${st.blank}`);
    }
    const now = await rects(page);
    ok(dev(baseline, now) < 3.5, 'the wall re-fits after the resizes ' + dev(baseline, now).toFixed(1));
  }
  { // keyboard: Tab reaches every live tile and no other; the focused tile is the one awake tile
    await page.goto(URL);
    await wait(page, 2000);
    await page.mouse.move(1, 1);
    const seen = [];
    for (let i = 0; i < rows.length + 30; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => { const a = document.activeElement; return a.classList.contains('lw-tile') ? a.getAttribute('data-lw-id') : ''; }));
    }
    const got = new Set(seen.filter(Boolean));
    ok(live.every((e) => got.has(e.id)) && rows.filter((e) => !e.href).every((e) => !got.has(e.id)), `Tab reaches every live tile (${got.size} of ${live.length}) and none that has no page`);
    // keyboard focus is one ring (the tile's ::after, the same accent ring as hover), never a second outline, in both schemes
    for (const scheme of ['dark', 'light']) {
      await page.evaluate((sc) => { document.documentElement.setAttribute('data-scheme', sc); }, scheme);
      await page.mouse.move(1, 1);
      await page.evaluate(() => document.activeElement?.blur());
      for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.classList.contains('lw-tile'))); i++) await page.keyboard.press('Tab');
      await wait(page, 400);
      const ring = await page.evaluate(() => {
        const a = document.activeElement; if (!a.classList.contains('lw-tile')) return null;
        const cs = getComputedStyle(a), af = getComputedStyle(a, '::after');
        const hot = document.querySelectorAll('.lw-tile.lw-hot');
        return { ow: cs.outlineWidth, os: cs.outlineStyle, sh: af.boxShadow, op: af.opacity, hot: hot.length, hotIsFocus: hot.length === 1 && hot[0] === a };
      });
      ok(ring && (ring.os === 'none' || ring.ow === '0px') && /0px 0px 0px 2px/.test(ring.sh) && ring.op === '1' && ring.hotIsFocus, `keyboard focus is one 2px ring, no outline, and the focused tile is the one awake tile (${scheme}): ` + JSON.stringify(ring));
    }
    { // keyboard focus leads a resting pointer: hover one tile, Tab to another without moving the mouse; only the focused one is awake
      await page.evaluate(() => document.activeElement?.blur());
      const lastId = rows[rows.length - 1].id;
      const hc = await center(page, lastId);
      await page.mouse.move(hc.x, hc.y, { steps: 4 });
      await wait(page, 500);
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const okTile = await page.evaluate((id) => { const a = document.activeElement; return a?.classList.contains('lw-tile') && a.getAttribute('data-lw-id') !== id; }, lastId);
        if (okTile) break;
      }
      await wait(page, 400);
      const lead = await page.evaluate(() => { const a = document.activeElement; const hot = [...document.querySelectorAll('.lw-tile.lw-hot')]; return { focus: a?.getAttribute('data-lw-id'), hot: hot.map((t) => t.getAttribute('data-lw-id')) }; });
      ok(lead.hot.length === 1 && lead.hot[0] === lead.focus, 'keyboard focus leads a pointer resting on another tile: one awake tile, the focused one ' + JSON.stringify(lead));
      await page.mouse.move(1, 1);
    }
  }
  { // a tile goes to its piece: click, Enter and middle click, each from a fresh load; the first trip comes Back to a plain /lab/
    const portal = rows.find((e) => e.id === 'bdl-010' && e.href) ?? live[0];
    const tail = live[live.length - 1];
    const reach = (p, e) => p.waitForURL((u) => bare(u.pathname) === bare(e.href), { waitUntil: 'commit', timeout: 15000 }).then(() => true, () => false);
    for (const [how, e, back] of [['click', portal, true], ['Enter', live[1] ?? live[0], false], ['click', tail, false]]) {
      await settle(page);
      const c = await center(page, e.id);
      const there = reach(page, e);
      if (how === 'click') { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
      else { await page.evaluate((id) => document.querySelector(`.lw-tile[data-lw-id="${id}"]`).focus(), e.id); await page.keyboard.press('Enter'); }
      const landed = await there;
      ok(landed, `${how} on ${e.id} goes to ${e.href} (${page.url()})`);
      if (back) {
        await page.goBack();
        await page.waitForSelector('.lw-tile[data-lw-id]', { timeout: 15000 });
        ok(page.url() === URL, `Back from ${e.id} is a plain /lab/, no hash left behind (${page.url()})`);
      }
    }
    { // a middle click opens the piece in a new tab and leaves the wall where it is
      await settle(page);
      const e = live[2] ?? live[0];
      const c = await center(page, e.id);
      await page.mouse.move(c.x, c.y, { steps: 5 });
      const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null), page.mouse.click(c.x, c.y, { button: 'middle' })]);
      const opened = tab ? await reach(tab, e) : false;
      ok(opened, `a middle click on ${e.id} opens ${e.href} in a new tab (${tab ? tab.url() : 'no tab'})`);
      ok(page.url() === URL && (await state(page)).inert === 0, `and the wall stays on /lab/, nothing inert (${page.url()})`);
      if (tab) await tab.close();
    }
  }
  await ctx.close();
}

await finish();
