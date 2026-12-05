/**
 * BDL-015 stage: everything that moves on the Tare page, as one mount().
 *
 * Three cameras, each drawn by ./camera.ts while it is on screen (30 frames a second at most, stopped when it scrolls
 * away or the tab is hidden):
 *   hero   one demo session at 309k, which the visitor pulls apart into four (drag, pinch, arrow keys or the
 *          Sessions slider), continuous and reversible; each message is a scan from the floor to the top of a column
 *   cold   the same session left idle: the cold front climbs from the floor, the next message's price jumps, and a
 *          message sent cold re-ignites the column
 *   fleet  the demo afternoon on one camera: the manager a cold body that flares when it wakes, messages as heat
 *          pulses, worker B's call at 14:40
 * Plus the copy buttons, the optional sound, and the phone's back pill stepping aside on the way down.
 */
import { makeCamera } from './camera';
import { makeSound } from './sound';
import { SESSION, LAST, NEXT, OPUS, SESSIONS, END, CHOICE_AT, frameAt, idleAt, eventsOf, pathNext, ctxAt, who, tok, usd } from './model';
import { nextCallCost } from './tare/format.js';
import { LIST_PRICES } from './tare/prices.js';
import { LINE, MINUTE, warmthOf } from './tare/scale.js';
import { frontFraction } from './tare/scene.js';

const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, e) => a + (b - a) * e;
const reread = (ctx) => nextCallCost(LIST_PRICES, OPUS, ctx, '1h').warm;
const usd3 = (n) => `$${n.toFixed(3)}`;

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
  /** The camera most on screen sets the hum. */
  const loudest = () => scenes.reduce((a, b) => (b.on && b.ratio > (a?.ratio ?? 0) ? b : a), null);

  /* ======================= 1. hero ======================= */
  const heroEl = $('tr-hero');
  const cam = makeCamera($('tr-cam'), { phone: () => phone.matches });
  const splitIn = $('tr-split'), fillBtn = $('tr-fill'), hint = $('tr-hint');
  // the four the session splits into: the fleet's opening sizes (lean-manager: a fresh session starts near 100k)
  const FOUR = SESSIONS.map((s) => s.keys[0][1]);
  let split = 0, poured = SESSION.length, filling = false, fillT0 = 0, touched = false;
  let spot = null;
  const layout = () => {
    if (phone.matches) {
      const H = heroEl.clientHeight;
      const copy = heroEl.querySelector('.hcopy').getBoundingClientRect(), hr = heroEl.getBoundingClientRect();
      const read = heroEl.querySelector('.hread').getBoundingClientRect();
      cam.setGeometry({ top: (copy.bottom - hr.top + 34) / H, base: (read.top - hr.top - 32) / H });
    } else cam.setGeometry({ top: 0.09, base: 0.72 });
  };
  const one = () => (phone.matches ? { x: 0.46, w: 0.3 } : { x: 0.7, w: 0.15 });
  const spots = () => (phone.matches ? [0.13, 0.35, 0.57, 0.79] : [0.5, 0.63, 0.76, 0.89]);
  const fourW = () => (phone.matches ? 0.16 : 0.075);
  const pourCtx = () => (poured ? SESSION[poured - 1].ctx : 0);
  // each message re-reads the column: a scan floor to top, longer on a taller column
  const scanOf = (ctx, t, phase) => {
    const period = 2.4, dur = 0.35 + 1.25 * (ctx / 400e3);
    const p = ((t + phase * period) % period) / dur;
    return p <= 1 ? p : -1;
  };
  const bodies = (t) => {
    const o = one(), e = ease(split), ctx = pourCtx();
    if (split < 0.002) {
      return [{ x: o.x, w: o.w, ctx, tag: ctx ? tok(ctx) : '', name: ctx ? 'one session' : '',
        scan: filling ? fillScan : scanOf(ctx, t, 0), flare: filling ? fillFlare : bloom(ctx, t, 0) }];
    }
    const sp = spots();
    return FOUR.map((f, i) => {
      const c = lerp(ctx, f, e);
      return { x: lerp(o.x, sp[i], e), w: lerp(o.w, fourW(), e), ctx: c, tag: split > 0.5 ? tok(c) : '', name: split > 0.5 ? `session ${i + 1}` : '',
        alpha: i === 0 ? 1 : clamp(split * 6), scan: scanOf(c, t, i * 0.27), flare: bloom(c, t, i * 0.27) };
    });
  };
  // a bloom as each scan lands at the top
  const bloom = (ctx, t, phase) => {
    const period = 2.4, dur = 0.35 + 1.25 * (ctx / 400e3);
    const p = ((t + phase * period) % period) - dur;
    return p >= 0 && p < 0.5 ? 1 - p / 0.5 : 0;
  };
  let fillScan = -1, fillFlare = 0;
  const heroText = () => {
    const e = ease(split), ctx = pourCtx();
    const sizes = FOUR.map((f) => lerp(ctx, f, e));
    const top = Math.max(...sizes);
    setText($('tr-price'), usd3(reread(top)));
    setText($('tr-plbl'), split > 0.5 ? 'Each message re-reads only its own' : 'Each message re-reads all of it');
    setText($('tr-state'), split > 0.5
      ? `four, ${tok(Math.min(...sizes))} to ${tok(top)}, under the line`
      : `${tok(top)}, ${top > LINE ? 'past the line' : `${tok(LINE - top)} to the line`}`);
    $('tr-hon').classList.toggle('on', split > 0.66);
    const n = 1 + split * 3;
    splitIn.setAttribute('aria-valuetext', split > 0.98 ? `4 sessions, ${tok(FOUR[0])} to ${tok(Math.max(...FOUR))} each` : `${n.toFixed(1)} sessions, the largest at ${tok(top)}`);
    $('tr-scene').setAttribute('aria-label', split > 0.5
      ? `A thermal camera: the session pulled apart into four, ${tok(Math.min(...sizes))} to ${tok(top)} each, all under the 300k line.`
      : `A thermal camera: one demo session at ${tok(top)} tokens${top > LINE ? ', glowing white past the 300k line' : ''}.`);
  };
  const placeHint = () => {
    const o = one();
    hint.style.left = `${o.x * 100}%`;
    hint.style.top = `${cam.yOf(pourCtx()) - 64}px`;
  };
  const setSplit = (v, from) => {
    split = clamp(v);
    if (from !== 'input') splitIn.value = String(1 + split * 3);
    if (!touched) { touched = true; hint.classList.add('gone'); }
    heroText();
  };
  splitIn.addEventListener('input', () => { if (filling) return; setSplit((Number(splitIn.value) - 1) / 3, 'input'); });
  splitIn.addEventListener('change', () => say(split > 0.98 ? 'Pulled apart into four sessions, each well under the line.' : split < 0.02 ? 'One session, past the line.' : ''));

  // drag sideways to pull it apart; two fingers apart (pinch) does the same
  const pts = new Map();
  let drag0 = null;
  const heroCanvas = $('tr-cam');
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  heroCanvas.addEventListener('pointerdown', (e) => {
    if (filling) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    heroCanvas.setPointerCapture(e.pointerId);
    drag0 = pts.size === 2 ? { d: dist(), s: split } : { x: e.clientX, s: split };
  });
  heroCanvas.addEventListener('pointermove', (e) => {
    const r = heroCanvas.getBoundingClientRect();
    if (e.pointerType === 'mouse' || pts.has(e.pointerId)) spot = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!pts.has(e.pointerId) || !drag0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && drag0.d) setSplit(drag0.s + (dist() - drag0.d) / (r.width * 0.45));
    else if (drag0.x !== undefined) setSplit(drag0.s + (e.clientX - drag0.x) / (r.width * (phone.matches ? 0.55 : 0.3)));
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    drag0 = pts.size === 1 ? { x: [...pts.values()][0].x, s: split } : null;
    if (e.pointerType !== 'mouse') spot = null;
  };
  heroCanvas.addEventListener('pointerup', up);
  heroCanvas.addEventListener('pointercancel', up);
  heroCanvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') spot = null; });

  // watch it fill: back to one, empty, then twenty messages poured, each read floor to top
  fillBtn.addEventListener('click', () => {
    if (filling) return;
    setSplit(0); filling = true; poured = 0; fillT0 = performance.now() / 1000;
    fillBtn.setAttribute('aria-disabled', 'true');
    heroScene.kick();
  });
  const fillStep = (t) => {
    const k = (t - fillT0) / 0.22;
    const n = Math.min(SESSION.length, Math.floor(k) + 1);
    if (n !== poured) { poured = n; sound.tick(); heroText(); placeHint(); }
    fillScan = k - Math.floor(k) < 0.8 ? (k - Math.floor(k)) / 0.8 : -1;
    fillFlare = k - Math.floor(k) >= 0.8 ? 1 : 0;
    if (k >= SESSION.length + 0.6) {
      filling = false; fillScan = -1; fillFlare = 0; poured = SESSION.length;
      fillBtn.removeAttribute('aria-disabled'); heroText();
      say(`Poured: ${tok(LAST.ctx)}, past the 300k line.`);
    }
  };
  let lastScanTick = -1;
  const heroScene = scene(heroEl, (t) => {
    if (filling) fillStep(t);
    const bs = bodies(t);
    cam.draw(bs, t, { spot, scaleBar: true, fs: phone.matches ? 20 : 24 });
    // a tick as the hot session's scan starts, when the sound is on
    const beat = Math.floor(t / 2.4);
    if (!filling && beat !== lastScanTick) { lastScanTick = beat; if (loudest() === heroScene) sound.tick(); }
    if (loudest() === heroScene) { const top = Math.max(...bs.map((b) => b.ctx)); sound.hum(1, top / 400e3); }
  });
  io.observe(heroEl);
  new ResizeObserver(() => { cam.size(); layout(); placeHint(); heroScene.draw(); }).observe(heroEl);
  heroText();

  /* ======================= 2. the meter: nothing moves but the cursor ======================= */

  /* ======================= 3. the cold front ======================= */
  const coldEl = $('tr-cold').querySelector('.stage2');
  const cam2 = makeCamera($('tr-cam2'), { phone: () => phone.matches });
  const idle = $('tr-idle'), resume = $('tr-resume'), cres = $('tr-cres');
  // the slider is not linear: 0 to 50 minutes take its first fifth, the cooling ten its next two fifths, cold the rest,
  // so the change sits in the middle of the travel
  const minutesOf = (p) => (p <= 20 ? (p / 20) * 50 : p <= 60 ? 50 + ((p - 20) / 40) * 10 : 60);
  let flashT = -1;
  const coldState = () => {
    const min = minutesOf(Number(idle.value));
    const left = (60 - min) * MINUTE;
    const warmth = warmthOf(left, '1h');
    const front = frontFraction({ warmth, minutesToCold: Math.ceil(left / MINUTE) });
    return { min, left, warmth, front };
  };
  const coldText = () => {
    const s = coldState();
    const tare = idleAt(Math.min(60, s.min));
    setText($('tr-cprice'), s.warmth === 'cold' ? usd(NEXT.cold) : usd(NEXT.warm));
    $('tr-cprice').classList.toggle('cold', s.warmth === 'cold');
    setText($('tr-cstate'), tare.beside.join(' · '));
    resume.hidden = s.warmth !== 'cold';
    idle.setAttribute('aria-valuetext', s.min >= 60 ? 'an hour away: the cache is cold' : `${Math.round(s.min)} minutes away`);
  };
  idle.addEventListener('input', () => { cres.textContent = ''; coldText(); });
  resume.addEventListener('click', () => {
    flashT = performance.now() / 1000;
    sound.send();
    setText(cres, `That message reloaded all ${tok(LAST.ctx)}: ${usd(NEXT.cold)}. Demo arithmetic at list price.`);
    idle.value = '0'; coldText();
    idle.focus({ preventScroll: true });
  });
  const coldScene = scene(coldEl, (t) => {
    const s = coldState();
    const o = phone.matches ? { x: 0.6, w: 0.3 } : { x: 0.7, w: 0.15 };
    let flash = 0, front = s.front;
    if (flashT > 0) {
      const k = t - flashT;
      if (k < 1.1) { flash = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) / 0.9); front = Math.max(0, 1 - k / 0.5); }
      else flashT = -1;
    }
    cam2.draw([{ x: o.x, w: o.w, ctx: LAST.ctx, front, dull: s.warmth === 'cooling', flash, tag: tok(LAST.ctx), name: s.warmth === 'cold' && flashT < 0 ? 'cold' : 'one session',
      scan: flashT > 0 ? clamp((t - flashT) / 0.6) : -1, flare: flash }], t, { scaleBar: true, fs: phone.matches ? 20 : 24 });
    if (loudest() === coldScene) sound.hum(s.warmth === 'warm' ? 1 : s.warmth === 'cooling' ? 0.45 : 0, LAST.ctx / 400e3);
  });
  io.observe(coldEl);
  new ResizeObserver(() => { cam2.size(); cam2.setGeometry(phone.matches ? { top: 0.1, base: 0.86 } : { top: 0.1, base: 0.84 }); coldScene.draw(); }).observe(coldEl);
  coldText();

  /* ======================= 4. the fleet ======================= */
  const stage3 = $('tr-stage3');
  const cam3 = makeCamera($('tr-cam3'), { phone: () => phone.matches });
  const playBtn = $('tr-play'), goBtn = $('tr-go'), timeIn = $('tr-time'), choice = $('tr-choice'), endEl = $('tr-end');
  let T = 0, path = 'handover', chosen = false, playing = false, lastT = 0, lastCap = '';
  const PLAY_S = 20;
  const xs = () => (phone.matches ? [0.14, 0.38, 0.62, 0.84] : [0.2, 0.4, 0.6, 0.8]);
  const fw = () => (phone.matches ? 0.15 : 0.085);
  const bump = (d, rise, fall) => (d < 0 ? 0 : d < rise ? d / rise : Math.max(0, 1 - (d - rise) / fall));
  const fleetBodies = (t) => {
    const F = frameAt(T, path), x = xs(), evs = eventsOf(path);
    const wake = Math.max(0, ...evs.filter((e) => e.kind === 'wake').map((e) => bump(T - e.t, 0.25, 1.6)));
    const out = F.feeds.map((f, i) => {
      const b = { x: x[i], w: fw(), ctx: f.ctx, tag: tok(f.ctx), name: i === 0 ? 'manager' : who(f.id) };
      if (i === 0) { b.front = 1 - wake; b.flare = wake; b.sub = wake > 0.3 ? 'awake' : 'asleep'; }
      else { b.scan = scanOf(f.ctx, t, i * 0.31); b.flare = bloom(f.ctx, t, i * 0.31) * 0.7; }
      return b;
    });
    // the handoff: the old worker B fades as a fresh one rises from the floor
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
        // a message in flight: a heat pulse arcing from the worker's crown to the manager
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
      if (e.kind === 'merge' && T >= e.t && T < e.t + 2.2) {
        const i = ({ 'lane-a': 1, 'lane-b': 2, 'lane-c': 3 })[e.lane], k = (T - e.t) / 2.2;
        ex.push({ x: x[i] * W, y: cam3.yOf(F.feeds[i].ctx) - 30 - k * 40, r: 9 + k * 8, color: '#9dffcf', alpha: 1 - k });
      }
      if (e.kind === 'handoff' && T >= e.t && T < e.t + 1.5) {
        const k = (T - e.t) / 1.5;
        ex.push({ x: x[2] * W, y: cam3.yOf(285e3) - 20 - k * 90, r: 8, color: '#fff8e8', alpha: 1 - k * 0.8 });
      }
    }
    // held messages wait above the sleeping manager, one dot each
    F.held.forEach((_k, j) => {
      const n = F.held.length;
      ex.push({ x: x[0] * W + (j - (n - 1) / 2) * 18, y: mgrTop, r: 5, color: '#ffd27a', alpha: 0.9 });
    });
    return ex;
  };
  const placeChoice = () => {
    const x = xs()[2] * cam3.W;
    choice.style.left = `${Math.min(cam3.W - 150, Math.max(150, x))}px`;
    choice.style.top = `${cam3.yOf(285e3) - 40}px`;
  };
  const endText = () => {
    const mine = pathNext(path), other = pathNext(path === 'keep' ? 'handover' : 'keep');
    const b = ctxAt(SESSIONS[2], END, path), bo = ctxAt(SESSIONS[2], END, path === 'keep' ? 'handover' : 'keep');
    $('tr-out').innerHTML = path === 'handover'
      ? `Worker B started fresh: its next message re-reads <span class="num">${tok(b)}</span>, <span class="num">${usd(mine)}</span>. Kept going, it would re-read <span class="num">${tok(bo)}</span>, <span class="num">${usd(other)}</span>. Demo arithmetic at list price.`
      : `Worker B kept going: its next message re-reads <span class="num">${tok(b)}</span>, <span class="num">${usd(mine)}</span>. Fresh, it would re-read <span class="num">${tok(bo)}</span>, <span class="num">${usd(other)}</span>. Demo arithmetic at list price.`;
  };
  const paint = () => {
    const F = frameAt(T, path);
    setText($('tr-clock'), F.clock);
    timeIn.value = String(T);
    timeIn.setAttribute('aria-valuetext', F.clock);
    if (F.caption !== lastCap) { lastCap = F.caption; setText($('tr-narr'), F.caption); }
    goBtn.hidden = T > 0 || playing;
    const atChoice = !chosen && T >= CHOICE_AT;
    choice.hidden = !atChoice;
    if (atChoice) placeChoice();
    const atEnd = T >= END && !playing;
    if (atEnd && endEl.hidden) { endText(); endEl.hidden = false; }
    if (!atEnd) endEl.hidden = true;
    playBtn.textContent = playing ? 'Pause' : atEnd ? 'Play again' : T > 0 ? 'Play on' : 'Play';
  };
  const cues = (from, to) => {
    for (const e of eventsOf(path)) {
      if (e.t <= from || e.t > to) continue;
      if (e.kind === 'msg') sound.send();
      if (e.kind === 'wake') sound.tick();
      if (e.kind === 'handoff') sound.bell();
    }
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
    if (p === 'handover') say('Worker B hands off. A fresh worker B starts near 100k.');
    play();
    playBtn.focus({ preventScroll: true });
  };
  const seek = (m) => {
    playing = false;
    T = clamp(m, 0, chosen ? END : CHOICE_AT);
    paint(); fleetScene.draw();
  };
  playBtn.addEventListener('click', play);
  goBtn.addEventListener('click', () => { play(); playBtn.focus({ preventScroll: true }); });
  $('tr-ho').addEventListener('click', () => choose('handover'));
  $('tr-keep').addEventListener('click', () => choose('keep'));
  $('tr-again').addEventListener('click', () => { T = END; play(); playBtn.focus({ preventScroll: true }); });
  $('tr-other').addEventListener('click', () => { const o = path === 'keep' ? 'handover' : 'keep'; T = CHOICE_AT; chosen = false; choose(o); });
  timeIn.addEventListener('input', () => seek(Number(timeIn.value)));
  // drag along the camera to scrub the hour; at 14:40 a tap on worker B hands it off
  const c3 = $('tr-cam3');
  let scrub = null;
  c3.addEventListener('pointerdown', (e) => {
    const r = c3.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (!chosen && T >= CHOICE_AT) {
      const bx = xs()[2] * r.width, bw = fw() * r.width;
      if (Math.abs(x - bx) < bw * 0.8 && y > cam3.yOf(300e3) - 40) { e.preventDefault(); choose('handover'); return; }
    }
    scrub = { x: e.clientX, T, moved: false };
    c3.setPointerCapture(e.pointerId);
  });
  c3.addEventListener('pointermove', (e) => {
    if (!scrub) return;
    const dx = e.clientX - scrub.x;
    if (Math.abs(dx) > 4) scrub.moved = true;
    if (scrub.moved) seek(scrub.T + (dx / c3.clientWidth) * END * 1.2);
  });
  const end3 = () => { scrub = null; };
  c3.addEventListener('pointerup', end3);
  c3.addEventListener('pointercancel', end3);
  const fleetScene = scene(stage3, (t) => {
    if (playing) {
      const was = T;
      T = Math.min(END, T + Math.min(0.1, t - lastT) * (END / PLAY_S));
      if (!chosen && was < CHOICE_AT && T >= CHOICE_AT) {
        T = CHOICE_AT; playing = false;
        say('14:40. Worker B finished a task, nearly at the line. Hand it off, or keep going?');
        requestAnimationFrame(() => $('tr-ho').focus({ preventScroll: true }));
      }
      cues(was, T);
      if (T >= END) playing = false;
      paint();
    }
    lastT = t;
    const { F, bodies: bs } = fleetBodies(t);
    cam3.draw(bs, t, { extras: extras(F), fs: phone.matches ? 18 : 22 });
    if (loudest() === fleetScene) sound.hum(0.6, Math.max(...F.feeds.map((f) => f.ctx)) / 400e3);
  });
  io.observe(stage3);
  new ResizeObserver(() => { cam3.size(); cam3.setGeometry(phone.matches ? { top: 0.1, base: 0.8 } : { top: 0.08, base: 0.82 }); paint(); fleetScene.draw(); }).observe(stage3);
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
  paint();

  /* ======================= sound ======================= */
  const snd = $('tr-snd');
  snd.addEventListener('click', () => {
    const on = sound.toggle();
    snd.setAttribute('aria-pressed', String(on));
    snd.textContent = on ? 'Sound on' : 'Sound off';
  });

  /* ======================= copy ======================= */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const code = $(b.dataset.copy);
    let ok = false;
    try { await navigator.clipboard.writeText(code.textContent); ok = true; } catch { /* no clipboard here: select it instead */ }
    if (!ok) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    b.textContent = ok ? 'Copied' : 'Selected';
    setTimeout(() => { b.textContent = 'Copy'; }, ok ? 1400 : 2600);
  }));

  /* ======================= the phone's back pill steps aside on the way down ======================= */
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - lastY) < 6) return;
    root.classList.toggle('tare-down', y > lastY && y > 120);
    lastY = y;
  }, { passive: true });
  phone.addEventListener('change', () => { layout(); heroText(); });
}
