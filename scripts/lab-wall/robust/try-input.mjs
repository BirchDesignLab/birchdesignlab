// try-input: try me: the first input plays a piece and takes the chip; chip life; a tap on a touch screen
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/try-input.mjs).
import { ok, wait, watch, context, data, labelOf, center, settle, openState, frameHash, finish } from './lib.mjs';
{ // first-input: a move over the piece plays it and the chip goes; a move over the bar or Back does not
  const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
  const page = await ctx.newPage();
  watch(page, 'try first-input');
  await settle(page);
  const rows = await data(page);
  for (const id of ['bdl-012', 'bdl-007']) {
    const e = rows.find((x) => x.id === id);
    const c = await center(page, labelOf(e));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, 1700);
    let st = await openState(page);
    ok(st.chip.op > 0.95 && !st.played, `first-input ${id}: open, the chip is up (${st.chip.text})`);
    const h0 = await frameHash(page);
    // over Back, the arrow and the bar: not the piece
    // (one jump each: a path across the piece would be a move over it)
    await page.mouse.move(120, 40);
    await page.mouse.move(1380, 404);
    await page.mouse.move(700, 860);
    await wait(page, 600);
    st = await openState(page);
    ok(!st.played && st.chip.op > 0.95, `first-input ${id}: a move over Back, an arrow and the bar does not play it`);
    // a few px of drift where the pointer rested is not a move
    await page.mouse.move(c.x + 1, c.y + 1);
    await wait(page, 300);
    ok(!(await openState(page)).played, `first-input ${id}: a pixel of drift is not a move`);
    // over the piece: it plays
    await page.mouse.move(c.x - 150, c.y - 80, { steps: 6 });
    await page.mouse.move(c.x + 150, c.y + 80, { steps: 6 });
    await wait(page, 700);
    st = await openState(page);
    const h1 = await frameHash(page);
    await wait(page, 500);
    const h2 = await frameHash(page);
    ok(st.played, `first-input ${id}: a move over the piece plays it (played ${st.played})`);
    ok(h1 !== h0 && h1 !== h2, `first-input ${id}: it is running (frames differ ${h0} ${h1} ${h2})`);
    if (id === 'bdl-012') {
      // a piece that is clicked: the move that played it did not say "click", so the chip stays until the press
      ok(st.chip.op > 0.95, `first-input ${id}: a click piece keeps its chip after the first move (${st.chip.text}, chip ${st.chip.op})`);
      // inside the piece, clear of the arrows (the tile's own place on the wall may be anywhere)
      const mid = { x: (st.content.l + st.content.r) / 2, y: (st.content.t + st.content.b) / 2 };
      await page.mouse.move(mid.x - 60, mid.y - 40, { steps: 6 });
      await page.mouse.move(mid.x + 40, mid.y + 40, { steps: 6 });
      await wait(page, 500);
      ok((await openState(page)).chip.op > 0.95, `first-input ${id}: 60px of travel is not a click, the chip is still up`);
      await page.mouse.down();
      await page.mouse.up();
      await wait(page, 700);
      ok((await openState(page)).chip.op < 0.05, `first-input ${id}: a press on the piece takes the chip away`);
    } else {
      ok(st.chip.op < 0.05, `first-input ${id}: a piece that is moved over loses its chip after 60px of travel (chip ${st.chip.op})`);
    }
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await page.mouse.move(1, 1);
  }
  // stepping on starts the next piece still, with its chip
  const a = await center(page, labelOf(rows[3]));
  await page.mouse.move(a.x, a.y, { steps: 4 });
  await page.mouse.click(a.x, a.y);
  await wait(page, 1700);
  await page.mouse.move(a.x - 100, a.y, { steps: 5 });
  await wait(page, 500);
  ok((await openState(page)).played, 'first-input: the open piece is played after a move');
  await page.keyboard.press('ArrowRight');
  await wait(page, 1700);
  const nx = await openState(page);
  ok(!nx.played && nx.chip.op > 0.95, `first-input: the piece stepped to starts still, with its chip (${nx.id}, played ${nx.played}, chip ${nx.chip.op})`);
  await ctx.close();
}

{ // chip-life: a nudge while the piece comes up plays nothing and costs no chip; a small move plays it and the chip stays a while, then goes
  const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
  const page = await ctx.newPage();
  watch(page, 'try chip-life');
  await settle(page);
  const rows = await data(page);
  for (const [id, nudgeAt] of [['bdl-012', 150], ['bdl-013', 900]]) {
    const c = await center(page, labelOf(rows.find((x) => x.id === id)));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, nudgeAt);
    await page.mouse.move(c.x + 8, c.y + 3);
    await wait(page, 1900 - nudgeAt);
    let st = await openState(page);
    ok(!st.played && st.chip.op > 0.95, `chip-life ${id}: a nudge ${nudgeAt}ms into the open plays nothing and the chip is up (played ${st.played}, chip ${st.chip.op})`);
    // the first move after that: it plays, and the chip stays a while
    await page.mouse.move(c.x + 30, c.y + 10, { steps: 4 });
    await wait(page, 900);
    st = await openState(page);
    ok(st.played && st.chip.op > 0.95, `chip-life ${id}: a first move plays it and the chip is still up a second later (played ${st.played}, chip ${st.chip.op})`);
    await wait(page, 2400);
    st = await openState(page);
    ok(st.chip.op < 0.05, `chip-life ${id}: and it goes on its own a few seconds after (chip ${st.chip.op})`);
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await page.mouse.move(1, 1);
    await wait(page, 300);
  }
  await ctx.close();
}

{ // first-input on a touch screen: a tap on the piece plays it
  const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, 'try first-input touch');
  await settle(page);
  const rows = await data(page);
  const e = rows.find((x) => x.id === 'bdl-012');
  const c = await center(page, labelOf(e));
  await page.touchscreen.tap(c.x, c.y);
  await wait(page, 1700);
  let st = await openState(page);
  ok(st.chip.op > 0.95 && !st.played && /^Touch|^Drag|^Click/.test(st.chip.text), `first-input touch: open, the chip is up and speaks to a finger (${st.chip.text})`);
  await page.touchscreen.tap(st.content.l + 40, st.content.t + 200);
  await wait(page, 700);
  st = await openState(page);
  ok(st.played && st.chip.op < 0.05, `first-input touch: a tap on the piece plays it and the chip fades (played ${st.played}, chip ${st.chip.op})`);
  await ctx.close();
}

await finish();
