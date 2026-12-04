// phone-thumb: the phone (task 144): the thumb bar and the peek on every piece, at 390 and 360
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone-thumb.mjs).
import { ok, wait, shot, watch, context, labelOf, state, center, door, phoneOrder, settle, finish } from './lib.mjs';
const hitsBox = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

for (const [w, h] of [[390, 844], [360, 780]]) {

  { // the thumb bar, on every piece: one row, inside the window, 44px, under the card, the peek is Next and names the next piece in the phone wall's order, the counter leads the card's meta line
    const ctx = await context({ w, h, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, `thumb ${w}`);
    await settle(page);
    const rows = await phoneOrder(page);
    const read = () => page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
      const door = document.querySelector('.lw-door');
      const tile = document.querySelector('.lw-tile.lw-open');
      if (!tile) return null;
      const px = (n) => parseFloat(door.style.getPropertyValue(n));
      const face = box(tile.querySelector('.lw-face'));
      const peek = document.querySelector('[data-lw=peek]');
      const pic = document.querySelector('[data-lw=peek-pic]');
      const ctl = {};
      for (const k of ['back', 'prev', 'peek']) ctl[k] = box(document.querySelector(`[data-lw=${k}]`));
      return {
        nextDisplay: getComputedStyle(document.querySelector('[data-lw=next]')).display, pillDisplay: getComputedStyle(document.querySelector('.lw-count')).display, meta: document.querySelector('[data-lw=meta]').textContent,
        backLines: Math.round(document.querySelector('[data-lw=back] span').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('[data-lw=back] span')).lineHeight)),
        ctl, thumb: box(document.querySelector('[data-lw=thumb]')), bar: box(document.querySelector('[data-lw=bar]')), chip: box(document.querySelector('[data-lw=chip]')), face,
        content: { l: px('--lw-in-left'), t: face.t + px('--lw-in-top'), r: door.clientWidth - px('--lw-in-right'), b: face.b - px('--lw-in-bottom') },
        vw: innerWidth, vh: innerHeight, now: tile.getAttribute('aria-label'), counter: document.querySelector('[data-lw=count]').textContent,
        peekTitle: document.querySelector('[data-lw=peek-title]').textContent, peekLabel: peek.getAttribute('aria-label'), peekVisible: getComputedStyle(peek).display !== 'none',
        pic: { h: pic.getBoundingClientRect().height, loaded: pic.complete && pic.naturalWidth > 0, src: pic.getAttribute('src') },
        pe: getComputedStyle(peek).pointerEvents,
      };
    });
    const c0 = await center(page, labelOf(rows[0]));
    await page.touchscreen.tap(c0.x, c0.y);
    await wait(page, 2200);
    const bad = [];
    for (let i = 0; i < rows.length; i++) {
      const st = await read();
      if (!st) { bad.push(`step ${i}: nothing open`); break; }
      const e = rows[i];
      const next = rows[(i + 1) % rows.length];
      if (st.now !== labelOf(e)) bad.push(`step ${i}: open is ${st.now}, wanted ${labelOf(e)}`);
      const why = [];
      for (const [k, r] of Object.entries(st.ctl)) {
        if (r.l < -0.5 || r.t < -0.5 || r.r > st.vw + 0.5 || r.b > st.vh + 0.5) why.push(`${k} outside the window`);
        if (r.h < 44 - 0.5) why.push(`${k} ${r.h.toFixed(1)}px tall`);
        if ((k === 'prev' || k === 'back') && r.w < 44 - 0.5) why.push(`${k} ${r.w.toFixed(1)}px wide`);
        if (k === 'peek' && r.w < 100) why.push(`the peek is only ${r.w.toFixed(0)}px wide`);
        if (hitsBox(r, st.content) || hitsBox(r, st.chip) || hitsBox(r, st.bar)) why.push(`${k} over the room, the chip or the card`);
        if (r.t < st.bar.b - 0.5) why.push(`${k} is not under the card`);
      }
      if (st.bar.t < st.face.b - 0.5 || st.face.b > st.thumb.t) why.push('the card or the bar reaches into the piece');
      { const tops = Object.values(st.ctl).map((r) => r.t); if (Math.max(...tops) - Math.min(...tops) > 1.5 || st.thumb.h > 62) why.push(`the bar is not one row (tops ${tops.map((n) => n.toFixed(0)).join(' ')}, ${st.thumb.h.toFixed(0)}px tall)`); }
      if (st.nextDisplay !== 'none' || st.pillDisplay !== 'none') why.push(`the next arrow (${st.nextDisplay}) or the pill (${st.pillDisplay}) is still in the bar`);
      if (st.backLines !== 1) why.push(`Back wraps to ${st.backLines} lines`);
      if (!st.meta.startsWith(`${i + 1} of ${rows.length} · `)) why.push(`the meta line is "${st.meta}", wanted it to open "${i + 1} of ${rows.length}"`);
      if (!st.peekVisible || st.peekTitle !== next.title) why.push(`peek says "${st.peekTitle}", the next is "${next.title}"`);
      if (!st.peekLabel || !st.peekLabel.endsWith(next.title)) why.push(`peek label "${st.peekLabel}"`);
      if (st.pic.h < 30 || !st.pic.loaded || !st.pic.src) why.push(`peek picture ${st.pic.h}px tall, src ${st.pic.src}`);
      if (!/^\d+ of \d+$/.test(st.counter)) why.push(`counter "${st.counter}"`);
      if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
      if (i === 0 || e.id === 'bdl-006' || e.id === 'bdl-012') await shot(page, `thumb-${w}-${e.id}`);
      if (i < rows.length - 1) {
        // a tap on the peek steps to the piece it names (the last step, from the end of the list, goes the other way round, checked below)
        const p = st.ctl.peek;
        await page.touchscreen.tap((p.l + p.r) / 2, (p.t + p.b) / 2);
        await wait(page, 1500);
      }
    }
    ok(bad.length === 0, `thumb bar ${w}x${h}: on all ${rows.length} pieces the bar is one row (Back, previous, the peek as Next), 44px, in the window, under the words' card (clear of the room and the chip), the counter leads the meta line, and a tap on the peek steps to the piece it names in the phone wall's order${bad.length ? ': ' + bad.join('; ') : ''}`);
    { // the peek of the last piece is the first, and a tap wraps; the arrows and Back still work from the bar
      const last = await read();
      const p = last.ctl.peek;
      await page.touchscreen.tap((p.l + p.r) / 2, (p.t + p.b) / 2);
      await wait(page, 1500);
      let st = await read();
      ok(st.now === labelOf(rows[0]) && st.counter === `1 of ${rows.length}` && st.meta.startsWith(`1 of ${rows.length} · `), `thumb bar ${w}: the peek of the last piece is the top tile, which reads "1 of ${rows.length}", and a tap wraps (${st.now} ${st.counter})`);
      const n = st.ctl.peek;
      await page.touchscreen.tap((n.l + n.r) / 2, (n.t + n.b) / 2);
      await wait(page, 1500);
      st = await read();
      ok(st.now === labelOf(rows[1]), `thumb bar ${w}: the peek is Next and steps (${st.now})`);
      const pv = st.ctl.prev;
      await page.touchscreen.tap((pv.l + pv.r) / 2, (pv.t + pv.b) / 2);
      await wait(page, 1500);
      st = await read();
      ok(st.now === labelOf(rows[0]), `thumb bar ${w}: the previous arrow steps back (${st.now})`);
      const b = st.ctl.back;
      await page.touchscreen.tap((b.l + b.r) / 2, (b.t + b.b) / 2);
      await wait(page, 1500);
      const s2 = await state(page);
      ok(s2.cur === null && !s2.locked, `thumb bar ${w}: Back in the bar closes the piece (${s2.cur})`);
    }
    await ctx.close();
  }
}

await finish();
