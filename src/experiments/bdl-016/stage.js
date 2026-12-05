/**
 * BDL-016 stage: Year of the Tides as a sheet you print with your own light, then four screens that teach it.
 *   1. the sheet: your light (the pointer, a sideways finger) exposes the coat where it lingers; at about 60% the wash
 *      rises like a tide and the coat clears to Prussian blue; the words were objects lying on it, and they lift off
 *   2. every row is one day: January, a day lifting off the print as a strip of paper with its curve and its times
 *   3. tides keep the moon's time: the whole year, cut at 24 hours or at 24 hours 50 minutes (the moon's day)
 *   4. every coast prints its own pattern: the seven ported coasts, each reprinted behind the shader's own front
 *   5. the poster: the chosen coast hung on its paper
 * Every figure is computed here from the project's data with its own engine (tides.js over engine/), nothing typed in.
 */
import { makePrint, domMask, isFlat } from './print.js';
import { makeYear, grid, dayGrid, rangeOf, terrace, january, measuredSlip, dayOf, MOON_DAY_H, DAY } from './tides.js';
import { clockAt, yearSpan } from './engine/src/field.js';
import { fourOf, skyAt, swatchField, toneOf, paintSwatch, ROW_MS } from './engine/src/swatch.js';
import { palette } from './engine/src/palette.js';
import harmonics from './engine/data/harmonics-7.json';
import { START, coast } from './coast.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HOURS = [['Midnight', 0], ['6 am', 6], ['Noon', 12], ['6 pm', 18], ['Midnight', 24]];
const SERIF = 'Gelasio, Georgia, serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const firstOf = (m) => Math.round((Date.UTC(2027, m, 1) - Date.UTC(2027, 0, 1)) / DAY); // day index of the 1st

const years = new Map();
// 100 days either side: the sheets bleed rows of the year before and after off their edges
const yearOf = (id) => { if (!years.has(id)) years.set(id, makeYear(coast(id), harmonics, 2027, 100)); return years.get(id); };

const objEl = (text, cls = '') => {
  const o = document.createElement('span'); o.className = `o ${cls}`.trim();
  o.innerHTML = '<span class="g"></span><span class="s"></span>';
  o.firstChild.textContent = text; o.lastChild.textContent = text;
  return o;
};

/**
 * Where a print's hours and days fall on its canvas: midnight at L and W - R, day 0 at T and the last day at B, the
 * coat running off every edge (rows before and after, hours either side of midnight). Returns the pad for makePrint
 * and the grid's shape (d0, n, h0, h1) to print.
 */
function sheetGeo(w, h, { L, R, T, B, days }) {
  const X0 = -24, WB = w + 48, S = (24 * WB) / Math.max(1, w - R - L), h0 = (-(L - X0) / WB) * S, h1 = h0 + S;
  const s = (B - T) / (days - 1), k0 = Math.ceil((T + 24) / s), k1 = Math.ceil((h + 24 - B) / s);
  const y0 = T - k0 * s, y1 = B + (k1 + 0) * s;
  return { L, R, T, B, s, k0, k1, h0, h1, w, h, y0, y1, d0: -k0, n: days + k0 + k1, xOf: (hr) => X0 + ((hr - h0) / S) * WB, yOf: (d) => T + d * s,
    pad: { x: -24, y0, y1: h - y1 }, key: `${k0} ${k1} ${h0.toFixed(3)} ${h1.toFixed(3)}` };
}

export function mount() {
  const root = document.getElementById('td');
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = '1';
  const $ = (id) => document.getElementById(id);
  const narrow = () => innerWidth <= 760;
  const C = coast(START), Y = yearOf(START);
  const fonts = document.fonts?.ready ?? Promise.resolve();

  /* ================= 1. the sheet ================= */
  const hero = $('tdHero'), marks = $('tdMarks'), sun = $('tdSun'), heroCv = $('tdHeroCv');
  const lbl = $('tdSunLbl'), stateLine = $('tdSunState');
  const hourEls = HOURS.map(([t], i) => { const o = objEl(t, 'hr'); o.dataset.i = String(i); marks.appendChild(o); return o; });
  const monthEls = MONTHS.map((m) => { const o = objEl(m, 'mo'); marks.appendChild(o); return o; });
  const objs = [...hero.querySelectorAll('.title .o'), ...hourEls, ...monthEls];
  const softEls = [...hero.querySelectorAll('.soft')];
  let geo = null, rects = [], softAt = [], light = null, state = 'fresh', heroDev = 0, heroPrint = null;

  function heroPad(w, h) {
    const n = narrow();
    const g = sheetGeo(w, h, { L: n ? 44 : Math.round(clamp(w * 0.085, 96, 150)), R: n ? 16 : 56, T: n ? 58 : 100, B: h - (n ? 64 : 78), days: 365 });
    if (!geo || g.key !== geo.key) queueMicrotask(() => heroPrint.setField(dayGrid(Y, { d0: g.d0, n: g.n, h0: g.h0, h1: g.h1, cols: n ? 144 : 192 })));
    if (!geo || geo.w !== w || geo.h !== h) sizeDose(w, g);
    geo = g;
    return g.pad;
  }
  function placeHero() {
    const n = narrow(), g = geo;
    hourEls.forEach((o, i) => { o.style.left = `${g.xOf(HOURS[i][1])}px`; o.style.top = `${g.T - (n ? 15 : 22)}px`; });
    monthEls.forEach((o, m) => { o.style.left = `${g.L - (n ? 8 : 14)}px`; o.style.top = `${g.yOf(firstOf(m))}px`; });
    const hr = hero.getBoundingClientRect();
    rects = objs.map((el) => { const r = el.getBoundingClientRect(); return { el, s: el.querySelector('.s'), cx: r.left - hr.left + r.width / 2, cy: r.top - hr.top + r.height / 2, big: r.height > 50 }; });
    // where each block of small type sits up the sheet: it turns cream once the rising wash has passed it
    softAt = softEls.map((el) => { const r = el.getBoundingClientRect(), cy = (r.top + r.bottom) / 2 - hr.top; return { el, fy: 1 - (cy - g.y0) / (g.y1 - g.y0) }; });
    swing(light?.x ?? g.w * 0.2, light?.y ?? -g.h * 0.35);
    litSoft(heroDev);
  }
  // the letters lie on the coat and cast shadows away from the light
  function swing(lx, ly) {
    for (const o of rects) {
      const dx = o.cx - lx, dy = o.cy - ly, d = Math.hypot(dx, dy) || 1, len = clamp(3 + d * 0.014, 3, o.big ? 22 : 8);
      o.s.style.setProperty('--dx', `${((dx / d) * len).toFixed(1)}px`); o.s.style.setProperty('--dy', `${((dy / d) * len).toFixed(1)}px`); o.s.style.setProperty('--bl', `${(2 + len * 0.45).toFixed(1)}px`);
    }
  }
  const litSoft = (d) => { const front = d * 1.88 - 0.1; for (const { el, fy } of softAt) el.classList.toggle('lit', d >= 1 || front >= fy + 0.1); };

  const heroMask = domMask(heroCv, {
    objects: () => [...hero.querySelectorAll('.title .g, .hr .g, .mo .g')],
    // the cue goes once the wash starts, and its burn with it
    burn: () => softEls.filter((el) => el.getClientRects().length > 0 && !(el.id === 'tdCue' && !exposing())),
  });
  heroPrint = makePrint(heroCv, { pad: heroPad, rise: 1, onLayout: placeHero, mask: heroMask });
  if (isFlat()) root.classList.add('td-flat');

  // ---- the light: a small grid of how much light has fallen where (in the sheet's box), shown by the shader ----
  let DW = 96, DH = 60, dose = new Float32Array(DW * DH), doseB = new Uint8Array(DW * DH);
  function sizeDose(w, g) {
    DW = narrow() ? 56 : 96; DH = Math.round(clamp((DW * (g.y1 - g.y0)) / (w + 48), 24, 220));
    dose = new Float32Array(DW * DH); doseB = new Uint8Array(DW * DH);
  }
  const RADIUS = () => (narrow() ? 46 : 74), RATE = 1.7;
  function splat(x, y, amt) {
    const g = geo; if (!g) return;
    const cw = (g.w + 48) / DW, ch = (g.y1 - g.y0) / DH, sx = RADIUS() / cw, sy = RADIUS() / ch;
    const u = (x + 24) / cw - 0.5, v = (y - g.y0) / ch - 0.5;
    for (let j = Math.max(0, Math.floor(v - 2.4 * sy)); j <= Math.min(DH - 1, Math.ceil(v + 2.4 * sy)); j++)
      for (let i = Math.max(0, Math.floor(u - 2.4 * sx)); i <= Math.min(DW - 1, Math.ceil(u + 2.4 * sx)); i++) {
        const e = ((i - u) / sx) ** 2 + ((j - v) / sy) ** 2; if (e > 5.8) continue;
        const k = j * DW + i; dose[k] = Math.min(1, dose[k] + amt * Math.exp(-e / 2));
      }
  }
  function pushDose() { for (let i = 0; i < dose.length; i++) doseB[i] = Math.round(dose[i] * 255); heroPrint.setDose({ cols: DW, rows: DH, b: doseB }); }
  // the share of the visible sheet that has seen real light
  function coverage() {
    const g = geo; let n = 0, lit = 0;
    const cw = (g.w + 48) / DW, ch = (g.y1 - g.y0) / DH;
    for (let j = 0; j < DH; j++) { const y = g.y0 + (j + 0.5) * ch; if (y < 0 || y > g.h) continue; for (let i = 0; i < DW; i++) { const x = (i + 0.5) * cw - 24; if (x < 0 || x > g.w) continue; n++; if (dose[j * DW + i] > 0.22) lit++; } }
    return n ? lit / n : 0;
  }

  const LINES = {
    fresh: 'The sheet has not seen the light yet.',
    exposing: 'Where your light lingers, the year begins to show.',
    washing: 'Washing the sheet. The tide comes in.',
    lifting: 'The words lift off.',
    done: 'Printed. The words were lying on the sheet, and the paper under them never saw the light.',
  };
  function setState(s) {
    const was = state; state = s; root.dataset.sheet = s;
    lbl.textContent = s === 'done' ? 'Print a fresh sheet' : 'Print it all at once';
    stateLine.textContent = LINES[s];
    heroCv.setAttribute('aria-label', `A year of tides at ${C.label}, 2027, one row a day, January at the top, midnight to midnight across. ${s === 'done' ? 'Printed: pale where the tide is high, deep blue where it is low.' : 'The sheet is still the yellow green of an unexposed coat.'}`);
    // the burn is cut from the words' own letters: cut it again once the changed words have settled
    if (s !== was && heroPrint) { clearTimeout(remaskT); remaskT = setTimeout(() => heroPrint.remask(), 60); }
  }
  let remaskT = 0;

  let on = false, px = 0, py = 0, lastX = null, lastY = null, raf = 0, lastT = 0, still = 0, touched = false;
  const exposing = () => state === 'fresh' || state === 'exposing';
  function tick(now) {
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
    if (exposing()) {
      const dist = lastX === null ? 0 : Math.hypot(px - lastX, py - lastY), steps = Math.max(1, Math.ceil(dist / 14));
      for (let i = 1; i <= steps; i++) splat(lastX === null ? px : lastX + ((px - lastX) * i) / steps, lastY === null ? py : lastY + ((py - lastY) * i) / steps, (RATE * dt) / steps);
      still = dist < 0.5 ? still + 1 : 0; lastX = px; lastY = py;
      pushDose();
      if (state === 'fresh') setState('exposing');
      if (coverage() >= 0.6) { wash(); return; }
    }
    // a light held still prints its spot through, then rests until it moves again
    if (on && exposing() && still < 80) raf = requestAnimationFrame(tick); else { raf = 0; lastT = 0; }
  }
  const run = () => { if (!raf && exposing()) { lastT = 0; raf = requestAnimationFrame(tick); } };
  const at = (e) => { const r = hero.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function move(e) {
    const p = at(e); px = p.x; py = p.y; light = p; touched = true; still = 0;
    swing(px, py); run();
  }
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || on) { if (e.pointerType === 'mouse') on = true; move(e); } });
  hero.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { on = false; lastX = lastY = null; } });
  hero.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { on = true; lastX = lastY = null; move(e); } });
  const off = (e) => { if (e.pointerType !== 'mouse') { on = false; lastX = lastY = null; } };
  hero.addEventListener('pointerup', off); hero.addEventListener('pointercancel', off);

  // the light run across the sheet by itself (the button's path, and the keyboard's): a few passes, then the wash
  let demoing = false;
  function sweepBy(ms, path, amt, then) {
    demoing = true; const t0 = performance.now(); let last = t0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), dt = Math.min(0.05, (now - last) / 1000); last = now;
      const a = path(Math.max(0, k - 0.012)), b = path(k);
      for (let i = 1; i <= 4; i++) splat(a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4, (amt * dt) / 4);
      pushDose(); light = b; swing(b.x, b.y);
      if (state === 'fresh') setState('exposing');
      if (k < 1 && exposing()) requestAnimationFrame(step); else { demoing = false; then?.(); }
    };
    requestAnimationFrame(step);
  }
  function printAll() {
    if (demoing) return;
    const g = geo;
    sweepBy(1700, (k) => ({ x: g.w * (0.1 + 0.8 * (0.5 - 0.5 * Math.cos(Math.PI * 2 * 1.5 * k))), y: g.h * (0.12 + 0.76 * k) }), 7, () => wash());
  }
  function wash() {
    if (!exposing()) return;
    cancelAnimationFrame(raf); raf = 0; on = false;
    setState('washing');
    const t0 = performance.now(), MS = 2600;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / MS), d = ease(k); heroDev = d;
      heroPrint.set({ dev: d, wash: d }); litSoft(d);
      if (k < 1) requestAnimationFrame(step); else setTimeout(lift, 420);
    };
    requestAnimationFrame(step);
  }
  // the dark objects hold a beat on the finished blue, then rise toward where the light last was, word by word
  function lift() {
    setState('lifting');
    const lx = light?.x ?? geo.w * 0.2, ly = light?.y ?? -geo.h * 0.3;
    rects.forEach((o, i) => {
      const dx = lx - o.cx, dy = ly - o.cy, d = Math.hypot(dx, dy) || 1, k = o.big ? 46 : 18;
      o.s.style.setProperty('--lx', `${((dx / d) * k).toFixed(1)}px`); o.s.style.setProperty('--ly', `${((dy / d) * k - (o.big ? 24 : 8)).toFixed(1)}px`);
      o.s.style.transitionDelay = `${Math.min(i, 24) * 55}ms`;
    });
    root.classList.add('lifted');
    setTimeout(() => setState('done'), 1900);
  }
  function fresh() {
    dose.fill(0); pushDose(); heroDev = 0;
    root.classList.remove('lifted'); rects.forEach((o) => { o.s.style.transitionDelay = '0ms'; });
    heroPrint.set({ dev: 0, wash: 0 }); litSoft(0); setState('fresh');
  }
  sun.addEventListener('click', () => { if (state === 'done') fresh(); else if (exposing()) printAll(); });
  setState('fresh');
  // once, if the visitor has not moved yet: a short stroke of light by itself, so the sheet shows it answers light
  new IntersectionObserver((es, io) => {
    if (!es[0].isIntersecting) return; io.disconnect();
    setTimeout(() => { if (touched || state !== 'fresh' || !geo) return; const g = geo; sweepBy(1100, (k) => ({ x: g.w * (0.56 + 0.34 * k), y: g.h * (0.34 + 0.2 * Math.sin(Math.PI * k)) }), 2.4); }, 1600);
  }, { threshold: 0.6 }).observe(hero);
  fonts.then(() => heroPrint.relayout());

  /* ================= 2. every row is one day ================= */
  const jan = $('tdJan'), janStage = $('tdJanStage'), janCv = $('tdJanCv'), janOv = $('tdJanOv'), janMarks = $('tdJanMarks'), handle = $('tdDay');
  const JAN = january(Y), JR = rangeOf(Y, JAN.start, JAN.end), days = Array.from({ length: 31 }, (_, d) => dayOf(Y, d));
  let jg = null, day = 19, janPrint = null;
  const hl = HOURS.map(([t], i) => { const s = document.createElement('span'); s.className = 'hl'; s.dataset.i = String(i); s.textContent = t; janMarks.appendChild(s); return s; });
  const dn = days.map((_, d) => { const s = document.createElement('span'); s.className = 'dn'; s.textContent = String(d + 1); janMarks.appendChild(s); return s; });
  function janPad(w, h) {
    const n = narrow(), g = sheetGeo(w, h, { L: n ? 16 : 40, R: n ? 62 : 100, T: n ? 40 : 76, B: h - (n ? 24 : 48), days: 31 });
    if (!jg || g.key !== jg.key) queueMicrotask(() => janPrint.setField(terrace(dayGrid(Y, { d0: g.d0, n: g.n, h0: g.h0, h1: g.h1, cols: 160, norm: JR }))));
    jg = g;
    return g.pad;
  }
  function placeJan() {
    const n = narrow(), g = jg;
    hl.forEach((s, i) => { s.style.left = `${g.xOf(HOURS[i][1])}px`; s.style.top = `${g.T - (n ? 18 : 26)}px`; });
    dn.forEach((s, d) => { s.style.left = `${g.xOf(24) + (n ? 8 : 12)}px`; s.style.top = `${g.yOf(d)}px`; });
    paintDay();
  }
  function paintDay() {
    if (!jg) return;
    const n = narrow(), g = jg, o = days[day], t0 = JAN.start + day * DAY;
    handle.style.left = `${g.w - (n ? 20 : 30)}px`; handle.style.top = `${g.yOf(day)}px`;
    dn.forEach((s, d) => s.classList.toggle('on', d === day));
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(g.w * dpr), H = Math.round(g.h * dpr);
    if (janOv.width !== W || janOv.height !== H) { janOv.width = W; janOv.height = H; }
    const c = janOv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.w, g.h);
    // the gap the day leaves in the print
    const y = g.yOf(day), x0 = g.xOf(0), x1 = g.xOf(24);
    c.fillStyle = '#071537'; c.fillRect(x0 - 6, y - g.s / 2, x1 - x0 + 12, g.s);
    // the strip of paper, lifted a little off the sheet, its curve drawn big across it
    const hs = clamp(g.h * 0.27, 126, 220), top = clamp(y - hs / 2 - 10, 8, g.h - hs - 8), L = x0 - 8, Wd = x1 - x0 + 16;
    c.save(); c.shadowColor = 'rgba(2,8,24,.55)'; c.shadowBlur = 26; c.shadowOffsetY = 12; c.fillStyle = '#ece6d8'; c.fillRect(L, top, Wd, hs); c.restore();
    const pad = { t: n ? 34 : 38, b: n ? 30 : 34 }, yv = (ft) => top + hs - pad.b - ((ft - JR.lo) / (JR.hi - JR.lo)) * (hs - pad.t - pad.b), xt = (ms) => x0 + ((ms - t0) / DAY) * (x1 - x0);
    c.strokeStyle = 'rgba(28,42,61,.18)'; c.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const x = x0 + ((x1 - x0) * k) / 4; c.beginPath(); c.moveTo(x, top + 8); c.lineTo(x, top + hs - 8); c.stroke(); }
    c.beginPath();
    for (let i = 0; i <= 240; i++) { const ms = t0 + (i / 240) * DAY, xx = xt(ms), yy = yv(Y.s.feet(ms)); i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }
    c.lineWidth = n ? 2.5 : 3; c.strokeStyle = '#0a1e4a'; c.stroke();
    const fs = n ? 12 : 14; c.font = `italic ${fs}px ${SERIF}`; c.fillStyle = '#1c2a3d';
    for (const p of o.ts) {
      const xx = xt(p.ms), yy = yv(p.ft); c.beginPath(); c.arc(xx, yy, n ? 3.5 : 4.5, 0, Math.PI * 2); c.fill();
      const txt = `${p.high ? 'high' : 'low'} ${clockAt(p.ms, C.tz).time}`, tw = c.measureText(txt).width;
      c.textAlign = 'left'; c.textBaseline = p.high ? 'bottom' : 'top';
      c.fillText(txt, clamp(xx - tw / 2, L + 6, L + Wd - tw - 6), p.high ? yy - 8 : yy + 8);
    }
    c.font = `italic ${n ? 11 : 12}px ${SERIF}`; c.fillStyle = 'rgba(28,42,61,.7)'; c.textBaseline = 'bottom';
    HOURS.forEach(([t, hr], k) => { c.textAlign = k === 0 ? 'left' : k === 4 ? 'right' : 'center'; c.fillText(t.toLowerCase(), x0 + ((x1 - x0) * hr) / 24 + (k === 0 ? 2 : k === 4 ? -2 : 0), top + hs - 6); });
    const highs = o.ts.filter((p) => p.high).map((p) => clockAt(p.ms, C.tz).time), lows = o.ts.filter((p) => !p.high).map((p) => clockAt(p.ms, C.tz).time);
    const parts = [highs.length ? `high tide at ${and(highs)}` : '', lows.length ? `low tide at ${and(lows)}` : ''].filter(Boolean);
    $('tdJanRead').textContent = `January ${day + 1}: ${parts.join(', ')}. The sea rises and falls about ${Math.round(o.range)} feet.`;
    handle.setAttribute('aria-valuenow', String(day + 1)); handle.setAttribute('aria-valuetext', `January ${day + 1}, ${parts.join(', ')}`);
  }
  janPrint = makePrint(janCv, { pad: janPad, dev: 1, wash: 1, onLayout: placeJan });
  const setDay = (d) => { d = clamp(Math.round(d), 0, 30); if (d !== day) { day = d; paintDay(); } };
  const dayAt = (clientY) => { const r = janStage.getBoundingClientRect(); return (clientY - r.top - jg.T) / jg.s; };
  {
    let drag = false, start = null;
    janStage.addEventListener('pointerdown', (e) => {
      if (e.target === handle || handle.contains(e.target)) return;
      if (e.pointerType === 'touch') { start = { x: e.clientX, y: e.clientY }; return; }
      drag = true; janStage.setPointerCapture?.(e.pointerId); setDay(dayAt(e.clientY));
    });
    janStage.addEventListener('pointermove', (e) => { if (drag) setDay(dayAt(e.clientY)); });
    janStage.addEventListener('pointerup', (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) setDay(dayAt(e.clientY)); drag = false; start = null; });
    janStage.addEventListener('pointercancel', () => { drag = false; start = null; });
    let hdrag = false;
    handle.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); hdrag = true; handle.setPointerCapture?.(e.pointerId); handle.focus({ preventScroll: true }); });
    handle.addEventListener('pointermove', (e) => { if (hdrag) setDay(dayAt(e.clientY)); });
    const hup = () => { hdrag = false; };
    handle.addEventListener('pointerup', hup); handle.addEventListener('pointercancel', hup); handle.addEventListener('lostpointercapture', hup);
    handle.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 7, PageUp: -7 }[e.key];
      if (step) { e.preventDefault(); setDay(day + step); } else if (e.key === 'Home') { e.preventDefault(); setDay(0); } else if (e.key === 'End') { e.preventDefault(); setDay(30); }
    });
  }

  /* ================= 3. tides keep the moon's time ================= */
  const cut = $('tdCut'), range = $('tdRow'), track = $('tdTrack'), snaps = [...track.querySelectorAll('.end')];
  const big = $('tdCutBig'), sub = $('tdCutSub'), cutCv = $('tdCutCv');
  let cutPrint = null, rowH = 24, pend = 0, slipT = 0, shearRaf = 0, cutTouched = false;
  const hm = (h) => { const m = Math.round(h * 60), H = Math.floor(m / 60), M = m % 60; return M ? `${H} h ${M} min` : `${H} h`; };
  function setCut(v) {
    rowH = 24 + (MOON_DAY_H - 24) * (v / 1000);
    big.textContent = hm(rowH);
    range.setAttribute('aria-valuetext', `${hm(rowH)} a row${v <= 0 ? ', a day by the clock' : v >= 1000 ? ', a day by the moon' : ''}`);
    snaps.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v)));
    if (!cutPrint) return;
    cancelAnimationFrame(pend);
    pend = requestAnimationFrame(() => {
      const r = grid(Y, rowH, narrow() ? 144 : 192); cutPrint.setField(r.grid);
      cutCv.setAttribute('aria-label', `All of 2027 at ${C.label}, cut into ${r.lay.rows} rows of ${hm(rowH)}. Pale stripes are high tides.`);
      clearTimeout(slipT);
      slipT = setTimeout(() => {
        const s = Math.round(measuredSlip(Y, r.lay));
        sub.textContent = v >= 1000 ? 'A day by the moon. High tide comes back at the same moment every row, so the stripes stand up.'
          : Math.abs(s) < 5 ? 'High tide comes back at about the same moment every row.'
          : `${v <= 0 ? 'A day by the clock. ' : ''}High tide comes about ${Math.abs(s)} minutes ${s > 0 ? 'later' : 'earlier'} every row, so the stripes slant.`;
      }, 90);
    });
  }
  function startCut() { if (cutPrint) return; cutPrint = makePrint(cutCv, { pad: () => ({ x: -24, y: -12 }), dev: 1, wash: 1 }); setCut(Number(range.value)); }
  const stopShear = () => { cancelAnimationFrame(shearRaf); shearRaf = 0; };
  range.addEventListener('input', () => {
    cutTouched = true; stopShear();
    let v = Number(range.value);
    if (v > lastV && v >= 960 && v < 1000) { v = 1000; range.value = '1000'; } // a soft detent at the moon's day, on the way up
    lastV = v; setCut(v);
  });
  let lastV = 0;
  let v0 = null;
  range.addEventListener('pointerdown', (e) => { cutTouched = true; stopShear(); if (e.pointerType === 'touch') v0 = Number(range.value); });
  range.addEventListener('pointerup', () => { v0 = null; });
  range.addEventListener('pointercancel', () => { if (v0 !== null) { range.value = String(v0); setCut(v0); v0 = null; } });
  function tweenTo(to, ms) {
    stopShear(); const from = Number(range.value), t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / ms), v = k < 1 ? Math.round((from + (to - from) * ease(k)) / 10) * 10 : to; range.value = String(v); lastV = v; setCut(v); if (k < 1) shearRaf = requestAnimationFrame(step); else shearRaf = 0; };
    shearRaf = requestAnimationFrame(step);
  }
  snaps.forEach((b) => b.addEventListener('click', () => { cutTouched = true; tweenTo(Number(b.dataset.v), 1100); }));
  // once, the first time the year is in view: the cut moves from the clock's day to the moon's by itself
  new IntersectionObserver((es, io) => { if (!es[0].isIntersecting) return; io.disconnect(); startCut(); setTimeout(() => { if (!cutTouched) tweenTo(1000, 2800); }, 700); }, { threshold: 0.55 }).observe($('tdCutStage'));
  setCut(0);

  /* ================= 4. every coast prints its own pattern ================= */
  const coCv = $('tdCoCv'), coList = $('tdCoasts'), coButtons = [...coList.querySelectorAll('button[data-id]')];
  let chosen = START, coPrint = null;
  // printed in moon days, as the tool prints them, so each coast's tides stand in its own pattern
  const yearGrid = (id) => grid(yearOf(id), MOON_DAY_H, narrow() ? 144 : 192).grid;
  function startCoasts() {
    if (coPrint) return;
    coPrint = makePrint(coCv, { pad: () => ({ x: -24, y: -12 }), dev: 1, wash: 1 });
    coPrint.setField(yearGrid(chosen));
    const tone = toneOf(palette());
    coButtons.forEach((b, i) => {
      const cv = b.querySelector('canvas'), r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
      const c = coast(b.dataset.id), four = fourOf(harmonics.names, harmonics.stations[c.id]); if (!four) return;
      const t0 = yearSpan(c, 2027).start, rows = 28, cols = 40;
      const px = paintSwatch(swatchField(four, skyAt(t0 + 14 * ROW_MS), t0, rows, cols), rows, cols, w, h, tone, i + 1, d);
      cv.width = w; cv.height = h; cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    });
  }
  function choose(id) {
    if (id === chosen) return;
    chosen = id; const c = coast(id);
    coButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    coPrint?.reprint(yearGrid(id), 1600);
    coCv.setAttribute('aria-label', `All of 2027 at ${c.label}, one row a moon day: ${c.kind}.`);
    $('tdCoNow').textContent = `Now printing ${c.label}: ${c.kind}.`;
    setPoster(id);
  }
  coButtons.forEach((b) => b.addEventListener('click', () => choose(b.dataset.id)));

  /* ================= 5. the poster ================= */
  const poCv = $('tdPoCv'); let poPrint = null;
  const PX0 = 0.1333, PX1 = 0.8667, PY0 = 0.1083, PY1 = 0.7667; // the print's box on the 18 x 24 in sheet (the app's print.js)
  function startPoster() {
    if (poPrint) return;
    poPrint = makePrint(poCv, { pad: (w, h) => ({ x0: w * PX0, x1: w * (1 - PX1), y0: h * PY0, y1: h * (1 - PY1) }), dev: 1, wash: 1, halo: 0 });
    poPrint.setField(grid(yearOf(chosen), MOON_DAY_H, 192).grid);
  }
  function setPoster(id) {
    const c = coast(id);
    $('tdPoName').textContent = c.label;
    $('tdPoKind').textContent = `${c.kind[0].toUpperCase()}${c.kind.slice(1)}. Predicted tides through 2027, printed as a sun print. Pale is high water, deep blue is low.`;
    poCv.setAttribute('aria-label', `The poster: all of 2027 at ${c.label} as a sun print on its paper, the brushed edge of the coat showing.`);
    if (poPrint) poPrint.reprint(grid(yearOf(id), MOON_DAY_H, 192).grid, 1400);
  }
  const copy = $('tdCopy');
  copy.addEventListener('click', async () => {
    const el = $('tdCmds'), reset = () => setTimeout(() => (copy.textContent = 'Copy the three lines'), 1800);
    try { await navigator.clipboard.writeText(el.textContent.trim()); copy.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copy.textContent = 'Selected: press Ctrl+C'; }
    reset();
  });

  // each screen's year is computed when it nears the view, not all at load
  const near = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { if (e.target === cut) startCut(); if (e.target.id === 'tdCoasts-sec') startCoasts(); if (e.target.id === 'tdPoster') startPoster(); near.unobserve(e.target); }
  }, { rootMargin: '100% 0px' });
  [cut, $('tdCoasts-sec'), $('tdPoster')].forEach((el) => near.observe(el));
  fonts.then(() => { for (const p of [janPrint, cutPrint, coPrint, poPrint]) p?.relayout(); paintDay(); });
  void jan;
}
