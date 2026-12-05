/**
 * BDL-017 stage: Mardi Gras Mambo's showcase page, as one mount(). Experiment.astro renders everything a visitor
 * reads; this draws the maps to fit the screen and answers the controls:
 *   - the hero: the route draws itself once, stretch by stretch; any street on it starts the walk there
 *   - the walk: scroll, Next or a line of the definition draws one stretch at a time
 *   - change one word: the project's own lib/route-line.mjs traces the route again in the browser
 *   - the signal: the real save sequence of the project's build, replayed, and the six screens it opens offline
 *   - the dates: one bead per parade on its day; each says where its date came from
 * Every number comes from data/mambo.json (scripts/lab/port-mambo.mjs). The street map is the page's own
 * <path id="kr-streets">, drawn in metres; each map places it with a transform and keeps its line width.
 */
import M from './data/mambo.json';

const NS = 'http://www.w3.org/2000/svg';
const C = { street: '#46296d', route: '#f5c842', label: '#f6f0e4', start: '#5ccf8a', end: '#ff8a94', hi: '#c9a6ff', ground: '#241038', deep: '#1a0b2a', text: '#f6f0e4', dim: '#b3a2d0', font: '"Dela Gothic One", Impact, "Arial Black", sans-serif' };
const N = M.legs.length;
const line = M.line;
const legPts = (i) => line.slice(M.legs[i].from, M.legs[i].until + 1);
const boxOf = (pts) => pts.reduce((b, [x, y]) => ({ x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) }), { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
const ROUTE_BOX = boxOf(line);
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const pd = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
const dayOf = (iso) => new Date(iso + 'T12:00:00Z');
const fmtDate = (iso, o = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) => dayOf(iso).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const fmtTime = (hm) => { if (!hm) return null; const [h, m] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
let uid = 0;

function el(tag, attrs = {}, parent) {
  const x = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) x.setAttribute(k, v);
  if (parent) parent.appendChild(x);
  return x;
}

/** Fit a box (metres) into a rect of the stage (px); P maps a point, tf places the street map. */
function fit(box, r, pad = 0.04) {
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const s = Math.max(0.01, Math.min((r.w * (1 - pad * 2)) / bw, (r.h * (1 - pad * 2)) / bh));
  const ox = r.x + r.w / 2 - ((box.x0 + box.x1) / 2) * s, oy = r.y + r.h / 2 - ((box.y0 + box.y1) / 2) * s;
  return { s, P: ([x, y]) => [x * s + ox, y * s + oy], tf: `matrix(${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${ox.toFixed(2)} ${oy.toFixed(2)})` };
}
/** The street map, or one named street of it, placed by f, at a fixed line width. */
const streets = (parent, f, attrs, id = 'kr-streets') => el('use', { href: '#' + id, transform: f.tf, fill: 'none', ...attrs }, parent);

/** Points ordered so text set along them reads left to right, or top to bottom. */
function readable(pts) {
  const dx = pts.at(-1)[0] - pts[0][0], dy = pts.at(-1)[1] - pts[0][1];
  return (Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0) ? pts.slice().reverse() : pts;
}
/** The longest nearly straight run of a polyline (no point strays more than tol px from its chord). */
function straightest(pts, tol) {
  let best = null;
  for (let i = 0; i < pts.length - 1; i++) for (let j = pts.length - 1; j > i; j--) {
    const [ax, ay] = pts[i], [bx, by] = pts[j], L = Math.hypot(bx - ax, by - ay);
    if (best && L <= best.L) break;
    let ok = L > 0;
    for (let k = i + 1; ok && k < j; k++) ok = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / L <= tol;
    if (ok) { best = { a: pts[i], b: pts[j], L }; break; }
  }
  return best;
}

/**
 * Draw the streets and the route into svg. o: { f, routeW, labelSize, avoid: [{x,y,width,height}], start, end,
 * stepper (corner ring, street highlight, ghost of the whole route), interactive (each leg a control) }.
 */
function routeLayer(svg, o) {
  const { f } = o, P = f.P, W = svg.viewBox.baseVal.width, H = svg.viewBox.baseVal.height;
  const defs = el('defs', {}, svg);
  streets(svg, f, { stroke: C.street, 'stroke-width': o.streetW ?? 1.4 });
  const mid = 'krm' + uid++, mask = el('mask', { id: mid, maskUnits: 'userSpaceOnUse' }, defs);
  el('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }, mask);
  const holes = el('g', {}, mask);
  const setMask = (rects = []) => { holes.replaceChildren(); for (const r of rects) el('rect', { x: r.x, y: r.y, width: r.width, height: r.height, rx: 8, fill: '#000' }, holes); };
    // the dotted street highlight stops at the map's own edges, never running up under the readout or off the stage
  let clip;
  if (o.clip) { clip = 'krc' + uid++; el('rect', { x: o.clip.x, y: o.clip.y, width: o.clip.w, height: o.clip.h }, el('clipPath', { id: clip }, defs)); }
  const hiG = el('g', { mask: `url(#${mid})`, 'clip-path': clip ? `url(#${clip})` : null, stroke: C.hi, 'stroke-width': (o.streetW ?? 1.4) + 1.8, 'stroke-dasharray': '2 6', opacity: 0.9 }, svg);
  const ghost = o.stepper ? el('path', { mask: `url(#${mid})`, d: pd(line.map(P)), fill: 'none', stroke: C.route, 'stroke-width': 2, 'stroke-dasharray': '1 6', 'stroke-linecap': 'round', opacity: 0.5 }, svg) : null;
  const rw = o.routeW ?? 6;
  const legs = M.legs.map((l, i) => {
    const pts = legPts(i).map(P), dd = pd(pts);
    const g = el('g', o.interactive ? { class: 'leg', role: 'button', tabindex: i === 0 ? 0 : -1, 'aria-label': `Start the walk at stretch ${i + 1}: along ${l.along} to ${l.to}` } : {}, svg);
    if (o.interactive) el('path', { class: 'halo', d: dd, fill: 'none', stroke: C.text, 'stroke-width': rw + 8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
    const p = el('path', { class: 'vis', d: dd, fill: 'none', stroke: C.route, 'stroke-width': rw, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
    if (o.interactive) el('path', { class: 'hit', d: dd, 'stroke-width': Math.max(44, rw + 18), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
    const L = p.getTotalLength();
    p.style.strokeDasharray = `${L} ${L + 2}`; p.style.strokeDashoffset = '0';
    return { g, p, L, label: null };
  });
  // labels: on the longest nearly straight run of each leg, only where the whole name fits, never clipped by the
  // stage, never over the avoid boxes; a ground-coloured halo keeps lines that cross them from reading through
  const fs0 = o.labelSize ?? 16;
  M.legs.forEach((l, i) => {
    const run = straightest(legPts(i).map(P), 3.5), name = l.along.toUpperCase();
    if (!run) return;
    const [a, b] = readable([run.a, run.b]);
    const id = 'krl' + uid++;
    el('path', { id, d: pd([a, b]), fill: 'none' }, defs);
    for (const fs of [fs0, fs0 * 0.84, fs0 * 0.7]) {
      if (fs < 10) break;
      const t = el('text', { 'font-size': fs.toFixed(1), fill: C.label, 'letter-spacing': '0.05em', dy: -(rw / 2 + fs * 0.42 + 3), 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: C.ground, 'stroke-width': 5, 'stroke-linejoin': 'round' }, legs[i].g);
      el('textPath', { href: '#' + id, startOffset: '50%' }, t).textContent = name;
      const w = t.getComputedTextLength();
      let ok = w > 0 && w < run.L - 14;
      if (ok) {
        const bb = t.getBBox();
        ok = bb.x >= 16 && bb.y >= 8 && bb.x + bb.width <= W - 16 && bb.y + bb.height <= H - 8;
        if (ok && o.avoid?.length) ok = !o.avoid.some((r) => hit(bb, r));
      }
      if (ok) { legs[i].label = t; break; }
      t.remove();
    }
  });
  let start = null, end = null;
  if (o.start) { const [x, y] = P(line[0]); start = el('circle', { cx: x, cy: y, r: o.dot ?? 8, fill: C.start }, svg); }
  if (o.end) { const [x, y] = P(line.at(-1)); end = el('circle', { cx: x, cy: y, r: o.dot ?? 8, fill: C.end }, svg); }
  const ring = o.stepper ? el('circle', { r: 15, fill: 'none', stroke: C.start, 'stroke-width': 2.5, opacity: 0 }, svg) : null;
  const dot = o.stepper ? el('circle', { r: 6, fill: C.start, opacity: 0 }, svg) : null;
  function setStep(n, animate) {
    legs.forEach((lg, i) => {
      const on = i < n;
      lg.p.style.transition = animate ? 'stroke-dashoffset 1s cubic-bezier(.5,0,.2,1)' : 'none';
      lg.p.style.strokeDashoffset = on ? '0' : String(lg.L + 1);
      if (lg.label) { lg.label.style.transition = animate ? 'opacity .45s ease .55s' : 'none'; lg.label.style.opacity = on ? (n === N || i === n - 1 ? '1' : '0.5') : '0'; }
      lg.p.style.opacity = on && n < N && i < n - 1 ? '0.5' : '1';
    });
    if (o.stepper) {
      const [cx, cy] = P(M.corners[n].at);
      for (const e of [ring, dot]) { e.setAttribute('cx', cx); e.setAttribute('cy', cy); e.setAttribute('opacity', 1); }
      hiG.replaceChildren();
      const names = n ? [M.legs[n - 1].along] : [M.def.start.street, M.def.start.cross];
      for (const nm of names) streets(hiG, f, {}, 'kr-hi-' + slug(nm));
    }
  }
  return { setStep, setMask, legs, start, end, ghost, P };
}

/**
 * The open ground inside the route's U, fitted by P: right of Porter Avenue (and its name), left of Lameuse Street,
 * under Howard Avenue. Returns where a box w wide can sit, { left, top, w }, the U's right edge, and the route's
 * lowest and highest points over a stretch of x (topOver, edgeOver).
 */
const legIx = (name) => M.legs.findIndex((l) => l.along === name);
function uSeat(P, gap, w) {
  const xs = (i) => legPts(i).map(P).map((p) => p[0]), pts = line.map(P);
  const left = Math.max(...xs(legIx('Porter Avenue'))) + gap, right = Math.min(...xs(legIx('Lameuse Street'))) - 18;
  // the lowest point of the route over a stretch of x: under it is open ground
  const topOver = (a, b) => { const ys = pts.filter(([x]) => x >= a - 6 && x <= b + 6).map((p) => p[1]); return (ys.length ? Math.max(...ys) : 0) + 22; };
  const ww = Math.min(w, right - left);
  // the highest point of the route over a stretch of x: above it is open ground
  const edgeOver = (a, b) => { const ys = pts.filter(([x]) => x >= a - 6 && x <= b + 6).map((p) => p[1]); return ys.length ? Math.min(...ys) : Infinity; };
  return { left, right, w: ww, top: topOver(left, left + ww), topOver, edgeOver };
}

export function mount() {
  const root = document.getElementById('kr');
  if (!root) return;
  const $ = (id) => document.getElementById('kr-' + id);
  const rectIn = (e, svg) => { const a = e.getBoundingClientRect(), b = svg.getBoundingClientRect(); return { x: a.left - b.left - 10, y: a.top - b.top - 10, width: a.width + 20, height: a.height + 20 }; };
  const sizeSvg = (svg) => { const r = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`); svg.replaceChildren(); return [r.width, r.height]; };
  const vis = (e) => e && getComputedStyle(e).display !== 'none';

  /* ---------- the Lab's chrome: the strip at the foot, and the wall label's corner ---------- */
  function chrome() {
    const plate = document.querySelector('details.plate > summary');
    const strip = plate ? plate.getBoundingClientRect().height : 56;
    root.style.setProperty('--strip', strip + 'px');
    let left = null, bottom = strip + 20;
    const lab = document.querySelector('details.label');
    if (lab && getComputedStyle(lab).position === 'fixed') {
      const r = lab.getBoundingClientRect();
      if (r.height < 90) bottom = Math.max(bottom, innerHeight - r.top + 14); // folded: sit above it
      else left = r.right + 24; // open, on a wide screen: sit beside it
    }
    root.style.setProperty('--bl-bottom', bottom + 'px');
    if (left) root.style.setProperty('--bl-left', left + 'px'); else root.style.removeProperty('--bl-left');
  }

  /* ---------- copy buttons ---------- */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const src = document.getElementById(b.dataset.copy);
    const back = () => setTimeout(() => (b.textContent = 'Copy'), 1600);
    try { await navigator.clipboard.writeText(src.textContent); b.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(src); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected'; }
    back();
  }));

  /* ---------- the walk: words for each step ---------- */
  function stepCopy(n) {
    const soFar = M.legs.slice(0, n).reduce((a, l) => a + l.miles, 0);
    if (n === 0) return { lead: 'Start at', street: M.def.start.street, to: `and ${M.def.start.cross}`, span: 'The corner the route starts from',
      why: `In OpenStreetMap a street is a chain of points, and two streets meet where they share one. The start is the point ${M.def.start.street} and ${M.def.start.cross} share.`, points: 1, legMi: 0, soFar: 0 };
    const l = M.legs[n - 1];
    const why = n === 4 ? 'On the ground this is Dr. Martin Luther King Jr. Boulevard. The open data calls it Washington Loop, so the definition uses that name and says so in its note.'
      : n === 6 ? 'Howard Avenue changes name along the way: West Howard, East Howard, Vieux Marche. The definition lists those as other names for one street.'
      : n === 2 || n === 5 ? `A very short leg: ${l.miles.toFixed(2)} miles along ${l.along}. The tracer still walks it piece by piece, only on pieces named ${l.along}.`
      : n === 7 ? 'Where a street meets the next one twice, as a divided road does, the tracer takes the shorter walk, which keeps the line on one side of the road.'
      : `The tracer walks only pieces named ${l.along}, by the shortest path over that street's points, to where it meets ${l.to}.`;
    return { lead: 'Along', street: l.along, to: `to ${l.to.replace(/ /g, '\u00a0')}, ${l.miles.toFixed(2)}\u00a0mi`, span: M.spans[n - 1].replace(/^./, (c) => c.toUpperCase()), why, points: l.until - l.from + 1, legMi: l.miles, soFar };
  }
  const codeHTML = [...root.querySelectorAll('.code li')].map((li) => { const c = li.querySelector('.ln').cloneNode(true); c.querySelector('.ind')?.remove(); return c.innerHTML; });
  const lineOf = (n) => (n === 0 ? 0 : n + 1);

  const sec = $('parade'), card = $('card'), top = root.querySelector('.ov-top'), codeItems = [...root.querySelectorAll('.code li')];
  const codeBtns = [...root.querySelectorAll('.code button.ln')];
  sec.style.height = `calc(100svh + ${N + 1} * 62svh)`;
  let step = -1, layer = null, secTop = 0;
  const narrowWalk = () => innerWidth < 1024;
  function fillTop(n) {
    const c = stepCopy(n);
    $('pLab').textContent = n ? `Stretch ${n} of ${N}` : '';
    $('pLead').textContent = c.lead;
    $('pStreet').textContent = c.street;
    $('pTo').textContent = c.to;
    $('pSpan').textContent = c.span;
    return c;
  }
  function fillCard(n) {
    const c = stepCopy(n);
    $('pWhy').textContent = c.why;
    const li = lineOf(n);
    $('phonecode').innerHTML = [li - 1, li, li + 1].filter((i) => i >= 0 && i < codeHTML.length)
      .map((i) => `<span class="ln ${i === li ? 'on' : 'near'}">${codeHTML[i]}</span>`).join('');
    $('pPts').textContent = c.points;
    $('pLeg').textContent = c.legMi.toFixed(2) + ' mi';
    const last = n === N;
    $('sumWrap').classList.toggle('total', last);
    $('sumLab').textContent = last ? 'The whole route' : 'So far';
    $('pSum').textContent = (last ? M.lengthMiles : c.soFar).toFixed(2) + ' mi';
    return c;
  }
  /** The bottom of the readout and the top of the card, over every step (they change size as the words do). */
  function extents() {
    let bot = 0, cardTop = Infinity, cardH = 0;
    for (let n = 0; n <= N; n++) {
      fillTop(n); fillCard(n);
      bot = Math.max(bot, top.getBoundingClientRect().bottom);
      const r = card.getBoundingClientRect();
      cardTop = Math.min(cardTop, r.top); cardH = Math.max(cardH, r.height);
    }
    return { bot, cardTop, cardH };
  }
  /** One size for the street name over every step: as big as the stage allows, never breaking a word. */
  const probe = document.createElement('canvas').getContext('2d');
  function fitStreet(room) {
    const st = $('pStreet');
    st.style.fontSize = '';
    top.style.maxWidth = room + 'px';
    const fs0 = parseFloat(getComputedStyle(st).fontSize);
    probe.font = `400 ${fs0}px ${C.font}`;
    const words = [M.def.start.street, ...M.legs.map((l) => l.along)].flatMap((n) => n.toUpperCase().split(' '));
    const widest = Math.max(...words.map((w) => probe.measureText(w).width));
    if (widest > room) st.style.fontSize = Math.max(22, (fs0 * room) / widest - 0.5).toFixed(1) + 'px';
  }
  /** Where the fixed wall label sits, if it is fixed, so the boxes keep clear of it. */
  const labelBox = () => { const l = document.querySelector('details.label'); return l && getComputedStyle(l).position === 'fixed' ? l.getBoundingClientRect() : null; };
  function buildParade() {
    const svg = $('paradeMap'), [W, H] = sizeSvg(svg), sb = svg.getBoundingClientRect();
    const nar = narrowWalk(), codeEl = $('code');
    const gut = parseFloat(getComputedStyle(top).left);
    let rect, avoid = [];
    card.classList.remove('c1', 'c2', 'c3', 'c4', 'whyopen'); top.classList.remove('tight');
    card.style.cssText = ''; codeEl.style.cssText = ''; delete sec.dataset.layout;
    $('whytog').setAttribute('aria-expanded', 'false'); $('whytog').textContent = 'Why';
    if (nar) fitStreet(innerWidth - gut * 2);
    if (nar) {
      // the map takes the band between the readout and the card; when that band is short, fold the card a step at a time
      let e = extents();
      const levels = [() => card.classList.add('c1'), () => card.classList.add('c2'), () => card.classList.add('c3'), () => top.classList.add('tight'), () => card.classList.add('c4')];
      for (const fold of levels) { if (e.cardTop - e.bot >= 124) break; fold(); e = extents(); }
      rect = { x: W * 0.03, y: e.bot - sb.top + 8, w: W * 0.94, h: Math.max(60, e.cardTop - e.bot - 16) };
    } else {
      // Wide: the readout at the top left, the route across the whole stage under it, down to Back and Next. The
      // definition sits in the open ground inside the route's U, under Howard Avenue; the card sits beside it there,
      // or under it, or else at the top right beside the readout. Where none of that fits, they stack in a left column
      // (readout, definition, card) and the map takes everything to its right.
      const strip = parseFloat(getComputedStyle(root).getPropertyValue('--strip')) || 56;
      const ctlTop = root.querySelector('.ctl').getBoundingClientRect().top - sb.top;
      const lab = labelBox();
      const floorAt = (l, r) => (lab && l < lab.right + 12 && r > lab.left - 12 ? lab.top - 14 : H - strip - 14);
      const T = Math.max(76, H * 0.09), colW = codeEl.offsetWidth, gap = 8 / 2 + 19 * 1.25 + 14;
      const setBox = (x, y, w, e) => Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', right: 'auto', bottom: 'auto' });
      const fitsDown = (y, floor) => { if (y + extents().cardH > floor) card.classList.add('c1'); return y + extents().cardH <= floor; };
      const reset = () => { card.classList.remove('c1'); card.style.cssText = ''; codeEl.style.cssText = ''; };
      const inU = (where) => {
        reset();
        const cw = Math.min(440, Math.round(W * 0.34));
        fitStreet(where === 'top' ? W - gut * 2 - cw - 32 : Math.min(1000, W - gut * 2));
        const y0 = extents().bot - sb.top + 16, R = { x: gut, y: y0, w: W - gut * 2, h: ctlTop - 16 - y0 };
        if (R.h < 220) return null;
        const u = uSeat(fit(ROUTE_BOX, R, 0.03).P, gap, colW);
        if (u.w < colW) return null;
        setBox(u.left, u.top, colW, codeEl);
        const codeB = u.top + codeEl.offsetHeight;
        if (codeB > floorAt(u.left, u.left + colW)) return null;
        if (where === 'beside') {
          const bx = u.left + colW + 18, bw = Math.min(520, u.right - bx);
          if (bw < 300) return null;
          const by = u.topOver(bx, bx + bw);
          setBox(bx, by, bw, card);
          return fitsDown(by, floorAt(bx, bx + bw)) ? R : null;
        }
        if (where === 'under') { setBox(u.left, codeB + 12, colW, card); return fitsDown(codeB + 12, floorAt(u.left, u.left + colW)) ? R : null; }
        const cx = W - gut - cw;
        setBox(cx, T, cw, card);
        return fitsDown(T, u.edgeOver(cx, cx + cw) - 20) ? R : null;
      };
      rect = inU('beside') || inU('under') || inU('top');
      if (!rect) {
        reset();
        fitStreet(colW);
        const e = extents();
        setBox(gut, e.bot - sb.top + 14, colW, codeEl);
        card.style.width = colW + 'px'; // the card keeps its corner, clear of the wall label
        if (e.bot - sb.top + 14 + codeEl.offsetHeight + 12 > e.cardTop - sb.top) card.classList.add('c1');
        const colR = Math.max(gut + colW, card.getBoundingClientRect().right - sb.left);
        rect = { x: colR + 28, y: T, w: W - gut - colR - 28, h: ctlTop - 16 - T };
      }
      sec.dataset.layout = card.style.top ? 'u' : 'column';
      extents();
      let u2 = null;
      for (let n = 0; n <= N; n++) { fillTop(n); const r = top.getBoundingClientRect(); u2 = u2 ? { l: Math.min(u2.l, r.left), t: Math.min(u2.t, r.top), r: Math.max(u2.r, r.right), b: Math.max(u2.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; }
      avoid = [{ x: u2.l - sb.left - 10, y: u2.t - sb.top - 10, width: u2.r - u2.l + 20, height: u2.b - u2.t + 20 }, ...[codeEl, card, root.querySelector('.ctl')].map((x) => rectIn(x, svg))];
    }
    fillTop(Math.max(0, step)); fillCard(Math.max(0, step));
    layer = routeLayer(svg, { f: fit(ROUTE_BOX, rect, 0.03), clip: rect, avoid, routeW: nar ? 5 : 8, labelSize: nar ? 11 : 19, start: true, dot: 9, stepper: true });
    maskOverlay();
    layer.setStep(Math.max(0, step), false);
    secTop = sec.getBoundingClientRect().top + scrollY;
  }
  function maskOverlay() {
    if (!layer) return;
    const svg = $('paradeMap'), b = svg.getBoundingClientRect();
    const els = [...top.children].filter((e) => e.textContent.trim() && vis(e));
    layer.setMask(els.map((e) => { const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); return { x: r.left - b.left - 8, y: r.top - b.top - 6, width: r.width + 16, height: r.height + 12 }; }));
  }
  function show(n, animate) {
    if (n === step || !layer) return;
    step = n;
    layer.setStep(n, animate);
    fillTop(n); fillCard(n);
    maskOverlay();
    const li = lineOf(n);
    codeItems.forEach((it, i) => { it.classList.toggle('on', i === li); it.classList.toggle('done', i < li && it.dataset.step !== ''); });
    codeBtns.forEach((b) => b.setAttribute('tabindex', +b.dataset.step === n ? '0' : '-1'));
    $('prev').setAttribute('aria-disabled', String(n === 0));
    $('next').textContent = n === N ? 'Change one word' : n === 0 ? 'Walk the first street' : 'Next street';
  }
  const stepTop = (n) => secTop + (n * (sec.offsetHeight - innerHeight)) / (N + 1) + 4;
  function onScroll() {
    const p = (scrollY - secTop) / Math.max(1, sec.offsetHeight - innerHeight);
    show(clamp(Math.floor(p * (N + 1)), 0, N), true);
  }
  const walkTo = (n, focusNext) => {
    scrollTo({ top: stepTop(n), behavior: 'smooth' });
    if (focusNext) $('next').focus({ preventScroll: true });
  };
  addEventListener('scroll', onScroll, { passive: true });
  $('next').addEventListener('click', () => {
    if (step === N) { $('change').scrollIntoView({ behavior: 'smooth' }); $('to').focus({ preventScroll: true }); return; }
    walkTo(step + 1);
  });
  $('prev').addEventListener('click', () => { if (step > 0) walkTo(step - 1); });
  codeBtns.forEach((b, i) => {
    b.addEventListener('click', () => walkTo(+b.dataset.step));
    b.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? codeBtns.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      const t = codeBtns[clamp(to, 0, codeBtns.length - 1)];
      codeBtns.forEach((x) => x.setAttribute('tabindex', x === t ? '0' : '-1'));
      t.focus();
    });
  });
  $('whytog').addEventListener('click', () => {
    const open = card.classList.toggle('whyopen');
    $('whytog').setAttribute('aria-expanded', String(open));
    $('whytog').textContent = open ? 'Less' : 'Why';
  });
  $('walk').addEventListener('click', (e) => { e.preventDefault(); walkTo(0, true); });

  /* ---------- the hero: the route draws itself once; a street starts the walk there ---------- */
  let heroDrawn = false;
  function hero() {
    const svg = $('heroMap'), [W, H] = sizeSvg(svg), sb = svg.getBoundingClientRect();
    svg.classList.remove('ready');
    const cpEl = root.querySelector('.hero .copy');
    cpEl.style.cssText = '';
    const h = rectIn(root.querySelector('.h-hero'), svg), tp = rectIn(root.querySelector('.hero .top'), svg);
    let cp = rectIn(cpEl, svg);
    const strip = parseFloat(getComputedStyle(root).getPropertyValue('--strip')) || 56;
    const nar = innerWidth < 900;
    let rect;
    if (nar) { const t = h.y + h.height + 4; rect = { x: W * 0.02, y: t, w: W * 0.96, h: Math.max(56, cp.y - 4 - t) }; }
    else {
      // the route across the whole width under the headline, the copy seated inside its U under Howard Avenue;
      // where the copy will not fit there (a short screen, the open wall label), the route keeps right of the copy
      const gut = parseFloat(getComputedStyle(root.querySelector('.hero .top')).paddingLeft) || 40;
      const t = h.y + h.height + 10, R = { x: gut, y: t, w: W - gut * 2, h: H - strip - 24 - t };
      const seat = uSeat(fit(ROUTE_BOX, R, 0.04).P, 11 / 2 + 24 * 1.25 + 14, cpEl.offsetWidth);
      const lab = labelBox(), cw = cpEl.offsetWidth, ch = cpEl.offsetHeight;
      const labTop = lab ? lab.top - (sb.top + scrollY) : H; // the hero is seen from the top of the page
      const floor = lab && seat.left < lab.right - sb.left + 12 ? labTop - 14 : H - strip - 14;
      if (seat.w >= cw && seat.top + ch <= floor) {
        cpEl.style.left = seat.left + 'px'; cpEl.style.top = seat.top + 'px'; cpEl.style.bottom = 'auto';
        cp = rectIn(cpEl, svg);
        rect = R;
      } else { const x = cp.x + cp.width + 20; rect = { x, y: t, w: W - gut - x, h: H - strip - 24 - t }; }
    }
    const L = routeLayer(svg, { f: fit(ROUTE_BOX, rect, 0.04), avoid: [h, cp, tp], routeW: nar ? 6 : 11, labelSize: nar ? 12 : 24, start: true, end: true, dot: nar ? 8 : 12, interactive: true, streetW: 1.3 });
    const gs = L.legs.map((lg) => lg.g);
    gs.forEach((g, i) => {
      g.addEventListener('click', () => walkTo(i + 1, true));
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); walkTo(i + 1, true); return; }
        const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? N - 1 : null;
        if (to === null) return;
        e.preventDefault();
        const t = gs[(to + N) % N];
        gs.forEach((x) => x.setAttribute('tabindex', x === t ? '0' : '-1'));
        t.focus();
      });
    });
    if (heroDrawn) { svg.classList.add('ready'); return; }
    heroDrawn = true;
    // once, on arrival: the start corner, then each stretch in turn, then the names; a sequence, so it plays by itself
    L.end.style.opacity = '0';
    L.legs.forEach((lg) => { lg.p.style.transition = 'none'; lg.p.style.strokeDashoffset = String(lg.L + 1); if (lg.label) { lg.label.style.transition = 'none'; lg.label.style.opacity = '0'; } });
    svg.getBoundingClientRect();
    let t = 350;
    L.legs.forEach((lg) => {
      const dur = clamp(lg.L * 1.6, 260, 900);
      lg.p.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(.45,0,.25,1) ${t}ms`;
      lg.p.style.strokeDashoffset = '0';
      if (lg.label) { lg.label.style.transition = `opacity .4s ease ${t + dur * 0.6}ms`; lg.label.style.opacity = '1'; }
      t += dur + 60;
    });
    L.end.style.transition = `opacity .3s ease ${t}ms`; L.end.style.opacity = '1';
    setTimeout(() => svg.classList.add('ready'), t + 300);
  }

  /* ---------- change one word: the real tracer, loaded when the section comes near ---------- */
  const sel = $('to'), REAL = M.legs.at(-1).to, lastFrom = M.legs[N - 1].from;
  let livePromise = null, lastTrace = null;
  const loadLive = () => (livePromise ??= Promise.all([import('./data/live.json'), import('./route-line.mjs')]).then(([w, m]) => ({ L: w.default, buildLine: m.buildLine })));
  const project = ([lo, la]) => [(lo - M.proj.w) * M.proj.k, (M.proj.n - la) * M.proj.m];
  async function retrace(to) {
    const { L, buildLine } = await loadLive();
    const def = { ...L.def, legs: [...L.def.legs.slice(0, -1), { along: L.def.legs.at(-1).along, to }] };
    const t0 = performance.now();
    const r = buildLine(def, L.ways);
    return { coordinates: r.coordinates.map(project), lengthMiles: r.lengthMiles, lastMiles: r.legs.at(-1).lengthMiles, ms: performance.now() - t0, to };
  }
  function sizeSelect() {
    sel.style.fontSize = ''; sel.style.width = '';
    const sizer = $('sizer'), wrap = sel.parentElement;
    const fs0 = parseFloat(getComputedStyle(sel).fontSize);
    sizer.style.fontSize = fs0 + 'px';
    sizer.textContent = sel.options[sel.selectedIndex].text;
    const tw = sizer.getBoundingClientRect().width, room = wrap.clientWidth, chev = parseFloat(getComputedStyle(sel).paddingRight) + 2;
    const fs = Math.max(16, Math.min(fs0, (fs0 * (room - chev)) / Math.max(1, tw)));
    if (fs < fs0) sel.style.fontSize = fs.toFixed(1) + 'px';
    sel.style.width = Math.min(room, (tw * fs) / fs0 + chev) + 'px';
  }
  function drawLive(r) {
    const svg = $('liveMap'), [W, H] = sizeSvg(svg);
    const real = r.to === REAL;
    const box = boxOf([...line, ...r.coordinates]);
    const nar = innerWidth <= 900;
    const strip = parseFloat(getComputedStyle(root).getPropertyValue('--strip')) || 56;
    // on a wide screen the readout sits over the map's foot, so the map keeps above it
    const outTop = nar ? H : $('out').getBoundingClientRect().top - svg.getBoundingClientRect().top - 16;
    const rect = nar ? { x: 0, y: 0, w: W, h: H } : { x: W * 0.04, y: H * 0.07, w: W * 0.92 - 20, h: Math.min(H * 0.86 - strip, outTop - H * 0.07) };
    const f = fit(box, rect, nar ? 0.06 : 0.05), P = f.P;
    streets(svg, f, { stroke: C.street, 'stroke-width': 1.3 });
    if (!real) el('path', { d: pd(line.slice(lastFrom).map(P)), fill: 'none', stroke: C.dim, 'stroke-width': 3, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round' }, svg);
    el('path', { d: pd(r.coordinates.slice(0, lastFrom + 1).map(P)), fill: 'none', stroke: C.route, 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.55 }, svg);
    const tail = el('path', { d: pd(r.coordinates.slice(lastFrom).map(P)), fill: 'none', stroke: C.route, 'stroke-width': 9, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    const L = tail.getTotalLength();
    tail.style.strokeDasharray = `${L} ${L + 2}`; tail.style.strokeDashoffset = String(L + 1); tail.getBoundingClientRect();
    tail.style.transition = 'stroke-dashoffset .8s cubic-bezier(.4,0,.2,1)'; tail.style.strokeDashoffset = '0';
    const [sx, sy] = P(line[0]); el('circle', { cx: sx, cy: sy, r: 9, fill: C.start }, svg);
    const [ex, ey] = P(r.coordinates.at(-1));
    el('circle', { cx: ex, cy: ey, r: 10, fill: C.end }, svg);
    const t = el('text', { x: ex + 14, y: ey + 5, 'text-anchor': 'start', 'font-size': nar ? 12 : 16, fill: C.text, 'paint-order': 'stroke', stroke: C.deep, 'stroke-width': 5, 'stroke-linejoin': 'round' }, svg);
    t.textContent = `${M.legs.at(-1).along.replace(/ Avenue$/, ' Ave')} x ${r.to}`.toUpperCase();
    // the first spot (right, left, below, above) inside the map; shrink to fit as a last resort
    const ok = () => { const b = t.getBBox(); return b.x >= 6 && b.y >= 6 && b.x + b.width <= W - 6 && b.y + b.height <= H - 6; };
    for (const [ax, dx, dy] of [['start', 14, 5], ['end', -14, 5], ['middle', 0, 30], ['middle', 0, -16]]) { t.setAttribute('text-anchor', ax); t.setAttribute('x', ex + dx); t.setAttribute('y', ey + dy); if (ok()) break; }
    if (!ok()) { const b = t.getBBox(); t.setAttribute('font-size', ((parseFloat(t.getAttribute('font-size')) * (W - 16)) / b.width).toFixed(1)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('x', W / 2); }
    $('out').innerHTML = `last stretch: along ${M.legs.at(-1).along} to ${r.to}, ${r.lastMiles.toFixed(2)} miles<br><b>${real ? 'biloxi-main, the route in the repo' : 'Your edit, not a real route'}: ${r.lengthMiles.toFixed(2)} miles</b><br>${r.coordinates.length} points${r.ms !== undefined ? `, traced in ${r.ms.toFixed(1)} ms in your browser` : ''}`;
    $('back').setAttribute('aria-disabled', String(real));
  }
  const realStill = { coordinates: line, lengthMiles: M.lengthMiles, lastMiles: M.legs.at(-1).miles, to: REAL };
  async function live() {
    sizeSelect();
    const to = sel.value;
    if (!lastTrace || lastTrace.to !== to) lastTrace = livePromise || to !== REAL ? await retrace(to) : realStill;
    if (sel.value === to) drawLive(lastTrace);
  }
  sel.addEventListener('change', async () => {
    await live();
    if (innerWidth <= 900) { const t = sel.getBoundingClientRect().top; if (t < 0 || $('out').getBoundingClientRect().bottom > innerHeight - 60) scrollBy({ top: t - 70, behavior: 'smooth' }); }
  });
  $('back').addEventListener('click', () => { if (sel.value === REAL) return; sel.value = REAL; live(); });
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); loadLive().then(() => { lastTrace = null; live(); }); } }, { rootMargin: '900px 0px' }).observe($('change'));

  /* ---------- the signal: the build's own save sequence, replayed ---------- */
  const O = M.offline, scr = [...root.querySelectorAll('.scr')];
  const btn = { visit: $('oVisit'), off: $('oOff'), walk: $('oWalk'), reset: $('oReset') };
  const mapTotal = O.extra.reduce((a, e) => a + e.bytes, 0) / 1e6;
  const M1 = $('m1').textContent, M2 = $('m2').textContent;
  let state = 'fresh', timers = [], mapDone = 0;
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  const scrState = (cls, txt) => scr.forEach((s) => { s.classList.remove('saved', 'open'); if (cls) s.classList.add(cls); s.querySelector('.st').textContent = txt(s); });
  scrState(null, () => 'Not saved');
  const WORDS = { fresh: 'Server on, nothing saved yet.', saving: 'Server on, saving.', saved: 'Server on, everything saved.', off: 'Server stopped; a fresh request fails.',
    walking: 'Server stopped; a fresh request fails. Opening the screens from what the phone saved.', walked: 'Server stopped; a fresh request fails. All six screens opened from what the phone saved.' };
  function set(s) {
    state = s;
    const off = s === 'off' || s === 'walking' || s === 'walked';
    $('srv').textContent = WORDS[s];
    $('srv').parentElement.classList.toggle('off', off);
    btn.visit.setAttribute('aria-disabled', String(s !== 'fresh'));
    btn.visit.classList.toggle('done', s !== 'fresh' && s !== 'saving');
    btn.off.setAttribute('aria-disabled', String(s !== 'saved'));
    btn.off.classList.toggle('done', off);
    btn.walk.setAttribute('aria-disabled', String(s !== 'off'));
    btn.walk.classList.toggle('done', s === 'walked');
    btn.reset.hidden = s === 'fresh' || s === 'saving' || s === 'walking';
  }
  btn.visit.addEventListener('click', () => {
    if (state !== 'fresh') return;
    set('saving');
    $('b1').style.transform = `scaleX(${O.coreKB / O.budgetKB})`;
    $('m1').textContent = `The core: ${O.coreKB} KB gzipped of its ${O.budgetKB} KB budget, saved in one go.`;
    $('f1').textContent = `${O.coreFiles} files: ${O.coreNames.filter((p) => ['index.html', 'app.mjs', 'lib/views.mjs', 'data/parades.json', 'data/routes.json'].includes(p)).join(', ')} and ${O.coreFiles - 5} more`;
    scrState('saved', () => 'Saved');
    O.extra.forEach((e, i) => later(700 + i * 280, () => {
      mapDone += e.bytes / 1e6;
      $('b2').style.transform = `scaleX(${Math.min(1, mapDone / mapTotal)})`;
      $('m2').textContent = `The map, its fonts and the code that draws it: ${mapDone.toFixed(2)} of ${mapTotal.toFixed(2)} MB uncompressed, one file at a time.`;
      $('f2').textContent = `${e.p}  sha256 ${e.h}… checked`;
    }));
    later(700 + O.extra.length * 280 + 200, () => set('saved'));
  });
  btn.off.addEventListener('click', () => { if (state === 'saved') set('off'); });
  btn.walk.addEventListener('click', () => {
    if (state !== 'off') return;
    set('walking');
    scr.forEach((s, i) => later(420 * (i + 1), () => { s.classList.remove('saved'); s.classList.add('open'); s.querySelector('.st').textContent = s.classList.contains('noshot') ? 'Opened offline, no picture' : 'Opened offline'; }));
    later(420 * (scr.length + 1), () => set('walked'));
    if (innerWidth <= 900) { const b = root.querySelector('.screens').getBoundingClientRect(); if (b.bottom > innerHeight - 60) scrollBy({ top: b.bottom - innerHeight + 80, behavior: 'smooth' }); }
  });
  btn.reset.addEventListener('click', () => {
    timers.forEach(clearTimeout); timers = []; mapDone = 0;
    ['b1', 'b2'].forEach((id) => ($(id).style.transform = 'scaleX(0)'));
    $('f1').textContent = ''; $('f2').textContent = ''; $('m1').textContent = M1; $('m2').textContent = M2;
    scrState(null, () => 'Not saved');
    set('fresh');
    btn.visit.focus();
  });
  set('fresh');

  /* ---------- the dates: one bead per parade, on its day ---------- */
  const info = $('info');
  const allBeads = [...root.querySelectorAll('.strand button.bead')];
  function pick(i) {
    const r = M.season[i];
    allBeads.forEach((b) => b.classList.toggle('sel', +b.dataset.i === i));
    const srcs = r.src.map((x) => `${x.name}, ${x.kind}`).join('; ');
    const how = r.status === 'confirmed' ? `Date confirmed: ${srcs}`
      : r.status === 'reported' ? `Expected, marked reported: ${r.note.replace(/\.$/, '')} (${srcs})`
      : 'Expected: worked out from its usual slot, not yet published';
    const when = `${fmtDate(r.date)}${r.time ? ', ' + fmtTime(r.time) + (r.usual ? ' (usual time)' : '') : ''}`;
    const route = M.two.some((p) => p.id === r.id) ? ' It walks the Biloxi route above.' : '';
    info.innerHTML = '';
    const b = document.createElement('b'); b.textContent = r.name;
    info.append(b, `, ${r.city}. ${when}. ${how}.${route}`);
  }
  root.querySelectorAll('.strand').forEach((g) => {
    const bs = [...g.querySelectorAll('button.bead')];
    bs.forEach((b, k) => {
      b.addEventListener('click', () => { pick(+b.dataset.i); bs.forEach((x) => x.setAttribute('tabindex', x === b ? '0' : '-1')); });
      b.addEventListener('keydown', (e) => {
        const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? k + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? k - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : null;
        if (to === null) return;
        e.preventDefault();
        const t = bs[clamp(to, 0, bs.length - 1)];
        bs.forEach((x) => x.setAttribute('tabindex', x === t ? '0' : '-1'));
        t.focus();
      });
    });
  });

  /* ---------- layout, now and on every resize ---------- */
  function all() {
    chrome();
    hero();
    const s = step; step = -1;
    buildParade();
    show(Math.max(0, s), false);
    onScroll();
    live();
  }
  document.fonts.ready.then(all);
  let rt;
  const again = () => { clearTimeout(rt); rt = setTimeout(all, 150); };
  addEventListener('resize', again);
  document.querySelector('details.label')?.addEventListener('toggle', again);
}
