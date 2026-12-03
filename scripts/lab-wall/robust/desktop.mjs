// desktop: open and close by the button, Esc and Back, double clicks, stepping, the scheme and resizes with a piece open, the keyboard (desktop-b has the rest of the desktop pass)
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/desktop.mjs).
import { URL, ok, wait, shot, watch, context, data, labelOf, rects, dev, state, openRect, yOpen, center, door, baseline, baseState, closed, settle, setBaseline, setBaseState, finish } from './lib.mjs';
// ---------- desktop ----------
{
  const ctx = await context({ raf: true });
  const page = await ctx.newPage();
  watch(page, 'desk');
  await settle(page);
  const rows = await data(page);
  const byId = (id) => rows.find((e) => e.id === id);
  const lbl = (id) => labelOf(byId(id));
  setBaseline(await rects(page));
  setBaseState(await state(page));
  ok(baseState.view === 'wall' && Object.keys(baseline).length === rows.length, `first view is the wall with a tile for every listed piece (${baseState.view})`);
  ok(baseState.sx <= 0, 'no horizontal scroll: ' + baseState.sx);
  const startHist = baseState.histLen;
  await page.evaluate(() => window.scrollTo({ top: 40, behavior: 'instant' }));
  await wait(page, 200);
  setBaseline(await rects(page));

  { // five pieces, opened and closed by the button, Esc and Back, mixed
    const pick = rows.slice(0, 5).map((e) => e.id);
    const how = ['button', 'esc', 'history', 'button', 'esc'];
    for (let i = 0; i < pick.length; i++) {
      const label = lbl(pick[i]);
      const c = await center(page, label);
      await page.mouse.move(c.x, c.y, { steps: 6 });
      await page.mouse.click(c.x, c.y);
      await wait(page, 1400);
      const r = await openRect(page);
      ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && Math.abs(r.x) < 2 && Math.abs(r.y) < 2, `open ${pick[i]} fills the window ${JSON.stringify(r)}`);
      const st = await state(page);
      ok(st.cur === label && st.hash === '#' + pick[i] && st.blank.length === 0 && st.locked && st.scrim, `open ${pick[i]} state ${st.cur} ${st.hash} blank=${st.blank}`);
      ok(st.histLen === startHist + 1, `one history entry pushed (${startHist} -> ${st.histLen})`);
      if (i === 0) await shot(page, 'open-desk');
      if (how[i] === 'button') await page.click('[data-lw=back]');
      else if (how[i] === 'esc') await page.keyboard.press('Escape');
      else await page.goBack();
      await closed(page, `close ${pick[i]} via ${how[i]}`, yOpen, label);
      const h = await page.evaluate(() => location.hash);
      ok(h === '', `hash cleared after ${how[i]} (${h})`);
      const hl = await page.evaluate(() => history.length);
      ok(hl === startHist + 1 || hl === startHist, `no stray entries left (${hl}, started ${startHist})`);
      await page.mouse.move(1, 1);
    }
  }
  { // a second tile clicked while the first is still opening
    // b first, then a: a's point is read after the last scroll, so the first click lands on it
    const b = await center(page, lbl(rows[3].id));
    const a = await center(page, lbl(rows[0].id));
    await page.mouse.move(a.x, a.y, { steps: 4 });
    await page.mouse.click(a.x, a.y);
    await wait(page, 120);
    await page.mouse.click(b.x, b.y);
    await wait(page, 150);
    await page.mouse.click(a.x + 5, a.y + 5);
    await wait(page, 1300);
    const st = await state(page);
    ok(st.cur === lbl(rows[0].id), `second click while opening ignored, still ${st.cur}`);
    await page.keyboard.press('Escape');
    await closed(page, 'after double click', yOpen);
    await page.mouse.move(1, 1);
  }
  { // double-click then Esc spam
    const a = await center(page, lbl(rows[1].id));
    await page.mouse.move(a.x, a.y, { steps: 4 });
    await page.mouse.dblclick(a.x, a.y);
    await wait(page, 300);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    await closed(page, 'dblclick + Esc spam', yOpen);
    await page.mouse.move(1, 1);
  }
  { // close and open again at once
    const a = await center(page, lbl(rows[2].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 900);
    await page.keyboard.press('Escape');
    await page.mouse.click(a.x, a.y);
    await wait(page, 100);
    await page.mouse.click(a.x, a.y);
    await wait(page, 1500);
    const st = await state(page);
    ok(st.cur === null || st.hash !== '', `close then click at once: ${st.cur} ${st.hash} hist=${st.histLen}`);
    if (st.cur) { await page.keyboard.press('Escape'); await wait(page, 1200); }
    await closed(page, 'after close+click', yOpen);
    await page.mouse.move(1, 1);
    const hl = await page.evaluate(() => history.length);
    ok(hl <= startHist + 2, `history not piling up (${hl})`);
  }
  { // stepping: arrows, buttons, wrap, twelve quick steps
    const a = await center(page, lbl(rows[0].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 1400);
    await page.keyboard.press('ArrowRight');
    await wait(page, 200);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await wait(page, 1400);
    let st = await state(page);
    ok(st.hash === '#' + rows[3].id, `3 right from ${rows[0].id} -> ${st.hash}`);
    const r = await openRect(page);
    ok(Math.abs(r.x) < 2 && Math.abs(r.w - r.vw) < 2, 'stepped tile settled full window');
    const cnt = await page.evaluate(() => document.querySelector('[data-lw=count]').textContent);
    ok(new RegExp(`^4 of ${rows.length}$`).test(cnt), 'counter reads ' + cnt);
    await page.keyboard.press('ArrowLeft');
    await wait(page, 100);
    await page.click('[data-lw=prev]');
    await wait(page, 100);
    await page.click('[data-lw=next]');
    await wait(page, 1400);
    st = await state(page);
    ok(st.hash === '#' + rows[2].id, `left, prev, next -> ${st.hash}`);
    for (let i = 0; i < 12; i++) { await page.keyboard.press('ArrowRight'); await wait(page, 40); }
    await wait(page, 1500);
    st = await state(page);
    ok(!!st.cur && st.blank.length === 0, `twelve quick rights lands on ${st.hash}, blank=${st.blank}`);
    const idNow = await page.evaluate(() => {
      const l = document.querySelector('.lw-tile.lw-open').getAttribute('aria-label');
      const d = JSON.parse(document.querySelector('[data-lw=data]').textContent);
      return d.find((e) => 'Open ' + e.title === l).id;
    });
    ok(st.hash.slice(1) === idNow, 'hash matches the piece after the spam');
    const expect12 = rows[(2 + 12) % rows.length].id;
    ok(idNow === expect12, `twelve steps from ${rows[2].id} land on ${expect12} (${idNow})`);
    const hl = await page.evaluate(() => history.length);
    ok(hl === startHist + 1, `stepping pushed nothing new (${hl})`);
    await page.click('[data-lw=back]');
    await closed(page, 'after stepping', yOpen);
    await page.mouse.move(1, 1);
  }
  { // the visit link and the "coming soon" mark
    const live = rows.find((e) => e.live && e.href);
    const soon = rows.find((e) => !e.live);
    if (live) {
      const a = await center(page, labelOf(live));
      await page.mouse.click(a.x, a.y);
      await wait(page, 1400);
      const v = await page.evaluate(() => {
        const x = document.querySelector('[data-lw=visit]');
        return { tag: x.tagName, href: x.getAttribute('href'), hidden: x.hidden, text: x.textContent.trim(), soon: document.querySelector('[data-lw=soon]').hidden, tryl: document.querySelector('[data-lw=chip-text]').textContent, meta: document.querySelector('[data-lw=meta]').textContent };
      });
      ok(v.tag === 'A' && v.href === live.href && !v.hidden && v.soon && v.text === 'Visit ' + live.title, 'visit link ' + JSON.stringify(v));
      ok(v.meta.includes(live.kindLabel + ' · ' + live.month + ' · ' + live.designation) && v.meta.endsWith(live.designation), 'meta line has the kind, the month and, last, the number: ' + v.meta);
      await page.keyboard.press('Escape');
      await closed(page, 'after visit check', yOpen);
      await page.mouse.move(1, 1);
    }
    if (soon) {
      const n = await center(page, labelOf(soon));
      await page.mouse.click(n.x, n.y);
      await wait(page, 1400);
      const s = await page.evaluate(() => ({ visit: document.querySelector('[data-lw=visit]').hidden, soon: document.querySelector('[data-lw=soon]').hidden, soonText: document.querySelector('[data-lw=soon]').textContent }));
      ok(s.visit && !s.soon && s.soonText === 'Coming soon', 'a piece that is not live has no link and says Coming soon ' + JSON.stringify(s));
      await page.keyboard.press('Escape');
      await closed(page, 'after coming soon', yOpen);
      await page.mouse.move(1, 1);
    }
  }
  { // the scheme switched with a piece open, and with the wall showing
    const label = lbl(rows[4].id);
    const a = await center(page, label);
    await page.mouse.click(a.x, a.y);
    await wait(page, 1300);
    const before = await page.evaluate(() => document.documentElement.dataset.scheme);
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 500);
    await shot(page, 'scheme-open');
    const after = await page.evaluate(() => document.documentElement.dataset.scheme);
    ok(after !== before, `scheme flipped while open: ${before} -> ${after}`);
    let st = await state(page);
    ok(st.blank.length === 0 && st.cur === label, 'the open piece survives the scheme flip');
    await page.keyboard.press('Escape');
    await closed(page, 'after scheme toggle', yOpen);
    await page.mouse.move(1, 1);
    await page.evaluate(() => document.getElementById('theme-toggle').click());
    await wait(page, 600);
    const back = await page.evaluate(() => document.documentElement.dataset.scheme);
    ok(back === before, 'scheme back on the wall: ' + back);
    st = await state(page);
    ok(st.blank.length === 0, 'the wall redrawn after the flip: blank=' + st.blank);
  }
  { // resize between desktop and phone with a piece open: the counter shows once, in the right place
    const a = await center(page, lbl(rows[5].id));
    await page.mouse.click(a.x, a.y);
    await wait(page, 1300);
    const N = rows.length;
    let d = await door(page);
    ok(d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && !d.placeFirst, 'desktop: the pill shows the counter, the meta line does not ' + JSON.stringify(d));
    await page.setViewportSize({ width: 390, height: 844 });
    await wait(page, 1100);
    d = await door(page);
    ok(!d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && d.placeFirst && d.meta.startsWith(d.count + ' · '), 'resized to 390: the counter is first in the card\'s meta line, once, and the pill is gone ' + JSON.stringify(d));
    let r = await openRect(page);
    // The door is the window less any scrollbar gutter (html keeps a stable gutter on /lab/), and the open tile fills the door.
    ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && r.vw > 390 - 20 && Math.abs(r.vh - 844) < 2, 'open tile resized to the phone window ' + JSON.stringify(r));
    await shot(page, 'resize-390-open');
    const stp = await state(page);
    ok(stp.sx <= 0 && stp.blank.length === 0, 'phone width, piece open: no sideways scroll, no blank ' + stp.sx);
    await page.keyboard.press('ArrowRight');
    await wait(page, 1200);
    d = await door(page);
    ok(!d.pill && !d.metaNum && new RegExp(`^\\d+ of ${N}$`).test(d.count) && d.placeFirst && d.meta.startsWith(d.count + ' · '), 'stepped at 390: still once, in the meta line ' + JSON.stringify(d));
    await page.setViewportSize({ width: 1440, height: 900 });
    await wait(page, 1100);
    d = await door(page);
    ok(d.pill && !d.metaNum && !/\d+ of \d+/.test(d.meta) && new RegExp(`^\\d+ of ${N}$`).test(d.count), 'back to 1440: the pill shows it once and the meta line does not ' + JSON.stringify(d));
    r = await openRect(page);
    ok(r && Math.abs(r.w - r.vw) < 2 && Math.abs(r.h - r.vh) < 2 && r.vw > 1440 - 20 && Math.abs(r.vh - 900) < 2, 'open tile back to the desktop window ' + JSON.stringify(r));
    await page.keyboard.press('Escape');
    await closed(page, 'after resize round trip', yOpen);
    await page.mouse.move(1, 1);
  }
  { // resize while closed
    await page.setViewportSize({ width: 1000, height: 700 });
    await wait(page, 800);
    await page.setViewportSize({ width: 1440, height: 900 });
    await wait(page, 1000);
    const now = await rects(page);
    ok(dev(baseline, now) < 3.5, 'the wall re-fits after a resize ' + dev(baseline, now).toFixed(1));
  }
  { // keyboard: Tab reaches every tile; the open piece keeps focus inside
    await page.goto(URL);
    await wait(page, 2000);
    await page.mouse.move(1, 1);
    const seen = [];
    for (let i = 0; i < rows.length + 30; i++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-label') || a.textContent.trim().slice(0, 14) || a.tagName; }));
    }
    const got = new Set(seen.filter((s) => s.startsWith('Open ')));
    ok(rows.every((e) => got.has(labelOf(e))), `Tab reaches every tile (${got.size} of ${rows.length})`);
    // keyboard focus is one ring (the tile's ::after, the same accent ring as hover), never a second outline, in both schemes
    for (const scheme of ['dark', 'light']) {
      await page.evaluate((sc) => { document.documentElement.setAttribute('data-scheme', sc); }, scheme);
      await page.mouse.move(1, 1);
      await page.evaluate(() => document.activeElement?.blur());
      for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.classList.contains('lw-tile'))); i++) await page.keyboard.press('Tab');
      await wait(page, 400);
      const ring = await page.evaluate(() => {
        const a = document.activeElement; if (!a.classList.contains('lw-tile')) return null;
        const cs = getComputedStyle(a), af = getComputedStyle(a, '::after');
        const hot = document.querySelectorAll('.lw-tile.lw-hot');
        return { ow: cs.outlineWidth, os: cs.outlineStyle, sh: af.boxShadow, op: af.opacity, hot: hot.length, hotIsFocus: hot.length === 1 && hot[0] === a };
      });
      ok(ring && (ring.os === 'none' || ring.ow === '0px') && /0px 0px 0px 2px/.test(ring.sh) && ring.op === '1' && ring.hotIsFocus, `keyboard focus is one 2px ring, no outline, and the focused tile is the one awake tile (${scheme}): ` + JSON.stringify(ring));
    }
    { // keyboard focus leads a resting pointer: hover one tile, Tab to another without moving the mouse; only the focused one is awake
      await page.evaluate(() => document.activeElement?.blur());
      const hc = await center(page, labelOf(rows[rows.length - 1]));
      await page.mouse.move(hc.x, hc.y, { steps: 4 });
      await wait(page, 500);
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const okTile = await page.evaluate((lab) => { const a = document.activeElement; return a?.classList.contains('lw-tile') && a.getAttribute('aria-label') !== lab; }, labelOf(rows[rows.length - 1]));
        if (okTile) break;
      }
      await wait(page, 400);
      const lead = await page.evaluate(() => { const a = document.activeElement; const hot = [...document.querySelectorAll('.lw-tile.lw-hot')]; return { focus: a?.getAttribute('aria-label'), hot: hot.map((t) => t.getAttribute('aria-label')) }; });
      ok(lead.hot.length === 1 && lead.hot[0] === lead.focus, 'keyboard focus leads a pointer resting on another tile: one awake tile, the focused one ' + JSON.stringify(lead));
    }
    await page.evaluate(() => document.querySelector('.lw-tile').focus());
    await page.keyboard.press('Enter');
    await wait(page, 1400);
    const first = await page.evaluate(() => document.querySelector('.lw-tile').getAttribute('aria-label'));
    let st = await state(page);
    ok(st.cur === first, 'Enter opens the focused tile ' + st.cur);
    const f = await page.evaluate(() => document.activeElement.getAttribute('data-lw'));
    ok(f === 'back', 'focus moves into the open piece: ' + f);
    const inDoor = () => page.evaluate(() => { const a = document.activeElement; return a.closest('[data-lw=door]') ? 'door' : a.tagName + '.' + a.className; });
    for (let i = 0; i < 9; i++) await page.keyboard.press('Tab');
    ok((await inDoor()) === 'door', 'Tab stays inside the open piece: ' + (await inDoor()));
    for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+Tab');
    ok((await inDoor()) === 'door', 'Shift+Tab stays inside the open piece: ' + (await inDoor()));
    await page.keyboard.press('Escape');
    await closed(page, 'keyboard open/close', undefined, first);
    await page.keyboard.press('Space');
    await wait(page, 1300);
    st = await state(page);
    ok(st.cur === first, 'Space opens the focused tile');
    // no pointer can start a piece opened from the keyboard, so it starts on its own once its chip has been read
    await wait(page, 3500);
    const kbPlayed = await page.evaluate(() => document.querySelector('[data-lw=door]')?.classList.contains('lw-played') ?? false);
    ok(kbPlayed, `a piece opened from the keyboard starts on its own (played ${kbPlayed})`);
    await page.keyboard.press('Escape');
    await closed(page, 'space open/close');
  }
  await ctx.close();
}

await finish();
