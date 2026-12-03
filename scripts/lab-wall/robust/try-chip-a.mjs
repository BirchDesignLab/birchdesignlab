// try-chip-a: try me: the chip and the insets on every piece at 1440, 1024 and 820
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/try-chip-a.mjs).
import { ok, wait, shot, watch, context, data, settle, openState, hits, openFirst, finish } from './lib.mjs';
// try-chip and insets: every piece at each size, the chip on screen, readable, whole, covered by nothing, and the controls clear of the room the piece keeps
for (const [w, h, chipToo, tag] of [[1440, 900, true, '1440'], [1024, 768, false, '1024'], [820, 1180, false, '820']]) {
  for (const scheme of chipToo ? ['dark', 'light'] : ['dark']) {
    const touch = w < 720;
    const ctx = await context({ w, h, scheme, touch });
    const page = await ctx.newPage();
    watch(page, `try ${tag} ${scheme}`);
    await settle(page);
    const rows = await data(page);
    await openFirst(page, rows, touch);
    const bad = { chip: [], covered: [], inside: [], insets: [], bar: [], hit: [], text: [], pic: [] };
    for (let i = 0; i < rows.length; i++) {
      const st = await openState(page);
      const id = st.id;
      if (chipToo) {
        const k = st.chip;
        // the dot pulses until the first input (and never for a still, whose chip stays); the built CSS must still carry the rule
        if (!(k.op > 0.95 && k.fs >= 14 && k.contrast >= 4.5 && k.text.length >= 8 && k.pe === 'none' && k.pulse === (st.still ? 'none' : 'lw-chip-pulse'))) bad.chip.push(`${id} (${k.op} ${k.fs}px ${k.contrast.toFixed(1)}:1 "${k.text}" ${k.pe} ${k.pulse})`);
        if (/—|–/.test(k.text)) bad.text.push(id);
        if (Object.entries(st.ctl).some(([, r]) => hits(k.box, r)) || hits(k.box, st.bar)) bad.covered.push(id);
        const c = st.content;
        // every piece, a still too, keeps the strip at the foot of its room for the chip (so the chip covers nothing it draws)
        const lane = { t: c.b, b: st.face.b };
        if (k.box.l < c.l - 1 || k.box.r > c.r + 1 || k.box.t < lane.t - 1 || k.box.b > lane.b + 1) bad.inside.push(`${id} chip ${k.box.l | 0},${k.box.t | 0},${k.box.r | 0},${k.box.b | 0} strip ${c.l | 0},${lane.t | 0},${c.r | 0},${lane.b | 0}`);
      }
      // the controls never cover the room the piece keeps
      const room = st.content;
      for (const [name, r] of Object.entries(st.ctl)) if (hits(room, r)) bad.insets.push(`${id} ${name}`);
      // and what a still actually draws is inside that room, so no control and no chip is over the picture (this reads the picture, not the room)
      if (st.pic) {
        const p = st.pic;
        const pb = { l: p.l, t: p.t, r: p.r, b: p.b };
        const over = Object.entries(st.ctl).filter(([, r]) => hits(pb, r)).map(([k]) => k);
        if (hits(pb, st.chip.box)) over.push('chip');
        if (hits(pb, st.bar)) over.push('bar');
        if (p.ofit !== 'contain' || over.length || p.l < room.l - 1 || p.r > room.r + 1 || p.t < room.t - 1 || p.b > room.b + 1) bad.pic.push(`${id} (${p.ofit}) ${over.join('+')} pic ${p.l | 0},${p.t | 0},${p.r | 0},${p.b | 0} room ${room.l | 0},${room.t | 0},${room.r | 0},${room.b | 0}`);
      }
      if (hits(room, st.bar) || st.face.b > st.bar.t + 1) bad.bar.push(id);
      if (i < rows.length - 1) {
        await page.keyboard.press('ArrowRight');
        await wait(page, 1500);
      }
    }
    const where = `${tag} ${scheme}`;
    if (chipToo) {
      ok(bad.chip.length === 0, `try-chip ${where}: the chip is up, at least 14px, 4.5:1, pulsing (a still: not), takes no touch, on all ${rows.length} pieces${bad.chip.length ? ': ' + bad.chip.join('; ') : ''}`);
      ok(bad.text.length === 0, `try-chip ${where}: no dash in its words${bad.text.length ? ': ' + bad.text.join(' ') : ''}`);
      ok(bad.covered.length === 0, `try-chip ${where}: no control or bar covers it${bad.covered.length ? ': ' + bad.covered.join(' ') : ''}`);
      ok(bad.inside.length === 0, `try-chip ${where}: it sits whole in its own strip at the foot of the piece, under what the piece draws (a still's too)${bad.inside.length ? ': ' + bad.inside.join('; ') : ''}`);
    }
    ok(bad.pic.length === 0, `insets ${where}: a still's picture sits whole in the room: no control, chip or bar over what it draws${bad.pic.length ? ': ' + bad.pic.join('; ') : ''}`);
    ok(bad.insets.length === 0, `insets ${where}: no control's box meets the room the piece keeps, on all ${rows.length} pieces${bad.insets.length ? ': ' + bad.insets.join('; ') : ''}`);
    ok(bad.bar.length === 0, `insets ${where}: the bar is under the piece's face, never over it${bad.bar.length ? ': ' + bad.bar.join(' ') : ''}`);
    if (w === 1440 || w === 390) await shot(page, `try-open-${tag}-${scheme}`);
    // targets: Back and the arrows take a press anywhere in 44 by 44 around their centre
    if (scheme === 'dark' && (w === 1440 || w === 390)) {
      const t = await page.evaluate(() => {
        const out = {};
        for (const k of ['back', 'prev', 'next']) {
          const el = document.querySelector(`[data-lw=${k}]`);
          if (getComputedStyle(el).display === 'none') continue; // the phone's bar has no next arrow: the peek is Next (checked with the bar)
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          let n = 0, all = 0;
          for (const dx of [-21, 0, 21]) for (const dy of [-21, 0, 21]) { all++; const e = document.elementFromPoint(cx + dx, cy + dy); if (e && e.closest('button, a') === el) n++; }
          out[k] = { n, all, w: Math.round(r.width), h: Math.round(r.height) };
        }
        return out;
      });
      ok(Object.values(t).every((x) => x.n === x.all), `targets ${tag}: Back and both arrows take a press anywhere in 44 by 44 about their centre ${JSON.stringify(t)}`);
    }
    await ctx.close();
  }
}

await finish();
