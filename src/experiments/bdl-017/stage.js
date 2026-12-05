/**
 * BDL-017 stage: Mardi Gras Mambo's showcase page, as one mount(). Experiment.astro renders everything a visitor
 * reads; this draws the maps to fit the screen and answers the controls:
 *   - the hero: the route with the parade's striped band part way along it; any street rolls the parade from there
 *   - roll it: scroll, drag or arrow keys move the parade's front along the real line. Each street's sentence shows
 *     large, then is laid onto that street as the band passes; what the line works out lights as the front goes by.
 *     At the end the last street of the sentence is a select: the project's own lib/route-line.mjs traces again
 *   - the signal: lose it, the street map drops away, the route stays, and the real offline screens arrive
 *   - the dates: beads hung from a strand by day; a touch sways it, a tap catches a bead and reads its source
 * Every number comes from data/mambo.json (scripts/lab/port-mambo.mjs). The street map is the page's own
 * <path id="kr-streets">, in metres; each map places it with a transform and keeps its line width.
 * Nothing moves on a clock but two one-off sequences (the hero's first roll, the band re-rolling an edit):
 * the repo publishes no parade speed, so the visitor sets the pace.
 */
import M from './data/mambo.json';

const NS = 'http://www.w3.org/2000/svg';
const C = { street: '#3a2160', nightStreet: '#2b1746', violet: '#9d6bff', green: '#5ccf8a', gold: '#f5c842', red: '#ff8a94', text: '#f6f0e4', dim: '#b3a2d0', ground: '#241038', night: '#130a20' };
const N = M.legs.length;
const line = M.line;
const boxOf = (pts) => pts.reduce((b, [x, y]) => ({ x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) }), { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
const ROUTE_BOX = boxOf(line);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const pd = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
const dayOf = (iso) => new Date(iso + 'T12:00:00Z');
const fmtDate = (iso, o = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) => dayOf(iso).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const fmtTime = (hm) => { if (!hm) return null; const [h, m] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const PHRASES = [`Start at ${M.def.start.street} and ${M.def.start.cross}`, ...M.legs.map((l) => `Along ${l.along} to ${l.to}`)];
const legIx = (name) => M.legs.findIndex((l) => l.along === name);
const NOTES = {
  [legIx('Washington Loop')]: '<b>Locals call this Dr. Martin Luther King Jr. Boulevard.</b> The map data calls it Washington Loop, so the route uses that name and notes it.',
  [legIx('Howard Avenue')]: '<b>Howard Avenue changes name along the way:</b> West Howard, East Howard, Vieux Marche. The route counts them as one street.',
};
let uid = 0;

function el(tag, attrs = {}, parent) {
  const x = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) x.setAttribute(k, v);
  if (parent) parent.appendChild(x);
  return x;
}

/**
 * Fit a box (metres) into a rect of the stage (px). rot turns the map a quarter (east up, the Gulf to the right),
 * which stands the long route upright on a phone. P maps a point, tf places the street map.
 */
function fit(box, r, pad = 0.04, rot = false) {
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  const [w, h] = rot ? [bh, bw] : [bw, bh];
  const s = Math.max(0.01, Math.min((r.w * (1 - pad * 2)) / w, (r.h * (1 - pad * 2)) / h));
  const mx = r.x + r.w / 2, my = r.y + r.h / 2;
  if (!rot) return { s, rot, P: ([x, y]) => [(x - cx) * s + mx, (y - cy) * s + my], tf: `matrix(${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(mx - cx * s).toFixed(2)} ${(my - cy * s).toFixed(2)})` };
  // (x, y) -> (y, -x) about the centre: east goes up, south goes right
  return { s, rot, P: ([x, y]) => [(y - cy) * s + mx, -(x - cx) * s + my], tf: `matrix(0 ${(-s).toFixed(5)} ${s.toFixed(5)} 0 ${(mx - cy * s).toFixed(2)} ${(my + cx * s).toFixed(2)})` };
}
const streets = (parent, f, attrs) => el('use', { href: '#kr-streets', transform: f.tf, fill: 'none', ...attrs }, parent);

/** Points ordered so text set along them reads left to right, or top to bottom. */
function readable(pts) {
  const dx = pts.at(-1)[0] - pts[0][0], dy = pts.at(-1)[1] - pts[0][1];
  return (Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0) ? pts.slice().reverse() : pts;
}
/** Running length along a polyline, one value per point. */
function cum(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
/** The point at length t along a polyline with running lengths c. */
function at(pts, c, t) {
  t = clamp(t, 0, c.at(-1));
  let i = 1; while (i < c.length - 1 && c[i] < t) i++;
  const k = (t - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
}
/** The length along a polyline nearest a screen point. */
function nearest(pts, c, [px, py]) {
  let best = { d: Infinity, t: 0 };
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1;
    const k = clamp(((px - ax) * vx + (py - ay) * vy) / L2, 0, 1), qx = ax + vx * k, qy = ay + vy * k, dd = Math.hypot(px - qx, py - qy);
    if (dd < best.d) best = { d: dd, t: c[i - 1] + (c[i] - c[i - 1]) * k };
  }
  return best;
}

/** The parade's band: purple, green and gold, one inside the other, filled to a length. */
function band(parent, pts, w) {
  const dd = pd(pts), g = el('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round', fill: 'none' }, parent);
  const ps = [[C.violet, w], [C.green, w * 0.62], [C.gold, w * 0.26]].map(([stroke, sw]) => el('path', { d: dd, stroke, 'stroke-width': sw.toFixed(1) }, g));
  const L = cum(pts).at(-1);
  const set = (len) => { for (const p of ps) { p.style.strokeDasharray = `${Math.max(0.01, len).toFixed(1)} ${(L * 2 + 10).toFixed(0)}`; } };
  set(0);
  return { g, set, L };
}

/**
 * The open ground inside the route's U, fitted by P: right of Porter Avenue (and its words), left of Lameuse
 * Street, under Howard Avenue. Returns where a box w wide can sit, { left, top, w }.
 */
function uSeat(P, gap, w) {
  const legPts = (i) => line.slice(M.legs[i].from, M.legs[i].until + 1).map(P);
  const left = Math.max(...legPts(legIx('Porter Avenue')).map((p) => p[0])) + gap, right = Math.min(...legPts(legIx('Lameuse Street')).map((p) => p[0])) - 18;
  const ww = Math.min(w, right - left), pts = line.map(P);
  const ys = pts.filter(([x]) => x >= left - 6 && x <= left + ww + 6).map((p) => p[1]);
  return { left, top: (ys.length ? Math.max(...ys) : 0) + 22, w: ww };
}

export function mount() {
  const root = document.getElementById('kr');
  if (!root) return;
  const $ = (id) => document.getElementById('kr-' + id);
  const sizeSvg = (svg) => { const r = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`); svg.replaceChildren(); return [r.width, r.height, r]; };
  const rectIn = (e, svg) => { const a = e.getBoundingClientRect(), b = svg.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
  const stripH = () => { const p = document.querySelector('details.plate > summary'); return p ? p.getBoundingClientRect().height : 56; };

  /* ---------- copy buttons ---------- */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const src = document.getElementById(b.dataset.copy);
    try { await navigator.clipboard.writeText(src.textContent); b.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(src); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected'; }
    setTimeout(() => (b.textContent = 'Copy'), 1600);
  }));

  /* ================= roll it ================= */
  const sec = $('roll'), stage = $('stage'), svgR = $('rollMap'), phraseEl = $('phrase'), noteEl = $('note');
  const milesEl = $('miles'), editEl = $('edit'), backBtn = $('back'), paceEl = $('pace'), sel = $('to'), selHome = sel.parentElement;
  const PACE = paceEl.textContent;
  // scroll shares: a beat on the start corner, each street by its length (short ones get enough to read), a hold at the end
  const share = [0.07, ...M.legs.map((l) => Math.max(l.miles, 0.14) / M.lengthMiles * 0.76), 0.17];
  const tot = share.reduce((a, b) => a + b, 0), edges = share.reduce((a, s) => [...a, a.at(-1) + s / tot], [0]);
  const milesBefore = M.legs.map((_, i) => M.legs.slice(0, i).reduce((a, l) => a + l.miles, 0));
  let R = null; // the drawn scene
  let edit = null; // { coords (metres), miles, lastMiles, to } once the visitor changes the last street
  let shown = -2, secTop = 0, moved = false;

  const narrow = () => innerWidth <= 720;
  /** Where the scene's scroll stands, 0..1 across the section. */
  const prog = () => clamp((scrollY - secTop) / Math.max(1, sec.offsetHeight - innerHeight), 0, 1);
  const scrollFor = (p) => secTop + p * (sec.offsetHeight - innerHeight) + 2;
  /** The phase at a progress: -1 the start corner, 0..N-1 a street (with t across it), N the end. */
  function phaseAt(p) {
    for (let k = 0; k < edges.length - 1; k++) if (p < edges[k + 1]) return { k: k - 1, t: (p - edges[k]) / (edges[k + 1] - edges[k]) };
    return { k: N, t: 1 };
  }

  function drawRoll() {
    const [W, H] = sizeSvg(svgR);
    const nar = narrow(), rot = nar && H > W * 1.2;
    // the biggest sentence decides where the map starts; the readout where it stops
    phraseEl.style.transform = ''; phraseEl.style.opacity = '';
    let ph = 0;
    const longest = M.options.reduce((a, o) => (o.name.length > a.length ? o.name : a), '');
    for (const t of [...PHRASES, `Along ${M.legs[N - 1].along} to ${longest}`]) { phraseEl.textContent = t; ph = Math.max(ph, phraseEl.getBoundingClientRect().height); }
    const pTop = rectIn(phraseEl, svgR).y;
    // the readout keeps the foot: its miles and one or two short lines (a phone keeps room for the end's words too)
    const roTop = H - stripH() - (nar ? 190 : 104);
    const y0 = pTop + ph + (nar ? 14 : 26), y1 = roTop - (nar ? 8 : 14);
    const rect = { x: W * 0.03, y: y0, w: W * 0.94, h: Math.max(160, y1 - y0) };
    const coords = edit ? edit.coords : line;
    const lastFrom = M.legs[N - 1].from;
    // an edit keeps the scale while its new end still lands on the stage; only a far one zooms out
    let f = fit(ROUTE_BOX, rect, 0.03, rot);
    if (edit && !edit.coords.map(f.P).every(([x, y]) => x > 16 && x < W - 16 && y > 16 && y < H - stripH() - 16)) f = fit(boxOf([...line, ...edit.coords]), rect, 0.03, rot);
    const P = f.P, pts = coords.map(P), c = cum(pts);
    const bw = clamp(f.s * 24, nar ? 10 : 12, nar ? 15 : 20);
    const dense = Array.from({ length: Math.ceil(c.at(-1) / 6) + 1 }, (_, i) => at(pts, c, i * 6));
    streets(svgR, f, { stroke: C.nightStreet, 'stroke-width': 1.2 });
    // what the line works out: boxed-in streets and places to sit, dark until the front passes
    const defs = el('defs', {}, svgR);
    const boxed = M.boxedIn.streets.map((s) => {
      const sp = s.map(P), mid = sp[Math.floor(sp.length / 2)];
      return { e: el('path', { d: pd(sp), fill: 'none', stroke: C.green, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0 }, svgR), at: nearest(pts, c, mid).t, mid };
    }).sort((a, b) => a.at - b.at);
    const boxLab = el('text', { class: 'lab', fill: C.green, 'font-size': nar ? 13 : 15, 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5, opacity: 0 }, svgR);
    boxLab.textContent = 'Boxed in while it rolls (estimate)';
    const places = M.sitDown.map((pl) => {
      const q = P(pl.at), g = el('g', { opacity: 0 }, svgR);
      el('circle', { cx: q[0], cy: q[1], r: 9, fill: C.night, stroke: C.gold, 'stroke-width': 3 }, g);
      const right = rot ? q[0] + 240 > W : q[0] > W / 2;
      const t = el('text', { x: q[0] + (rot ? (right ? -16 : 16) : right ? 10 : -10), y: q[1] + (rot ? 5 : 44), 'text-anchor': right ? 'end' : 'start', class: 'lab', fill: C.gold, 'font-size': nar ? 13 : 15, 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5 }, g);
      t.textContent = `${pl.name}: a place to sit`;
      if (rot) { // a phone: beside the dot, held inside the stage, under it when it has to slide back
        const tl = t.getComputedTextLength(), x = clamp(q[0] + 16, 10, W - tl - 10);
        Object.entries({ x: x.toFixed(1), y: (q[1] + (x < q[0] + 16 ? 28 : 5)).toFixed(1), 'text-anchor': 'start' }).forEach(([k, v]) => t.setAttribute(k, v));
      }
      // step the words down until no part of the route runs through them
      for (let k = 0; k < 4 && !rot; k++) { const b = t.getBBox(); if (!dense.some(([x, y]) => x > b.x - 4 && x < b.x + b.width + 4 && y > b.y - 4 && y < b.y + b.height + 4)) break; t.setAttribute('y', +t.getAttribute('y') + 24); }
      return { g, at: nearest(pts, c, q).t };
    });
    // the route still to come, faint; the real last street dashed under an edit
    el('path', { d: pd(pts), fill: 'none', stroke: '#5a3d8c', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svgR);
    if (edit) el('path', { d: pd(line.slice(lastFrom).map(P)), fill: 'none', stroke: C.dim, 'stroke-width': 3, 'stroke-dasharray': '2 7', 'stroke-linecap': 'round' }, svgR);
    const B = band(svgR, pts, bw);
    // the sentences, laid on their streets: each shows only behind the front
    const legEnds = M.legs.map((l, i) => (i === N - 1 ? pts.length - 1 : l.until));
    const legFrom = M.legs.map((l) => l.from);
    const laid = M.legs.map((l, i) => {
      const lp = pts.slice(legFrom[i], legEnds[i] + 1), Lc = cum(lp), Li = Lc.at(-1);
      const to = i === N - 1 && edit ? edit.to : l.to;
      const words = [`Along ${l.along} to ${to}`, l.along, l.along.replace(/ Street$/, ' St').replace(/ Avenue$/, ' Ave').replace(/ Boulevard$/, ' Blvd')];
      const tid = 'krt' + uid++, mid = 'krk' + uid++;
      // a nearly straight street carries its words on the straight line, so a jog in the data never bunches the letters
      const [a0, a1] = [lp[0], lp.at(-1)], ch = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1;
      const straight = lp.every(([x, y]) => Math.abs((a1[0] - a0[0]) * (a0[1] - y) - (a0[0] - x) * (a1[1] - a0[1])) / ch < 12);
      // a curved one carries them on one smooth arc through its ends and its furthest point, so no corner stacks letters
      let tdp;
      if (straight) tdp = pd(readable([a0, a1]));
      else {
        const far = lp.reduce((b, q) => { const dv = Math.abs((a1[0] - a0[0]) * (a0[1] - q[1]) - (a0[0] - q[0]) * (a1[1] - a0[1])) / ch; return dv > b.dv ? { dv, q } : b; }, { dv: -1, q: lp[0] }).q;
        const [u0, u1] = readable([a0, a1]), mx = (u0[0] + u1[0]) / 2, my = (u0[1] + u1[1]) / 2;
        tdp = `M${u0[0].toFixed(1)} ${u0[1].toFixed(1)}Q${(2 * far[0] - mx).toFixed(1)} ${(2 * far[1] - my).toFixed(1)} ${u1[0].toFixed(1)} ${u1[1].toFixed(1)}`;
      }
      el('path', { id: tid, d: tdp, fill: 'none' }, defs);
      const mask = el('mask', { id: mid, maskUnits: 'userSpaceOnUse' }, defs);
      const mp = el('path', { d: pd(lp), fill: 'none', stroke: '#fff', 'stroke-width': 90, 'stroke-linecap': 'butt' }, mask);
      const g = el('g', { mask: `url(#${mid})` }, svgR);
      let txt = null;
      const fsMax = nar ? 17 : 26;
      for (const w of words) {
        const t = el('text', { 'font-size': fsMax, fill: C.text, 'letter-spacing': '0.04em', dy: -(bw / 2 + 6), 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5, 'stroke-linejoin': 'round' }, g);
        el('textPath', { href: '#' + tid, startOffset: '50%' }, t).textContent = w.toUpperCase();
        const len = t.getComputedTextLength(), fs = fsMax * Math.min(1, (Li * 0.82) / Math.max(1, len));
        if (fs >= 11) { t.setAttribute('font-size', fs.toFixed(1)); txt = t; break; }
        t.remove();
      }
      const setT = (k) => { mp.style.strokeDasharray = `${(Li * clamp(k, 0, 1) + 0.01).toFixed(1)} ${(Li * 2 + 10).toFixed(0)}`; };
      setT(0);
      const m = at(lp, Lc, Li / 2);
      return { setT, txt, from: c[legFrom[i]], len: c[legEnds[i]] - c[legFrom[i]], mid: m };
    });
    const [sx, sy] = pts[0], [ex, ey] = pts.at(-1);
    el('circle', { cx: sx, cy: sy, r: nar ? 8 : 11, fill: C.green }, svgR);
    el('circle', { cx: ex, cy: ey, r: nar ? 8 : 11, fill: C.red }, svgR);
    const head = el('g', {}, svgR);
    el('circle', { r: bw * 0.95, fill: C.night, stroke: C.gold, 'stroke-width': 4 }, head);
    el('circle', { r: bw * 0.42, fill: C.gold }, head);
    // the notes sit in the open ground inside the U on a wide screen
    let notePos = null;
    if (!nar) { const u = uSeat(P, bw / 2 + 40, 380); if (u.w >= 300 && !rot) notePos = u; }
    R = { pts, c, B, laid, boxed, boxLab, places, head, notePos, W, H, rot, f, total: c.at(-1) };
    phraseEl.textContent = '';
    shown = -2;
  }

  /** Put the parade's front at length len (px along the drawn line) and light what it has passed. */
  function front(len) {
    const { B, laid, boxed, boxLab, places, head, pts, c } = R;
    B.set(len);
    const [hx, hy] = at(pts, c, len);
    head.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)})`);
    laid.forEach((lg) => lg.setT((len - lg.from) / Math.max(1, lg.len)));
    let lit = null;
    boxed.forEach((b) => { const on = len >= b.at - 2; b.e.setAttribute('opacity', on ? 0.9 : 0); if (on) lit = b; });
    boxLab.setAttribute('opacity', lit ? 1 : 0);
    if (lit) {
      // beside the street just passed, held inside the stage; pushed under the street when it has to slide back over it
      const len2 = boxLab.getComputedTextLength(), x = clamp(lit.mid[0] + 14, 10, R.W - len2 - 10);
      boxLab.setAttribute('x', x.toFixed(1)); boxLab.setAttribute('y', (lit.mid[1] + (x < lit.mid[0] + 14 ? 26 : 5)).toFixed(1));
    }
    places.forEach((p) => p.g.setAttribute('opacity', len >= p.at - 2 ? 1 : 0));
  }

  /** The big sentence over the scene for phase k; at the end its last street is the select. */
  function setPhrase(k) {
    if (k === shown) return;
    shown = k;
    if (sel.parentElement !== selHome) selHome.appendChild(sel);
    if (k === N) {
      const l = M.legs[N - 1];
      phraseEl.replaceChildren(`Along ${l.along} to `, sel);
      sizeSelect();
    } else phraseEl.textContent = PHRASES[k + 1];
    noteEl.hidden = true; paceEl.textContent = moved ? '' : PACE;
    if (NOTES[k]) {
      if (R.notePos) { noteEl.innerHTML = NOTES[k]; noteEl.style.left = R.notePos.left + 'px'; noteEl.style.top = R.notePos.top + 'px'; noteEl.hidden = false; }
      else paceEl.innerHTML = NOTES[k];
    }
  }
  function sizeSelect() {
    sel.style.width = '';
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit;text-transform:uppercase';
    probe.textContent = sel.options[sel.selectedIndex].text;
    phraseEl.appendChild(probe);
    const w = probe.offsetWidth; probe.remove(); // layout width: the sentence may still carry a scale from its flow
    const fs = parseFloat(getComputedStyle(phraseEl).fontSize), room = phraseEl.clientWidth, need = w + fs * 1.4;
    // a long street name shrinks to the line rather than clipping
    sel.style.setProperty('--fs', need > room ? (room / need).toFixed(3) + 'em' : '1em');
    sel.style.width = Math.min(room, need) + 'px';
  }

  function render() {
    if (!R) return;
    const p = prog(), { k, t } = phaseAt(p);
    const l = M.legs[clamp(k, 0, N - 1)];
    let len = 0, mi = 0;
    if (k >= 0 && k < N) { const lg = R.laid[k]; len = lg.from + lg.len * t; mi = milesBefore[k] + l.miles * t; }
    else if (k === N) { len = R.total; mi = edit ? edit.miles : M.lengthMiles; }
    if (!rerolling) front(len);
    setPhrase(k);
    // the sentence flows onto its street: large at first, then it shrinks toward the street's middle and goes
    let o = 1, tf = '';
    if (k >= 0 && k < N - 1) {
      const e = ease(clamp((t - 0.38) / 0.5, 0, 1)), m = R.laid[k].mid;
      const dx = m[0] - phraseEl.offsetLeft - phraseEl.offsetWidth * 0.2, dy = m[1] - phraseEl.offsetTop - phraseEl.offsetHeight * 0.2;
      o = 1 - e; tf = `translate(${(dx * e).toFixed(1)}px,${(dy * e).toFixed(1)}px) scale(${(1 - 0.6 * e).toFixed(3)})`;
    }
    phraseEl.style.opacity = o.toFixed(3); phraseEl.style.transform = tf;
    const total = edit ? edit.miles : M.lengthMiles;
    if (k === N) {
      const short = !R.notePos;
      milesEl.textContent = edit ? `Your edit, not a real route: ${edit.miles.toFixed(2)} miles` : short ? `The real route: ${M.lengthMiles.toFixed(2)} miles.` : `The real route: ${M.lengthMiles.toFixed(2)} miles, seven streets, one sentence.`;
      editEl.hidden = false;
      const home = R.notePos ? noteEl : stage.querySelector('.readout');
      if (R.notePos) { noteEl.hidden = false; Object.assign(noteEl.style, { left: R.notePos.left + 'px', top: R.notePos.top + 'px' }); noteEl.replaceChildren(editEl, backBtn); }
      else if (editEl.parentElement !== home) home.insertBefore(editEl, paceEl), home.insertBefore(backBtn, paceEl);
      editEl.innerHTML = edit ? (short ? "Unreviewed: it can't know one-way streets or this year's changes." : "It can't know about one-way streets or this year's changes, so a new route stays unreviewed until someone who knows it checks.")
        : short ? "<b>Change the last street</b> above, and the project's code redraws it." : "<b>Change the last street</b> in the sentence above, and the project's own code draws the route again, here in your browser.";
      backBtn.hidden = !edit;
    } else {
      milesEl.textContent = `${mi.toFixed(2)} of ${total.toFixed(2)} miles`;
      editEl.hidden = true; backBtn.hidden = true;
      const ro = stage.querySelector('.readout');
      if (editEl.parentElement !== ro) { ro.insertBefore(editEl, paceEl); ro.insertBefore(backBtn, paceEl); }
      if (!noteEl.childNodes.length || !NOTES[k]) noteEl.hidden = true;
    }
    svgR.setAttribute('aria-valuenow', mi.toFixed(2));
    svgR.setAttribute('aria-valuetext', k < 0 ? `At the start, ${M.def.start.street} and ${M.def.start.cross}` : k >= N ? `The end, ${mi.toFixed(2)} miles` : `${mi.toFixed(2)} of ${total.toFixed(2)} miles, along ${l.along}`);
  }
  let raf = 0;
  const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  addEventListener('scroll', () => { if (!moved && prog() > 0.02 && prog() < 0.99) { moved = true; if (shown >= -1 && !NOTES[shown]) paceEl.textContent = ''; } queue(); }, { passive: true });

  // drag the parade: the front follows the pointer along the line (the page scroll moves with it)
  let drag = null;
  const lenToP = (len) => {
    const { laid } = R;
    for (let k = 0; k < N; k++) { const lg = laid[k]; if (len <= lg.from + lg.len || k === N - 1) return edges[k + 1] + (edges[k + 2] - edges[k + 1]) * clamp((len - lg.from) / Math.max(1, lg.len), 0, 1); }
    return edges[1];
  };
  svgR.addEventListener('pointerdown', (e) => {
    if (!R) return;
    const s = svgR.getBoundingClientRect(), n = nearest(R.pts, R.c, [e.clientX - s.left, e.clientY - s.top]);
    if (n.d > 60) return;
    drag = { id: e.pointerId }; svgR.setPointerCapture(e.pointerId); svgR.classList.add('dragging');
    scrollTo({ top: scrollFor(lenToP(n.t)), behavior: 'instant' });
  });
  svgR.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const s = svgR.getBoundingClientRect(), n = nearest(R.pts, R.c, [e.clientX - s.left, e.clientY - s.top]);
    scrollTo({ top: scrollFor(lenToP(n.t)), behavior: 'instant' });
  });
  const endDrag = () => { drag = null; svgR.classList.remove('dragging'); };
  svgR.addEventListener('pointerup', endDrag); svgR.addEventListener('pointercancel', endDrag);
  // arrow keys: a street at a time
  const goPhase = (k, smooth = true) => scrollTo({ top: scrollFor(edges[clamp(k + 1, 0, N + 1)] + 0.004), behavior: smooth ? 'smooth' : 'instant' });
  svgR.addEventListener('keydown', (e) => {
    const { k } = phaseAt(prog());
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? k + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? k - 1 : e.key === 'Home' ? -1 : e.key === 'End' ? N : null;
    if (to === null) return;
    e.preventDefault();
    goPhase(clamp(to, -1, N));
  });

  /* ---------- change the last street: the project's tracer, in the browser ---------- */
  const REAL = M.legs.at(-1).to;
  let livePromise = null;
  const loadLive = () => (livePromise ??= Promise.all([import('./data/live.json'), import('./route-line.mjs')]).then(([w, m]) => ({ L: w.default, buildLine: m.buildLine })));
  const project = ([lo, la]) => [(lo - M.proj.w) * M.proj.k, (M.proj.n - la) * M.proj.m];
  let rerolling = false;
  async function retrace(to) {
    if (to === REAL) { edit = null; drawRoll(); render(); return; }
    const { L, buildLine } = await loadLive();
    const def = { ...L.def, legs: [...L.def.legs.slice(0, -1), { along: L.def.legs.at(-1).along, to }] };
    const r = buildLine(def, L.ways);
    if (sel.value !== to) return;
    edit = { coords: r.coordinates.map(project), miles: r.lengthMiles, to };
    drawRoll(); render();
    // the band rolls the new last street, once
    const lg = R.laid[N - 1], t0 = performance.now();
    rerolling = true;
    const step = (now) => {
      const k = clamp((now - t0) / 900, 0, 1);
      front(lg.from + lg.len * ease(k));
      if (k < 1) requestAnimationFrame(step); else { rerolling = false; render(); }
    };
    requestAnimationFrame(step);
  }
  sel.addEventListener('change', () => { sizeSelect(); retrace(sel.value); });
  backBtn.addEventListener('click', () => { sel.value = REAL; sizeSelect(); retrace(REAL); });
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); loadLive(); } }, { rootMargin: '600px 0px' }).observe(sec);

  /* ================= the hero ================= */
  let heroDrawn = false, heroLen = 0, heroAnim = 0;
  function hero() {
    const svg = $('heroMap'), [W, H, sb] = sizeSvg(svg);
    const cpEl = root.querySelector('.hero .copy');
    cpEl.style.cssText = '';
    const h = rectIn(root.querySelector('.h-hero'), svg);
    const strip = stripH(), nar = innerWidth < 900;
    let cp = rectIn(cpEl, svg), rect;
    const gut = parseFloat(getComputedStyle(root.querySelector('.hero .top')).paddingRight) || 40;
    if (nar) { const t = h.y + h.h + 6; rect = { x: W * 0.03, y: t, w: W * 0.94, h: Math.max(56, cp.y - 6 - t) }; }
    else {
      // the route across the width under the headline, the words seated inside its U under Howard Avenue
      const t = h.y + h.h + 12, Rr = { x: Math.min(gut, W * 0.06), y: t, w: W - Math.min(gut, W * 0.06) * 2, h: H - strip - 24 - t };
      const u = uSeat(fit(ROUTE_BOX, Rr, 0.04).P, 52, cpEl.offsetWidth);
      if (u.w >= cpEl.offsetWidth && u.top + cpEl.offsetHeight <= H - strip - 14) {
        Object.assign(cpEl.style, { left: u.left + 'px', top: u.top + 'px', bottom: 'auto' });
        cp = rectIn(cpEl, svg); rect = Rr;
      } else { const x = cp.x + cp.w + 24; rect = { x, y: t, w: W - gut - x, h: H - strip - 24 - t }; }
    }
    void sb;
    const f = fit(ROUTE_BOX, rect, 0.04), P = f.P, pts = line.map(P), c = cum(pts);
    streets(svg, f, { stroke: C.street, 'stroke-width': 1.3 });
    el('path', { d: pd(pts), fill: 'none', stroke: '#6a4a9c', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    const bw = nar ? 12 : clamp(f.s * 26, 14, 22);
    const B = band(svg, pts, bw);
    el('circle', { cx: pts[0][0], cy: pts[0][1], r: nar ? 8 : 12, fill: C.green }, svg);
    el('circle', { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: nar ? 8 : 12, fill: C.red }, svg);
    const head = el('g', {}, svg);
    el('circle', { r: bw * 0.95, fill: C.ground, stroke: C.gold, 'stroke-width': 4 }, head);
    el('circle', { r: bw * 0.42, fill: C.gold }, head);
    const put = (len) => { heroLen = len; B.set(len); const [x, y] = at(pts, c, len); head.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); };
    const glide = (to, ms) => {
      cancelAnimationFrame(heroAnim);
      const from = heroLen, t0 = performance.now();
      const step = (now) => { const k = clamp((now - t0) / ms, 0, 1); put(from + (to - from) * ease(k)); if (k < 1) heroAnim = requestAnimationFrame(step); };
      heroAnim = requestAnimationFrame(step);
    };
    // the streets: each a control that rolls the parade from there; pointing at one moves the band to it
    const legs = M.legs.map((l, i) => {
      const lp = pts.slice(l.from, l.until + 1), dd = pd(lp);
      const g = el('g', { class: 'leg', role: 'button', tabindex: i === 0 ? 0 : -1, 'aria-label': `Roll the parade from ${l.along}, toward ${l.to}` }, svg);
      el('path', { class: 'halo', d: dd, fill: 'none', stroke: C.text, 'stroke-width': bw + 10, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
      el('path', { class: 'hit', d: dd, 'stroke-width': Math.max(44, bw + 20), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
      const go = () => goPhase(i);
      g.addEventListener('click', go);
      g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && heroDrawn) glide(c[l.until], 500); });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); return; }
        const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : null;
        if (to === null) return;
        e.preventDefault();
        const t = legs[(to + N) % N];
        legs.forEach((x) => x.setAttribute('tabindex', x === t ? '0' : '-1'));
        t.focus(); glide(c[M.legs[(to + N) % N].until], 400);
      });
      return g;
    });
    // the parade has already rolled part way when the page opens
    const rest = c[M.legs[legIx('Washington Loop')].until];
    if (heroDrawn) { put(rest); return; }
    heroDrawn = true; heroLen = 0; put(0);
    setTimeout(() => glide(rest, 1800), 300);
  }

  /* ================= the signal ================= */
  const sig = $('signal'), screens = $('screens'), lose = $('lose');
  let lost = false;
  function mini() {
    const svg = $('mini'), [W, H] = sizeSvg(svg);
    const f = fit(ROUTE_BOX, { x: 0, y: 0, w: W, h: H }, 0.06), pts = line.map(f.P);
    const g = el('g', { class: 'streets' }, svg);
    streets(g, f, { stroke: '#6a4a9c', 'stroke-width': 1.3 });
    const B = band(svg, pts, clamp(f.s * 12, 8, 16)); B.set(B.L + 1);
    for (const i of [0, legIx('Howard Avenue')]) {
      const l = M.legs[i], lp = readable(line.slice(l.from, l.until + 1).map(f.P)), id = 'krm' + uid++;
      el('path', { id, d: pd(lp), fill: 'none' }, svg);
      const t = el('text', { 'font-size': 15, fill: C.text, dy: -14, 'text-anchor': 'middle', 'letter-spacing': '0.04em', 'paint-order': 'stroke', stroke: '#07030d', 'stroke-width': 4 }, svg);
      el('textPath', { href: '#' + id, startOffset: '50%' }, t).textContent = l.along.toUpperCase();
    }
  }
  const arrive = () => screens.classList.add('arrived');
  lose.addEventListener('click', () => {
    lost = !lost;
    const bars = [...sig.querySelectorAll('.bars i')].reverse();
    if (lost) {
      bars.forEach((b, i) => setTimeout(() => b.classList.add('gone'), i * 220));
      setTimeout(() => { sig.classList.add('dark'); $('sig').innerHTML = 'No signal. <em>The route and every screen still open.</em>'; }, 900);
      setTimeout(arrive, 1500);
      lose.textContent = 'Bring the signal back';
    } else {
      bars.forEach((b) => b.classList.remove('gone'));
      sig.classList.remove('dark'); $('sig').innerHTML = 'Signal on <em>(a demonstration)</em>';
      lose.textContent = 'Lose the signal';
    }
  });
  // the screens also arrive if the visitor scrolls on to them without pressing
  new IntersectionObserver((es, io) => { if (es.some((e) => e.intersectionRatio > 0.4)) { io.disconnect(); setTimeout(arrive, lost ? 0 : 900); } }, { threshold: [0.4] }).observe(screens);

  /* ================= the dates: beads on a strand ================= */
  const strand = $('strand'), cord = $('cord'), hooks = [...strand.querySelectorAll('.hook')], info = $('catch');
  const allBeads = [...strand.querySelectorAll('button.bead')];
  const sway = hooks.map(() => ({ a: 0, v: 0 }));
  let swaying = 0;
  const cordY = (x) => 34 + 64 * (1 - (2 * x - 1) ** 2);
  function drawCord() {
    const W = strand.clientWidth;
    cord.setAttribute('viewBox', `0 0 ${W} 120`); cord.replaceChildren();
    const pts = Array.from({ length: 41 }, (_, i) => [(i / 40) * W, cordY(i / 40)]);
    const dd = pd(pts);
    [[C.violet, 0], [C.green, 7], [C.gold, 14]].forEach(([stroke, off]) => el('path', { d: dd, fill: 'none', stroke, 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-dasharray': '0 21', 'stroke-dashoffset': -off }, cord));
    hooks.forEach((h, k) => h.style.setProperty('--y', (cordY((k + 0.5) / hooks.length) + 2).toFixed(1) + 'px'));
  }
  function swayStep() {
    let live = false;
    sway.forEach((s, k) => { s.v += -0.06 * s.a - 0.09 * s.v; s.a += s.v; if (Math.abs(s.a) > 0.05 || Math.abs(s.v) > 0.05) live = true; else { s.a = 0; s.v = 0; } hooks[k].style.setProperty('--sway', s.a.toFixed(2) + 'deg'); });
    swaying = live ? requestAnimationFrame(swayStep) : 0;
  }
  let lastX = null;
  strand.addEventListener('pointermove', (e) => {
    const r = strand.getBoundingClientRect(), x = e.clientX - r.left, vx = lastX === null ? 0 : x - lastX;
    lastX = x;
    hooks.forEach((_, k) => { const hx = ((k + 0.5) / hooks.length) * r.width, near = Math.max(0, 1 - Math.abs(hx - x) / 140); sway[k].v += clamp(-vx * 0.05 * near, -2, 2); });
    if (!swaying) swaying = requestAnimationFrame(swayStep);
  });
  strand.addEventListener('pointerleave', () => { lastX = null; });
  function pick(i, b) {
    const r = M.season[i];
    allBeads.forEach((x) => x.classList.toggle('sel', +x.dataset.i === i));
    const srcs = r.src.map((x) => x.name).join(', ');
    const when = `${fmtDate(r.date)}${r.time ? ', ' + fmtTime(r.time) + (r.usual ? ' (its usual time)' : '') : ''}`;
    const how = r.status === 'confirmed' ? `Confirmed on the organiser's or city's own page: ${srcs}.`
      : r.status === 'reported' ? `Expected: a source gives the date, not yet confirmed (${srcs}).`
      : 'Expected: worked out from its usual day. Nothing is published for 2027 yet.';
    info.replaceChildren();
    const h = document.createElement('h3'); h.textContent = r.name;
    const p1 = document.createElement('p'); p1.textContent = `${r.city}. ${when}.`;
    const p2 = document.createElement('p'); p2.textContent = how;
    info.append(h, p1, p2);
    if (M.two.some((p) => p.id === r.id)) { const p3 = document.createElement('p'); p3.className = 'route'; p3.textContent = 'It walks the Biloxi route you rolled above.'; info.append(p3); }
    info.classList.remove('drop'); void info.offsetWidth; info.classList.add('drop');
    const k = hooks.indexOf(b.closest('.hook'));
    if (k >= 0) { sway[k].v += 3; if (!swaying) swaying = requestAnimationFrame(swayStep); }
  }
  allBeads.forEach((b, k) => {
    b.addEventListener('click', () => { pick(+b.dataset.i, b); allBeads.forEach((x) => x.setAttribute('tabindex', x === b ? '0' : '-1')); });
    b.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? k + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? k - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? allBeads.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      const t = allBeads[clamp(to, 0, allBeads.length - 1)];
      allBeads.forEach((x) => x.setAttribute('tabindex', x === t ? '0' : '-1'));
      t.focus();
    });
  });

  /* ---------- layout, now and on every resize ---------- */
  function all() {
    root.style.setProperty('--strip', stripH() + 'px');
    hero();
    secTop = sec.getBoundingClientRect().top + scrollY;
    drawRoll();
    render();
    mini();
    drawCord();
  }
  $('go').addEventListener('click', (e) => { e.preventDefault(); goPhase(-1); svgR.focus({ preventScroll: true }); });
  document.fonts.ready.then(all);
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(all, 150); });
}
