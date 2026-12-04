// phone-header: the phone (task 144): the /lab/ header under 480px, and every other page as it was
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone-header.mjs).
import { BASE, URL, ok, wait, shot, watch, context, data, finish } from './lib.mjs';
{ // the header: on /lab/ under 480px the links are 14px with a 44px hit area each, on one line with the wordmark (which wraps to its two lines) and the switch, and under 360 on a line of their own; every other page's header as it was
  for (const [w, h] of [[390, 844], [360, 780], [320, 568], [479, 800]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, `header ${w}`);
    await page.goto(URL);
    await wait(page, 1800);
    const r = await page.evaluate(() => {
      const bx = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
      const links = [...document.querySelectorAll('header nav a')];
      const parts = [document.querySelector('header .wordmark'), ...links, document.getElementById('theme-toggle')].map(bx);
      const mid = (p) => (p.t + p.b) / 2;
      return { links: links.map((a) => ({ ...bx(a), fs: parseFloat(getComputedStyle(a).fontSize), text: a.textContent })), parts, spread: Math.max(...parts.map(mid)) - Math.min(...parts.map(mid)), rowSpread: Math.max(...links.map((a) => mid(bx(a)))) - Math.min(...links.map((a) => mid(bx(a)))), right: Math.max(...parts.map((p) => p.r)), hh: document.querySelector('header').getBoundingClientRect().height, sx: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    const why = [];
    for (const l of r.links) {
      if (l.h < 43.5 || l.w < 43.5) why.push(`${l.text} hit area ${l.w.toFixed(0)}x${l.h.toFixed(0)}`);
      if (l.fs < 14) why.push(`${l.text} is ${l.fs}px type`);
      if (l.l < -0.5 || l.r > w + 0.5) why.push(`${l.text} outside the window`);
    }
    if (r.rowSpread > 2) why.push(`the links are not in one row (${r.rowSpread.toFixed(1)}px apart)`);
    if (w >= 360 && r.spread > 12) why.push(`the wordmark, the links and the switch are not on one line (${r.spread.toFixed(1)}px)`);
    if (r.right > w + 0.5 || r.sx > 0) why.push(`outside the window (right ${r.right.toFixed(0)}, sideways ${r.sx})`);
    ok(why.length === 0, `header /lab/ ${w}: four 14px links with 44px hit areas, ${w >= 360 ? 'on one line with the wordmark and the switch' : 'on a line of their own'}, inside the window (header ${r.hh.toFixed(0)}px)${why.length ? ': ' + why.join('; ') : ''}`);
    if (w !== 479) await shot(page, `header-lab-${w}`);
    await ctx.close();
  }
  const ctx = await context({ w: 390, h: 844, scheme: 'dark', touch: true });
  const page = await ctx.newPage();
  watch(page, 'header other pages');
  const seen = [];
  for (const path of ['/', '/about/', '/lab/experiments/']) {
    await page.goto(BASE + path);
    await wait(page, 1200);
    seen.push(await page.evaluate((path) => ({ path, hh: Math.round(document.querySelector('header').getBoundingClientRect().height), first: getComputedStyle(document.querySelector('header .wordmark .wm-line')).display, nav: getComputedStyle(document.querySelector('header nav')).display, sheet: [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => /data-zone="lab"\] header|data-zone=lab\] header/.test(r.cssText)); } catch (e) { return false; } }) }), path));
  }
  ok(seen.every((x) => x.first === 'block' && x.nav === 'grid' && x.hh > 90 && !x.sheet), `header other pages at 390: still the two-line wordmark and the two-by-two links, and the one-line rule is not on them ${JSON.stringify(seen)}`);
  await ctx.close();
}

await finish();
