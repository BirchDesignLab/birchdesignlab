// slow: a slow connection: the first paint holds framed tiles and the box never moves
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/slow.mjs).
import { URL, ok, wait, watch, context, finish } from './lib.mjs';
// ---------- slow load ----------
{
  const ctx = await context();
  await ctx.addInitScript(() => {
    window.__samples = [];
    const t0 = performance.now();
    const take = () => {
      const w = document.querySelector('[data-lw=wall]');
      const f = document.querySelector('footer');
      if (w && f && getComputedStyle(w).display !== 'none') {
        const r = w.getBoundingClientRect();
        const fr = f.getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.lw-tile')];
        window.__samples.push({
          t: Math.round(performance.now() - t0), h: Math.round(r.height * 10) / 10, left: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10,
          below: Math.round((fr.top - r.bottom) * 10) / 10, bottom: Math.round((r.bottom + scrollY) * 10) / 10, tiles: tiles.length,
          captioned: tiles.filter((x) => (x.querySelector('.lw-t') || {}).textContent).length,
          drawn: document.querySelectorAll('.lw-drawn').length,
        });
      }
    };
    const loop = () => { take(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  const page = await ctx.newPage();
  watch(page, 'slow');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) });
  await page.goto(URL, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__samples && window.__samples.some((s) => s.drawn > 0), null, { timeout: 60000 }).catch(() => {});
  await wait(page, 4000);
  const samples = await page.evaluate(() => window.__samples);
  const first = samples[0];
  const firstTiles = samples.find((s) => s.tiles > 0);
  const firstDrawn = samples.find((s) => s.drawn > 0);
  ok(!!first && !!firstTiles && !!firstDrawn, `slow load: samples taken, tiles appear, pictures appear (${samples.length} samples)`);
  if (first && firstTiles && firstDrawn) {
    // The box is sized from what sits above it, so a late web font that reflows the sentence above moves its top and
    // its height together: its lower edge, and the footer under it, stay where they are. What must never change is the
    // box when the engine takes over: from the moment the tiles are there to the last picture, one height.
    const hs = samples.map((s) => s.h);
    const mounted = samples.filter((s) => s.t >= firstTiles.t).map((s) => s.h);
    const spanM = Math.max(...mounted) - Math.min(...mounted);
    const bots = samples.map((s) => s.bottom);
    const spanB = Math.max(...bots) - Math.min(...bots);
    if (spanM > 1 || spanB > 1) { let last = ''; for (const x of samples) { const k = [x.h, x.bottom, x.below, x.tiles].join('|'); if (k !== last) { console.log('     sample', JSON.stringify(x)); last = k; } } }
    ok(spanM <= 1, `slow load: the wall box does not change height when the engine mounts, nor while the pictures fade in (${Math.min(...mounted)} to ${Math.max(...mounted)})`);
    ok(spanB <= 1, `slow load: the wall's lower edge never moves, from first paint to the last picture (${Math.min(...bots)} to ${Math.max(...bots)}; the height ${Math.min(...hs)} to ${Math.max(...hs)} follows the top as a web font arrives)`);
    const bs = samples.map((s) => s.below);
    ok(Math.max(...bs) - Math.min(...bs) <= 1, `slow load: what sits below the wall does not move relative to it (${Math.min(...bs)} to ${Math.max(...bs)})`);
    const ls = samples.map((s) => s.left + ':' + s.w);
    ok(new Set(ls).size === 1, `slow load: the wall box keeps its width and its full-bleed edge (${[...new Set(ls)].join(', ')})`);
    // Never an empty box: the very first frame the wall shows already has every tile framed and captioned, before any script has arrived.
    ok(first.tiles > 0 && first.captioned === first.tiles && first.drawn === 0, `slow load: the first frame the wall shows already holds framed, captioned tiles (${first.tiles} tiles, ${first.captioned} captioned, at ${first.t}ms)`);
    ok(firstTiles.t < firstDrawn.t && firstTiles.captioned === firstTiles.tiles && firstTiles.drawn === 0, `slow load: framed, captioned tiles come first (${firstTiles.t}ms), then the pictures fade in (${firstDrawn.t}ms; the box was there at ${first.t}ms)`);
  }
  await ctx.close();
}

await finish();
