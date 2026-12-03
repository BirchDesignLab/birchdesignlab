// late: a web font that lands after the wall was measured (LATE_RUNS runs per case)
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/late.mjs).
import { ok, wait, liveNow, untilLive, LATE_RUNS, lateLoad, lateOk, lateWhy, lateRuns, finish } from './lib.mjs';
for (const w of [1440, 1280]) {
  // the fonts land first, then the scripts
  const a = await lateLoad({ w, tag: 'late font ' + w, run: async (page, g) => {
    await wait(page, 400);
    g.fonts();
    await wait(page, 800);
    const heldLive = await liveNow(page);
    g.scripts();
    await untilLive(page);
    await wait(page, 600);
    return { heldLive };
  } });
  // Since task 142 the head (headline, sentence, the view row) takes the same lines in the fallback face and in the web face, so the
  // top has nothing to move when the fonts land at these widths: this case asks only that the lower edge held at every read. The cases
  // below (and in held-box.mjs) that still ask for a top that moves are the waived ones (#338).
  ok(!a.seen.heldLive && a.samples > 0 && a.live && a.span <= 1, `late font ${w}: fonts landed while the engine was held, then it mounted; the lower edge held at every read (${lateWhy(a)})`);

  // the engine first, then the fonts: the box follows its top without anyone measuring again
  const b = await lateRuns(LATE_RUNS, `late font engine-first ${w}`, (tag) => lateLoad({ w, tag, run: async (page, g) => {
    await wait(page, 400);
    g.scripts();
    await untilLive(page);
    await wait(page, 300);
    const liveBefore = await liveNow(page);
    g.fonts();
    await wait(page, 1200);
    return { liveBefore };
  } }));
  const liveFirst = b.runs.filter((r) => r.seen.liveBefore).length;
  const moved = b.runs.filter((r) => r.moved >= 10).length;
  ok(liveFirst === b.n && moved === b.n, `late font ${w}, engine first: the engine was live before the fonts landed and the top moved, in ${liveFirst} and ${moved} of ${b.n} runs`);
  ok(b.held === b.n, `late font ${w}, engine first: the lower edge never moves at any read, in every run (${b.held} of ${b.n} runs; ${b.runs.filter((r) => !lateOk(r)).map(lateWhy).join('; ') || 'none out of line'})`);
}

await finish();
