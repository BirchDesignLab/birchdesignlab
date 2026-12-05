// held-box: the held box on every path into the wall view (LATE_RUNS / 2 runs per path)
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/held-box.mjs).
import { ok, wait, ENGINE_JS, liveNow, untilLive, LATE_RUNS, lateLoad, lateWhat, lateOk, lateWhy, lateRuns, finish } from './lib.mjs';
// ---------- the held box on every path into the wall view ----------
// Nothing used to refit the box for a late font when the wall was reached from the List before the engine arrived, or
// came back after a trip to the List. The fonts and the engine are held (the first script runs), the fonts land, then
// the engine: the wall's lower edge, and so the footer under it, stays where it was from the moment the wall shows. A
// desktop wall that scrolls moves down with its top instead, and its height and every tile hold (lib.mjs, lateHolds).
for (const path of ['List stored, then Wall', 'Wall, List, Wall']) {
  const r = await lateRuns(Math.max(2, Math.ceil(LATE_RUNS / 2)), 'held box ' + path, (tag) => lateLoad({ w: 1440, view: path === 'List stored, then Wall' ? 'list' : null, scripts: ENGINE_JS, tag, run: async (page, g) => {
    await wait(page, 1500);
    if (path !== 'Wall, List, Wall') await page.click('[data-lw-view=wall]');
    else { await page.click('[data-lw-view=list]'); await wait(page, 300); await page.click('[data-lw-view=wall]'); }
    await wait(page, 400);
    g.fonts();
    await wait(page, 900);
    const heldLive = await liveNow(page);
    g.scripts();
    await untilLive(page);
    await wait(page, 700);
    return { heldLive };
  } }));
  ok(r.runs.every((x) => !x.seen.heldLive) && r.held === r.n, `held box (${path}): the fonts landed while the engine was held, the top moved, and ${lateWhat(r.runs[0])} at every read to the engine mounting (${r.held} of ${r.n} runs; ${r.runs.filter((x) => !lateOk(x)).map(lateWhy).join('; ') || 'none out of line'})`);
}

await finish();
