/**
 * BDL-016 stage: Year of the Tides as five full-bleed prints, one control each.
 *   1. the year at St. Louis Bay: hold the sun to expose the coat; the objects on it lift and leave pale paper
 *   2. January there, a row a day: drag the sun down the strip (or tap a day) to read how far the water moves
 *   3. Eastport's January cut by the clock or by the moon: the sun slider from 24:00 to 24:50
 *   4. the 1,255-station check: hold the sun on the fix and every station's worst hour moves under 0.05 ft
 *   5. the close: copy the three commands
 * Every figure is computed here from the project's data with its own engine (tides.js over engine/), nothing typed in.
 */
import { makePrint, domMask, isFlat } from './print.js';
import { stationsOf, makeYear, grid, gridIn, terrace, january, measuredSlip, dayOf, sweepStats, MOON_DAY_H, HOUR, DAY } from './tides.js';
import { titleCase } from './engine/src/data.js';
import stationsJson from './engine/data/stations-7.json';
import harmonics from './engine/data/harmonics-7.json';
import quartersJson from './engine/data/quarters-2027.json';
import declination from './engine/data/declination-2027.json';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STATES = { AK: 'Alaska', TX: 'Texas', MS: 'Mississippi', ME: 'Maine' };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/** Hold to run a value from 0 to 1 (a tap or Enter runs it through); at 1 an optional after-phase runs by itself. */
function holdRun({ ms = 3200, afterMs = 0, afterDelay = 0, onValue, onAfter = () => {}, onState = () => {} }) {
  let v = 0, a = 0, holding = false, running = false, raf = 0, last = 0, waited = 0, after = false;
  const state = () => onState(v <= 0 ? 'fresh' : v < 1 ? 'running' : a < 1 && afterMs ? 'after' : 'done', v);
  const tick = (now) => {
    const dt = last ? Math.min(64, now - last) : 16; last = now;
    if (v < 1 && (holding || running)) { v = Math.min(1, v + dt / ms); onValue(v); if (v >= 1 && afterMs) { after = true; waited = 0; } }
    else if (after) { waited += dt; if (waited > afterDelay) { a = Math.min(1, a + dt / afterMs); onAfter(a); if (a >= 1) after = false; } }
    state();
    if ((v < 1 && (holding || running)) || after) raf = requestAnimationFrame(tick); else { raf = 0; last = 0; running = false; }
  };
  const go = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  const done = () => v >= 1 && (!afterMs || a >= 1);
  const self = {
    get v() { return v; },
    fresh() { cancelAnimationFrame(raf); raf = 0; v = 0; a = 0; after = false; running = false; onValue(0); onAfter(0); state(); },
    hold() { if (done()) self.restart(); holding = true; go(); },
    release() { holding = false; },
    run() { if (done()) self.restart(); running = true; go(); },
    restart: () => self.fresh(),
  };
  return self;
}

/** Press and hold the button to run; a quick tap, Enter or Space runs it through. */
function holdButton(btn, run, { onHeld } = {}) {
  let downAt = 0;
  btn.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); downAt = performance.now(); btn.setPointerCapture?.(e.pointerId); run.hold(); btn.classList.add('held'); onHeld?.(true); });
  const up = () => { if (!downAt) return; const quick = performance.now() - downAt < 260; downAt = 0; btn.classList.remove('held'); onHeld?.(false); run.release(); if (quick) run.run(); };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); run.run(); } });
  btn.addEventListener('click', (e) => e.preventDefault());
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** The burn is cut from the words' own letters: when a line's words change, cut it again (once they settle). */
function rewordRemask(print, els, ms = 160) {
  let t = 0;
  const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => print()?.remask(), ms); });
  for (const el of els) if (el) mo.observe(el, { childList: true, characterData: true, subtree: true });
}
/** The small type on a screen (not the heads or the big figures, which carry themselves): what the burn is cut from. */
const small = (root, sel) => () => [...root.querySelectorAll(sel)].filter((el) => el.getClientRects().length > 0);

const objEl = (text, cls = '') => {
  const o = document.createElement('span'); o.className = `o ${cls}`.trim();
  o.innerHTML = `<span class="g"></span><span class="s"></span>`;
  o.firstChild.textContent = text; o.lastChild.textContent = text;
  return o;
};
const moonEl = (full) => { const m = document.createElement('span'); m.className = `moon ${full ? 'f' : 'n'}`; m.dataset.shape = full ? 'ring' : 'disc'; m.innerHTML = '<i class="s"></i>'; return m; };

export function mount() {
  const root = document.getElementById('td');
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = '1';
  const $ = (id) => document.getElementById(id);
  const narrow = () => innerWidth <= 760;
  const stations = stationsOf(stationsJson);
  const quarters = quartersJson.map(([ms, quarter]) => ({ ms, quarter }));
  const station = (id) => stations.find((s) => s.id === id);
  const Y = makeYear(station('8747437'), harmonics);

  /* ================= 1. the year ================= */
  const hero = $('tdHero'), marks = $('tdMarks'), sun = $('tdSun');
  const yearGrid = grid(Y, MOON_DAY_H);
  const yLay = yearGrid.lay;
  // months down the coat's left edge, new and full moons down the right, the key at the strip's head: all objects
  const months = MONTHS.map((m) => { const o = objEl(m, 'mo'); marks.appendChild(o); return o; });
  const softEls = [...hero.querySelectorAll('.soft'), sun];
  let softAt = [], heroDev = 0;
  const litSoft = (d) => { const front = d * 1.88 - 0.1; for (const { el, fy } of softAt) el.classList.toggle('lit', d >= 1 || front >= fy + 0.1); };
  const key = document.createElement('span'); key.className = 'key';
  key.append(moonEl(false), objEl('New'), moonEl(true), objEl('Full'));
  marks.appendChild(key);
  const moonMarks = quarters.filter((q) => q.quarter % 2 === 0).map((q) => { const m = moonEl(q.quarter === 2); m.dataset.ms = q.ms; marks.appendChild(m); return m; });
  function placeHeroMarks({ box, w }) {
    const n = narrow(), y = (ms) => box.y0 + (yLay.rowOf(ms) / (yLay.rows - 1)) * (box.y1 - box.y0);
    const top = n ? 34 : 64, foot = hero.clientHeight - (n ? 76 : 84);
    // each month on its own rows: at mid-month, or as near it as the sheet's free edge allows while still inside the
    // month; a month with no room on the sheet, or too close to the one above, is left off rather than stacked
    const at = (m, d) => y(Date.UTC(2027, m, d) - Y.station.tz * HOUR), gap = 1.6 * (n ? 12 : 13);
    let prev = -Infinity;
    months.forEach((o, m) => {
      const a = Math.max(top, at(m, 2)), b = Math.min(foot, at(m + 1, 1) - 6), yy = clamp(at(m, 15), a, b);
      const show = a <= b && yy - prev >= gap;
      o.style.display = show ? '' : 'none'; o.style.top = `${yy}px`;
      if (show) prev = yy;
    });
    // where each block of small type sits down the sheet: it turns cream once the developing front has passed it
    const hr = hero.getBoundingClientRect();
    softAt = softEls.map((el) => { const r = el.getBoundingClientRect(); return { el, fy: ((r.top + r.bottom) / 2 - hr.top - box.y0) / (box.y1 - box.y0) }; });
    litSoft(heroDev);
    const sx = w - (n ? 22 : 36), place = hero.querySelector('.top span');
    const keyY = place.getBoundingClientRect().bottom - hero.getBoundingClientRect().top + (n ? 18 : 24);
    key.style.left = `${sx + 8}px`; key.style.top = `${keyY}px`;
    const first = keyY + (n ? 26 : 34), last = hero.clientHeight - 64;
    for (const m of moonMarks) {
      const yy = y(Number(m.dataset.ms)), show = yy > first && yy < last;
      m.style.display = show ? '' : 'none'; m.style.left = `${sx}px`; m.style.top = `${yy}px`;
    }
  }
  const heroMask = domMask($('tdHeroCv'), {
    objects: () => [...hero.querySelectorAll('.title .g, .mo .g, .key .o .g'), ...marks.querySelectorAll('.moon[data-shape]')].filter((el) => el.getClientRects().length > 0),
    burn: small(hero, '.top span, .lede, .meta, .sunwords'),
  });
  const heroPrint = makePrint($('tdHeroCv'), { pad: () => ({ x: -24, y: -24 }), onLayout: placeHeroMarks, mask: heroMask });
  heroPrint.setField(yearGrid.grid);
  if (isFlat()) root.classList.add('td-flat');

  const arc = sun.querySelector('.arc'), lbl = $('tdSunLbl'), stateLine = $('tdSunState'), heroCv = $('tdHeroCv');
  let liftT = 0;
  const heroRun = holdRun({
    ms: 3200, afterMs: 1400, afterDelay: 650,
    onValue: (d) => {
      heroDev = d; heroPrint.set({ dev: d }); arc.setAttribute('stroke-dasharray', `${d} 1`); litSoft(d);
      root.classList.toggle('exposing', d > 0);
      if (d > 0) sun.classList.remove('fresh');
      if (d >= 1 && !root.classList.contains('lifted')) { clearTimeout(liftT); liftT = setTimeout(() => root.classList.add('lifted'), 250); }
      if (d < 1) { clearTimeout(liftT); root.classList.remove('lifted'); }
    },
    onAfter: (w) => heroPrint.set({ wash: w }),
    onState: (s, d) => {
      lbl.textContent = s === 'done' ? 'Hold to print a fresh sheet' : 'Hold the sun on it';
      stateLine.textContent = s === 'fresh' ? 'Or tap once.' : s === 'running' ? `Exposing: ${(d * 3.2).toFixed(1)} s of 3.2. Let go to stop.` : s === 'after' ? 'Printed. The words lift off; the coat under them never saw the sun.' : 'Printed. Pale is high water, blue is low.';
      heroCv.setAttribute('aria-label', `The 2027 tides at St. Louis Bay, Mississippi, one row a moon day, January at the top and December at the foot, new and full moons down the right edge. ${s === 'fresh' ? 'The sheet is still unexposed.' : s === 'running' ? 'The sheet is exposing.' : 'Printed: pale bands are high water, deep blue is low.'}`);
    },
  });
  holdButton(sun, heroRun, { onHeld: (h) => root.classList.toggle('held', h) });
  rewordRemask(() => heroPrint, [lbl, stateLine], 60);
  // the mask is cut from the type's own boxes: cut it again once the faces have loaded
  document.fonts?.ready.then(() => { heroPrint.relayout(); });

  /* ================= 2. January at St. Louis Bay ================= */
  const jan = $('tdJan'), janMarks = $('tdJanMarks'), handle = $('tdDay'), janOv = $('tdJanOv');
  const JAN = january(Y);
  // January prints to its own range, a row a day. Rows run on past both ends of the month and off the screen, so the
  // print stays full bleed while Jan 1 and Jan 31 sit in full view: k0 days before, k1 after.
  let k0 = 2, k1 = 2, jLay = null, janLo = 0, janHi = 1, janKey = '';
  const janSpan = () => ({ start: JAN.start - k0 * DAY, end: JAN.end + k1 * DAY });
  function janRows() { const r = gridIn(Y, 24, 128, janSpan(), JAN); jLay = r.lay; janLo = r.lo; janHi = r.hi; return terrace(r.grid); }
  function janPad(w, h) {
    const n = narrow(), a = n ? 70 : 84, b = h - (3.5 * 16 + (n ? 34 : 44)), s = (b - a) / 30;
    const kk0 = Math.max(1, Math.ceil((a + 12) / s)), kk1 = Math.max(1, Math.ceil((h + 12 - b) / s));
    if (`${kk0} ${kk1}` !== janKey) { janKey = `${kk0} ${kk1}`; k0 = kk0; k1 = kk1; if (janPrint) queueMicrotask(() => janPrint.setField(janRows())); }
    return { x: -24, y0: a - k0 * s, y1: h - (b + k1 * s) };
  }
  const days = Array.from({ length: 31 }, (_, d) => dayOf(Y, d));
  const decAt = (ms) => { const x = (ms - declination.t0) / declination.step, i = clamp(Math.floor(x), 0, declination.dec.length - 2), f = x - i; return declination.dec[i] + (declination.dec[i + 1] - declination.dec[i]) * f; };
  // the moon's January, read off the ephemeris by local day: new and full, farthest north and south, over the equator
  const dayIdx = (ms) => Math.floor((ms - JAN.start) / DAY);
  const notes = new Map();
  for (const q of quarters) { const d = dayIdx(q.ms); if (d >= 0 && d < 31 && q.quarter % 2 === 0) notes.set(d, { label: q.quarter === 0 ? 'New moon' : 'Full moon', moon: q.quarter === 2 }); }
  let hiD = 0, loD = 0, hiV = -99, loV = 99;
  for (let d = 0; d < 31; d++) {
    let mx = -99, mn = 99;
    for (let h = 0; h < 24; h += 1) { const v = decAt(JAN.start + d * DAY + h * HOUR); mx = Math.max(mx, v); mn = Math.min(mn, v); }
    if (mx > hiV) { hiV = mx; hiD = d; } if (mn < loV) { loV = mn; loD = d; }
    if (mx > 0 && mn < 0 && !notes.has(d)) notes.set(d, { label: 'Equator' });
  }
  if (!notes.has(hiD)) notes.set(hiD, { label: 'Moon north' });
  if (!notes.has(loD)) notes.set(loD, { label: 'Moon south' });
  const dn = days.map((_, d) => { const s = document.createElement('span'); s.className = 'dn'; s.textContent = String(d + 1); janMarks.appendChild(s); return s; });
  const noteEls = [...notes].map(([d, n]) => {
    const el = document.createElement('span'); el.className = 'ml'; el.textContent = n.label; janMarks.appendChild(el);
    let m = null; if (n.label.endsWith('moon')) { m = moonEl(n.moon); janMarks.appendChild(m); }
    return { d, el, m };
  });
  let jBox = null, jW = 0, jH = 0, day = 19, touchedDay = false;
  // day d's row centre (d = 0 is Jan 1): the shader samples row r at r / (rows - 1) down the box
  const rowY = (d) => jBox.y0 + ((d + k0) / (jLay.rows - 1)) * (jBox.y1 - jBox.y0);
  function placeJan({ box, w, h }) {
    jBox = box; jW = w; jH = h;
    const n = narrow(), sx = w - (n ? 34 : 40), nx = sx - (n ? 34 : 38);
    dn.forEach((s, d) => { s.style.left = `${nx}px`; s.style.top = `${rowY(d)}px`; });
    for (const { d, el, m } of noteEls) {
      el.style.left = `${nx - (n ? 30 : 36)}px`; el.style.top = `${rowY(d)}px`;
      if (m) { m.style.left = `${sx}px`; m.style.top = `${rowY(d)}px`; }
    }
    paintDay();
  }
  function paintDay() {
    if (!jBox) return;
    const n = narrow(), sx = jW - (n ? 34 : 40), y = rowY(day), rh = (jBox.y1 - jBox.y0) / (jLay.rows - 1);
    const lim = jH - (3.5 * 16 + 34);
    handle.style.left = `${sx}px`; handle.style.top = `${clamp(y, 30, lim)}px`;
    dn.forEach((s, d) => s.classList.toggle('on', d === day));
    // the lifted day: its row ruled off, and the water across it drawn in
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(jW * dpr), H = Math.round(jH * dpr);
    if (janOv.width !== W || janOv.height !== H) { janOv.width = W; janOv.height = H; }
    const g = janOv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, jW, jH);
    // the rules stop short of the words: a row that runs behind a block of type starts past its right edge
    const jr = jan.getBoundingClientRect();
    let x0 = 0; const x1 = sx - (n ? 60 : 84);
    for (const el of jan.querySelectorAll('.head, .read, .hint')) { const r = el.getBoundingClientRect(); let right = -Infinity; for (const c of el.children) right = Math.max(right, c.getBoundingClientRect().right); if (y > r.top - jr.top - 14 && y < r.bottom - jr.top + 14) x0 = Math.max(x0, right - jr.left + 28); }
    const y0 = y - rh / 2, y1 = y + rh / 2;
    if (x1 - x0 > 24) { g.fillStyle = 'rgba(244,239,227,.92)'; g.fillRect(x0, y0 - 1, x1 - x0, 2); g.fillRect(x0, y1 - 1, x1 - x0, 2); }
    const t0 = JAN.start + day * DAY, N = 200, lo = janLo, hi = janHi;
    g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, jH); g.clip(); g.beginPath();
    for (let i = 0; i <= N; i++) { const f = Y.s.feet(t0 + (i / N) * DAY), xx = jBox.x0 + (i / N) * (jBox.x1 - jBox.x0), yy = y1 - 3 - ((f - lo) / (hi - lo)) * (rh - 6); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
    g.strokeStyle = '#ffe7a8'; g.lineWidth = 2; g.stroke(); g.restore();
    const o = days[day], r = o.range.toFixed(1);
    $('tdJanBig').textContent = `${r} ft`;
    $('tdJanSub').textContent = `Jan ${day + 1}. The water rises and falls ${r} ft${o.highs === 1 ? ', in one tide' : o.highs === 2 ? ', in two small tides, as the day tide splits' : ''}.`;
    handle.setAttribute('aria-valuenow', String(day + 1));
    handle.setAttribute('aria-valuetext', `Jan ${day + 1}, the water rises and falls ${r} ft`);
  }
  let janPrint = null;
  janPrint = makePrint($('tdJanCv'), { pad: janPad, dev: 1, wash: 1, onLayout: placeJan, mask: domMask($('tdJanCv'), { burn: small(jan, '.say, .sub, .hint') }) });
  janPrint.setField(janRows());
  rewordRemask(() => janPrint, [$('tdJanSub')]);
  const setDay = (d) => { d = clamp(Math.round(d), 0, 30); if (!touchedDay) { touchedDay = true; handle.classList.remove('fresh'); } if (d !== day) { day = d; paintDay(); } };
  const dayAt = (clientY) => { const r = jan.getBoundingClientRect(), y = clientY - r.top; return ((y - jBox.y0) / (jBox.y1 - jBox.y0)) * (jLay.rows - 1) - k0; };
  handle.classList.add('fresh');
  {
    const cv = $('tdJanCv'); let drag = false, start = null;
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { start = { x: e.clientX, y: e.clientY }; return; }
      drag = true; cv.setPointerCapture?.(e.pointerId); setDay(dayAt(e.clientY));
    });
    cv.addEventListener('pointermove', (e) => { if (drag) setDay(dayAt(e.clientY)); });
    cv.addEventListener('pointerup', (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) setDay(dayAt(e.clientY));
      drag = false; start = null;
    });
    cv.addEventListener('pointercancel', () => { drag = false; start = null; });
    let hdrag = false;
    handle.addEventListener('pointerdown', (e) => { e.preventDefault(); hdrag = true; handle.setPointerCapture?.(e.pointerId); handle.focus({ preventScroll: true }); });
    handle.addEventListener('pointermove', (e) => { if (hdrag) setDay(dayAt(e.clientY)); });
    const hup = () => { hdrag = false; };
    handle.addEventListener('pointerup', hup); handle.addEventListener('pointercancel', hup); handle.addEventListener('lostpointercapture', hup);
    handle.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 7, PageUp: -7 }[e.key];
      if (step) { e.preventDefault(); setDay(day + step); } else if (e.key === 'Home') { e.preventDefault(); setDay(0); } else if (e.key === 'End') { e.preventDefault(); setDay(30); }
    });
  }

  /* ================= 3. Eastport, cut by the clock or the moon ================= */
  const cut = $('tdCut'), range = $('tdRow'), track = $('tdTrack'), snaps = [...track.querySelectorAll('.end')];
  const big = $('tdCutBig'), sub = $('tdCutSub'), cutCv = $('tdCutCv');
  let E = null, EJ = null, cutPrint = null, rowH = 24, pend = 0, slipT = 0;
  const fmt = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const hm = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
  function setCut(v) {
    rowH = 24 + (MOON_DAY_H - 24) * (v / 1000);
    big.textContent = fmt(rowH);
    const kind = v <= 0 ? 'a clock day' : v >= 1000 ? 'a moon day' : hm(rowH);
    range.setAttribute('aria-valuetext', `${hm(rowH)}${v <= 0 ? ', a clock day' : v >= 1000 ? ', a moon day' : ''}`);
    snaps.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v)));
    if (!cutPrint) return;
    cancelAnimationFrame(pend);
    pend = requestAnimationFrame(() => {
      const r = grid(E, rowH, 128, EJ); cutPrint.setField(r.grid);
      cutCv.setAttribute('aria-label', `January 2027 at Eastport, Maine, as a sun print, cut into ${r.lay.rows} rows of ${hm(rowH)}.`);
      clearTimeout(slipT);
      const write = () => { const s = Math.round(measuredSlip(E, r.lay)); sub.textContent = `${r.lay.rows} rows of ${kind}. ${Math.abs(s) < 5 ? 'High water holds its place.' : `High water comes about ${Math.abs(s)} min ${s > 0 ? 'later' : 'earlier'} every row.`}`; };
      slipT = setTimeout(write, 90);
    });
  }
  function startCut() {
    if (cutPrint) return;
    E = makeYear(station('8410140'), harmonics); EJ = january(E);
    cutPrint = makePrint(cutCv, { pad: () => ({ x: -24, y: -12 }), dev: 1, wash: 1, mask: domMask(cutCv, { burn: small(cut, '.say, .sub') }) });
    setCut(Number(range.value));
  }
  rewordRemask(() => cutPrint, [sub]);
  range.addEventListener('input', () => { track.classList.add('touched'); setCut(Number(range.value)); });
  // a finger that lands on the rail and then scrolls the page: the browser takes the gesture (pointercancel), so put the
  // value back where it was before the touch moved it
  let v0 = null;
  range.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') v0 = Number(range.value); });
  range.addEventListener('pointerup', () => { v0 = null; });
  range.addEventListener('pointercancel', () => { if (v0 !== null) { range.value = String(v0); setCut(v0); v0 = null; } });
  let tw = 0;
  snaps.forEach((b) => b.addEventListener('click', () => {
    track.classList.add('touched'); cancelAnimationFrame(tw);
    const from = Number(range.value), to = Number(b.dataset.v), t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 900), v = Math.round(from + (to - from) * ease(k)); range.value = String(v); setCut(k < 1 ? v : to); if (k < 1) tw = requestAnimationFrame(step); };
    tw = requestAnimationFrame(step);
  }));
  setCut(0);

  /* ================= 4. the check ================= */
  const sweep = $('tdSweep'), axis = $('tdAxis'), fix = $('tdFix'), sweepCv = $('tdSweepCv');
  const LO = Math.log10(0.001), HI = Math.log10(2);
  let SW = null, sweepPrint = null, mixB = 1, specks = null, band = null, fixed = false;
  const rnd = (i) => { let s = ((i + 1) * 2654435761) >>> 0; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  function xOf(ft, b) { return b.x0 + ((Math.log10(Math.max(ft, 0.0005)) - LO) / (HI - LO)) * (b.x1 - b.x0); }
  function layoutSweep({ w, h }) {
    const n = narrow(), cs = getComputedStyle(sweep.querySelector('.lay'));
    const r0 = sweep.getBoundingClientRect(), rel = (el) => { const r = el.getBoundingClientRect(); return { top: r.top - r0.top, bottom: r.bottom - r0.top }; };
    const headB = Math.max(rel(sweep.querySelector('.head')).bottom, rel(sweep.querySelector('.read')).bottom);
    const footT = rel(sweep.querySelector('.foot')).top;
    const axisY = footT - (n ? 44 : 50);
    band = { x0: parseFloat(cs.paddingLeft) + (n ? 30 : 6), x1: w - parseFloat(cs.paddingRight) - (n ? 18 : 6), y0: headB + (n ? 34 : 44), y1: axisY - 18, w, h };
    axis.innerHTML = '';
    for (const t of [0.001, 0.01, 0.1, 1]) { const s = document.createElement('span'); s.className = 'tick'; s.textContent = `${t} ft`; s.style.left = `${xOf(t, band)}px`; s.style.top = `${axisY}px`; axis.appendChild(s); }
    const rule = document.createElement('span'); rule.className = 'rule'; rule.style.left = `${xOf(0.05, band)}px`; rule.style.top = `${band.y0 - 22}px`; rule.style.height = `${band.y1 - band.y0 + 30}px`;
    rule.innerHTML = '<span>0.05 ft</span>'; axis.appendChild(rule);
    const cap = document.createElement('span'); cap.className = 'axcap'; cap.textContent = n ? 'Worst hour, log scale' : 'Worst hour at each station, log scale'; cap.style.left = `${band.x1}px`; cap.style.top = `${axisY + 22}px`; axis.appendChild(cap);
    stamp();
  }
  // the specks go into the print's own field, so the shader prints each station as a pale spot of unexposed paper
  function stamp() {
    if (!sweepPrint || !band || !SW) return;
    const cell = narrow() ? 2 : 2.5, cols = Math.max(96, Math.round(band.w / cell)), rows = Math.max(96, Math.round(band.h / cell));
    const f = new Float32Array(cols * rows), b = new Uint8Array(cols * rows);
    const bx = sweepPrint.st.box, sx = (x) => ((x - bx.x0) / (bx.x1 - bx.x0)) * (cols - 1), sy = (y) => ((y - bx.y0) / (bx.y1 - bx.y0)) * (rows - 1);
    const sig = narrow() ? 0.8 : 1.15, R = 3, k2 = 1 / (2 * sig * sig), amp = narrow() ? 0.34 : 0.72;
    let worst = 0, over = 0;
    for (let i = 0; i < specks.length; i++) {
      const [a, bf, j] = specks[i], v = 10 ** (Math.log10(a) + (Math.log10(bf) - Math.log10(a)) * mixB);
      if (v > worst) worst = v; if (v > 0.05) over++;
      const cx = sx(xOf(v, band)), cy = sy(band.y0 + j * (band.y1 - band.y0));
      const ix = Math.round(cx), iy = Math.round(cy);
      for (let y = iy - R; y <= iy + R; y++) for (let x = ix - R; x <= ix + R; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        const d2 = (x - cx) ** 2 + (y - cy) ** 2; f[y * cols + x] += amp * Math.exp(-d2 * k2);
      }
    }
    for (let i = 0; i < f.length; i++) { f[i] = Math.min(1, f[i]); b[i] = Math.round(f[i] * 255); }
    sweepPrint.setField({ cols, rows, b, f });
    $('tdSweepBig').textContent = `${worst >= 0.1 ? worst.toFixed(2) : worst.toFixed(3)} ft`;
    const st = SW.stats, sub2 = $('tdSweepSub');
    const name = (r) => `${titleCase(r[1])}, ${STATES[r[2]] || r[2]}`;
    if (mixB >= 1) sub2.textContent = `Before the fix. Worst: ${name(st.before.worst)}. ${st.before.over.toLocaleString('en-US')} stations off by more than 0.05 ft.`;
    else if (mixB <= 0) sub2.textContent = `After the fix. Worst: ${name(st.after.worst)}. Every station within 0.05 ft; the middle one, ${st.after.median} ft.`;
    else sub2.textContent = `Applying the fix: ${over.toLocaleString('en-US')} stations still past 0.05 ft.`;
    sweepCv.setAttribute('aria-label', `1,255 tide stations as pale specks, placed by their worst hourly difference from NOAA's predictions for 2027, on a log scale. ${mixB >= 1 ? 'Before the fix.' : mixB <= 0 ? 'After the fix.' : 'Applying the fix.'}`);
  }
  async function startSweep() {
    if (sweepPrint) return;
    const j = (await import('./engine/data/sweep-2027.json')).default;
    SW = { stats: sweepStats(j) };
    // each station a fixed height in the band, scattered about its middle (Box-Muller on a seeded hash); the file rounds
    // to 0.001 ft, so each value is spread within its rounding (half a thousandth either way), or equal values stack in lines
    specks = j.rows.filter((r) => r[4] != null).map((r, i) => { const g = Math.sqrt(-2 * Math.log(1 - rnd(i))) * Math.cos(2 * Math.PI * rnd(i + 5000)); const j = (rnd(i + 7919) - 0.5) * 0.001; return [Math.max(0.0006, r[3] + j), Math.max(0.0006, r[4] + j), clamp(0.5 + 0.2 * g, 0.03, 0.97)]; });
    sweepPrint = makePrint(sweepCv, { pad: () => ({ x: -24, y: -12 }), dev: 1, wash: 1, onLayout: layoutSweep, mask: domMask(sweepCv, { burn: small(sweep, '.say, .sub, .sunwords') }) });
    sweepPrint.relayout();
  }
  const fixArc = fix.querySelector('.arc'), fixLbl = $('tdFixLbl'), fixState = $('tdFixState');
  const fixRun = holdRun({
    ms: 2400,
    onValue: (k) => { if (!SW) return; mixB = fixed ? k : 1 - k; fixArc.setAttribute('stroke-dasharray', `${k} 1`); if (k > 0) fix.classList.remove('fresh'); stamp(); },
    onState: (s) => {
      if (s === 'done') { fixed = mixB <= 0; }
      fixLbl.textContent = s === 'done' ? (fixed ? 'Hold to take the fix away' : 'Hold the sun on the fix') : s === 'running' ? (fixed ? 'Taking the fix away' : 'Applying the fix') : (fixed ? 'Hold to take the fix away' : 'Hold the sun on the fix');
      fixState.textContent = s === 'running' ? 'Let go to stop.' : s === 'done' ? (fixed ? 'Every station within 0.05 ft of NOAA.' : 'Before the fix again.') : 'Or tap once.';
    },
  });
  // a finished run starts over from where it stands: the next hold runs the other way
  fixRun.restart = () => { fixArc.setAttribute('stroke-dasharray', '0 1'); fixRun.fresh(); };
  const fresh0 = fixRun.fresh;
  fixRun.fresh = () => { const was = mixB; fresh0(); mixB = was; stamp(); };
  holdButton(fix, fixRun);
  rewordRemask(() => sweepPrint, [$('tdSweepSub'), fixLbl, fixState]);

  /* ================= 5. the close ================= */
  const close = $('tdClose');
  let closePrint = null;
  function startClose() {
    if (closePrint) return;
    closePrint = makePrint($('tdCloseCv'), { pad: () => ({ x: -24, y: -24 }), dev: 1, wash: 1, mask: domMask($('tdCloseCv'), { burn: small(close, '.say, .sub, pre, .then, .gh, .credit') }) });
    closePrint.setField(grid(Y, 24).grid);
  }
  const copy = $('tdCopy');
  copy.addEventListener('click', async () => {
    const el = $('tdCmds'), reset = () => setTimeout(() => (copy.textContent = 'Copy the three lines'), 1800);
    try { await navigator.clipboard.writeText(el.textContent.trim()); copy.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copy.textContent = 'Selected: press Ctrl+C'; }
    reset();
  });

  // compute each screen's year when it nears the view, not all at load
  const near = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { if (e.target === cut) startCut(); if (e.target === sweep) startSweep(); if (e.target === close) startClose(); near.unobserve(e.target); }
  }, { rootMargin: '120% 0px' });
  [cut, sweep, close].forEach((el) => near.observe(el));
  document.fonts?.ready.then(() => { for (const p of [janPrint, cutPrint, sweepPrint, closePrint]) p?.relayout(); });
}
