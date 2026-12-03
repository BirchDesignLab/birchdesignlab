// talk: "Talk to us" in the open bar, and the hash kept for a linked piece
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/talk.mjs).
import { BASE, URL, ok, wait, shot, watch, context, data, labelOf, center, door, settle, finish } from './lib.mjs';
// ---------- "Talk to us" in the open bar, and the hash kept for a linked piece ----------
// Task 145. The open piece's bar has a quiet text link to /contact/ beside Visit: in the door's Tab loop, inside the bar, never over
// the piece's room or the chip, at 1440, 900 and 390; it steps with the bar's words. A piece opened from a link (/lab/#bdl-010)
// keeps its hash in the bar while it is open (replaceState), a step updates it, and closing clears it, so one Back still leaves
// /lab/; an edit of the hash to another listed piece opens that piece, and to anything else closes the open one.
{
  const talkState = (page) => page.evaluate(() => {
    const talk = document.querySelector('.lw-bar [data-lw=talk]');
    const visit = document.querySelector('.lw-bar [data-lw=visit]');
    const door = document.querySelector('.lw-door');
    const tile = document.querySelector('.lw-tile.lw-open');
    if (!talk || !tile) return null;
    const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const px = (n) => parseFloat(door.style.getPropertyValue(n));
    const face = box(tile.querySelector('.lw-face'));
    const dw = door.clientWidth;
    const content = { l: px('--lw-in-left'), t: face.t + px('--lw-in-top'), r: dw - px('--lw-in-right'), b: face.b - px('--lw-in-bottom') };
    const ts = getComputedStyle(talk), vs = getComputedStyle(visit);
    return {
      text: talk.textContent.trim(), href: talk.getAttribute('href'), inActs: !!talk.closest('.lw-acts'), inBar: !!talk.closest('[data-lw=bar]'),
      rect: box(talk), bar: box(document.querySelector('[data-lw=bar]')), chip: box(document.querySelector('[data-lw=chip]')), content,
      vw: innerWidth, vh: innerHeight, size: ts.fontSize, visitSize: vs.fontSize, bg: ts.backgroundColor, deco: ts.textDecorationLine,
      op: Number(getComputedStyle(talk.closest('.lw-acts')).opacity), h: talk.getBoundingClientRect().height, color: ts.color, linkColor: (() => { const probe = document.createElement('span'); probe.style.color = 'var(--link)'; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; })(), thick: ts.textDecorationThickness, offset: ts.textUnderlineOffset,
    };
  });
  const hitsBox = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

  for (const [w, h, touch] of [[1440, 900, false], [1180, 800, false], [900, 700, false], [390, 844, true]]) {
    const ctx = await context({ w, h, scheme: 'dark', touch });
    const page = await ctx.newPage();
    watch(page, `talk ${w}`);
    await settle(page);
    const rows = await data(page);
    const bad = [];
    for (const e of [rows.find((r) => r.id === 'bdl-010') ?? rows[0], rows[rows.length - 1]]) {
      const c = await center(page, labelOf(e));
      if (touch) await page.touchscreen.tap(c.x, c.y);
      else { await page.mouse.move(c.x, c.y, { steps: 5 }); await page.mouse.click(c.x, c.y); }
      await wait(page, 2200);
      const st = await talkState(page);
      if (!st) { bad.push(`${e.id}: no open piece or no link`); continue; }
      const why = [];
      if (st.text !== 'Talk to us') why.push(`reads "${st.text}"`);
      if (st.href !== '/contact/') why.push(`href ${st.href}`);
      if (!st.inActs || !st.inBar) why.push('not in the bar actions');
      if (st.op < 0.99) why.push(`faded (${st.op})`);
      if (st.size !== st.visitSize) why.push(`size ${st.size} vs Visit ${st.visitSize}`);
      if (st.bg !== 'rgba(0, 0, 0, 0)') why.push(`filled (${st.bg})`);
      const r = st.rect;
      if (r.l < -1 || r.t < -1 || r.r > st.vw + 1 || r.b > st.vh + 1) why.push('outside the window');
      if (r.l < st.bar.l - 1 || r.r > st.bar.r + 1 || r.t < st.bar.t - 1 || r.b > st.bar.b + 1) why.push('outside the bar');
      if (hitsBox(r, st.chip)) why.push('over the chip');
      if (hitsBox(r, st.content)) why.push('over the piece room');
      if (st.h < 44 - 0.5) why.push(`only ${st.h}px tall`);
      if (st.deco !== 'underline') why.push(`not underlined at rest (${st.deco})`);
      if (st.color !== st.linkColor) why.push(`colour ${st.color}, the link colour is ${st.linkColor}`);
      if (st.thick !== '1px') why.push(`underline ${st.thick}`);
      if (why.length) bad.push(`${e.id}: ${why.join(', ')}`);
      if (e === rows[0] || e.id === 'bdl-010') await shot(page, `talk-${w}`);
      await page.keyboard.press('Escape');
      await wait(page, 1300);
      if (!touch) await page.mouse.move(1, 1);
      await wait(page, 200);
    }
    ok(bad.length === 0, `talk ${w}x${h}: "Talk to us" is in the bar, links to /contact/, reads as a link at rest (underlined, the link colour), is 44px tall, is quieter than Visit, and covers neither the piece room nor the chip${bad.length ? ': ' + bad.join('; ') : ''}`);
    await ctx.close();
  }

  { // the Tab loop, and the words stepping with the piece
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'talk tab');
    await settle(page);
    const rows = await data(page);
    const c = await center(page, labelOf(rows[0]));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, 2200);
    const seq = [];
    let decoAtTalk = null;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => { const a = document.activeElement; return { n: a?.getAttribute('data-lw') ?? a?.tagName ?? null, deco: a ? getComputedStyle(a).textDecorationLine : '' }; });
      seq.push(at.n);
      if (at.n === 'talk') decoAtTalk = at.deco;
    }
    const t = seq.indexOf('talk');
    ok(t >= 0 && seq[t + 1] === 'back' && seq.slice(t + 1).includes('talk'), `talk tab: Tab reaches "Talk to us" and wraps from it to Back, the loop never leaves the door (${seq.join(' > ')})`);
    ok(decoAtTalk === 'underline', `talk tab: focus shows it underlined (${decoAtTalk})`);
    // a step: the bar's actions (Talk to us among them) fade out and in with the other words, never showing mid-change
    await page.evaluate(() => {
      const acts = document.querySelector('.lw-acts');
      const talk = document.querySelector('[data-lw=talk]');
      window.__talk = { min: 1, hrefs: new Set(), on: true };
      const tick = () => {
        if (!window.__talk.on) return;
        window.__talk.min = Math.min(window.__talk.min, Number(getComputedStyle(acts).opacity));
        window.__talk.hrefs.add(talk.getAttribute('href'));
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.keyboard.press('ArrowRight');
    await wait(page, 1200);
    const sw = await page.evaluate(() => { window.__talk.on = false; return { min: window.__talk.min, hrefs: [...window.__talk.hrefs] }; });
    ok(sw.min < 0.05 && sw.hrefs.length === 1 && sw.hrefs[0] === '/contact/', `talk step: the actions (with Talk to us) go out of sight before the words change, and the link never changes (${JSON.stringify(sw)})`);
    await ctx.close();
  }

  { // a cold load of a link keeps its hash while the piece is open; one Back after closing leaves /lab/
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'hash kept');
    const away = BASE + '/about/';
    const here = () => page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null, hist: history.length, locked: document.documentElement.classList.contains('lw-locked') }));
    await page.goto(away);
    await wait(page, 600);
    await page.goto(URL);
    await wait(page, 1500);
    const rows = await data(page);
    const a = rows.find((r) => r.id === 'bdl-010') ?? rows[2];
    await page.goto(away);
    await wait(page, 600);
    const h0 = await page.evaluate(() => history.length);
    await page.goto(`${URL}#${a.id}`);
    await wait(page, 2600);
    let s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id && s.locked && s.hist === h0 + 1, `hash kept: a cold load of #${a.id} opens it with the hash still in the bar, one entry for the load ${JSON.stringify(s)}`);
    await page.keyboard.press('ArrowRight');
    await wait(page, 1500);
    s = await here();
    const b = rows[(rows.findIndex((r) => r.id === a.id) + 1) % rows.length];
    ok(s.cur === labelOf(b) && s.hash === '#' + b.id && s.hist === h0 + 1, `hash kept: a step puts the next piece's hash in the bar, no new entry ${JSON.stringify(s)}`);
    await shot(page, 'hash-kept-step');
    await page.keyboard.press('Escape');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.hash === '' && s.path === '/lab/' && s.hist === h0 + 1 && !s.locked, `hash kept: closing clears the hash, on the same entry ${JSON.stringify(s)}`);
    await page.goBack();
    await wait(page, 1000);
    ok(page.url() === away, `hash kept: one Back after closing leaves /lab/ (${page.url()})`);

    // a piece opened from the wall still pushes, and closes as before
    await page.goto(URL);
    await wait(page, 2400);
    const h1 = await page.evaluate(() => history.length);
    const c = await center(page, labelOf(a));
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.mouse.click(c.x, c.y);
    await wait(page, 2000);
    s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id && s.hist === h1 + 1, `hash kept: a wall open still pushes its entry ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1400);
    s = await here();
    ok(s.cur === null && s.hash === '' && s.hist === h1 + 1, `hash kept: and closes back to the wall's own entry ${JSON.stringify(s)}`);

    // an edit of the hash: to another listed piece (it opens), to nothing here (it closes)
    await page.goto(away);
    await wait(page, 600);
    await page.goto(`${URL}#${a.id}`);
    await wait(page, 2600);
    const other = rows.find((r) => r.id === 'bdl-012' && r.id !== a.id) ?? rows[rows.length - 1];
    await page.evaluate((id) => { location.hash = id; }, other.id);
    await wait(page, 1800);
    s = await here();
    ok(s.cur === labelOf(other) && s.hash === '#' + other.id && s.locked, `hash kept: editing the hash to #${other.id} while open opens that piece ${JSON.stringify(s)}`);
    await shot(page, 'hash-kept-edit');
    await page.evaluate(() => { location.hash = 'nope'; });
    await wait(page, 1600);
    s = await here();
    ok(s.cur === null && !s.locked, `hash kept: editing it to a hash that names nothing here closes the piece ${JSON.stringify(s)}`);
    await page.evaluate(() => { location.hash = ''; });
    await wait(page, 600);
    // with nothing open, an edit to a listed piece opens it, and the button closes it back
    await page.evaluate((id) => { location.hash = id; }, a.id);
    await wait(page, 2000);
    s = await here();
    ok(s.cur === labelOf(a) && s.hash === '#' + a.id, `hash kept: with nothing open, editing the hash to #${a.id} opens it ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    s = await here();
    ok(s.cur === null && s.hash === '' && !s.locked, `hash kept: and Esc closes it, the hash gone ${JSON.stringify(s)}`);
    await ctx.close();
  }

  // Back onto a link's own entry (after an edit and a close) reopens the piece, but Esc must close it on /lab/, never leave the page
  for (const edit of ['bdl-012', 'nope']) {
    const ctx = await context({ w: 1440, h: 900, scheme: 'dark' });
    const page = await ctx.newPage();
    watch(page, 'hash kept back');
    const away = BASE + '/about/';
    await page.goto(away);
    await wait(page, 600);
    await page.goto(`${URL}#bdl-010`);
    await wait(page, 2600);
    await page.evaluate((h) => { location.hash = h; }, edit);
    await wait(page, 1800);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    await page.goBack();
    await wait(page, 2200);
    let s = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null }));
    ok(s.path === '/lab/' && s.hash === '#bdl-010' && s.cur !== null, `hash kept: link, edit to #${edit}, Esc, Back reopens the linked piece on /lab/ ${JSON.stringify(s)}`);
    await page.keyboard.press('Escape');
    await wait(page, 1500);
    s = await page.evaluate(() => ({ path: location.pathname, hash: location.hash, cur: document.querySelector('.lw-tile.lw-open')?.getAttribute('aria-label') ?? null }));
    ok(s.path === '/lab/' && s.hash === '' && s.cur === null, `hash kept: and Esc closes it on /lab/, the page is not left (edit #${edit}) ${JSON.stringify(s)}`);
    await ctx.close();
  }
}

await finish();
