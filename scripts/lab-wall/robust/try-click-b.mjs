// try-click-b: try me: every piece opened by a click (a tap) on its tile, at 900 light and 390
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/try-click-b.mjs).
import { ok, wait, shot, watch, context, data, labelOf, center, settle, openState, hits, finish } from './lib.mjs';
// click-open: every piece opened the way a visitor opens it (a click on its tile from the wall, the pointer resting there), at once and again after a
// resize: the chip is whole in the strip at the foot of the room, over nothing the piece draws, and a still's picture keeps to its room
for (const [w, h, scheme] of [[900, 700, 'light'], [390, 844, 'dark']]) {
  const touch = w < 720;
  const ctx = await context({ w, h, scheme, touch });
  const page = await ctx.newPage();
  watch(page, `try click-open ${w} ${scheme}`);
  await settle(page);
  const rows = await data(page);
  const bad = [];
  for (const e of rows) {
    const c = await center(page, labelOf(e));
    if (touch) await page.touchscreen.tap(c.x, c.y);
    else { await page.mouse.move(c.x, c.y, { steps: 4 }); await page.mouse.click(c.x, c.y); }
    await wait(page, 1900);
    const st = await openState(page);
    if (!st) { bad.push(`${e.id} did not open`); continue; }
    const k = st.chip.box, cc = st.content;
    const why = [];
    if (!(st.chip.op > 0.95)) why.push('no chip');
    if (k.l < cc.l - 1 || k.r > cc.r + 1 || k.t < cc.b - 1 || k.b > st.face.b + 1) why.push(`chip ${k.l | 0},${k.t | 0},${k.r | 0},${k.b | 0} not in strip ${cc.l | 0},${cc.b | 0},${cc.r | 0},${st.face.b | 0}`);
    if (st.pic && (hits({ l: st.pic.l, t: st.pic.t, r: st.pic.r, b: st.pic.b }, k) || Object.values(st.ctl).some((r) => hits({ l: st.pic.l, t: st.pic.t, r: st.pic.r, b: st.pic.b }, r)))) why.push('picture under a control or the chip');
    if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
    if (e === rows[0] || e.id === 'bdl-006') await shot(page, `try-click-open-${w}-${scheme}-${e.id}`);
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    if (!touch) await page.mouse.move(1, 1);
    await wait(page, 200);
  }
  ok(bad.length === 0, `click-open ${w}x${h} ${scheme}: all ${rows.length} pieces, opened by a click on their tile, show the chip whole in the strip and nothing over what they draw${bad.length ? ': ' + bad.join('; ') : ''}`);
  await ctx.close();
}

await finish();
