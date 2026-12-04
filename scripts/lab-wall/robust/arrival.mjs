// arrival: arriving from a link: no ring on Back until a key, a phone visitor back at the top
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/arrival.mjs).
import { URL, ok, wait, watch, context, settle, finish } from './lib.mjs';
// ---------- arriving from a link (fix pass) ----------
// A piece opened from a shared link (or a pointer) shows no focus ring on Back before the visitor's first key; one opened from the
// keyboard keeps it. Closing a piece that a link opened leaves a phone visitor at the top of the wall.
{
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch });
    const page = await ctx.newPage();
    watch(page, `arrival ${w}`);
    await page.goto(URL + '#bdl-010');
    await wait(page, 3000);
    const ring = () => page.evaluate(() => { const b = document.querySelector('[data-lw=back]'); const cs = getComputedStyle(b); return { focused: document.activeElement === b, outline: cs.outlineStyle, w: cs.outlineWidth, open: !!document.querySelector('.lw-tile.lw-open') }; });
    let r = await ring();
    ok(r.open && r.focused && r.outline === 'none', `arrival ${w}: a cold load of a link opens the piece with Back focused and no ring on it (${JSON.stringify(r)})`);
    await page.keyboard.press('Tab');
    await wait(page, 200);
    const after = await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { n: a.getAttribute('data-lw'), outline: cs.outlineStyle }; });
    ok(after.outline === 'solid', `arrival ${w}: the first key brings the ring back on what Tab reaches (${JSON.stringify(after)})`);
    await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    const sy = await page.evaluate(() => ({ y: scrollY, hash: location.hash }));
    ok(sy.hash === '' && (w > 500 ? true : sy.y === 0), `arrival ${w}: closed, the hash is gone${w > 500 ? '' : ' and a phone visitor is at the top of the wall (' + sy.y + ')'}`);
    await ctx.close();
  }
  { // a piece opened from the keyboard keeps the ring on Back
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'arrival keyboard');
    await settle(page);
    await page.evaluate(() => document.querySelector('.lw-tile').focus());
    await page.keyboard.press('Enter');
    await wait(page, 2200);
    const r = await page.evaluate(() => { const b = document.querySelector('[data-lw=back]'); const cs = getComputedStyle(b); return { focused: document.activeElement === b, outline: cs.outlineStyle, fv: b.matches(':focus-visible') }; });
    ok(r.focused && r.fv && r.outline === 'solid', `arrival keyboard: a piece opened with Enter keeps the ring on Back (${JSON.stringify(r)})`);
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await ctx.close();
  }
}

await finish();
