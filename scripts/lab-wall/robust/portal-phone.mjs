// portal-phone: on a phone the Portal tile waits for the visitor (#346): the middle tile on screen, ten seconds with no input, at most one slow step
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/portal-phone.mjs).
import { URL, ok, wait, watch, context, untilLive, finish } from './lib.mjs';

// The Portal's miniature writes its style ("2 / 6  Swiss") on its canvas every frame it draws: record each label it writes, in order.
const recordLabels = (ctx) => ctx.addInitScript(() => {
  window.__portal = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    if (/^\d \/ 6 /.test(String(text)) && this.canvas?.closest?.('.lw-tile')?.getAttribute('aria-label') === 'Open The Portal') {
      const log = window.__portal;
      if (log[log.length - 1] !== text) log.push(text);
    }
    return orig.call(this, text, ...rest);
  };
});

for (const [w, h] of [[390, 844], [360, 780]]) {
  const ctx = await context({ w, h, scheme: 'dark', touch: true });
  await recordLabels(ctx);
  const page = await ctx.newPage();
  watch(page, `portal phone ${w}`);
  await page.goto(URL, { waitUntil: 'load' });
  await untilLive(page);
  // the Portal at the middle of the window, so it is the awake tile
  await page.evaluate(() => {
    const t = document.querySelector('.lw-tile[aria-label="Open The Portal"]');
    const r = t.getBoundingClientRect();
    window.scrollTo(0, Math.max(0, scrollY + r.top + r.height / 2 - innerHeight / 2));
  });
  await wait(page, 800);
  const awake = await page.evaluate(() => document.querySelector('.lw-tile[aria-label="Open The Portal"]').classList.contains('lw-hot'));
  await page.evaluate(() => { window.__portal = window.__portal.slice(-1); });
  await wait(page, 10000);
  const seen = await page.evaluate(() => window.__portal);
  ok(awake, `${w}: the Portal is the awake tile at the middle of the window`);
  ok(seen.length >= 1, `${w}: the Portal draws while awake (${seen.length} labels)`);
  ok(seen.length <= 2, `${w}: ten seconds with no input, the Portal steps at most once (${seen.join(' > ')})`);
  await ctx.close();
}
await finish();
