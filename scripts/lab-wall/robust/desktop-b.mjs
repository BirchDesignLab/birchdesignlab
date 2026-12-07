// desktop-b: Wall/List/Wall at speed, the filter in both views, hover, whole titles, the loop, no lamp, the entrance playing once (the second half of the desktop pass, on a page of its own)
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/desktop-b.mjs).
import { URL, errs, ok, wait, shot, watch, context, data, rects, dev, state, center, settle, finish } from './lib.mjs';
// ---------- desktop, the second half ----------
{
  const ctx = await context({ raf: true });
  const page = await ctx.newPage();
  watch(page, 'desk');
  await settle(page);
  const rows = await data(page);
  await page.evaluate(() => window.scrollTo({ top: 40, behavior: 'instant' }));
  await wait(page, 200);
  const baseline = await rects(page);
  { // Wall, List, Wall: after the switch back every tile is where it hangs, none is inert, and nothing covers the middle of one
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 200);
    await page.click('[data-lw-view=list]');
    await wait(page, 1000);
    let st = await state(page);
    ok(st.view === 'list', 'list view set');
    const vis = await page.evaluate(() => {
      const c = document.querySelector('.catalog');
      const w = document.querySelector('[data-lw=wall]');
      return { cat: getComputedStyle(c).display, wall: getComputedStyle(w).display, count: getComputedStyle(document.querySelector('.lab-page > .count')).display, cards: document.querySelectorAll('.catalog article').length };
    });
    ok(vis.cat !== 'none' && vis.wall === 'none' && vis.count !== 'none' && vis.cards === rows.length, 'list shows the catalog and its count and hides the wall ' + JSON.stringify(vis));
    await shot(page, 'list');
    for (const delay of [100, 30, 250]) {
      await page.click('[data-lw-view=wall]');
      await wait(page, delay);
      const spot = await page.evaluate(() => {
        const t = document.querySelectorAll('.lw-tile')[2];
        const r = t.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: Math.min(r.top + r.height / 2, innerHeight - 20), id: t.getAttribute('data-lw-id') };
      });
      await wait(page, 600);
      st = await state(page);
      const top = await page.evaluate(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        const t = e && e.closest('.lw-tile');
        return { tile: t ? t.getAttribute('data-lw-id') : null, el: e ? e.className || e.tagName : null };
      }, [spot.x, spot.y]);
      ok(st.view === 'wall' && st.inert === 0 && top.tile === spot.id, `Wall, List, Wall, ${delay}ms later: tile ${spot.id} is where it hangs, not inert, and nothing covers it (at its middle: ${top.tile || top.el})`);
      await page.mouse.move(1, 1);
      await page.click('[data-lw-view=list]');
      await wait(page, 700);
    }
    await page.reload();
    await wait(page, 1500);
    st = await state(page);
    ok(st.view === 'list', 'reload keeps List');
    ok((await page.evaluate(() => document.querySelectorAll('.lw-tile').length)) === 0, 'List at load: the engine is not mounted, no tiles');
    await page.click('[data-lw-view=wall]');
    await wait(page, 2400);
    st = await state(page);
    ok(st.view === 'wall' && st.blank.length === 0, 'Wall returns, nothing blank');
    ok((await page.evaluate(() => document.querySelectorAll('.lw-tile').length)) === rows.length, 'a tile for every piece after loading the engine from List');
    for (let i = 0; i < 2; i++) { await page.click('[data-lw-view=list]'); await page.click('[data-lw-view=wall]'); }
    await wait(page, 1600);
    st = await state(page);
    ok(st.view === 'wall' && st.blank.length === 0, 'toggle spam settled');
    await page.mouse.move(1, 1);
    await wait(page, 600);
    await page.evaluate(() => window.scrollTo(0, 40));
    await wait(page, 300);
    const now = await rects(page);
    ok(dev(baseline, now) < 4, 'tiles back where they hang after the toggle spam ' + dev(baseline, now).toFixed(1));
  }
  { // the filter, in both views
    const kinds = rows.map((e) => e.kind);
    const nS = kinds.filter((k) => k === 'study').length;
    const nE = kinds.length - nS;
    const fl = () => page.evaluate(() => ({
      out: document.querySelectorAll('.lw-tile.lw-out').length,
      inert: [...document.querySelectorAll('.lw-tile')].filter((t) => t.inert).length,
      cards: [...document.querySelectorAll('.catalog article')].filter((c) => getComputedStyle(c).display !== 'none').length,
    }));
    if (nS > 0 && nE > 0) {
      { // task 142: the wall has no filter on it: not drawn, no box, nothing in the Tab order
        const wf = await page.evaluate(() => {
          const nav = document.querySelector('nav.filter');
          const cs = getComputedStyle(nav);
          const r = nav.getBoundingClientRect();
          return { view: document.documentElement.dataset.labView, display: cs.display, w: r.width, h: r.height, shown: [...nav.querySelectorAll('a')].some((a) => a.getClientRects().length > 0) };
        });
        ok(wf.view === 'wall' && wf.display === 'none' && wf.w === 0 && wf.h === 0 && !wf.shown, 'wall: the filter is not on the wall: not drawn, no box ' + JSON.stringify(wf));
        await page.evaluate(() => document.activeElement.blur());
        const tabs = [];
        for (let i = 0; i < rows.length + 30; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => { const a = document.activeElement; return a && a.closest && a.closest('nav.filter') ? 'filter:' + a.textContent.trim() : ''; })); }
        ok(tabs.every((x) => x === ''), 'wall: Tab never lands in the filter ' + tabs.filter(Boolean).join(','));
        await page.evaluate(() => document.activeElement.blur());
      }
      // The filter is the List's. The wall draws none, so a set picked on the List must not ride over to it unseen: Wall goes back to All.
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      let s = await fl();
      const lf = await page.evaluate(() => { const nav = document.querySelector('nav.filter'); const a = [...nav.querySelectorAll('a')]; return { display: getComputedStyle(nav).display, shown: a.every((x) => x.getClientRects().length > 0), h: Math.min(...a.map((x) => x.getBoundingClientRect().height)) }; });
      ok(lf.display !== 'none' && lf.shown && lf.h >= 44, 'list: the filter shows, three links, each at least 44px tall ' + JSON.stringify(lf));
      await page.click('nav.filter [data-set=study]');
      await wait(page, 600);
      s = await fl();
      ok(s.cards === nS, `list: Studies shows ${nS} cards ` + JSON.stringify(s));
      await page.click('[data-lw-view=wall]');
      await wait(page, 1500);
      s = await fl();
      ok(s.out === 0 && s.inert === 0, 'the wall shows every piece after a List filter: ' + JSON.stringify(s));
      const now = await rects(page);
      ok(dev(baseline, now) < 4, 'nothing re-laid after a List filter ' + dev(baseline, now).toFixed(1));
      const seen = [];
      await page.evaluate(() => document.activeElement.blur());
      for (let i = 0; i < rows.length + 24; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const a = document.activeElement; return a.classList.contains('lw-tile') ? a.getAttribute('data-lw-id') : ''; })); }
      const tabbed = [...new Set(seen.filter(Boolean))];
      const linked = rows.filter((e) => e.href).length;
      ok(tabbed.length === linked, `Tab reaches all ${linked} linked pieces after a List filter: ${tabbed.length}`);
      await page.evaluate(() => document.activeElement.blur());
      await page.mouse.move(1, 1);
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      s = await fl();
      const allOn = await page.evaluate(() => document.querySelector('nav.filter [data-set=all]')?.getAttribute('aria-current') ?? document.querySelector('.catalog')?.dataset.filter ?? '');
      ok(s.cards === rows.length, `list: back from the wall, the List is on All too (${rows.length} cards, so the reset is visible, not hidden): ` + s.cards + ' ' + allOn);
      await page.click('[data-lw-view=wall]');
      await wait(page, 1500);
      s = await fl();
      ok(s.out === 0 && s.inert === 0, 'All brings everything back ' + JSON.stringify(s));
      { // first mount: remembered view List, a set picked before the engine arrives, then Wall: the wall still starts on All
        const c2 = await context({ w: 1440, h: 900, scheme: 'dark', view: 'list' });
        const p2 = await c2.newPage();
        watch(p2, 'filter first mount');
        await p2.goto(URL);
        await wait(p2, 900);
        await p2.click('nav.filter [data-set=study]');
        await wait(p2, 400);
        await p2.click('[data-lw-view=wall]');
        await wait(p2, 3000);
        const f2 = await p2.evaluate(() => ({ view: document.documentElement.dataset.labView, out: document.querySelectorAll('.lw-tile.lw-out').length, inert: [...document.querySelectorAll('.lw-tile')].filter((t) => t.inert).length, tiles: document.querySelectorAll('.lw-tile').length }));
        ok(f2.view === 'wall' && f2.tiles > 0 && f2.out === 0 && f2.inert === 0, 'first mount on the wall after a List filter: every piece shown ' + JSON.stringify(f2));
        await c2.close();
      }
      const st = await state(page);
      ok(st.sx <= 0, 'no sideways scroll after filtering: ' + st.sx);
    } else {
      ok(true, 'filter: the catalog has only one set, nothing to filter (skipped)');
    }
  }
  { // hover shows the number
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 300);
    const e = rows[1];
    const c = await center(page, e.id);
    await page.mouse.move(c.x, c.y, { steps: 8 });
    await wait(page, 900);
    const cap = await page.evaluate(() => {
      const t = document.querySelector('.lw-tile.lw-hot');
      if (!t) return null;
      return { d: getComputedStyle(t.querySelector('.lw-d')).display, n: t.querySelector('.lw-d').textContent, t: t.querySelector('.lw-t').textContent, o: getComputedStyle(t.querySelector('.lw-o')).display };
    });
    ok(cap && cap.d === 'none' && cap.t === e.title && cap.o !== 'none', 'an awake tile shows its title and the Open mark, and no BDL number: ' + JSON.stringify(cap));
    await page.mouse.move(1, 1);
  }
  { // one hover signal: a hovered tile stays inside the wall and covers no neighbour; its neighbours do not move or dim
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 300);
    const all = await data(page);
    const bad = [];
    for (const e of all) {
      const c = await center(page, e.id);
      if (!c) continue;
      await page.mouse.move(c.x, c.y, { steps: 6 });
      await wait(page, 700);
      const r = await page.evaluate((id) => {
        const wall = document.querySelector('.lw-wall').getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.lw-tile')].filter((t) => !t.classList.contains('lw-out'));
        const t = tiles.find((x) => x.getAttribute('data-lw-id') === id);
        if (!t || !t.classList.contains('lw-hot')) return { skip: true };
        const b = t.getBoundingClientRect();
        const edge = b.left < Math.max(0, wall.left) - 0.5 || b.right > Math.min(innerWidth, wall.right) + 0.5 || b.top < wall.top - 0.5 || b.bottom > wall.bottom + 0.5;
        const hit = [];
        for (const o of tiles) {
          if (o === t) continue;
          const cb = o.querySelector('.lw-cap').getBoundingClientRect();
          if (b.left < cb.right && b.right > cb.left && b.top < cb.bottom && b.bottom > cb.top) hit.push(o.getAttribute('data-lw-id'));
        }
        const moved = tiles.filter((o) => o !== t && /rotate[XY]\((?!0(\.0+)?deg)/.test(o.style.transform)).length;
        const dim = tiles.filter((o) => o !== t && parseFloat(o.querySelector('.lw-veil').style.opacity || '0') > 0.01).length;
        return { edge, hit, moved, dim, scale: b.width / t.offsetWidth };
      }, e.id);
      // a tile that never goes hot is a failure, not a skip; on desktop the swell must actually show
      if (r.skip) { bad.push(e.id + ' never went hot'); continue; }
      if (r.edge || r.hit.length || r.moved || r.dim || !(r.scale > 1.005)) bad.push(e.id + ' ' + JSON.stringify(r));
    }
    ok(bad.length === 0, 'hover: every tile goes hot and swells, stays inside the wall, covers no neighbour caption, tilts and dims no neighbour' + (bad.length ? ': ' + bad.join(' ') : ''));
    await page.mouse.move(1, 1);
  }
  for (const fallback of [false, true]) { // whole titles: no .lw-t clips its text, with the web fonts loaded and with only the fallback
    for (const w of [1440, 390]) {
      const ctx = await context({ w, h: 900, scheme: 'dark', touch: w < 720 });
      const p2 = await ctx.newPage();
      watch(p2, 'titles', fallback ? [] : errs); // the fallback run aborts the font requests on purpose: their console errors are expected
      if (fallback) await p2.route(/\.woff2?(\?|$)/, (route) => route.abort());
      await p2.goto(URL, { waitUntil: 'load' });
      await p2.waitForSelector('.lw-tile .lw-t');
      await p2.evaluate(() => document.fonts.ready);
      await wait(p2, 800);
      const clip = await p2.evaluate(() => [...document.querySelectorAll('.lw-t')].filter((t) => t.scrollHeight > t.clientHeight).map((t) => t.textContent));
      ok(clip.length === 0, `no tile title clips its text (${fallback ? 'fallback font' : 'web fonts'}, ${w}px)${clip.length ? ': ' + clip.join(', ') : ''}`);
      await ctx.close();
    }
  }
  { // Tab walks the tiles in reading order (top edge, then left edge), on the hang the page made and after the window
    // crosses into another hang and back (#148)
    const order = () => page.evaluate(() => {
      const els = [...document.querySelectorAll('[data-lw=wall] > .lw-tile')];
      const box = (el) => el.getBoundingClientRect();
      const seen = els.slice().sort((a, b) => (Math.abs(box(a).top - box(b).top) > 1 ? box(a).top - box(b).top : box(a).left - box(b).left));
      return { dom: els.map((e) => e.getAttribute('data-lw-id')), seen: seen.map((e) => e.getAttribute('data-lw-id')), seenClass: document.querySelector('[data-lw=wall]').classList.contains('lw-seen') };
    });
    { // a fresh load: the page hung the tiles in that order already, so the engine moves none and the load fade plays
      const c2 = await context();
      const p2 = await c2.newPage();
      await settle(p2);
      const moved = await p2.evaluate(() => document.querySelector('[data-lw=wall]').classList.contains('lw-seen'));
      ok(!moved, 'a fresh load: the engine moved no tile, so the load fade was left to play');
      await c2.close();
    }
    let o = await order();
    ok(o.dom.join('|') === o.seen.join('|'), `desk 1440: the tiles' DOM (Tab) order is their reading order${o.dom.join('|') === o.seen.join('|') ? '' : ': ' + o.dom.join(', ')}`);
    for (const [w, h] of [[900, 1100], [390, 844], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await wait(page, 900);
      o = await order();
      ok(o.dom.join('|') === o.seen.join('|'), `after a resize to ${w}: the Tab order is the reading order${o.dom.join('|') === o.seen.join('|') ? '' : ': ' + o.dom.join(', ')}`);
    }
    // Tab from the first tile lands on the second in reading order
    await page.focus(`.lw-tile[data-lw-id="${o.seen[0]}"]`);
    await page.keyboard.press('Tab');
    const next = await page.evaluate(() => document.activeElement?.getAttribute('data-lw-id'));
    ok(next === o.seen[1], `Tab from the first tile goes to the next one on the wall (${next})`);
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 300);
  }
  { // the loop: it sleeps when the wall is at rest, stops when the tab is hidden, when the list shows and when the wall is
    // scrolled away, and it resumes (#149). "Runs" is with a tile lit under the mouse: at rest nothing asks for a frame.
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 500);
    const frames = async (ms) => { const a = await page.evaluate(() => window.__raf); await wait(page, ms); return (await page.evaluate(() => window.__raf)) - a; };
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.mouse.move(4, 4);
    await wait(page, 1200);
    const atRest = await frames(700);
    ok(atRest <= 2, `the loop sleeps when the wall is at rest (${atRest} frames in 700ms)`);
    // a tile with a miniature, whole in the window (a still tile only swells, then rests)
    const lit = await page.evaluate(() => {
      const t = [...document.querySelectorAll('.lw-tile')].find((el) => { const r = el.getBoundingClientRect(); return el.querySelector('canvas') && r.top > 0 && r.bottom < innerHeight; });
      const r = t.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.move(lit.x, lit.y, { steps: 4 });
    await wait(page, 200);
    const running = await frames(600);
    ok(running >= 10, `the loop runs with a tile lit (${running} frames in 600ms)`);
    await page.mouse.move(4, 4);
    await wait(page, 1200);
    const restAgain = await frames(700);
    ok(restAgain <= 2, `and sleeps again once the tile has eased back to rest (${restAgain} frames in 700ms)`);
    await page.mouse.move(lit.x, lit.y, { steps: 4 });
    await wait(page, 200);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(page, 250);
    const hidden = await frames(700);
    ok(hidden <= 2, `the loop stops when the page is hidden (${hidden} frames in 700ms)`);
    await page.evaluate(() => {
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(page, 250);
    const back = await frames(600);
    ok(back >= 10, `the loop resumes when the page is shown again (${back} frames in 600ms)`);
    // scrolled away: make the page tall enough that the wall can leave the window
    await page.evaluate(() => {
      const s = document.createElement('div');
      s.id = 'robust-spacer';
      s.style.cssText = 'height:4000px';
      document.querySelector('[data-lw=wall]').after(s);
    });
    await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-lw=wall]').getBoundingClientRect().bottom + scrollY + 600));
    await wait(page, 700);
    const away = await frames(700);
    ok(away <= 2, `the loop stops when the wall is scrolled away (${away} frames in 700ms)`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(page, 500);
    const home = await frames(600);
    ok(home >= 10, `the loop resumes when the wall comes back (${home} frames in 600ms)`);
    await page.evaluate(() => document.getElementById('robust-spacer').remove());
    await page.click('[data-lw-view=list]');
    await wait(page, 800);
    const inList = await frames(600);
    ok(inList <= 2, `the loop sleeps in the List (${inList} frames in 600ms)`);
    await page.click('[data-lw-view=wall]');
    await wait(page, 900);
    // the click left the mouse on the switch: back over the tile, which wakes it
    await page.mouse.move(lit.x, lit.y, { steps: 4 });
    await wait(page, 200);
    const wallAgain = await frames(600);
    ok(wallAgain >= 10, `the loop runs again on the Wall (${wallAgain} frames in 600ms)`);
  }
  { // no lamp (binned 11-30-26, #340): no bulb in the header, no stored choice, no lamp layer, no shadows, no lifts, in the Wall and the List
    const probe = () => page.evaluate(() => ({
      bulbs: document.querySelectorAll('[data-lw=bulb], .lw-bulb').length,
      attr: document.documentElement.getAttribute('data-lab-lamp'),
      layers: document.querySelectorAll('.lw-lamp, .lw-pool, .lw-glide, .lw-cast, .lw-lift').length,
      lamped: document.querySelectorAll('.lw-lamped').length,
      tiles: document.querySelectorAll('.lw-tile').length,
    }));
    const none = (b) => b.bulbs === 0 && b.attr === null && b.layers === 0 && b.lamped === 0;
    await page.goto(URL);
    await wait(page, 2200);
    let b = await probe();
    ok(none(b) && b.tiles === rows.length, 'the Wall has no bulb, no lamp layer, no shadow and no lift ' + JSON.stringify(b));
    await page.click('[data-lw-view=list]');
    await wait(page, 700);
    b = await probe();
    ok(none(b), 'and the List has none either ' + JSON.stringify(b));
    await page.click('[data-lw-view=wall]');
    await wait(page, 1200);
    b = await probe();
    ok(none(b) && b.tiles === rows.length, 'and back on the Wall there is still none ' + JSON.stringify(b));
    await page.reload();
    await wait(page, 2200);
    b = await probe();
    ok(none(b) && b.tiles === rows.length, 'and none after a reload ' + JSON.stringify(b));
  }
  await ctx.close();
}

{ // list-wall: the tiles' entrance plays on the first load, and not again when the wall comes back from the List
  const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
  const page = await ctx.newPage();
  watch(page, 'list-wall');
  await page.goto(URL);
  const first = await page.evaluate(() => [...document.querySelectorAll('.lw-tile')].filter((t) => getComputedStyle(t).animationName === 'lw-rise').length);
  await wait(page, 2600);
  await page.mouse.move(1, 1);
  const n = await page.evaluate(() => document.querySelectorAll('.lw-tile').length);
  ok(first === n && n > 0, `list-wall: the entrance is there on the first load (${first} of ${n} tiles)`);
  for (let k = 0; k < 2; k++) {
    await page.click('[data-lw-view=list]');
    await wait(page, 700);
    await page.click('[data-lw-view=wall]');
    // read at once: an animation that restarts has its first frame here
    const back = await page.evaluate(() => {
      const t = [...document.querySelectorAll('.lw-tile')];
      return { css: t.filter((x) => getComputedStyle(x).animationName !== 'none').length, running: t.filter((x) => x.getAnimations().some((a) => a.animationName === 'lw-rise')).length, n: t.length, op: Math.min(...t.map((x) => Number(getComputedStyle(x).opacity))) };
    });
    ok(back.css === 0 && back.running === 0 && back.op > 0.99, `list-wall: Wall, List, Wall (round ${k + 1}): no tile's entrance plays again ${JSON.stringify(back)}`);
    await wait(page, 500);
  }
  await ctx.close();
}

await finish();
