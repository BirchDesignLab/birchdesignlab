/**
 * BDL-015 stage: everything that moves on the Tare page, as one mount().
 *
 * Drives: the hero camera (Pour runs one session to the 300k line, then it splits into four on the same scale), the
 * idle slider, the slip printer, the fleet afternoon (Play, the 14:40 choice, the heat-row timeline you can drag or
 * step with the keys, the end card) and the copy buttons. The page's first frame is already on the page (rendered at
 * build time from the same model.ts and views.ts); this only takes it from there.
 *
 * Canvases draw on demand. The afternoon plays at 30 frames a second at most and stops when it leaves the screen or
 * the tab is hidden.
 */
import { SESSION, LAST, HANDOFF, frameAt, idleAt, lineRow, tok, usd, END, CHOICE_AT, pathNext, pathSpent, OPUS, SESSIONS } from './model';
import { makeHeat } from './heat';
import { feedHead, feedFoot, stripCss, marks, rowVal, slipHtml, youHtml, pslipHtml, tallyRow } from './views';

export function mount() {
  const root = document.getElementById('tare');
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const phone = matchMedia('(max-width: 700px)');
  const say = (t) => { $('tr-say').textContent = ''; requestAnimationFrame(() => { $('tr-say').textContent = t; }); };
  const setHtml = (el, html) => { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } };
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

  // the specimen strip fixed at the foot of the screen: the hero and the fleet's bar keep clear of it
  const strip = () => {
    const plate = document.querySelector('details.plate');
    if (plate && !plate.open) root.style.setProperty('--strip', `${Math.round(plate.getBoundingClientRect().height)}px`);
    root.style.setProperty('--tr-top', `${Math.round(root.getBoundingClientRect().top + scrollY)}px`);
  };
  strip();

  /* ======================= hero ======================= */
  const heat = makeHeat($('tr-heat'), { res: 0.25, base: 0.08 });
  const pourBtn = $('tr-pour'), zeroBtn = $('tr-zero'), frame = $('tr-frame'), tags = $('tr-tags');
  const FLEET0 = SESSIONS.map((s) => ({ id: s.id, ctx: s.keys[0][1] }));
  const ONE = () => ({ x: 0.45, w: phone.matches ? 0.26 : 0.2 });
  const SPOTS = [0.13, 0.33, 0.53, 0.73];
  let n = 0, split = 0, pouring = false, raf = 0;
  const cols = () => {
    const one = ONE();
    const ctx = n ? SESSION[n - 1].ctx : 0;
    if (!split) return [{ ...one, ctx, id: n ? 'one session' : '' }];
    const e = 1 - (1 - split) ** 3;
    return FLEET0.map((f, i) => ({ id: f.id, x: one.x + (SPOTS[i] - one.x) * e, w: one.w - (one.w - 0.13) * e, ctx: ctx + (f.ctx - ctx) * e }));
  };
  const drawHero = () => {
    const cs = cols();
    heat.draw(cs);
    $('tr-ghost').classList.toggle('gone', n > 0);
    let html = '';
    // in the first half of the split the four columns still overlap: their tags would pile up, so none show until they part
    if (split && split < 0.5) { tags.innerHTML = ''; return; }
    for (const c of cs) {
      if (!c.ctx) continue;
      html += `<span class="tag" style="left:${c.x * 100}%;top:${heat.topY(c.ctx) * 100}%">${tok(c.ctx)}</span>`;
      if (c.id) html += `<span class="who" style="left:${c.x * 100}%">${c.id}</span>`;
    }
    tags.innerHTML = html;
  };
  const heroText = () => {
    const c = n ? SESSION[n - 1] : null;
    let st, rs, label;
    if (split) {
      // each name stays with its figure when the line wraps
      st = FLEET0.map((f) => `<span class="nw">${f.id} ${tok(f.ctx)}</span>`).join(' · ');
      rs = 'Four sessions hold more in total than one did, but each call re-reads only its own, and none is near the line. No overall saving is claimed.';
      label = 'Watch the fleet';
    } else if (c && c.ctx > 300e3) {
      st = c.status;
      rs = `<span class="al">${lineRow(OPUS, c.ctx)}</span><span class="ex"><br>Past the line, the band shows this row. Its Hand off price is Tare's estimate.</span>`;
      label = phone.matches ? 'Split in four' : 'Split it in four';
    } else {
      st = c ? c.status : '0 of 300k · 300k to the line';
      rs = c ? c.rest : `One press pours a demo session on Opus 5.5 to the line, in about three seconds.`;
      label = pouring ? 'Pouring...' : 'Pour one session';
    }
    setHtml($('tr-st'), st);
    setHtml($('tr-rs'), rs);
    setText(pourBtn, label);
    pourBtn.setAttribute('aria-disabled', pouring ? 'true' : 'false');
    zeroBtn.hidden = n === 0;
    frame.setAttribute('aria-label', split
      ? 'Thermal view of four sessions on the same scale: the manager at 96k and three lanes at 100k each, all well under the 300k line.'
      : `Thermal view of one session: ${c ? tok(c.ctx) : 'empty'}, on a scale from 0 to 400k tokens with the 300k line marked${c && c.ctx > 300e3 ? '; the column has risen past it and glows yellow' : ''}.`);
  };
  const pour = () => {
    if (pouring) return;
    if (split) {
      $('tr-fleet').scrollIntoView({ behavior: 'smooth', block: 'start' });
      // focus follows the scroll: the next press plays the afternoon
      const go = $('tr-go');
      (go.hidden ? $('tr-play') : go).focus({ preventScroll: true });
      return;
    }
    if (n >= SESSION.length) {
      const t0 = performance.now();
      const anim = (now) => {
        split = Math.max(0.001, Math.min(1, (now - t0) / 900));
        drawHero();
        if (split < 1) raf = requestAnimationFrame(anim);
      };
      split = 0.001; heroText(); raf = requestAnimationFrame(anim);
      say('Split into four sessions on the same scale: the manager at 96k and three lanes at 100k, all under the line.');
      return;
    }
    pouring = true;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(SESSION.length, Math.floor((now - t0) / 150) + 1);
      if (k !== n) { n = k; drawHero(); heroText(); }
      if (n < SESSION.length) raf = requestAnimationFrame(step);
      else { pouring = false; heroText(); say(`Poured: ${tok(LAST.ctx)}, ${tok(LAST.ctx - 300e3)} past the 300k line. ${LAST.status}`); }
    };
    heroText();
    raf = requestAnimationFrame(step);
  };
  const zero = () => { cancelAnimationFrame(raf); n = 0; split = 0; pouring = false; drawHero(); heroText(); pourBtn.focus(); };
  pourBtn.addEventListener('click', pour);
  zeroBtn.addEventListener('click', zero);
  new ResizeObserver(() => { heat.size(); drawHero(); }).observe(frame);
  drawHero();

  /* ======================= core: idle ======================= */
  const idle = $('tr-idle');
  const idlePaint = () => {
    const v = Number(idle.value), s = idleAt(v);
    const cls = s.warmth === 'warm' ? ['', ''] : ['faded', 'redink'];
    $('tr-beside').innerHTML = s.beside.map((b, i) => `<span class="${cls[i]}">${b}</span>`).join('');
    setText($('tr-band'), s.band);
    setText($('tr-idle-out'), `${v} minute${v === 1 ? '' : 's'} idle${s.warmth === 'cold' ? ': the cache has gone cold' : ''}. Hand off ${usd(HANDOFF)} is Tare's estimate: a cache read plus 3k of output.`);
  };
  idle.addEventListener('input', idlePaint);

  /* ======================= flow: the printer ======================= */
  const pile = $('tr-pile'), tally = $('tr-tally'), printBtn = $('tr-print');
  let printed = 1;
  const printLabel = () => { printBtn.innerHTML = printed >= 4 ? 'Print them again' : `Print the next slip <span class="k">${4 - printed} more</span>`; };
  printBtn.addEventListener('click', () => {
    if (printed >= 4) { pile.innerHTML = ''; tally.innerHTML = ''; printed = 0; }
    // the older slips slide down as the new one comes out of the slot
    const before = [...pile.children].map((el) => el.getBoundingClientRect().top);
    const d = document.createElement('div');
    d.className = 'pslip new'; d.innerHTML = pslipHtml(printed);
    pile.prepend(d);
    [...pile.children].slice(1).forEach((el, i) => {
      const dy = before[i] - el.getBoundingClientRect().top;
      if (!dy) return;
      el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'transform .45s cubic-bezier(.2,.7,.2,1)'; el.style.transform = ''; }));
    });
    tally.insertAdjacentHTML('beforeend', tallyRow(printed).replace('<li class="', '<li class="enter '));
    printed++;
    printLabel();
  });

  /* ======================= fleet ======================= */
  const feedsEl = $('tr-feeds'), board = $('tr-board'), tl = $('tr-tl'), over = tl.querySelector('.tlo');
  const playBtn = $('tr-play'), goBtn = $('tr-go'), rewBtn = $('tr-rew'), choice = $('tr-choice'), endEl = $('tr-end');
  const bar = $('tr-bar'), cmEl = over.querySelector('.cm');
  const FEEDS = [...feedsEl.querySelectorAll('.feed')].map((el) => ({ el, heat: makeHeat(el.querySelector('canvas'), { res: 0.3, base: 0.1 }), h: el.querySelector('.h'), f: el.querySelector('.f') }));
  const strips = [...tl.querySelectorAll('.strip')], vals = [...tl.querySelectorAll('.rv')];
  let T = 0, path = 'handover', chosen = false, playing = false, praf = 0, slipKey = '';
  $('tr-p-h').textContent = usd(pathNext('handover'));
  $('tr-p-k').textContent = usd(pathNext('keep'));

  const setStrips = () => {
    const mk = marks(path, chosen);
    strips.forEach((s) => {
      const id = s.dataset.id;
      s.style.background = stripCss(id, path, id === 'lane-b' && !chosen ? CHOICE_AT : null);
      setHtml(s, mk[id]);
    });
  };
  const drawFeeds = (F) => F.feeds.forEach((f, i) => FEEDS[i].heat.draw([{ x: 0.5, w: 0.34, ctx: f.ctx, dim: f.state === 'asleep' }]));

  const endCard = () => {
    const F = frameAt(END, path), other = path === 'keep' ? 'handover' : 'keep';
    const mine = pathSpent(path, END), theirs = pathSpent(other, END);
    const ratio = pathNext('keep') / pathNext('handover');
    const close = Math.abs(mine - theirs) / Math.max(mine, theirs) < 0.1;
    const b = F.feeds[2];
    // lane-b's outcome leads, with its price; the counts close
    const out = path === 'keep'
      ? `lane-b kept going: it ends <b>white-hot at ${tok(b.ctx)}</b>, and its next call is <b>${usd(pathNext('keep'))}</b>.`
      : `lane-b handed over at 14:43: it ends <b>fresh at ${tok(b.ctx)}</b>, and its next call is <b>${usd(pathNext('handover'))}</b>.`;
    const spent = `Since 14:40 it has cost ${usd(mine)}${path === 'keep' ? '' : ", the fresh session's cold start included"}.`;
    const verdict = close
      ? `The two ways cost about the same over this hour; from here, each call on the hot one costs ${ratio >= 2 ? 'more than twice' : `${ratio.toFixed(1)} times`} as much.`
      : `The other way would have cost ${usd(theirs)} since 14:40.`;
    endEl.innerHTML = `<span class="t">15:00</span><div class="rings" aria-hidden="true">${'<span class="pr">PR</span>'.repeat(F.merges)}</div>`
      + `<h3>You merged ${F.merges}. That is all you did.</h3>`
      + `<p class="out">${out}</p><p>${spent} ${verdict} Demo arithmetic at list prices.</p>`
      + `<p class="cn">One hour, four sessions: ${F.messages} lane messages, and the manager woke ${F.wakes} times.</p>`
      + `<div class="acts"><button type="button" class="btn" data-act="again">Play it again</button><button type="button" class="btn line" data-act="other">Back to 14:40, the other way</button></div>`;
  };
  // on a desktop the board fits one screen when its top sits under the Lab pill: the transport, the caption and the
  // timeline stay in view for the whole run (phones scroll the feeds or the cards instead)
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const toBoard = () => {
    if (phone.matches) return;
    const top = board.getBoundingClientRect().top;
    if (top < 60 || top > 96) board.scrollIntoView({ block: 'start', behavior: smooth });
  };

  const paint = () => {
    const F = frameAt(T, path);
    setText($('tr-clock'), F.clock);
    setText($('tr-mini'), `${F.messages} message${F.messages === 1 ? '' : 's'} · ${F.wakes} wake${F.wakes === 1 ? '' : 's'}`);
    drawFeeds(F);
    F.feeds.forEach((f, i) => {
      const fd = FEEDS[i];
      setHtml(fd.h, feedHead(f));
      setHtml(fd.f, feedFoot(f));
      fd.el.classList.toggle('asleep', f.state === 'asleep');
      setText(vals[i], rowVal(f));
    });
    setText($('tr-c-msg'), String(F.messages));
    setText($('tr-c-wake'), String(F.wakes));
    $('tr-c-path').hidden = !chosen;
    setText($('tr-c-spent'), usd(F.spent));
    setHtml($('tr-you'), youHtml(F.merges));
    const key = F.slip ? `${F.slip.head}|${F.slip.stamp[0]}|${F.log.length}|${F.band}` : 'none';
    if (key !== slipKey) {
      const det = $('tr-slip').querySelector('details');
      $('tr-slip').innerHTML = slipHtml(F, !!det && det.open);
      slipKey = key;
    }
    setText($('tr-cap'), F.caption);
    const p = (T / END) * 100;
    $('tr-ph').style.left = `${p}%`;
    $('tr-ph').classList.toggle('flip', p > 82);
    // the 14:40 marker's label steps aside while the playhead's own label is beside it
    cmEl.classList.toggle('near', Math.abs(T - CHOICE_AT) / END < 0.07);
    setText($('tr-ph-t'), F.clock);
    $('tr-mask').style.left = `${p}%`;
    tl.setAttribute('aria-valuenow', String(Math.round(T)));
    tl.setAttribute('aria-valuetext', `${F.clock}, ${F.messages ? `${F.messages} lane message${F.messages === 1 ? '' : 's'}, ${F.wakes} wake${F.wakes === 1 ? '' : 's'}` : 'no lane messages yet'}`);
    goBtn.hidden = T > 0 || playing;
    root.classList.toggle('tare-playing', playing);
    bar.classList.toggle('rest', T === 0 && !playing);
    const atEnd = T >= END && !playing;
    if (atEnd && endEl.hidden) {
      endCard(); endEl.hidden = false;
      // the bar's own replay buttons give way to the card's
      if (document.activeElement === playBtn || document.activeElement === rewBtn) endEl.querySelector('.btn').focus({ preventScroll: true });
      // on a phone the card sits above the feeds: bring both into view, under the pill
      if (phone.matches) endEl.scrollIntoView({ block: 'start', behavior: smooth });
    }
    if (!atEnd) endEl.hidden = true;
    board.classList.toggle('ended', atEnd);
    playBtn.hidden = atEnd;
    rewBtn.hidden = !chosen || atEnd;
    playBtn.textContent = playing ? 'Pause' : T > 0 ? 'Play on' : 'Play';
  };

  const stop = () => { playing = false; cancelAnimationFrame(praf); paint(); };
  const showChoice = (focus) => {
    choice.hidden = false;
    if (phone.matches) choice.scrollIntoView({ block: 'nearest', behavior: smooth });
    else toBoard();
    if (focus) choice.querySelector('.opt').focus({ preventScroll: true });
    say('14:40. lane-b is at 285k with T5 done. Hand over now, or keep going?');
  };
  const play = () => {
    if (playing) return stop();
    if (T >= END) { T = 0; chosen = false; path = 'handover'; rewBtn.hidden = true; setStrips(); }
    if (!chosen && T >= CHOICE_AT) return choose('handover');
    playing = true;
    toBoard();
    let last = performance.now(), lastPaint = 0;
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const was = T;
      T = Math.min(END, T + dt * (END / 16));
      if (!chosen && was < CHOICE_AT && T >= CHOICE_AT) { T = CHOICE_AT; playing = false; paint(); showChoice(true); return; }
      if (now - lastPaint >= 32 || T >= END) { lastPaint = now; paint(); }
      if (T < END && playing) praf = requestAnimationFrame(tick);
      else stop();
    };
    paint();
    praf = requestAnimationFrame(tick);
  };
  const choose = (p) => {
    path = p; chosen = true; choice.hidden = true; rewBtn.hidden = false;
    setStrips();
    play();
    playBtn.focus({ preventScroll: true });
    if (phone.matches) feedsEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const rewind = () => {
    playing = false; cancelAnimationFrame(praf);
    T = CHOICE_AT; chosen = false; path = 'handover'; rewBtn.hidden = true;
    setStrips(); paint(); showChoice(true);
  };
  playBtn.addEventListener('click', play);
  goBtn.addEventListener('click', () => { play(); playBtn.focus({ preventScroll: true }); });
  rewBtn.addEventListener('click', rewind);
  choice.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => choose(b.dataset.path)));
  endEl.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again') { play(); playBtn.focus({ preventScroll: true }); }
    if (act === 'other') { const other = path === 'keep' ? 'handover' : 'keep'; rewind(); choose(other); }
  });

  // the timeline: drag along the rows, or step with the keys; past 14:40 it waits for your choice
  const seek = (m) => {
    const want = Math.max(0, Math.min(END, m));
    if (!chosen && want > CHOICE_AT) { T = CHOICE_AT; paint(); if (choice.hidden) showChoice(false); return; }
    T = want; paint();
  };
  const atX = (x) => { const r = over.getBoundingClientRect(); return ((x - r.left) / r.width) * END; };
  let dragging = false;
  tl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true; tl.setPointerCapture(e.pointerId);
    if (playing) { playing = false; cancelAnimationFrame(praf); }
    seek(atX(e.clientX));
  });
  tl.addEventListener('pointermove', (e) => { if (dragging) seek(atX(e.clientX)); });
  const up = () => { dragging = false; };
  tl.addEventListener('pointerup', up);
  tl.addEventListener('pointercancel', up);
  tl.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (step !== undefined) { e.preventDefault(); if (playing) { playing = false; cancelAnimationFrame(praf); } seek(Math.round(T) + step); }
    else if (e.key === 'Home') { e.preventDefault(); seek(0); }
    else if (e.key === 'End') { e.preventDefault(); seek(END); }
  });

  new IntersectionObserver((es) => { for (const e of es) if (!e.isIntersecting && playing) stop(); }).observe(board);
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
  const ro = new ResizeObserver(() => { FEEDS.forEach((f) => f.heat.size()); drawFeeds(frameAt(T, path)); strip(); });
  ro.observe(feedsEl);
  phone.addEventListener('change', () => { drawHero(); heroText(); });
  paint();

  /* ======================= copy ======================= */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const code = $(b.dataset.copy);
    let ok = false;
    try { await navigator.clipboard.writeText(code.textContent); ok = true; } catch { /* no clipboard here: select it instead */ }
    if (!ok) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    b.textContent = ok ? 'Copied' : 'Selected';
    setTimeout(() => { b.textContent = 'Copy'; }, ok ? 1400 : 2600);
  }));
}
