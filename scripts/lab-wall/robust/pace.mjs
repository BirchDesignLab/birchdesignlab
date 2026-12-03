// pace: the flight keeps its pace at 4x CPU throttle
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/pace.mjs).
import { ok, wait, watch, context, settle, finish } from './lib.mjs';
// ---------- the flight keeps its pace on a slow machine ----------
// Opening and closing run on the compositor (wall.ts, the flight): at 4x CPU throttle the Field Guide and the Portal still
// open in at least 24 animation frames (frames in which the tile's box on screen moved), and no task over 100ms starts
// while the tile flies (from the click or the key until its flight has finished). The piece's first full-size frame is
// drawn after that, once it has landed: its length is reported, not judged.
async function pace(id) {
  const ctx = await context({ scheme: 'dark' });
  await ctx.addInitScript(() => {
    window.__lt = [];
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* no long task timing */ }
  });
  const page = await ctx.newPage();
  watch(page, `pace ${id}`);
  await settle(page);
  const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const x = g && g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none'; });
  const c = await page.evaluate((id) => { const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`); t.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await wait(page, 600);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await wait(page, 300);
  // every animation frame from the press until the tile has no flight running: whether its box on screen moved
  const sample = () => page.evaluate((id) => {
    const t = document.querySelector(`.lw-tile[data-lw-id="${id}"]`);
    const f = window.__fl = { moved: 0, t0: performance.now(), end: 0, lt0: window.__lt.length, done: false, began: false };
    let last = '';
    const step = () => {
      const now = performance.now() - f.t0;
      const r = t.getBoundingClientRect();
      const k = [r.left, r.top, r.width, r.height].map((v) => v.toFixed(1)).join(',');
      if (last && k !== last) f.moved++;
      last = k;
      const flying = t.getAnimations().some((a) => a.playState === 'running');
      if (flying) f.began = true;
      if ((f.began && !flying) || now > 4000) { f.end = now; f.done = true; return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, id);
  const read = () => page.evaluate(() => {
    const f = window.__fl;
    const lt = window.__lt.slice(f.lt0).map((e) => ({ at: e.t - f.t0, d: e.d }));
    const during = lt.filter((e) => e.at >= -5 && e.at < f.end);
    const after = lt.filter((e) => e.at >= f.end && e.at < f.end + 400);
    return { frames: f.moved, ms: Math.round(f.end), worst: Math.round(Math.max(0, ...during.map((e) => e.d))), long: during.length, land: Math.round(Math.max(0, ...after.map((e) => e.d))) };
  });
  await sample();
  await page.mouse.click(c.x, c.y);
  await page.waitForFunction(() => window.__fl.done, null, { timeout: 20000 });
  await wait(page, 600);
  const open = await read();
  await wait(page, 600);
  await sample();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__fl.done, null, { timeout: 20000 });
  await wait(page, 600);
  const shut = await read();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ctx.close();
  return { gpu, open, shut };
}
for (const id of ['bdl-011', 'bdl-010']) {
  const r = await pace(id);
  const say = (x) => `${x.frames} frames in ${x.ms}ms, longest task ${x.worst}ms (${x.long} over 50ms), first landed frame ${x.land}ms`;
  ok(/NVIDIA|AMD|Intel|Apple/i.test(r.gpu) && !/SwiftShader/i.test(r.gpu), `pace ${id}: on the GPU (${r.gpu})`);
  ok(r.open.frames >= 24 && r.open.worst <= 100, `pace ${id}: at 4x CPU it opens in at least 24 frames with no task over 100ms in flight (${say(r.open)})`);
  ok(r.shut.frames >= 12 && r.shut.worst <= 100, `pace ${id}: at 4x CPU it closes smoothly with no task over 100ms in flight (${say(r.shut)})`);
}

await finish();
