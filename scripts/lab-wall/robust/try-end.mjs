// try-end: try me: reduced motion keeps the chip still; the entrance plays once, not again from the List
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/try-end.mjs).
import { URL, browser, ok, wait, watch, context, data, settle, openState, openFirst, finish } from './lib.mjs';
{ // reduced motion: the chip is there and does not pulse
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('scheme', 'dark'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  watch(page, 'try reduced');
  await settle(page);
  const rows = await data(page);
  await openFirst(page, rows);
  const st = await openState(page);
  ok(st.chip.op > 0.95 && st.chip.pulse === 'none', `reduced motion: the chip is up and does not pulse (${st.chip.op}, ${st.chip.pulse})`);
  await ctx.close();
}

{ // list-wall: the tiles' entrance plays on the first load, and not again when the wall comes back from the List
  const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
  const page = await ctx.newPage();
  watch(page, 'try list-wall');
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
