// rest: the wall at rest draws nothing; nothing darkens; a hovered tile wakes with no jump
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/rest.mjs).
import { ok, wait, watch, context, data, labelOf, center, settle, countRepaints, repaints, busy, finish } from './lib.mjs';
for (const scheme of ['dark', 'light']) {
  const ctx = await context({ scheme });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, `rest ${scheme}`);
  await settle(page);
  await wait(page, 1200);
  const still = await repaints(page, 3000);
  ok(busy(still).length === 0, `${scheme}: at rest, no tile repaints in 3s${busy(still).length ? ': ' + busy(still).join(' ') : ''}`);
  const rows = await data(page);
  const lit = rows.find((e) => e.id === 'bdl-012') || rows[0];
  const c = await center(page, labelOf(lit));
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await wait(page, 300);
  const woke = await repaints(page, 1000);
  ok(woke[lit.id] >= 20, `${scheme}: the tile under the mouse wakes and repaints (${lit.id}: ${woke[lit.id]} frames in 1s)`);
  await page.mouse.move(1, 1, { steps: 4 });
  await wait(page, 1500);
  const again = await repaints(page, 2000);
  ok(busy(again).length === 0, `${scheme}: the pointer gone, it settles back to rest and stops drawing${busy(again).length ? ': ' + busy(again).join(' ') : ''}`);
  if (scheme === 'dark') {
    // no pointer: nothing wanders in to wake a tile, so the wall stays at rest
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await wait(page, 4500);
    const one = await repaints(page, 2000);
    const awake = busy(one);
    ok(awake.length === 0, `${scheme}: with no pointer every tile stays at rest and none repaints (${awake.join(' ')})`);
  }
  await ctx.close();
}
// ---------- nothing darkens, and there is no lamp layer (the lamp was binned 11-30-26, #340) ----------
for (const scheme of ['dark', 'light']) {
  const ctx = await context({ scheme });
  const page = await ctx.newPage();
  watch(page, `no lamp ${scheme}`);
  await settle(page);
  await wait(page, 1200);
  // the pointer where the bulb used to be: nothing answers there, and no tile is hovered
  await page.mouse.move(1380, 40, { steps: 8 });
  await wait(page, 800);
  const filters = await page.evaluate(() => [...document.querySelectorAll('.lw-tile, .lw-tile *')].filter((e) => getComputedStyle(e).filter !== 'none').map((e) => e.className || e.tagName));
  ok(filters.length === 0, `${scheme}: no tile and nothing in a tile has a filter (nothing darkens) ${filters.slice(0, 4).join(' ')}`);
  const st = await page.evaluate(() => ({
    dusk: document.querySelectorAll('.lw-dusk').length,
    blends: [...document.querySelectorAll('.lw-wall, .lw-wall *')].filter((e) => getComputedStyle(e).mixBlendMode !== 'normal').length,
    layers: document.querySelectorAll('.lw-lamp, .lw-pool, .lw-glide, .lw-cast, .lw-lift').length,
    bulb: document.querySelectorAll('[data-lw=bulb]').length,
    hot: document.querySelectorAll('.lw-tile.lw-hot').length,
    glow: getComputedStyle(document.documentElement).getPropertyValue('--lw-glow').trim(),
  }));
  ok(st.dusk === 0 && st.blends === 0 && st.layers === 0 && st.bulb === 0 && st.hot === 0, `${scheme}: no dusk layer, no blend mode, no lamp layer, no bulb, nothing hot ${JSON.stringify(st)}`);
  ok(st.glow === '255 222 160', `${scheme}: --lw-glow is still defined for the List's lit Portal card (${st.glow})`);
  await ctx.close();
}
{ // waking from rest: a hovered tile plays on from its rest frame, it never wipes it in one frame (a replay leaves through its own fade)
  const ctx = await context({ scheme: 'dark' });
  await countRepaints(ctx);
  const page = await ctx.newPage();
  watch(page, 'wake from rest');
  await settle(page);
  await wait(page, 1200);
  const rows = await data(page);
  // The pieces whose hover leaves the picture as it was, so any big one-frame change is a jump. Cheer and Chatter and the Drawing Set
  // replay on a touch (their cards and arrows must leave through their own fade, never vanish). The rest answer the pointer with a
  // fast change by design and are only reported: the Portal irises to the next design style, the Field Guide's slices follow it,
  // the two menus scroll under it, and the Styleguide lights the touched chip.
  const KEEPS = ['bdl-005', 'bdl-013', 'bdl-012', 'bdl-007', 'bdl-003', 'bdl-001'];
  const jumps = [];
  const report = [];
  for (const e of rows) {
    // a still tile (a piece with no miniature: BDL-014, BDL-006) has no canvas and nothing to wake; one of KEEPS must have one
    if (!(await page.evaluate((id) => !!document.querySelector(`.lw-tile[data-lw-id="${id}"] canvas`), e.id))) {
      report.push(`${e.id} still`);
      if (KEEPS.includes(e.id)) jumps.push(`${e.id} (no canvas)`);
      continue;
    }
    const c = await center(page, labelOf(e));
    await page.mouse.move(1, 1);
    await wait(page, 1300);
    const quiet = await repaints(page, 300);
    if (quiet[e.id] > 0) { await wait(page, 1200); }
    // every frame, the share of the tile's pixels that moved by more than a small step since the frame before (the rest frame first)
    await page.evaluate((id) => {
      const cv = document.querySelector(`.lw-tile[data-lw-id="${id}"] canvas`);
      const s = document.createElement('canvas'); s.width = 160; s.height = Math.max(1, Math.round(160 * cv.height / Math.max(1, cv.width)));
      const sc = s.getContext('2d', { willReadFrequently: true });
      const grab = () => { sc.clearRect(0, 0, s.width, s.height); sc.drawImage(cv, 0, 0, s.width, s.height); return sc.getImageData(0, 0, s.width, s.height).data; };
      let prev = grab();
      const w = window.__wake = { worst: 0, frames: 0, run: true };
      const step = () => {
        if (!w.run) return;
        const d = grab(); let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.max(Math.abs(d[i] - prev[i]), Math.abs(d[i + 1] - prev[i + 1]), Math.abs(d[i + 2] - prev[i + 2])) > 24) n++;
        w.worst = Math.max(w.worst, n / (d.length / 4)); w.frames++; prev = d;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, e.id);
    await page.mouse.move(c.x, c.y);
    await wait(page, 600);
    const r = await page.evaluate(() => { window.__wake.run = false; return window.__wake; });
    report.push(`${e.id} ${(r.worst * 100).toFixed(1)}%`);
    // The share is of the tile's own pixels, and a piece's hover answer is one size whatever the tile is: the Bark Engine's reads 5.5% on
    // a 116px tile and 7.8% on a 101px one (the head's headline, task 142, took the wall's top from 164 to 245px at 1440 by 900). A wipe
    // is most of the tile in one frame, so the line stays well under that.
    if (KEEPS.includes(e.id) && (r.frames < 10 || r.worst > 0.1)) jumps.push(`${e.id} (${(r.worst * 100).toFixed(1)}% of the tile in one frame, ${r.frames} frames)`);
  }
  ok(jumps.length === 0, `a hovered tile plays on from its rest frame with no jump: ${KEEPS.join(' ')} (worst frame, every tile: ${report.join(', ')})${jumps.length ? ': ' + jumps.join(' ') : ''}`);
  await ctx.close();
}

await finish();
