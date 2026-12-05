/**
 * BDL-016 stage: Year of the Tides as a sheet you print with your own sun, then screens that teach it.
 *   1. the sheet: the pointer is the sun (a glowing disc follows it; on a phone, a sideways finger). It opens with one
 *      stroke of light already on it, so the first frame shows the year coming up. Where the sun lingers the paper
 *      darkens to slate blue, the year showing in it; a ring on the sun button fills as the sheet is covered, and at
 *      half covered the print is rinsed, the blue rising from the foot like a tide. The words were objects lying on it:
 *      each lifts off just before the water reaches it, so dark type never sits on the dark blue
 *   2. every row is one day: January, a day lifting off the print as a strip of paper with its curve and its times
 *   3. the tide keeps the moon's time: two moon months, cut at 24 hours or at 24 hours 50 minutes (the moon's day)
 *   4. every coast prints its own sheet: the seven ported coasts as small prints of two months each, up close (as the
 *      app's picker swatches show a coming season); the chosen one hung big as its whole year, reprinted behind the
 *      shader's own front, and saved as the tool's own 18 x 24 in PNG (poster.js)
 * Every figure is computed here from the project's data with its own engine (tides.js over engine/), nothing typed in.
 * Escape folds the wall label. (The Lab's back pill is set to scroll away with the head of the page, in the page CSS.)
 */
import { makePrint, domMask, isFlat } from './print.js';
import { makeYear, grid, gridIn, dayGrid, rangeOf, terrace, january, dayOf, MOON_DAY_H, DAY } from './tides.js';
import { clockAt, HOUR } from './engine/src/field.js';
import harmonics from './engine/data/harmonics-7.json';
import { START, WALL, coast } from './coast.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HOURS = [['Midnight', 0], ['6 am', 6], ['Noon', 12], ['6 pm', 18], ['Midnight', 24]];
const SERIF = 'Gelasio, Georgia, serif';
const NB = String.fromCharCode(160); // a no-break space: "24 h 50 min" never splits across lines
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const firstOf = (m) => Math.round((Date.UTC(2027, m, 1) - Date.UTC(2027, 0, 1)) / DAY); // day index of the 1st

const years = new Map();
// 100 days either side: the sheets bleed rows of the year before and after off their edges
const yearOf = (id) => { if (!years.has(id)) years.set(id, makeYear(coast(id), harmonics, 2027, 100)); return years.get(id); };
// the coasts and the poster: the year from a day before it, as the app loads a year for its poster
const walls = new Map();
const wallYear = (id) => { if (!walls.has(id)) walls.set(id, makeYear(coast(id), harmonics, 2027, 1)); return walls.get(id); };
// the print's box on the 18 x 24 in sheet (the app's print.js), for the poster and its small copies
const PX0 = 0.1333, PX1 = 0.8667, PY0 = 0.1083, PY1 = 0.7667;
const posterPad = (w, h) => ({ x0: w * PX0, x1: w * (1 - PX1), y0: h * PY0, y1: h * (1 - PY1) });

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

  // Escape folds the open wall label
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const l = document.querySelector('details.label[open]'); if (!l) return;
    const had = l.contains(document.activeElement); l.open = false; if (had) l.querySelector('summary')?.focus();
  });

  /* ================= 1. the sheet ================= */
  const hero = $('tdHero'), marks = $('tdMarks'), sun = $('tdSun'), heroCv = $('tdHeroCv');
  const lbl = $('tdSunLbl'), stateLine = $('tdSunState'), lamp = $('tdLamp'), probe = $('tdProbe'), probeT = $('tdProbeT');
  const hourEls = HOURS.map(([t], i) => { const o = objEl(t, 'hr'); o.dataset.i = String(i); marks.appendChild(o); return o; });
  const monthEls = MONTHS.map((m) => { const o = objEl(m, 'mo'); marks.appendChild(o); return o; });
  const objs = [...hero.querySelectorAll('.title .o'), ...hourEls, ...monthEls];
  const softEls = [...hero.querySelectorAll('.soft')];
  let geo = null, rects = [], softAt = [], light = null, state = 'fresh', heroDev = 0, heroPrint = null;

  function heroPad(w, h) {
    const n = narrow();
    const g = sheetGeo(w, h, { L: n ? 44 : Math.round(clamp(w * 0.085, 96, 150)), R: n ? 16 : 56, T: n ? 58 : 112, B: h - (n ? 64 : 78), days: 365 });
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
    // (the small scale turns cream just before the blue arrives; the blocks of words a little after, once it has deepened)
    softAt = [...softEls, ...hourEls, ...monthEls].map((el) => { const r = el.getBoundingClientRect(), cy = (r.top + r.bottom) / 2 - hr.top; return { el, fy: 1 - (cy - g.y0) / (g.y1 - g.y0), off: el.classList.contains('o') ? MARK_OFF : 0.1 }; });
    for (const o of rects) o.fy = 1 - (o.cy - g.y0) / (g.y1 - g.y0);
    swing(light?.x ?? g.w * 0.2, light?.y ?? -g.h * 0.35);
    litSoft(heroDev);
    if (!primed) prime();
  }
  // the letters lie on the coat and cast shadows away from the light
  function swing(lx, ly) {
    for (const o of rects) {
      const dx = o.cx - lx, dy = o.cy - ly, d = Math.hypot(dx, dy) || 1, len = clamp(3 + d * 0.014, 3, o.big ? 22 : 8);
      o.s.style.setProperty('--dx', `${((dx / d) * len).toFixed(1)}px`); o.s.style.setProperty('--dy', `${((dy / d) * len).toFixed(1)}px`); o.s.style.setProperty('--bl', `${(2 + len * 0.45).toFixed(1)}px`);
    }
  }
  const MARK_OFF = -0.08;
  const litSoft = (d) => { const front = d * 1.88 - 0.1; for (const { el, fy, off } of softAt) el.classList.toggle('lit', d >= 1 || front >= fy + off); };
  // the share of the wash at which its front (the shader's: d * 1.88 - 0.1, d eased) reaches height fy, 0 at the foot
  const frontAt = (fy) => { const e = clamp((fy + 0.1) / 1.88); return e < 0.5 ? Math.sqrt(e / 2) : 1 - Math.sqrt(2 * (1 - e)) / 2; };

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
  const RADIUS = () => (narrow() ? 60 : 104), RATE = 2.2, ENOUGH = 0.55;
  // the sun the visitor holds: a disc and the circle of its light, the size of what it prints
  function lampAt(x, y) { lamp.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; lamp.style.setProperty('--lr', `${RADIUS() * 3}px`); }
  const lampOn = (v) => { hero.dataset.lamp = v && exposing() ? 'on' : 'off'; };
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
    fresh: 'The sun sweeps the paper for you.',
    exposing: 'Where the sun lingers, the paper darkens.',
    washing: 'Rinsing it in water.',
    done: `Printed. ${matchMedia('(hover: none)').matches ? 'Tap' : 'Point at'} any spot to read the tide.`,
  };
  // the lede speaks of the yellow paper until the rinse, then of the print it has become
  const lede = $('tdLede'), LEDE_FRESH = lede.textContent, LEDE_PRINTED = `A year of tides at ${C.label}, printed by your sun. One row for every day of 2027: pale where the water is high, blue where it is low.`;
  function setState(s) {
    const was = state; state = s; root.dataset.sheet = s;
    lede.textContent = s === 'washing' || s === 'done' ? LEDE_PRINTED : LEDE_FRESH;
    lbl.textContent = s === 'done' ? 'Print it again' : 'Print it for me';
    if (s !== 'fresh' && s !== 'exposing') lampOn(false);
    stateLine.textContent = LINES[s];
    heroCv.setAttribute('aria-label', `A year of tides at ${C.label}, 2027, one row a day, January at the top, midnight to midnight across. ${s === 'done' ? 'Printed: pale where the tide is high, deep blue where it is low.' : 'The paper is still the yellow green it is before the sun reaches it.'}`);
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
      const cov = coverage(); sun.style.setProperty('--p', clamp(cov / ENOUGH).toFixed(3));
      if (cov >= ENOUGH) { wash(); return; }
    }
    // a light held still prints its spot through, then rests until it moves again
    if (on && exposing() && still < 80) raf = requestAnimationFrame(tick); else { raf = 0; lastT = 0; }
  }
  const run = () => { if (!raf && exposing()) { lastT = 0; raf = requestAnimationFrame(tick); } };
  const at = (e) => { const r = hero.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function move(e) {
    const p = at(e); px = p.x; py = p.y; light = p; touched = true; still = 0;
    swing(px, py); if (!demoing) { lampAt(px, py); lampOn(!e.target.closest?.('.sunbtn')); } run();
  }
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || on) { if (e.pointerType === 'mouse') on = true; move(e); } });
  hero.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { on = false; lastX = lastY = null; if (!demoing) lampOn(false); } });
  hero.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { on = true; lastX = lastY = null; move(e); } });
  const off = (e) => { if (e.pointerType !== 'mouse') { on = false; lastX = lastY = null; if (!demoing) lampOn(false); } };
  hero.addEventListener('pointerup', off); hero.addEventListener('pointercancel', off);

  // the light run across the sheet by itself (the button's path, and the keyboard's): a few passes, then the wash
  let demoing = false;
  function sweepBy(ms, path, amt, then) {
    demoing = true; const t0 = performance.now(); let last = t0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), dt = Math.min(0.05, (now - last) / 1000); last = now;
      const a = path(Math.max(0, k - 0.012)), b = path(k);
      for (let i = 1; i <= 4; i++) splat(a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4, (amt * dt) / 4);
      pushDose(); light = b; swing(b.x, b.y); lampAt(b.x, b.y); lampOn(true);
      if (state === 'fresh') setState('exposing');
      sun.style.setProperty('--p', clamp(coverage() / ENOUGH).toFixed(3));
      if (k < 1 && exposing()) requestAnimationFrame(step);
      else { demoing = false; if (on) lampAt(px, py); else lampOn(false); then?.(); }
    };
    requestAnimationFrame(step);
  }
  function printAll() {
    if (demoing) return;
    const g = geo;
    sweepBy(1000, (k) => ({ x: g.w * (0.1 + 0.8 * (0.5 - 0.5 * Math.cos(Math.PI * 2 * 1.5 * k))), y: g.h * (0.12 + 0.76 * k) }), 11, () => wash());
  }
  // the rinse: the blue comes up from the foot, and each dark object lifts off toward where the light last was just
  // before the water reaches it, so no dark word ever sits on the dark blue
  // the title lifts about half a second ahead of the water, its pale shape left on the paper; the small scale lifts
  // as the water reaches it, while it turns cream
  const WASH_MS = 1700;
  function wash() {
    if (!exposing()) return;
    cancelAnimationFrame(raf); raf = 0; on = false;
    setState('washing');
    lift();
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / WASH_MS), d = ease(k); heroDev = d;
      heroPrint.set({ dev: d, wash: d }); litSoft(d);
      if (k < 1) requestAnimationFrame(step); else setTimeout(() => setState('done'), 200);
    };
    requestAnimationFrame(step);
  }
  function lift() {
    const lx = light?.x ?? geo.w * 0.2, ly = light?.y ?? -geo.h * 0.3;
    rects.forEach((o) => {
      const dx = lx - o.cx, dy = ly - o.cy, d = Math.hypot(dx, dy) || 1, k = o.big ? 46 : 18;
      o.s.style.setProperty('--lx', `${((dx / d) * k).toFixed(1)}px`); o.s.style.setProperty('--ly', `${((dy / d) * k - (o.big ? 24 : 8)).toFixed(1)}px`);
      const at = o.big ? frontAt(o.fy ?? 0.5) * WASH_MS - 520 : frontAt((o.fy ?? 0.5) + MARK_OFF) * WASH_MS - 40;
      o.s.style.transitionDelay = `${Math.max(0, Math.round(at))}ms`;
    });
    root.classList.add('lifted');
  }
  // once printed, the sheet reads back: the day and hour under the pointer, and what the water is doing then
  function readAt(x, y) {
    const g = geo; if (!g || state !== 'done') { probe.classList.remove('on'); return; }
    const d = Math.round((y - g.T) / g.s), hr = g.h0 + ((x + 24) / (g.w + 48)) * (g.h1 - g.h0);
    if (d < 0 || d > 364 || hr < 0 || hr >= 24 || e2sun(x, y)) { probe.classList.remove('on'); return; }
    const t = Y.span.start + d * DAY + hr * HOUR, ft = Y.s.feet(t), lv = Y.s.level(t), up = Y.s.feet(t + 600e3) > ft;
    const date = new Date(Date.UTC(2027, 0, 1) + d * DAY), what = lv > 0.82 ? 'high water' : lv < 0.18 ? 'low water' : up ? 'rising' : 'falling';
    probeT.textContent = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${clockAt(t, C.tz).time}: ${what}, about ${Math.round(ft)} ft`;
    // the tag sits over the ring, kept inside the sheet
    const tw = probeT.offsetWidth; probeT.style.left = `${clamp(-tw / 2, 10 - x, g.w - 10 - x - tw).toFixed(1)}px`; probeT.style.top = y < 70 ? '20px' : `${-probeT.offsetHeight - 16}px`;
    probe.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; probe.classList.add('on');
  }
  const e2sun = (x, y) => { const r = sun.getBoundingClientRect(), h = hero.getBoundingClientRect(); return x > r.left - h.left - 10 && x < r.right - h.left && y > r.top - h.top - 10 && y < r.bottom - h.top + 10; };
  hero.addEventListener('pointermove', (e) => { if (state === 'done' && (e.pointerType === 'mouse' || e.buttons)) { const p = at(e); readAt(p.x, p.y); } });
  hero.addEventListener('pointerdown', (e) => { if (state === 'done') { const p = at(e); readAt(p.x, p.y); } });
  hero.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') probe.classList.remove('on'); });

  function fresh() {
    dose.fill(0); pushDose(); heroDev = 0; sun.style.setProperty('--p', '0'); probe.classList.remove('on');
    root.classList.remove('lifted'); rects.forEach((o) => { o.s.style.transitionDelay = '0ms'; });
    heroPrint.set({ dev: 0, wash: 0 }); litSoft(0); setState('fresh');
  }
  // one press prints; once printed, one press wipes the sheet and prints it again
  sun.addEventListener('click', () => { if (state === 'done') { fresh(); requestAnimationFrame(() => printAll()); } else if (exposing()) printAll(); });
  setState('fresh');
  // once, if the visitor has not moved yet: a short stroke of light by itself, so the sheet shows it answers light
  new IntersectionObserver((es, io) => {
    if (!es[0].isIntersecting) return; io.disconnect();
    setTimeout(() => { if (touched || state !== 'fresh' || !geo) return; const g = geo; sweepBy(1800, (k) => ({ x: g.w * (0.52 + 0.38 * k), y: g.h * (0.32 + 0.22 * Math.sin(Math.PI * k)) }), 1.6); }, 1200);
  }, { threshold: 0.6 }).observe(hero);
  fonts.then(() => heroPrint.relayout());

  // the first frame: one soft stroke of light already lies across the open paper, so the sheet shows at once that light
  // brings the year up (slate blue where the water is low), before anyone has moved
  let primed = false;
  function prime() {
    primed = true;
    const g = geo, n = narrow();
    // on a phone, low on the sheet but inside the first screen (above the specimen strip), however short the phone
    const yp = clamp(innerHeight - hero.getBoundingClientRect().top - 120, g.h * 0.35, g.h * 0.72);
    const path = n ? (k) => ({ x: g.w * (0.3 + 0.66 * k), y: yp + g.h * 0.04 * Math.sin(Math.PI * k) })
      : (k) => ({ x: g.w * (0.66 + 0.28 * k), y: g.h * (0.2 + 0.56 * k) + 40 * Math.sin(Math.PI * 2 * k) });
    for (let i = 0; i <= 60; i++) { const p = path(i / 60); splat(p.x, p.y, n ? 0.05 : 0.065); }
    queueMicrotask(pushDose); sun.style.setProperty('--p', clamp(coverage() / ENOUGH).toFixed(3));
  }

  /* ================= 2. every row is one day ================= */
  const jan = $('tdJan'), janStage = $('tdJanStage'), janCv = $('tdJanCv'), janOv = $('tdJanOv'), janMarks = $('tdJanMarks'), handle = $('tdDay');
  const JAN = january(Y), JR = rangeOf(Y, JAN.start, JAN.end), days = Array.from({ length: 31 }, (_, d) => dayOf(Y, d));
  let jg = null, day = 19, janPrint = null;
  const hl = HOURS.map(([t], i) => { const s = document.createElement('span'); s.className = 'hl'; s.dataset.i = String(i); s.textContent = t; janMarks.appendChild(s); return s; });
  const dn = days.map((_, d) => { const s = document.createElement('span'); s.className = 'dn'; s.textContent = String(d + 1); janMarks.appendChild(s); return s; });
  function janPad(w, h) {
    const n = narrow(), g = sheetGeo(w, h, { L: n ? 80 : 104, R: n ? 14 : 40, T: n ? 40 : 76, B: h - (n ? 24 : 48), days: 31 });
    if (!jg || g.key !== jg.key) queueMicrotask(() => janPrint.setField(terrace(dayGrid(Y, { d0: g.d0, n: g.n, h0: g.h0, h1: g.h1, cols: 160, norm: JR }))));
    jg = g;
    return g.pad;
  }
  function placeJan() {
    const n = narrow(), g = jg;
    hl.forEach((s, i) => { s.style.left = `${g.xOf(HOURS[i][1])}px`; s.style.top = `${g.T - (n ? 18 : 26)}px`; });
    dn.forEach((s, d) => { s.style.left = `${g.xOf(0) - (n ? 8 : 12)}px`; s.style.top = `${g.yOf(d)}px`; });
    paintDay();
  }
  function paintDay() {
    if (!jg) return;
    const n = narrow(), g = jg, o = days[day], t0 = JAN.start + day * DAY;
    handle.style.left = `${n ? 30 : 30}px`; handle.style.top = `${g.yOf(day)}px`;
    dn.forEach((s, d) => s.classList.toggle('on', d === day));
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(g.w * dpr), H = Math.round(g.h * dpr);
    if (janOv.width !== W || janOv.height !== H) { janOv.width = W; janOv.height = H; }
    const c = janOv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.w, g.h);
    // the gap the day leaves in the print
    const y = g.yOf(day), x0 = g.xOf(0), x1 = g.xOf(24);
    c.fillStyle = '#071537'; c.fillRect(x0 - 6, y - g.s / 2, x1 - x0 + 12, g.s);
    // the strip of paper, lifted a little off the sheet, its curve drawn big across it
    // it stays below the hour scale (whose labels sit 26 px above the first row, 18 on a phone), so near the top rows it
    // never covers or collides with them
    const hs = clamp(g.h * 0.27, 126, 220), top = clamp(y - hs / 2 - 10, g.T - (n ? 8 : 14), g.h - hs - 8), L = x0 - 8, Wd = x1 - x0 + 16;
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
    // on a phone only midnight, noon and midnight: five labels crowd one another at that width
    HOURS.forEach(([t, hr], k) => { if (n && (k === 1 || k === 3)) return; c.textAlign = k === 0 ? 'left' : k === 4 ? 'right' : 'center'; c.fillText(t.toLowerCase(), x0 + ((x1 - x0) * hr) / 24 + (k === 0 ? 2 : k === 4 ? -2 : 0), top + hs - 6); });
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

  /* ================= 3. the tide keeps the moon's time ================= */
  // two moon months from January 1: few enough rows that a slant of 50 minutes a row reads at a glance
  const cut = $('tdCut'), range = $('tdRow'), track = $('tdTrack'), snaps = [...track.querySelectorAll('.end')];
  const big = $('tdCutBig'), sub = $('tdCutSub'), cutCv = $('tdCutCv'), ovBig = $('tdOvBig'), ovSub = $('tdOvSub');
  const CUT = { start: Y.span.start, end: Y.span.start + 59 * DAY };
  let cutPrint = null, rowH = 24, pend = 0, shearRaf = 0, cutTouched = false;
  const hm = (h) => { const m = Math.round(h * 60), H = Math.floor(m / 60), M = m % 60; return M ? `${H}${NB}h${NB}${M}${NB}min` : `${H}${NB}h`; };
  function setCut(v) {
    rowH = 24 + (MOON_DAY_H - 24) * (v / 1000);
    // how much later high tide comes each row: the moon's day less the row, the same arithmetic as the slant on the print
    const slip = Math.round((MOON_DAY_H - rowH) * 60), t = hm(rowH);
    big.textContent = t; ovBig.textContent = t;
    sub.textContent = v >= 1000 ? `Rows of 24${NB}h${NB}50${NB}min, a day by the moon. High tide comes back at the same moment every row, so the stripes stand straight up. Every sheet below is printed this way.`
      : v <= 0 ? 'Rows of 24 hours, a day by the clock. High tide comes about 50 minutes later every row, so the stripes slant.'
      : `Rows of ${t}. High tide comes about ${slip} minutes later every row, so the stripes ${slip <= 8 ? 'nearly stand up' : 'slant'}.`;
    ovSub.textContent = v >= 1000 ? "the moon's day: the high tides stand up" : `high tide about ${slip} min later each row`;
    range.setAttribute('aria-valuetext', `${t} a row${v <= 0 ? ', a day by the clock' : v >= 1000 ? ', a day by the moon' : ''}, high tide ${slip ? `about ${slip} minutes later each row` : 'at the same moment each row'}`);
    snaps.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v)));
    if (!cutPrint) return;
    cancelAnimationFrame(pend);
    pend = requestAnimationFrame(() => {
      const r = grid(Y, rowH, narrow() ? 128 : 192, CUT); cutPrint.setField(terrace(r.grid, 6));
      cutCv.setAttribute('aria-label', `January and February 2027 at ${C.label}, cut into ${r.lay.rows} rows of ${t}. Pale stripes are high tides${v >= 1000 ? ', standing straight up' : ', slanting'}.`);
    });
  }
  function startCut() { if (cutPrint) return; cutPrint = makePrint(cutCv, { pad: () => ({ x: -24, y: -12 }), dev: 1, wash: 1 }); setCut(Number(range.value)); }
  const stopShear = () => { cancelAnimationFrame(shearRaf); shearRaf = 0; };
  let lastV = 0, v0 = null;
  range.addEventListener('input', () => {
    cutTouched = true; stopShear();
    let v = Number(range.value);
    if (v > lastV && v >= 960 && v < 1000) { v = 1000; range.value = '1000'; } // a soft detent at the moon's day, on the way up
    lastV = v; setCut(v);
  });
  range.addEventListener('pointerdown', (e) => { cutTouched = true; stopShear(); if (e.pointerType === 'touch') v0 = Number(range.value); });
  range.addEventListener('pointerup', () => { v0 = null; });
  range.addEventListener('pointercancel', () => { if (v0 !== null) { range.value = String(v0); setCut(v0); v0 = null; } });
  function tweenTo(to, ms) {
    stopShear(); const from = Number(range.value), t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / ms), v = k < 1 ? Math.round((from + (to - from) * ease(k)) / 10) * 10 : to; range.value = String(v); lastV = v; setCut(v); if (k < 1) shearRaf = requestAnimationFrame(step); else shearRaf = 0; };
    shearRaf = requestAnimationFrame(step);
  }
  snaps.forEach((b) => b.addEventListener('click', () => { cutTouched = true; tweenTo(Number(b.dataset.v), 1100); }));
  // once, the first time the print is in view: the cut moves from the clock's day to the moon's by itself
  new IntersectionObserver((es, io) => { if (!es[0].isIntersecting) return; io.disconnect(); startCut(); setTimeout(() => { if (!cutTouched) tweenTo(1000, 2800); }, 900); }, { threshold: 0.55 }).observe($('tdCutStage'));
  setCut(0);

  /* ================= 4. every coast prints its own sheet ================= */
  const wall = $('tdWall'), coList = $('tdCoasts'), coButtons = [...coList.querySelectorAll('button[data-id]')];
  const poCv = $('tdPoCv'), save = $('tdSave'), saveNote = $('tdSaveNote');
  let chosen = WALL, poPrint = null, minis = null;
  const yearGrid = (id, cols) => grid(wallYear(id), MOON_DAY_H, cols).grid;
  // two months in moon-day rows, January 1 on, each printed to its own range: close enough that a stripe a tide reads
  const SWATCH = { start: Date.UTC(2027, 0, 1), end: Date.UTC(2027, 2, 1) };
  const swatchGrid = (id) => { const Yw = wallYear(id), sp = { start: Yw.span.start, end: Yw.span.start + (SWATCH.end - SWATCH.start) }; return gridIn(Yw, MOON_DAY_H, 72, sp, sp).grid; };
  function startWall() {
    if (poPrint) return;
    poPrint = makePrint(poCv, { pad: posterPad, dev: 1, wash: 1, halo: 0 });
    poPrint.setField(yearGrid(chosen, 192));
    // the seven small sheets, each printed by the same shader at its own range
    minis = coButtons.map((b) => { const p = makePrint(b.querySelector('canvas'), { pad: (w) => ({ x: Math.round(w * 0.06), y: Math.round(w * 0.07) }), dev: 1, wash: 1, halo: 0 }); p.setField(swatchGrid(b.dataset.id)); return p; });
  }
  function choose(id) {
    if (id === chosen) return;
    chosen = id; const c = coast(id);
    coButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    $('tdPoName').textContent = c.label;
    $('tdPoKind').textContent = `${c.says[0].toUpperCase()}${c.says.slice(1)}. Predicted tides through 2027, printed as a sun print. Pale is high water, deep blue is low.`;
    poCv.setAttribute('aria-label', `The poster: all of 2027 at ${c.label} as a sun print on its paper, the brushed edge of its coating showing.`);
    $('tdCoNow').textContent = `Hung: ${c.label}, ${c.says}.`;
    saveNote.textContent = "A PNG at 18 x 24 inches, made in your browser by the tool's own poster maker.";
    poPrint?.reprint(yearGrid(id, 192), 1400);
  }
  coButtons.forEach((b) => b.addEventListener('click', () => choose(b.dataset.id)));

  // the poster file: the tool's own poster, drawn offscreen at 18 x 24 in and saved as a PNG
  let saving = false;
  save.addEventListener('click', async () => {
    if (saving) return;
    saving = true; save.setAttribute('aria-busy', 'true');
    const c = coast(chosen); saveNote.textContent = `Printing ${c.label} at poster size.`;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30))); // let the note show before the GPU is busy
    try {
      const { posterPng } = await import('./poster.js');
      const { png, name, size } = await posterPng(c, wallYear(chosen).s);
      const a = document.createElement('a'); a.href = URL.createObjectURL(png); a.download = `${name}.png`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10e3);
      saveNote.textContent = `Saved ${name}.png, ${size[0]} x ${size[1]} pixels: 18 x 24 inches.`;
    } catch (err) {
      console.error(err); saveNote.textContent = 'The poster did not print this time. Try again.';
    } finally { saving = false; save.removeAttribute('aria-busy'); }
  });

  // each screen's year is computed when it nears the view, not all at load
  const near = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { if (e.target === cut) startCut(); if (e.target === wall) startWall(); near.unobserve(e.target); }
  }, { rootMargin: '100% 0px' });
  [cut, wall].forEach((el) => near.observe(el));
  fonts.then(() => { for (const p of [janPrint, cutPrint, poPrint, ...(minis || [])]) p?.relayout(); paintDay(); });
  void jan;
}
