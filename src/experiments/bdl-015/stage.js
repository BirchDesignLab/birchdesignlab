/**
 * BDL-015 stage: everything that moves on the Tare page, as one mount().
 *
 * Three cameras, each drawn by ./camera.ts while it is on screen (30 frames a second at most, stopped when it scrolls
 * away or the tab is hidden):
 *   hero   the demo conversation as one column: pour it call by call (slider, Replay, or grab the column), each message a
 *          scan from the floor to the top; the meter section under it shows the same moment in Tare's own words
 *   cold   the same session left idle: the cold front climbs, the band's cooling row offers Keep warm, Hand off and
 *          Let it cool, and a message sent cold re-ignites the column
 *   fleet  the hot session pulled apart into a manager and three workers, then their demo afternoon on one camera
 * Plus the feature printer, the copy buttons and the optional sound.
 */
import { makeCamera } from './camera';
import { makeSound } from './sound';
import { SESSION, LAST, NEXT, OPUS, SESSIONS, END, CHOICE_AT, AFTER, KEEP_WARM, frameAt, eventsOf, pathNext, ctxAt, who, tok, usd, atCall, spendCurve, restText } from './model';
import { nextCallCost, handoffCost } from './tare/format.js';
import { LIST_PRICES } from './tare/prices.js';
import { LINE, MINUTE, warmthOf } from './tare/scale.js';
import { frontFraction } from './tare/scene.js';

const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, e) => a + (b - a) * e;
const reread = (ctx) => nextCallCost(LIST_PRICES, OPUS, ctx, '1h').warm;
const N = SESSION.length;
const CUTS = SESSION.map((c) => c.ctx);
const esc = (s) => s.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);

export function mount() {
  const root = document.getElementById('tare');
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const phone = matchMedia('(max-width: 700px)');
  const say = (t) => { $('tr-say').textContent = ''; requestAnimationFrame(() => { $('tr-say').textContent = t; }); };
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const sound = makeSound();

  // the specimen strip fixed at the foot of the screen: the hero keeps clear of it
  const strip = () => {
    const plate = document.querySelector('details.plate');
    if (plate && !plate.open) root.style.setProperty('--strip', `${Math.round(plate.getBoundingClientRect().height)}px`);
    root.style.setProperty('--tr-top', `${Math.round(root.getBoundingClientRect().top + scrollY)}px`);
  };
  strip();

  /* ---------- one loop per camera, running only while it is on screen ---------- */
  const scenes = [];
  const scene = (el, frame) => {
    const s = { el, frame, on: false, ratio: 0, raf: 0, last: 0 };
    const tick = (now) => {
      s.raf = 0;
      if (!s.on || document.hidden) return;
      if (now - s.last >= 32) { s.last = now; frame(now / 1000); }
      s.raf = requestAnimationFrame(tick);
    };
    s.kick = () => { if (!s.raf && s.on && !document.hidden) s.raf = requestAnimationFrame(tick); };
    s.draw = () => frame(performance.now() / 1000);
    scenes.push(s);
    return s;
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const s = scenes.find((x) => x.el === e.target);
      if (!s) continue;
      s.on = e.isIntersecting; s.ratio = e.intersectionRatio;
      if (s.on) s.kick();
    }
  }, { threshold: [0, 0.25, 0.5, 0.75] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scenes.forEach((s) => s.kick()); });
  const loudest = () => scenes.reduce((a, b) => (b.on && b.ratio > (a?.ratio ?? 0) ? b : a), null);

  // each message re-reads the column: a scan floor to top, longer on a taller column, and a bloom as it lands
  const PERIOD = 2.4;
  const scanOf = (ctx, t, phase) => {
    const dur = 0.35 + 1.25 * (ctx / 400e3);
    const p = ((t + phase * PERIOD) % PERIOD) / dur;
    return p <= 1 ? p : -1;
  };
  const bloom = (ctx, t, phase) => {
    const dur = 0.35 + 1.25 * (ctx / 400e3);
    const p = ((t + phase * PERIOD) % PERIOD) - dur;
    return p >= 0 && p < 0.5 ? 1 - p / 0.5 : 0;
  };

  /* ======================= 1. the reading ======================= */
  const heroEl = $('tr-hero');
  const cam = makeCamera($('tr-cam'), { phone: () => phone.matches });
  const pourIn = $('tr-pour'), replayBtn = $('tr-replay'), hint = $('tr-hint');
  let n = N, shown = LAST.ctx, replaying = false, rT0 = 0, touched = false, spot = null, landT = -1;
  const col = () => (phone.matches ? { x: 0.5, w: 0.34 } : { x: 0.79, w: 0.13 });
  const layout = () => {
    if (phone.matches) {
      const H = heroEl.clientHeight, hr = heroEl.getBoundingClientRect();
      const read = heroEl.querySelector('.hread').getBoundingClientRect(), ctl = heroEl.querySelector('.hctl').getBoundingClientRect();
      cam.setGeometry({ top: (read.bottom - hr.top + 56) / H, base: (ctl.top - hr.top - 34) / H });
    } else {
      // the column's name sits under its floor: keep both clear of the control row on a short screen
      const H = heroEl.clientHeight, ctl = heroEl.querySelector('.hctl').getBoundingClientRect().top - heroEl.getBoundingClientRect().top;
      cam.setGeometry({ top: 0.12, base: Math.min(0.7, (ctl - 44) / H) });
    }
  };
  const heroText = () => {
    const a = atCall(n);
    setText($('tr-price'), usd(a.next.warm));
    setText($('tr-detail'), n === 0 ? 'nothing to re-read yet: send the first message'
      : a.over ? `just to re-read all ${tok(a.ctx)} tokens, before any new text. Past Tare's 300k line.` : `just to re-read all ${tok(a.ctx)} tokens, before any new text. ${tok(LINE - a.ctx)} to Tare's 300k line.`);
    pourIn.setAttribute('aria-valuetext', `${n} message${n === 1 ? '' : 's'}, ${tok(a.ctx)} tokens`);
    $('tr-scene').setAttribute('aria-label', `A thermal camera: one demo conversation at ${tok(a.ctx)} tokens${a.over ? ', glowing white past Tare\'s 300k line' : ''}.`);
    meterSync();
  };
  const setN = (v, from) => {
    const was = n;
    n = Math.round(clamp(v, 0, N));
    if (from !== 'input') pourIn.value = String(n);
    if (n !== was) { if (n > was) { landT = performance.now() / 1000; sound.tick(); } heroText(); }
  };
  const gone = () => { if (!touched) { touched = true; hint.classList.add('gone'); } };
  pourIn.addEventListener('input', () => { replaying = false; gone(); setN(Number(pourIn.value), 'input'); heroScene.kick(); });
  pourIn.addEventListener('change', () => say(n === N ? `All ${N} messages: ${tok(LAST.ctx)} tokens, past the 300k line.` : ''));
  replayBtn.addEventListener('click', () => {
    gone(); replaying = true; rT0 = performance.now() / 1000; shown = 0; setN(0); heroScene.kick();
  });
  // grab the column and drag it up or down: the nearest call at that height
  const heroCanvas = $('tr-cam');
  let grab = false;
  const nAtY = (y) => { const ctx = cam.ctxAtY(y); let k = 0; for (let i = 0; i < N; i++) if (SESSION[i].ctx <= ctx + 6e3) k = i + 1; return k; };
  heroCanvas.addEventListener('pointerdown', (e) => {
    const r = heroCanvas.getBoundingClientRect(), o = col();
    if (Math.abs(e.clientX - r.left - o.x * r.width) > Math.max(70, o.w * r.width)) return;
    grab = true; replaying = false; gone();
    heroCanvas.setPointerCapture(e.pointerId);
    setN(nAtY(e.clientY - r.top)); heroScene.kick();
  });
  heroCanvas.addEventListener('pointermove', (e) => {
    const r = heroCanvas.getBoundingClientRect();
    if (e.pointerType === 'mouse' || grab) spot = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (grab) setN(nAtY(e.clientY - r.top));
  });
  const up = (e) => { grab = false; if (e.pointerType !== 'mouse') spot = null; };
  heroCanvas.addEventListener('pointerup', up);
  heroCanvas.addEventListener('pointercancel', up);
  heroCanvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') spot = null; });
  const placeHint = () => {
    const o = col();
    hint.style.left = `${o.x * 100}%`;
    hint.style.top = `${cam.yOf(LAST.ctx) - (phone.matches ? 52 : 92)}px`;
  };
  const heroScene = scene(heroEl, (t) => {
    if (replaying) {
      const k = (t - rT0) / 0.26;
      setN(Math.min(N, Math.floor(k) + 1));
      if (k >= N + 0.8) { replaying = false; say(`All ${N} messages: ${tok(LAST.ctx)} tokens, past the 300k line.`); }
    }
    const target = atCall(n).ctx;
    shown += (target - shown) * 0.22;
    if (Math.abs(target - shown) < 300) shown = target;
    const o = col();
    const land = landT > 0 && t - landT < 0.6 ? 1 - (t - landT) / 0.6 : 0;
    const body = { x: o.x, w: o.w, ctx: shown, tag: shown > 500 ? `${tok(shown)} tokens` : '', name: n ? `one conversation, ${n} message${n === 1 ? '' : 's'}` : '',
      scan: replaying ? -1 : scanOf(shown, t, 0), flare: Math.max(land, replaying ? 0 : bloom(shown, t, 0)) * 0.6, cuts: CUTS, calm: true };
    cam.draw([body], t, { spot, scaleBar: true, fs: phone.matches ? 19 : 23, lineLabel: phone.matches ? '300k line' : '300k: Tare\'s line' });
    const beat = Math.floor(t / PERIOD);
    if (!replaying && beat !== heroScene.beat) { heroScene.beat = beat; if (loudest() === heroScene && n) sound.tick(); }
    if (loudest() === heroScene) sound.hum(1, shown / 400e3);
  });
  io.observe(heroEl);
  new ResizeObserver(() => { cam.size(); layout(); placeHint(); heroScene.draw(); }).observe(heroEl);

  /* ======================= 2. what Tare draws in Claude Code ======================= */
  const band = $('tr-band'), bacts = $('tr-bacts'), gauge = $('tr-gauge'), bres = $('tr-bres'), back = $('tr-b-back');
  let after = null; // null, 'handoff', 'compact', 'hide'
  // the status line, each segment numbered by what it is (as the callouts are), so one that is missing takes its number along
  const SEG_N = { ctx: 3, call: 4, session: 5, cache: 6 };
  const segKind = (p) => (p.includes(' ctx') ? 'ctx' : p.endsWith('/call') ? 'call' : p.startsWith('session') ? 'session' : 'cache');
  const status = $('tr-status'), callouts = [...root.querySelectorAll('.calls .call[data-k]')];
  const setStatus = (text) => {
    const parts = text ? text.split(' · ') : [];
    const html = parts.map((p) => `<span class="seg" data-n="${SEG_N[segKind(p)]}">${esc(p)}</span>`).join('<span class="dot"> · </span>') || 'no calls yet';
    if (status.dataset.text !== text) { status.innerHTML = html; status.dataset.text = text; }
    const kinds = new Set(parts.map(segKind));
    callouts.forEach((el) => el.classList.toggle('off', parts.length > 0 && !kinds.has(el.dataset.k)));
  };
  const fresh = (ctx, extraCost) => {
    // a session after the button: its status in Tare's format, the handoff or compaction priced into the session
    const s = atCall(n).call?.session ?? 0;
    return `${tok(ctx)} ctx · session ${usd(s + extraCost)} · cache 1h`;
  };
  function meterSync() {
    const a = atCall(n);
    const ctx = after === 'handoff' ? AFTER.handoff : after === 'compact' ? AFTER.compact : a.ctx;
    const alarm = a.over && !after;
    band.classList.toggle('rest', !alarm);
    bacts.hidden = !alarm;
    gauge.hidden = alarm;
    back.hidden = !after;
    setText(back, `Undo: back to ${tok(a.ctx)}`);
    $('tr-gfill').style.width = `${Math.min(100, (ctx / 400e3) * 100)}%`;
    setText($('tr-btxt'), alarm ? `${tok(ctx)} · ${tok(ctx - LINE)} past the line` : n === 0 ? `0 of ${tok(LINE)}` : restText(ctx, undefined));
    if (alarm) setText($('tr-b-ho'), `Hand off · ${usd(a.handoff)}`);
    setText($('tr-beside'), n === 0 ? 'next $0.00' : `cache 1h · next ${usd(reread(ctx))}`);
    if (after === 'handoff') setStatus(fresh(ctx, a.handoff));
    else if (after === 'compact') setStatus(`${tok(ctx)} ctx · ${a.status.split(' · ')[1]} · session ${usd(a.call?.session ?? 0)} · cache 1h`);
    else setStatus(a.status);
    // the ledger: the last calls up to this one
    const rows = $('tr-rows');
    const calls = SESSION.slice(Math.max(0, n - 7), n).reverse();
    const html = calls.map((c, i) => `<li${i === 0 && n === a.n && landT > 0 ? ' class="new"' : ''}><b>#${c.n}</b> read ${tok(c.read)} · wrote ${tok(c.wrote)}<span>${usd(c.cost)}</span></li>`).join('') || '<li>No calls yet.</li>';
    if (rows.dataset.n !== String(n)) { rows.innerHTML = html; rows.dataset.n = String(n); }
    if (!after) bres.innerHTML = a.over ? 'Past the line, Tare swaps its gauge for this row of buttons. Press <b>Hand off</b>, <b>Compact</b> or <b>Hide</b>.' : n === 0 ? '' : `Under the line the band is a gauge: ${tok(LINE - a.ctx)} to go.`;
  }
  const doBand = (what) => {
    const a = atCall(n);
    after = what;
    if (what === 'handoff') bres.innerHTML = `<b>Handed off.</b> Tare writes the handoff from the cache, about <span class="num">${usd(a.handoff)}</span> (one call re-reading ${tok(a.ctx)}, writing about 3k), and a fresh session starts from it at <span class="num">${tok(AFTER.handoff)}</span>. Its next message: <span class="num">${usd(reread(AFTER.handoff))}</span> to re-read, not ${usd(a.next.warm)}. Demo sizes.`;
    if (what === 'compact') bres.innerHTML = `<b>Compacted.</b> Compact runs Claude Code's own compaction, here down to a demo <span class="num">${tok(AFTER.compact)}</span>. With Tare's handoff on, the rulings you recorded with <code>/rule</code> are restated word for word after it.`;
    if (what === 'hide') bres.innerHTML = `<b>Hidden.</b> The gauge comes back, and the row stays away until the conversation crosses the line again.`;
    meterSync();
    back.focus({ preventScroll: true });
  };
  back.addEventListener('click', () => { after = null; meterSync(); $('tr-b-ho').focus({ preventScroll: true }); });
  $('tr-b-ho').addEventListener('click', () => { sound.bell(); doBand('handoff'); });
  $('tr-b-co').addEventListener('click', () => doBand('compact'));
  $('tr-b-hi').addEventListener('click', () => doBand('hide'));
  // "What did this cost?": a button here, and the right-click it is in the desktop app
  const costBtn = $('tr-cost'), costNote = $('tr-costnote');
  const showCost = (on) => { costNote.hidden = !on; costBtn.setAttribute('aria-expanded', String(on)); };
  costBtn.addEventListener('click', () => showCost(costNote.hidden));
  $('tr-reply').addEventListener('contextmenu', (e) => { if (e.target.closest('a')) return; e.preventDefault(); showCost(true); });
  heroText();

  /* ======================= 3. the cold front ======================= */
  const coldEl = $('tr-cold').querySelector('.stage2');
  const cam2 = makeCamera($('tr-cam2'), { phone: () => phone.matches });
  const idle = $('tr-idle'), resume = $('tr-resume'), cres = $('tr-cres'), crow = $('tr-crow');
  // the slider is not linear: the first 50 minutes take 40% of it, the cooling ten 45%, cold the rest
  const minutesOf = (p) => (p <= 40 ? (p / 40) * 50 : p <= 85 ? 50 + ((p - 40) / 45) * 10 : 60 + ((p - 85) / 15) * 5);
  const posOf = (m) => (m <= 50 ? (m / 50) * 40 : m <= 60 ? 40 + ((m - 50) / 10) * 45 : 85 + ((m - 60) / 5) * 15);
  let flashT = -1, glide = null;
  const coldState = () => {
    const min = minutesOf(Number(idle.value));
    const left = (60 - min) * MINUTE;
    const warmth = warmthOf(left, '1h');
    const front = frontFraction({ warmth, minutesToCold: Math.ceil(left / MINUTE) });
    return { min, left, warmth, front };
  };
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const coldText = () => {
    const s = coldState();
    const cw = $('tr-cword');
    cw.className = `cword ${s.warmth}`;
    setText(cw, s.warmth === 'warm' ? `Cache warm · ${Math.round(60 - s.min)} minutes left` : s.warmth === 'cooling' ? `Cache cooling · ${mmss(s.left)} left` : 'Cache cold');
    setText($('tr-cprice'), s.warmth === 'cold' ? usd(NEXT.cold) : usd(NEXT.warm));
    $('tr-cprice').classList.toggle('cold', s.warmth === 'cold');
    setText($('tr-cnote'), s.warmth === 'warm' ? `re-reads ${tok(LAST.ctx)} from the cache`
      : s.warmth === 'cooling' ? `still cheap; once it lapses, ${usd(NEXT.cold)}` : `writes all ${tok(LAST.ctx)} to the cache again, at full price`);
    crow.hidden = s.warmth !== 'cooling';
    if (s.warmth === 'cooling') setText($('tr-crowtxt'), `Cache cools in ${mmss(s.left)} (cold ${usd(NEXT.cold)})`);
    resume.hidden = s.warmth !== 'cold';
    idle.setAttribute('aria-valuetext', s.min >= 60 ? `${Math.round(s.min)} minutes away: the cache is cold` : `${Math.round(s.min)} minutes away: the cache is ${s.warmth}`);
  };
  idle.addEventListener('input', () => { glide = null; cres.textContent = ''; coldText(); });
  const glideTo = (m, then) => { glide = { from: Number(idle.value), to: posOf(m), t0: performance.now() / 1000, then }; coldScene.kick(); };
  $('tr-keep').addEventListener('click', () => {
    sound.send();
    setText(cres, `Kept warm: one cheap read of the cache, ${usd(KEEP_WARM)}, and the hour starts again. The next message stays at ${usd(NEXT.warm)}. Set Tare's keeper to auto and it does this for you while you are away.`);
    glideTo(0, () => idle.focus({ preventScroll: true }));
  });
  $('tr-cho').addEventListener('click', () => {
    sound.bell();
    const fresh = nextCallCost(LIST_PRICES, OPUS, AFTER.handoff, '1h');
    setText(cres, `Handed off while it was still warm: about ${usd(handoffCost(LIST_PRICES, OPUS, LAST.ctx))} from the cache, and the next session starts at a demo ${tok(AFTER.handoff)}, ${usd(fresh.cold)} even cold.`);
  });
  $('tr-cool').addEventListener('click', () => {
    setText(cres, 'Letting it cool: fine if you are done for the day. The next message pays the full price.');
    glideTo(62, () => resume.focus({ preventScroll: true }));
  });
  resume.addEventListener('click', () => {
    flashT = performance.now() / 1000;
    sound.send();
    setText(cres, `That message wrote all ${tok(LAST.ctx)} to the cache again: ${usd(NEXT.cold)}, where a warm one was ${usd(NEXT.warm)}. Demo arithmetic at list price.`);
    idle.value = '0'; coldText();
    idle.focus({ preventScroll: true });
  });
  const coldScene = scene(coldEl, (t) => {
    if (glide) {
      const k = clamp((t - glide.t0) / 0.9);
      idle.value = String(lerp(glide.from, glide.to, ease(k)));
      coldText();
      if (k >= 1) { const then = glide.then; glide = null; then?.(); }
    }
    const s = coldState();
    const o = phone.matches ? { x: 0.6, w: 0.32 } : { x: 0.72, w: 0.15 };
    let flash = 0, front = s.front;
    if (flashT > 0) {
      const k = t - flashT;
      if (k < 1.1) { flash = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) / 0.9); front = Math.max(0, 1 - k / 0.5); }
      else flashT = -1;
    }
    cam2.draw([{ x: o.x, w: o.w, ctx: LAST.ctx, cuts: CUTS, front, dull: s.warmth === 'cooling', flash, tag: `${tok(LAST.ctx)} tokens`, name: s.warmth === 'cold' && flashT < 0 ? 'cold' : s.warmth === 'cooling' ? 'cooling' : 'warm',
      scan: flashT > 0 ? clamp((t - flashT) / 0.6) : -1, flare: flash }], t, { scaleBar: true, fs: phone.matches ? 19 : 23 });
    if (loudest() === coldScene) sound.hum(s.warmth === 'warm' ? 1 : s.warmth === 'cooling' ? 0.45 : 0, LAST.ctx / 400e3);
  });
  io.observe(coldEl);
  new ResizeObserver(() => { cam2.size(); cam2.setGeometry(phone.matches ? { top: 0.1, base: 0.86 } : { top: 0.1, base: 0.84 }); coldScene.draw(); }).observe(coldEl);
  coldText();

  /* ======================= 4. everything Tare ships ======================= */
  const FEATS = JSON.parse($('tr-features').textContent);
  const ORDER = { core: 0, flow: 1, fleet: 2 };
  const slip = $('tr-slip');
  const print = (id, quiet) => {
    const i = FEATS.findIndex((f) => f.id === id), f = FEATS[i];
    root.querySelectorAll('.feat').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    setText($('tr-sl-lvl'), f.level);
    setText($('tr-sl-no'), `No. ${String(i + 1).padStart(2, '0')}`);
    setText($('tr-sl-id'), f.id);
    setText($('tr-sl-line'), f.line);
    setText($('tr-sl-what'), f.what);
    setText($('tr-sl-why'), f.why);
    setText($('tr-sl-cmd'), f.cmd ?? 'no command: it works on its own');
    $('tr-sl-doc').href = f.doc;
    slip.classList.remove('print'); void slip.offsetWidth; slip.classList.add('print');
    if (!quiet) {
      sound.send();
      // on a phone the slip prints below the list: bring it up into view
      const r = slip.getBoundingClientRect();
      if (phone.matches && (r.top > innerHeight * 0.6 || r.bottom < 0)) slip.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };
  root.querySelectorAll('.feat').forEach((b) => b.addEventListener('click', () => print(b.dataset.id)));
  const setLevel = (l) => {
    root.querySelectorAll('.lvl').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.level === l)));
    root.querySelectorAll('.grp').forEach((g) => g.classList.toggle('off', ORDER[g.dataset.level] > ORDER[l]));
    setText($('tr-lcmd'), `/tare level ${l}`);
  };
  const lvls = [...root.querySelectorAll('.lvl')];
  lvls.forEach((b, i) => {
    b.addEventListener('click', () => setLevel(b.dataset.level));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const nb = lvls[(i + d + lvls.length) % lvls.length]; nb.focus(); setLevel(nb.dataset.level);
    });
    b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
  });
  root.querySelector('.lvls')?.addEventListener('focusin', () => lvls.forEach((b) => { b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1; }));

  /* ======================= 5. the fleet ======================= */
  const stage3 = $('tr-stage3');
  const cam3 = makeCamera($('tr-cam3'), { phone: () => phone.matches });
  const playBtn = $('tr-play'), goBtn = $('tr-go'), timeIn = $('tr-time'), choice = $('tr-choice'), endEl = $('tr-end');
  const splitIn = $('tr-split'), splitGo = $('tr-splitgo');
  let split = 0, splitAnim = null;
  let T = 0, path = 'handover', chosen = false, playing = false, lastT = 0, lastCap = '';
  const PLAY_S = 20;
  const wide = matchMedia('(min-width: 1001px)');
  const xs = () => (phone.matches ? [0.14, 0.38, 0.62, 0.86] : wide.matches ? [0.13, 0.31, 0.49, 0.67] : [0.2, 0.4, 0.6, 0.8]);
  const fw = () => (phone.matches ? 0.15 : 0.085);
  const FOUR = SESSIONS.map((s) => s.keys[0][1]);
  const bump = (d, rise, fall) => (d < 0 ? 0 : d < rise ? d / rise : Math.max(0, 1 - (d - rise) / fall));
  const ready = () => split >= 0.995;
  const splitBodies = (t) => {
    const e = ease(split), x = xs(), x0 = wide.matches ? 0.4 : 0.5;
    if (split < 0.002) return [{ x: x0, w: phone.matches ? 0.3 : 0.13, ctx: LAST.ctx, tag: `${tok(LAST.ctx)} tokens`, name: 'one conversation', scan: scanOf(LAST.ctx, t, 0), flare: bloom(LAST.ctx, t, 0) }];
    return FOUR.map((f, i) => {
      const c = lerp(LAST.ctx, f, e);
      return { x: lerp(x0, x[i], e), w: lerp(phone.matches ? 0.3 : 0.13, fw(), e), ctx: c, tag: split > 0.5 ? tok(c) : '', name: split > 0.6 ? (i === 0 ? 'manager' : who(SESSIONS[i].id)) : '',
        alpha: i === 0 ? 1 : clamp(split * 6), scan: scanOf(c, t, i * 0.27), flare: bloom(c, t, i * 0.27) };
    });
  };
  const fleetBodies = (t) => {
    const F = frameAt(T, path), x = xs(), evs = eventsOf(path);
    const wake = Math.max(0, ...evs.filter((e) => e.kind === 'wake').map((e) => bump(T - e.t, 0.25, 1.6)));
    const out = F.feeds.map((f, i) => {
      const b = { x: x[i], w: fw(), ctx: f.ctx, tag: tok(f.ctx), name: i === 0 ? 'manager' : who(f.id) };
      if (i === 0) { b.front = 1 - wake; b.flare = wake; b.sub = wake > 0.3 ? 'awake' : 'asleep'; }
      else { b.scan = scanOf(f.ctx, t, i * 0.31); b.flare = bloom(f.ctx, t, i * 0.31) * 0.7; b.sub = f.state === 'blocked' ? 'stuck' : f.state === 'waiting' ? 'waiting' : f.state === 'fresh' ? 'fresh' : ''; }
      return b;
    });
    if (path === 'handover' && T >= 43.3 && T < 44.8) {
      const k = (T - 43.3) / 1.5;
      out[2] = { ...out[2], ctx: 285e3, alpha: 1 - k, tag: '' };
      out.push({ x: x[2], w: fw(), ctx: ctxAt(SESSIONS[2], 44, 'handover') * ease(k), alpha: k, tag: k > 0.7 ? 'fresh' : '', name: '' });
    }
    return { F, bodies: out };
  };
  const extras = (F) => {
    const x = xs(), W = cam3.W, ex = [];
    const mgrTop = cam3.yOf(F.feeds[0].ctx) - 34;
    const laneIdx = (key) => ({ a: 1, b: 2, c: 3 })[key[0]];
    for (const e of eventsOf(path)) {
      if (e.kind === 'msg' && T >= e.t && T < e.t + 1.6) {
        const i = laneIdx(e.key), k = ease((T - e.t) / 1.6);
        const x0 = x[i] * W, y0 = cam3.yOf(F.feeds[i].ctx) - 10, x1 = x[0] * W, y1 = mgrTop;
        ex.push({ x: lerp(x0, x1, k), y: lerp(y0, y1, k) - Math.sin(k * Math.PI) * 70, r: 7, color: e.urgent ? '#ff5a6e' : '#ffd27a', alpha: 1 });
      }
      if (e.kind === 'reply' && T >= e.t && T < e.t + 1.4) {
        const k = ease((T - e.t) / 1.4);
        for (const key of e.keys) {
          const i = laneIdx(key);
          ex.push({ x: lerp(x[0] * W, x[i] * W, k), y: lerp(mgrTop, cam3.yOf(F.feeds[i].ctx) - 10, k) - Math.sin(k * Math.PI) * 50, r: 5, color: '#a8cbe0', alpha: 1 });
        }
      }
      if (e.kind === 'handoff' && T >= e.t && T < e.t + 1.5) {
        const k = (T - e.t) / 1.5;
        ex.push({ x: x[2] * W, y: cam3.yOf(285e3) - 20 - k * 90, r: 8, color: '#fff8e8', alpha: 1 - k * 0.8 });
      }
    }
    F.held.forEach((_k, j) => {
      const nh = F.held.length;
      ex.push({ x: x[0] * W + (j - (nh - 1) / 2) * 18, y: mgrTop, r: 5, color: '#ffd27a', alpha: 0.9 });
    });
    return ex;
  };
  // the payoff: what worker B spent from 14:40 on each path, drawn as two lines in Tare's colours
  const chart = () => {
    const svg = $('tr-chart'), W = 560, H = 240, L = 54, R = 16, Tp = 18, B = 40;
    const hand = spendCurve('handover'), keep = spendCurve('keep');
    const max = Math.max(...hand.map((p) => p[1]), ...keep.map((p) => p[1])) * 1.1;
    const X = (m) => L + ((m - CHOICE_AT) / (END - CHOICE_AT)) * (W - L - R), Y = (v) => H - B - (v / max) * (H - B - Tp);
    const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    const mine = path === 'handover' ? hand : keep, other = path === 'handover' ? keep : hand;
    const at = (pts, m) => pts.find((p) => p[0] >= m) ?? pts[pts.length - 1];
    const lab = (pts, m, txt, col, dy) => `<text x="${X(m)}" y="${Y(at(pts, m)[1]) + dy}" text-anchor="middle" fill="${col}">${txt}</text>`;
    const grid = [0, 0.5, 1, 1.5, 2].filter((v) => v < max).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#3a3152"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" fill="#9a91ad">$${v.toFixed(2)}</text>`).join('');
    svg.innerHTML = `<title id="tr-chart-t">What worker B spent from 14:40 to 15:00, on each path</title>${grid}
      ${[40, 45, 50, 55, 60].map((m) => `<text x="${X(m)}" y="${H - 14}" text-anchor="middle" fill="#9a91ad">14:${String(m).padStart(2, '0')}`.replace('14:60', '15:00') + '</text>').join('')}
      <path d="${line(other)}" fill="none" stroke="#6b5f8a" stroke-width="2.5" stroke-dasharray="6 5"/>
      <path d="${line(mine)}" fill="none" stroke="${path === 'handover' ? '#a8cbe0' : '#ffb02e'}" stroke-width="4"/>
      ${lab(hand, 47, 'handed off', path === 'handover' ? '#cfe6f5' : '#9a91ad', -12)}${lab(keep, 52, 'kept going', path === 'keep' ? '#ffd59a' : '#9a91ad', 24)}`;
  };
  const endText = () => {
    const h = frameAt(END, 'handover').spent, k = frameAt(END, 'keep').spent;
    const bh = ctxAt(SESSIONS[2], END, 'handover'), bk = ctxAt(SESSIONS[2], END, 'keep');
    const nh = pathNext('handover'), nk = pathNext('keep');
    const lead = path === 'handover' ? 'By 15:00 the handoff had caught up. Every message from here costs less than half.' : 'Keeping going looked free. By 15:00 it had cost as much, and every message from here costs more than twice as much.';
    $('tr-out').innerHTML = `<strong>${lead}</strong>Since 14:40 worker B spent <span class="num">${usd(h)}</span> handed off, the handoff and a fresh start included, and <span class="num">${usd(k)}</span> kept going. From here on, each of its messages re-reads <span class="num">${tok(bh)}</span> instead of <span class="num">${tok(bk)}</span>: <span class="num">${usd(nh)}</span> instead of <span class="num">${usd(nk)}</span>, every message, for as long as it works. Demo arithmetic at list price.`;
    chart();
  };
  const slipEl = $('tr-lslip');
  const paint = () => {
    const F = frameAt(T, path);
    $('tr-fctl').hidden = !ready();
    $('tr-clock').hidden = !ready();
    splitGo.hidden = ready();
    $('tr-fsplit').hidden = ready() && (T > 0 || playing);
    setText($('tr-clock'), F.clock);
    timeIn.value = String(T);
    timeIn.setAttribute('aria-valuetext', F.clock);
    const cap = !ready() ? (split < 0.02 ? `One conversation doing everything, at ${tok(LAST.ctx)} tokens.` : 'Pulling it apart: one manager and three workers, each starting near 100k.') : F.caption;
    if (cap !== lastCap) { lastCap = cap; setText($('tr-narr'), cap); }
    goBtn.hidden = !ready() || T > 0 || playing;
    const atChoice = ready() && !chosen && T >= CHOICE_AT;
    choice.hidden = !atChoice;
    playBtn.hidden = atChoice;
    const atEnd = T >= END && !playing;
    if (atEnd && endEl.hidden) { endText(); endEl.hidden = false; }
    if (!atEnd) endEl.hidden = true;
    playBtn.textContent = playing ? 'Pause' : T > 0 && !atEnd ? 'Play on' : 'Play';
    playBtn.hidden = atChoice || atEnd;
    // the manager in plain words (Tare's inbox holds the workers' messages while it sleeps), and the latest message on a slip
    const nh = F.held.length, mins = F.wakeIn === null ? 0 : Math.max(1, Math.ceil(F.wakeIn));
    const mgr = F.awake ? '<b>The manager is awake</b>, answering.'
      : nh ? `<b>The manager is asleep.</b> ${nh === 1 ? 'One message waits' : `${nh} messages wait`} for one wake, in ${mins} minute${mins === 1 ? '' : 's'}.`
      : '<b>The manager is asleep.</b> Nothing waiting.';
    if ($('tr-mstat').dataset.v !== mgr) { $('tr-mstat').innerHTML = mgr; $('tr-mstat').dataset.v = mgr; }
    slipEl.hidden = !ready() || !F.slip || T === 0;
    if (F.slip && !slipEl.hidden) {
      setText($('tr-lh'), F.slip.head);
      setText($('tr-lsaid'), F.slip.said);
      setText($('tr-lasks'), F.slip.asks);
      const picks = $('tr-lpicks');
      picks.hidden = !F.slip.picks[0];
      setText(picks.children[0], F.slip.picks[0]); setText(picks.children[1], F.slip.picks[1]);
      const st = $('tr-stamp');
      setText(st.firstChild, F.slip.stamp[0]); setText(st.lastChild, F.slip.stamp[1]);
    }
  };
  const cues = (from, to) => {
    for (const e of eventsOf(path)) {
      if (e.t <= from || e.t > to) continue;
      if (e.kind === 'msg') sound.send();
      if (e.kind === 'wake') sound.tick();
      if (e.kind === 'handoff') sound.bell();
    }
  };
  const fit = () => {
    const narr = $('tr-narr'), top = narr.getBoundingClientRect().top, bottom = Math.max(stage3.getBoundingClientRect().bottom, $('tr-fctl').getBoundingClientRect().bottom);
    const room = innerHeight - (parseFloat(getComputedStyle(root).getPropertyValue('--strip')) || 56) - 12;
    const want = bottom - top <= room ? top - (room - (bottom - top)) / 2 : top - 8;
    if (Math.abs(want) > 24) scrollBy({ top: want, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const stop = () => { playing = false; paint(); };
  const play = () => {
    if (playing) return stop();
    if (T >= END) { T = 0; chosen = false; path = 'handover'; }
    if (!chosen && T >= CHOICE_AT) return;
    playing = true; lastT = performance.now() / 1000;
    fleetScene.kick();
    paint();
  };
  const choose = (p) => {
    path = p; chosen = true;
    say(p === 'handover' ? 'Worker B hands off. A fresh worker B starts near 100k.' : 'Worker B keeps going in the same conversation.');
    play();
    playBtn.focus({ preventScroll: true });
  };
  const seek = (m) => {
    playing = false;
    T = clamp(m, 0, chosen ? END : CHOICE_AT);
    paint(); fleetScene.draw();
  };
  const setSplit = (v, from) => {
    split = clamp(v);
    if (from !== 'input') splitIn.value = String(1 + split * 3);
    splitIn.setAttribute('aria-valuetext', split > 0.98 ? 'Four sessions: a manager and three workers, each near 100k' : `${(1 + split * 3).toFixed(1)} sessions`);
    if (!ready()) { T = 0; chosen = false; playing = false; path = 'handover'; }
    paint(); fleetScene.kick();
  };
  splitIn.addEventListener('input', () => { splitAnim = null; const v = (Number(splitIn.value) - 1) / 3; setSplit(v > 0.97 ? 1 : v, v > 0.97 ? undefined : 'input'); });
  // let go near four and it finishes the split, so a thumb that stops short of the end still gets the fleet
  splitIn.addEventListener('change', () => {
    if (ready()) say('Split into a manager and three workers. Play the afternoon.');
    else if (split > 0.8) { splitAnim = { from: split, t0: performance.now() / 1000 }; fleetScene.kick(); }
  });
  splitGo.addEventListener('click', () => { splitAnim = { from: split, t0: performance.now() / 1000 }; fleetScene.kick(); });
  playBtn.addEventListener('click', play);
  goBtn.addEventListener('click', () => { fit(); play(); playBtn.focus({ preventScroll: true }); });
  $('tr-ho').addEventListener('click', () => choose('handover'));
  $('tr-keepon').addEventListener('click', () => choose('keep'));
  // replaying from the payoff: bring the camera back on screen first, since it only plays while it is seen
  const watch = fit;
  $('tr-again').addEventListener('click', () => { watch(); T = 0; chosen = false; path = 'handover'; play(); playBtn.focus({ preventScroll: true }); });
  $('tr-other').addEventListener('click', () => { watch(); const o = path === 'keep' ? 'handover' : 'keep'; T = CHOICE_AT; chosen = false; choose(o); });
  timeIn.addEventListener('input', () => seek(Number(timeIn.value)));
  // drag along the camera: before the split it pulls the session apart; after, it scrubs the hour; at 14:40 a tap on
  // worker B hands it off
  const c3 = $('tr-cam3');
  let drag = null;
  c3.addEventListener('pointerdown', (e) => {
    const r = c3.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (ready() && !chosen && T >= CHOICE_AT) {
      const bx = xs()[2] * r.width, bw = fw() * r.width;
      if (Math.abs(x - bx) < bw * 0.8 && y > cam3.yOf(300e3) - 40) { e.preventDefault(); choose('handover'); return; }
    }
    drag = { x: e.clientX, T, s: split, moved: false, splitting: !ready() };
    c3.setPointerCapture(e.pointerId);
  });
  c3.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (drag.splitting) { splitAnim = null; setSplit(drag.s + Math.abs(dx) / (c3.clientWidth * (phone.matches ? 0.5 : 0.3))); }
    else seek(drag.T + (dx / c3.clientWidth) * END * 1.2);
  });
  const end3 = () => {
    if (drag?.splitting && ready()) say('Split into a manager and three workers. Play the afternoon.');
    else if (drag?.splitting && split > 0.8) { splitAnim = { from: split, t0: performance.now() / 1000 }; fleetScene.kick(); }
    drag = null;
  };
  c3.addEventListener('pointerup', end3);
  c3.addEventListener('pointercancel', end3);
  const fleetScene = scene(stage3, (t) => {
    if (splitAnim) {
      const k = clamp((t - splitAnim.t0) / 1.4);
      setSplit(lerp(splitAnim.from, 1, ease(k)));
      if (k >= 1) { splitAnim = null; say('Split into a manager and three workers. Play the afternoon.'); requestAnimationFrame(() => goBtn.focus({ preventScroll: true })); }
    }
    if (playing) {
      const was = T;
      T = Math.min(END, T + Math.min(0.1, t - lastT) * (END / PLAY_S));
      if (!chosen && was < CHOICE_AT && T >= CHOICE_AT) {
        T = CHOICE_AT; playing = false; paint();
        say('14:40. Worker B finished a task at 285k tokens. Hand it off, or keep going?');
        requestAnimationFrame(() => $('tr-ho').focus({ preventScroll: true }));
      }
      cues(was, T);
      if (T >= END) playing = false;
      paint();
    }
    lastT = t;
    if (!ready()) {
      cam3.draw(splitBodies(t), t, { fs: phone.matches ? 18 : 22 });
      if (loudest() === fleetScene) sound.hum(0.8, Math.max(LAST.ctx * (1 - split), 100e3) / 400e3);
      return;
    }
    const { F, bodies: bs } = fleetBodies(t);
    cam3.draw(bs, t, { extras: extras(F), fs: phone.matches ? 18 : 22 });
    if (loudest() === fleetScene) sound.hum(0.6, Math.max(...F.feeds.map((f) => f.ctx)) / 400e3);
  });
  io.observe(stage3);
  // on a wide screen the controls sit inside the camera's box: the floor stops 150px above its foot to leave them room
  const geo3 = () => cam3.setGeometry(phone.matches ? { top: 0.12, base: 0.8 } : wide.matches ? { top: 0.1, base: Math.max(0.6, (cam3.H - 150) / cam3.H) } : { top: 0.1, base: 0.82 });
  new ResizeObserver(() => { cam3.size(); geo3(); paint(); fleetScene.draw(); }).observe(stage3);
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
  paint();

  /* ======================= sound ======================= */
  const snd = $('tr-snd');
  snd.addEventListener('click', () => {
    const on = sound.toggle();
    snd.setAttribute('aria-pressed', String(on));
    snd.textContent = on ? 'Sound: on' : 'Sound: off';
  });
  snd.title = "The hum and printer clicks of Tare's Thermal look";

  /* ======================= copy ======================= */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const code = $(b.dataset.copy);
    let ok = false;
    try { await navigator.clipboard.writeText(code.textContent); ok = true; } catch { /* no clipboard here: select it instead */ }
    if (!ok) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    b.textContent = ok ? 'Copied' : 'Selected';
    setTimeout(() => { b.textContent = 'Copy'; }, ok ? 1400 : 2600);
  }));

  phone.addEventListener('change', () => { layout(); heroText(); });
  wide.addEventListener('change', () => { cam3.size(); geo3(); paint(); fleetScene.draw(); });
}
