// head: the head and controls (task 142): headline, switch, caps, meta line, one head in both views
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/head.mjs).
import { ok, wait, shot, watch, context, data, labelOf, center, settle, finish } from './lib.mjs';
// ---------- head and controls (task 142) ----------
// The wall has a visible headline ("The Lab") and its sentence, one quiet text row for Wall / List beside the hint, no filter on the
// wall, and no tracked capitals in the wall's words or the open piece's. The open piece's meta line ends with the BDL number.
{
  const words = (page) => page.evaluate(() => {
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const sty = (sel, found) => { const el = found || document.querySelector(sel); if (!el) return null; const s = cs(el); return { sel, tt: s.textTransform, ls: s.letterSpacing, ff: s.fontFamily.split(',')[0].replace(/['"]/g, '').trim(), fs: parseFloat(s.fontSize) }; };
    return [
      sty('.lw-tile .lw-k'), sty('.lw-tile .lw-d'), sty('.lw-tile .lw-o'), sty('.lw-meta'), sty('.lw-count'), sty('.lw-back'), sty('.lw-chip'),
      sty('.lw-visit'), sty('.lw-talk'), ...[...document.querySelectorAll('.lw-toggle button')].map((b) => sty('.lw-toggle button ' + b.textContent.trim(), b)),
    ].filter(Boolean);
  });
  const tracked = (rows) => rows.filter((r) => r.tt === 'uppercase' || r.tt === 'capitalize' || !(r.ls === 'normal' || parseFloat(r.ls) === 0) || !/^Spectral/.test(r.ff)).map((r) => `${r.sel} ${r.tt} ${r.ls} ${r.ff}`);

  for (const [w, h, touch, scheme] of [[1440, 900, false, 'dark'], [1440, 900, false, 'light'], [900, 700, false, 'dark'], [390, 844, true, 'dark'], [360, 780, true, 'dark'], [320, 568, true, 'dark']]) {
    const ctx = await context({ w, h, scheme, touch });
    const page = await ctx.newPage();
    watch(page, `head ${w} ${scheme}`);
    await settle(page);
    const hd = await page.evaluate(() => {
      const h1 = document.querySelector('.lw-h1'), p = document.querySelector('.lab-page > .intro p'), hint = document.querySelector('[data-lw=hint]');
      const tog = document.querySelector('.lw-toggle'), wall = document.querySelector('[data-lw=wall]');
      const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const hs = getComputedStyle(h1);
      const rg = document.createRange(); rg.selectNodeContents(h1);
      const text = rg.getBoundingClientRect();
      const bs = [...tog.querySelectorAll('button')].map((b) => { const s = getComputedStyle(b); return { t: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), bg: s.backgroundColor, bw: s.borderTopWidth, ls: s.letterSpacing, tt: s.textTransform, deco: s.textDecorationLine, ring: s.boxShadow, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }; });
      const intro = document.querySelector('.lab-page > .intro');
      return {
        view: document.documentElement.dataset.labView, h1: { text: h1.textContent.trim(), fs: parseFloat(hs.fontSize), box: box(h1), textR: text.right, textT: text.top, textB: text.bottom, clip: hs.clipPath, pos: hs.position }, p: p.textContent.trim(), pb: box(p),
        introDigits: /\d/.test(intro.textContent), hint: box(hint), tog: box(tog), togBorder: getComputedStyle(tog).borderTopWidth, introBox: box(intro), role: tog.getAttribute('role'), bs, wall: box(wall), sx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const why = [];
    if (hd.view !== 'wall') why.push('view ' + hd.view);
    if (hd.h1.text !== 'The Lab' || hd.h1.box.w < 80 || hd.h1.box.h < 30 || hd.h1.clip !== 'none' || hd.h1.pos === 'absolute') why.push('headline not shown ' + JSON.stringify(hd.h1));
    { const want = w >= 1440 ? 48 : w >= 720 ? Math.min(48, Math.max(40, 1.48 * w / 100 + 26.72)) : 36; if (Math.abs(hd.h1.fs - want) > 1) why.push(`headline ${hd.h1.fs}px, wanted about ${want.toFixed(0)}`); }
    if (hd.p !== 'Websites and software, designed and built on the Mississippi Gulf Coast.' || hd.pb.t < hd.h1.box.b - 1) why.push('the sentence is not under the headline');
    if (hd.introDigits) why.push('a count in the head');
    if (hd.role !== 'group' || hd.bs.map((b) => b.t + ':' + b.pressed).join(' ') !== 'Wall:true List:false') why.push('view row ' + JSON.stringify(hd.bs));
    for (const b of hd.bs) {
      if (b.bg !== 'rgba(0, 0, 0, 0)') why.push(`${b.t} filled (${b.bg})`);
      if (!(b.ls === 'normal' || parseFloat(b.ls) === 0) || b.tt !== 'none') why.push(`${b.t} tracked or capitals (${b.ls} ${b.tt})`);
      if (b.h < 44 - 0.5 || b.w < 44 - 0.5) why.push(`${b.t} hit area ${b.w}x${b.h}`);
      if (b.deco.includes('underline')) why.push(`${b.t}: underlined`);
      if ((/rgba\(0, 0, 0, 0\)/.test(b.ring)) === (b.pressed === 'true')) why.push(`${b.t}: the current one is not the only one with a stronger hairline (${b.ring})`);
    }
    // the headline's words end before the switch begins, at every width (the box of the headline is the column's, so the words themselves are measured)
    if (hd.h1.textR > hd.tog.l - 8 && hd.h1.textB > hd.tog.t && hd.h1.textT < hd.tog.b) why.push(`the headline's words (to ${hd.h1.textR.toFixed(0)}) run into the switch (from ${hd.tog.l.toFixed(0)})`);
    if (hd.togBorder !== '1px') why.push(`the switch has no hairline outline (${hd.togBorder})`);
    // the switch is on the headline's row at the right (one place in both views), the hint has a line of its own under the sentence, the wall right under it
    const rowMid = (hd.tog.t + hd.tog.b) / 2, h1Mid = (hd.h1.box.t + hd.h1.box.b) / 2;
    if (Math.abs(rowMid - h1Mid) > 8) why.push(`the switch is not on the headline's row (${rowMid.toFixed(0)} vs ${h1Mid.toFixed(0)})`);
    if (Math.abs(hd.tog.r - hd.hint.r) > 1.5) why.push(`the switch is not at the right of the column (${hd.tog.r.toFixed(0)} vs ${hd.hint.r.toFixed(0)})`);
    if (hd.hint.t < hd.pb.b - 1 || Math.abs(hd.hint.l - hd.pb.l) > 1.5) why.push(`the hint is not on its own line under the sentence (${hd.hint.t.toFixed(0)} vs ${hd.pb.b.toFixed(0)})`);
    if (hd.wall.t < hd.hint.b - 1 || hd.wall.t - hd.hint.b > 40) why.push(`the wall is not right under the hint (${hd.wall.t.toFixed(0)} vs ${hd.hint.b.toFixed(0)})`);
    if (hd.sx > 0) why.push('sideways scroll ' + hd.sx);
    ok(why.length === 0, `head ${w}x${h} ${scheme}: headline and sentence shown, the switch outlined on the headline's row, the hint on its own line${why.length ? ': ' + why.join('; ') : ''}`);
    if (scheme === 'dark' || w === 1440) await shot(page, `head-${w}-${scheme}`);

    // tile captions: sentence case in the body face, no tracking
    const cap = tracked((await words(page)).filter((r) => /lw-(k|d|o)\b|toggle/.test(r.sel)));
    ok(cap.length === 0, `caps ${w} ${scheme}: tile captions and the view row are sentence case in Spectral, untracked${cap.length ? ': ' + cap.join('; ') : ''}`);

    // the open piece: the bar, the count pill, Back, the chip, Visit and Talk
    const rows = await data(page);
    const live = rows.find((r) => r.id === 'bdl-010' && r.live) ?? rows.find((r) => r.live);
    const c = await center(page, labelOf(live));
    if (touch) await page.touchscreen.tap(c.x, c.y);
    else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
    await wait(page, 2400);
    const dws = await words(page);
    const bad = tracked(dws.filter((r) => /^\.lw-(meta|count|back|chip|visit|talk)$/.test(r.sel)));
    ok(bad.length === 0 && dws.filter((r) => /^\.lw-(meta|count|back|chip|visit|talk)$/.test(r.sel)).length === 6, `caps ${w} ${scheme}: the open bar's meta line, the count pill, Back, the chip, Visit and Talk are sentence case in Spectral, untracked${bad.length ? ': ' + bad.join('; ') : ''}`);
    const meta = await page.evaluate(() => {
      const m = document.querySelector('[data-lw=meta]'), id = m.querySelector('.lw-id'), hint = document.querySelector('[data-lw=hint]');
      return { text: m.textContent, last: m.lastElementChild === id && m.lastChild === id, id: id ? id.textContent : null, color: getComputedStyle(m).color, idColor: id ? getComputedStyle(id).color : null, keys: getComputedStyle(document.querySelector('.lw-keys')).color, hintColor: getComputedStyle(hint).color };
    });
    // on a phone the piece's place leads the line ("1 of 12 · "); off a phone nothing does
    const lead = /^\d+ of \d+ · /.test(meta.text);
    ok(meta.text.endsWith(live.designation) && meta.id === live.designation && meta.last && lead === touch && meta.text.replace(/^\d+ of \d+ · /, '').startsWith(live.kindLabel + ' · ' + live.month),
      `meta ${w} ${scheme}: the BDL number ends the line, after the kind and the month${touch ? ', and the place leads it' : ''}: ${meta.text}`);
    ok(meta.color === meta.idColor && meta.color === meta.hintColor, `meta ${w} ${scheme}: the whole line, the number included, is in the muted colour (${meta.color} / ${meta.idColor} / ${meta.hintColor})`);
    if (w === 1440 && scheme === 'dark') await shot(page, 'caps-open-1440');
    await page.keyboard.press('Escape');
    await wait(page, 1300);
    await ctx.close();
  }

  { // one head for both views: the headline, its sentence and the switch have the same boxes and sizes in Wall and in List, at every width, and switching moves none of them
    for (const [w, h, touch] of [[1440, 900, false], [1024, 768, false], [900, 1100, false], [390, 844, true], [320, 568, true]]) {
      const ctx = await context({ w, h, scheme: 'dark', touch });
      const page = await ctx.newPage();
      watch(page, `one head ${w}`);
      await settle(page);
      const read = () => page.evaluate(() => {
        const bx = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10); };
        const h1 = document.querySelector('.lw-h1'), p = document.querySelector('.lab-page > .intro p'), tog = document.querySelector('.lw-toggle');
        return { view: document.documentElement.dataset.labView, h1: bx(h1), h1fs: getComputedStyle(h1).fontSize, p: bx(p), pfs: getComputedStyle(p).fontSize, tog: bx(tog), btns: [...tog.querySelectorAll('button')].map(bx) };
      });
      const wallV = await read();
      await page.click('[data-lw-view=list]');
      await wait(page, 900);
      const listV = await read();
      await shot(page, `one-head-${w}-list`);
      await page.click('[data-lw-view=wall]');
      await wait(page, 900);
      const again = await read();
      const same = (a, b) => JSON.stringify([a.h1, a.h1fs, a.p, a.pfs, a.tog, a.btns]) === JSON.stringify([b.h1, b.h1fs, b.p, b.pfs, b.tog, b.btns]);
      ok(wallV.view === 'wall' && listV.view === 'list' && same(wallV, listV) && same(wallV, again), `one head ${w}x${h}: the headline (${wallV.h1fs}), the sentence (${wallV.pfs}) and the switch (${wallV.tog.join(' x ')}) are the same boxes in Wall, List and Wall again${same(wallV, listV) ? '' : ': ' + JSON.stringify([wallV, listV])}`);
      await ctx.close();
    }
  }

  { // the filter is the List's: the wall has none, the List keeps it working (the full pass is in "the filter, in both views")
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark', view: 'list' });
    const page = await ctx.newPage();
    watch(page, 'head list');
    await settle(page);
    const st = await page.evaluate(() => ({ view: document.documentElement.dataset.labView, nav: getComputedStyle(document.querySelector('nav.filter')).display, h1: document.querySelector('.lw-h1').getBoundingClientRect().height, toggle: [...document.querySelectorAll('.lw-toggle button')].map((b) => b.getAttribute('aria-pressed')).join(' ') }));
    ok(st.view === 'list' && st.nav !== 'none' && st.h1 > 30 && st.toggle === 'false true', 'head: the List shows its headline, its filter and the view row with List current ' + JSON.stringify(st));
    await shot(page, 'head-list-1440');
    await page.click('[data-lw-view=wall]');
    await wait(page, 1200);
    const nav = await page.evaluate(() => getComputedStyle(document.querySelector('nav.filter')).display);
    ok(nav === 'none', 'head: back on the wall the filter is gone again');
    await ctx.close();
  }
}

await finish();
