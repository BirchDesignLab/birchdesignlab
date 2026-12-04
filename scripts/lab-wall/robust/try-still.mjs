// try-still: try me: every piece, opened and stepped to, holds still five seconds with its chip up
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/try-still.mjs).
import { ok, wait, watch, context, data, settle, openState, frameHash, openFirst, finish } from './lib.mjs';
{ // open-still: every piece, opened and stepped to, holds still for five seconds with no input; the chip is up and the piece is not played
  const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
  const page = await ctx.newPage();
  watch(page, 'try open-still');
  await settle(page);
  const rows = await data(page);
  await openFirst(page, rows);
  const moved = [], noChip = [], played = [];
  for (let i = 0; i < rows.length; i++) {
    const a = await frameHash(page);
    await wait(page, 5000);
    const b = await frameHash(page);
    const st = await openState(page);
    if (a !== b) moved.push(st.id);
    if (!(st.chip.op > 0.95 && st.chip.text)) noChip.push(st.id);
    if (st.played) played.push(st.id);
    if (i < rows.length - 1) { await page.keyboard.press('ArrowRight'); await wait(page, 1700); }
  }
  ok(moved.length === 0, `open-still: ${rows.length} pieces, five seconds each with no input, no frame moved${moved.length ? ': ' + moved.join(' ') : ''}`);
  ok(noChip.length === 0, `open-still: the chip is up, with words, on every piece${noChip.length ? ': ' + noChip.join(' ') : ''}`);
  ok(played.length === 0, `open-still: none counts as played without an input${played.length ? ': ' + played.join(' ') : ''}`);
  await ctx.close();
}

await finish();
