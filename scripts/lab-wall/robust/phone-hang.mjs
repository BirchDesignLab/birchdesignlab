// phone-hang: the phone (task 144): the first paint hangs the boxes the engine does; the lead pieces full width, the rest half a row
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone-hang.mjs).
import { URL, ok, wait, watch, context, data, ALL_JS, untilLive, finish } from './lib.mjs';
// ---------- the phone (task 144) ----------
// The phone map hangs the featured pieces, and the large and medium ones, full width and the small ones two to a row (the hang, #152),
// and the first paint (the inline script, reserve.ts) hangs the same boxes the engine does. The open piece's Back, counter and arrows are
// one thumb bar at the foot of the window with a peek of the next piece under them: every target 44px, inside the window, under the
// words' card and so under the piece room and the chip; the peek names the next piece and a tap on it steps there. The site header on
// /lab/ is one line under 480px and every other page's is as it was.

const LEADS = ['bdl-010', 'bdl-014', 'bdl-005']; // the featured row (12-03-26, #152): full width on the phone

const tileBoxes = (page, sel) => page.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(sel)].map((t) => [t.getAttribute('data-lw-id') || t.getAttribute('aria-label'), [t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]])), sel);

for (const [w, h] of [[390, 844], [360, 780]]) {
  { // the first paint equals the mounted wall, and the hang is the lead pieces full width with the rest two-up
    const own = [];
    const ctx = await context({ w, h, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, `phone hang ${w}`, own);
    let release;
    const gate = new Promise((r) => (release = r));
    await page.route(ALL_JS, async (route) => { await gate; await route.continue(); });
    await page.goto(URL, { waitUntil: 'commit' });
    await page.waitForSelector('.lw-tile[data-lw-id]', { state: 'attached' });
    await wait(page, 700);
    const reserved = await tileBoxes(page, '.lw-tile[data-lw-id]');
    const wallH0 = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetHeight);
    release();
    await untilLive(page);
    await wait(page, 1500);
    const mounted = await tileBoxes(page, '.lw-tile');
    const wallH1 = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetHeight);
    const rows = await data(page);
    // both are keyed differently (the first by id, the engine's by caption), so match through the data
    const titleOf = Object.fromEntries(rows.map((e) => [e.id, 'Open ' + e.title]));
    let worst = 0;
    for (const e of rows) {
      const a = reserved[e.id], b = mounted[e.id] || mounted[titleOf[e.id]];
      if (!a || !b) { worst = Infinity; continue; }
      for (let i = 0; i < 4; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    }
    ok(Object.keys(reserved).length === rows.length && worst <= 1 && Math.abs(wallH0 - wallH1) <= 1, `phone ${w}: the first paint's tiles are where the engine puts them (worst ${worst}px over ${rows.length} tiles; the wall ${wallH0} to ${wallH1})`);
    const wallW = await page.evaluate(() => document.querySelector('[data-lw=wall]').offsetWidth);
    // which pieces span the width is the hang's call (src/lib/lab-wall/hang.ts): the featured, large and medium pieces, and a
    // small one that has no partner; the page carries the map it made
    const phoneMap = await page.evaluate(() => JSON.parse(document.querySelector('[data-lw=hang]').textContent).phone);
    const why = [];
    for (const e of rows) {
      const b = mounted[e.id] || mounted[titleOf[e.id]];
      const full = Math.abs(b[2] - (wallW - 12)) <= 1;
      const wide = phoneMap.cells[e.id] && phoneMap.cells[e.id][2] === phoneMap.cols;
      if (wide && !full) why.push(`${e.id} (full width in the hang) is ${b[2]}px of ${wallW}`);
      if (!wide && b[2] > wallW / 2) why.push(`${e.id} (half a row in the hang) is ${b[2]}px of ${wallW}`);
    }
    ok(why.length === 0 && LEADS.every((id) => phoneMap.cells[id]?.[2] === phoneMap.cols), `phone ${w}: the pieces the hang spans across the phone are full width (the Portal and the featured among them) and every other piece is half a row${why.length ? ': ' + why.join('; ') : ''}`);
    ok(own.length === 0 || own.every((x) => !/pageerror/.test(x)), `phone ${w}: no page error while the engine arrives`);
    await ctx.close();
  }

}

await finish();
