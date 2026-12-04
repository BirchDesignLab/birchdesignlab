// phone-short: the phone (task 144): short windows and a phone on its side
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/phone-short.mjs).
import { ok, wait, shot, watch, context, labelOf, phoneOrder, settle, finish } from './lib.mjs';
const hitsBox = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

{ // a short window (an iPhone SE on its side, a 568px-tall phone): the bar is still one row (or, on its side, Back and the arrows sit in the card's right column), the piece keeps a face, and the chip stays on it, clear of the card and of the Portal's own words
  for (const [w, h] of [[667, 375], [640, 360], [375, 548], [320, 568]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch: true });
    const page = await ctx.newPage();
    watch(page, `short ${w}x${h}`);
    await settle(page);
    const rows = await phoneOrder(page);
    const side = w > h;
    // the top tile (the Portal) is taller than a window on its side: its top is brought to the window's top and it is tapped just under it
    await page.evaluate((label) => { [...document.querySelectorAll('.lw-tile')].find((x) => x.getAttribute('aria-label') === label).scrollIntoView({ block: 'start', behavior: 'instant' }); }, labelOf(rows[0]));
    await wait(page, 300);
    await page.touchscreen.tap(w / 2, 70);
    await wait(page, 2200);
    const bad = [];
    let minFace = Infinity;
    for (let i = 0; i < rows.length; i++) {
      const st = await page.evaluate(() => {
        const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const tile = document.querySelector('.lw-tile.lw-open');
        if (!tile) return null;
        const ctl = {};
        for (const k of ['back', 'prev']) ctl[k] = box(document.querySelector(`[data-lw=${k}]`));
        if (getComputedStyle(document.querySelector('[data-lw=next]')).display !== 'none') ctl.next = box(document.querySelector('[data-lw=next]'));
        if (getComputedStyle(document.querySelector('[data-lw=peek]')).display !== 'none') ctl.peek = box(document.querySelector('[data-lw=peek]'));
        const cv = tile.querySelector('canvas'), kr = document.querySelector('[data-lw=chip]').getBoundingClientRect();
        let dark = null;
        if (cv && cv.width > 1) {
          const cr = cv.getBoundingClientRect(), k = cv.width / cr.width;
          const x0 = Math.max(0, Math.floor((kr.left - cr.left) * k)), y0 = Math.max(0, Math.floor((kr.top - cr.top) * k)), x1 = Math.min(cv.width, Math.ceil((kr.right - cr.left) * k)), y1 = Math.min(cv.height, Math.ceil((kr.bottom - cr.top) * k));
          dark = 0;
          if (x1 > x0 && y1 > y0) { const d = cv.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 50 && d[i + 1] < 50 && d[i + 2] < 50 && d[i + 3] > 200) dark++; }
        }
        return { dark, acts: box(document.querySelector('.lw-acts')), sum: box(document.querySelector('[data-lw=sum]')), backLines: Math.round(document.querySelector('[data-lw=back] span').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('[data-lw=back] span')).lineHeight)), now: tile.getAttribute('aria-label'), face: box(tile.querySelector('.lw-face')), bar: box(document.querySelector('[data-lw=bar]')), thumb: box(document.querySelector('[data-lw=thumb]')), chip: box(document.querySelector('[data-lw=chip]')), ctl, peek: getComputedStyle(document.querySelector('[data-lw=peek]')).display, vw: innerWidth, vh: innerHeight };
      });
      if (!st) { bad.push(`step ${i}: nothing open`); break; }
      const why = [];
      minFace = Math.min(minFace, st.face.h);
      if (st.face.h < 100) why.push(`the face is ${st.face.h.toFixed(0)}px tall`);
      if (st.chip.t < st.face.t - 0.5 || st.chip.b > st.face.b + 0.5) why.push(`the chip (${st.chip.t.toFixed(0)}-${st.chip.b.toFixed(0)}) is outside the face (${st.face.t.toFixed(0)}-${st.face.b.toFixed(0)})`);
      if (hitsBox(st.chip, st.bar)) why.push('the chip is over the card');
      if (st.bar.t < st.face.b - 0.5 || st.face.b > st.thumb.t) why.push('the card or the bar reaches into the piece');
      for (const [k, r] of Object.entries(st.ctl)) {
        if (r.l < -0.5 || r.t < -0.5 || r.r > st.vw + 0.5 || r.b > st.vh + 0.5) why.push(`${k} outside the window`);
        if (r.h < 43.5 || r.w < 43.5) why.push(`${k} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`);
      }
      if (side) {
        // on its side: no bar, Back and the arrows in the card's right column under Visit and Talk to us
        if (st.peek !== 'none' || !st.ctl.next) why.push('the peek is there, or the next arrow is not');
        for (const [k, r] of Object.entries(st.ctl)) if (r.l < st.bar.l - 0.5 || r.r > st.bar.r + 0.5 || r.t < st.bar.t - 0.5 || r.b > st.bar.b + 0.5) why.push(`${k} is outside the card`);
        // Back is in the last row of the card, below Visit and Talk to us and under them (their columns overlap), and the summary above it has the card's whole width
        if (st.ctl.back.t < st.acts.b - 1 || st.ctl.back.l > st.acts.r || st.ctl.next.r < st.acts.l) why.push('Back and the arrows are not under Visit and Talk to us');
        if (st.sum.r < st.bar.r - 40) why.push(`the summary is narrowed (to ${st.sum.r.toFixed(0)} of the card's ${st.bar.r.toFixed(0)})`);
        if (st.ctl.back.t < st.sum.b - 1) why.push('Back is over the summary');
      } else {
        if (st.peek === 'none' || !st.ctl.peek || st.ctl.next) why.push('the peek is not the Next button, or the next arrow is still there');
        if (st.thumb.h > 62) why.push(`the bar is ${st.thumb.h.toFixed(0)}px tall`);
      }
      if (st.backLines !== 1) why.push(`Back wraps to ${st.backLines} lines`);
      // the Portal (the top tile on a phone): its chip is clear of the wordmark the piece draws, which a face this short sets low on the card
      if (i === 0 && rows[0].id === 'bdl-010' && st.face.h < 260 && st.dark !== null && st.dark > 12) why.push(`the chip is over the Portal's own words (${st.dark} dark pixels under it)`);
      if (why.length) bad.push(`${rows[i].id}: ${why.join(', ')}`);
      if (i === 0) await shot(page, `short-${w}x${h}`);
      await page.keyboard.press('ArrowRight');
      await wait(page, 1400);
    }
    ok(bad.length === 0, `short window ${w}x${h}: on all ${rows.length} pieces the face keeps at least 100px (least ${minFace.toFixed(0)}), the chip is on the face and clear of the card and of the Portal's wordmark, the bar is one row (or Back and the arrows are in the card's right column), the controls are 44px and in the window${bad.length ? ': ' + bad.join('; ') : ''}`);
    await ctx.close();
  }
}

await finish();
