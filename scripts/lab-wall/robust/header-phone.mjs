// header-phone: the phone header has no bulb; a tap on the edge of Contact goes to Contact
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/header-phone.mjs).
import { URL, ok, wait, watch, context, finish } from './lib.mjs';
// ---------- the header on a phone has no bulb, in both schemes ----------
for (const scheme of ['light', 'dark']) {
  const ctx = await context({ w: 390, h: 844, scheme, touch: true });
  const page = await ctx.newPage();
  watch(page, `phone ${scheme}`);
  await page.goto(URL);
  await wait(page, 2200);
  const b = await page.evaluate(() => ({ bulbs: document.querySelectorAll('[data-lw=bulb], .lw-bulb').length, lamps: document.querySelectorAll('.lw-lamp').length, sw: document.querySelector('#theme-toggle').getBoundingClientRect().width > 0 }));
  ok(b.bulbs === 0 && b.lamps === 0 && b.sw, `no bulb and no lamp on a 390 ${scheme} touch viewport, the light/dark switch still in the header ` + JSON.stringify(b));
  await ctx.close();
}

// ---------- the nav on a phone: a tap on the edge of "Contact" goes to Contact ----------
// With no bulb the header's gaps are the site's own again: the nav links answer their own taps, to the last pixel.
for (const w of [390, 360]) {
  const ctx = await context({ w, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, `nav tap ${w}`);
  await page.goto(URL);
  await wait(page, 1800);
  const r = await page.evaluate(() => {
    const out = { links: 0, samples: 0, stray: 0, sw: 0, swSamples: 0 };
    // every point, half a pixel apart, across the whole box of each nav link and of the switch
    // (the links' 44px hit areas touch edge to edge, so a point within half a pixel of a shared edge belongs to either: the links are swept from a pixel in: a point is snapped to the pixel grid, so the pixel on a shared edge is either one's)
    const sweep = (el, f, edge = 0.01) => {
      const b = el.getBoundingClientRect();
      for (let x = b.left + edge; x < b.right - edge + 0.01; x += 0.5) for (let y = b.top + 0.01; y < b.bottom; y += 0.5) f(document.elementFromPoint(x, y));
    };
    for (const a of document.querySelectorAll('header nav a')) {
      out.links++;
      sweep(a, (e) => { out.samples++; if (!a.contains(e)) out.stray++; }, 1.01);
    }
    const t = document.querySelector('#theme-toggle');
    sweep(t, (e) => { out.swSamples++; if (!(e && t.contains(e))) out.sw++; });
    return out;
  });
  ok(r.links === 4 && r.samples > 400 && r.stray === 0, `nav ${w}: every point of every nav link answers with that link (${r.samples} points over ${r.links} links; other ${r.stray})`);
  ok(r.sw === 0 && r.swSamples > 100, `nav ${w}: every point of the light/dark switch answers with the switch (${r.swSamples} points; other ${r.sw})`);
  const edge = await page.evaluate(() => { const a = [...document.querySelectorAll('header nav a')].find((x) => x.textContent.trim() === 'Contact'); const b = a.getBoundingClientRect(); return { x: b.right - 0.5, y: b.top + b.height / 2 }; });
  await Promise.all([page.waitForURL(/\/contact\/?$/, { timeout: 8000 }).catch(() => {}), page.touchscreen.tap(edge.x, edge.y)]);
  ok(/\/contact\/?$/.test(page.url()), `nav ${w}: a tap on the right edge of "Contact" goes to Contact (${page.url()})`);
  await ctx.close();
}

await finish();
