/**
 * BDL-017 stage: Mardi Gras Mambo's showcase page, as one mount(). Experiment.astro renders everything a visitor
 * reads; this draws the two maps to fit the screen and answers the controls:
 *   - roll: the parade's front rolls along Biloxi's real line, once on its own when the map first comes into view
 *     (or from the hero's button), then only when the visitor plays, drags the float, drags the bar, presses the
 *     arrow keys or picks a line of the JSON. The line of the JSON for the street being rolled lights up. The last
 *     street is a select from the start: the project's own lib/route-line.mjs traces the new end in the browser
 *   - layers: what the line works out, switched on one by one the first time the map comes into view; each chip
 *     switches its layer and says what it is
 *   - signal: the switch kills both phones' bars; a drawn ordinary page fails while the app opens each of its five
 *     screens in turn from the captures taken with the network off, ticking each one off
 *   - bingo: the app's nine throws; three in a row is a bingo
 *   - dates: a day of the calendar shows its parades and where each date came from
 * Every number comes from data/mambo.json (scripts/lab/port-mambo.mjs). The street map is the page's own
 * <path id="kr-streets">, in metres; each map places it with a transform and keeps its line width.
 */
import M from './data/mambo.json';

const NS = 'http://www.w3.org/2000/svg';
const C = { street: '#3a2160', nightStreet: '#33204f', violet: '#9d6bff', green: '#5ccf8a', gold: '#f5c842', red: '#ff7a85', text: '#f6f0e4', dim: '#b6a5d3', night: '#140a22', lay: '#1a0c2b', orange: '#f0915a', blue: '#6fb6ff', lot: '#2f86c4' };
const N = M.legs.length;
const line = M.line;
const boxOf = (pts) => pts.reduce((b, [x, y]) => ({ x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) }), { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
const ROUTE_BOX = boxOf(line);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const pd = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
const abbr = (s) => s.replace(/ Street$/, ' St').replace(/ Avenue$/, ' Ave').replace(/ Boulevard$/, ' Blvd');
const legIx = (name) => M.legs.findIndex((l) => l.along === name);
const NOTES = {
  [legIx('Washington Loop')]: 'The open map data calls Dr. Martin Luther King Jr. Boulevard "Washington Loop", so the route does too.',
  [legIx('Howard Avenue')]: 'Howard Avenue changes name along the way. The route counts it as one street.',
};
let uid = 0;

function el(tag, attrs = {}, parent) {
  const x = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) x.setAttribute(k, v);
  if (parent) parent.appendChild(x);
  return x;
}
/** Fit a box (metres) into a rect (px): P maps a point, tf places the street map. */
function fit(box, r, pad = 0.04) {
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  const s = Math.max(0.01, Math.min((r.w * (1 - pad * 2)) / bw, (r.h * (1 - pad * 2)) / bh));
  const mx = r.x + r.w / 2, my = r.y + r.h / 2;
  return { s, P: ([x, y]) => [(x - cx) * s + mx, (y - cy) * s + my], Q: ([sx, sy]) => [(sx - mx) / s + cx, (sy - my) / s + cy], tf: `matrix(${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(mx - cx * s).toFixed(2)} ${(my - cy * s).toFixed(2)})` };
}
const streets = (parent, f, attrs) => el('use', { href: '#kr-streets', transform: f.tf, fill: 'none', ...attrs }, parent);
function readable(pts) {
  const dx = pts.at(-1)[0] - pts[0][0], dy = pts.at(-1)[1] - pts[0][1];
  return (Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0) ? pts.slice().reverse() : pts;
}
function cum(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
function at(pts, c, t) {
  t = clamp(t, 0, c.at(-1));
  let i = 1; while (i < c.length - 1 && c[i] < t) i++;
  const k = (t - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
}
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
  const set = (len) => { for (const p of ps) p.style.strokeDasharray = `${Math.max(0.01, len).toFixed(1)} ${(L * 2 + 10).toFixed(0)}`; };
  set(L + 1);
  return { g, set, L };
}
/** A flag at a route end: a dot, a word, and the corner under it, set off the end of the route (away = a unit
 *  vector pointing away from the line), kept inside the map. */
function flag(svg, [x, y], { word, corner, color, away, W, H, small, avoid = [] }) {
  const g = el('g', {}, svg);
  el('circle', { cx: x, cy: y, r: small ? 7 : 9, fill: color, stroke: C.night, 'stroke-width': 3 }, g);
  const t1 = el('text', { 'font-size': small ? 11.5 : 13, 'letter-spacing': '0.14em', fill: color, 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5, 'stroke-linejoin': 'round' }, g);
  t1.textContent = word;
  const t2 = el('text', { 'font-size': small ? 12 : 14, fill: C.text, 'font-weight': 600, 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5, 'stroke-linejoin': 'round' }, g);
  t2.textContent = corner;
  if (!corner) t2.remove();
  const w = Math.max(t1.getComputedTextLength(), corner ? t2.getComputedTextLength() : 0), lh = corner ? (small ? 14 : 16) : 0, gap = small ? 14 : 18;
  // the side away from the line first, then the other three; the first whose words clear every icon in `avoid`
  // ([x, y, radius] each) wins
  const vert = Math.abs(away[1]) >= Math.abs(away[0]);
  const sides = vert ? [away[1] < 0 ? 'up' : 'down', away[0] < 0 ? 'left' : 'right', away[0] < 0 ? 'right' : 'left', away[1] < 0 ? 'down' : 'up']
    : [away[0] < 0 ? 'left' : 'right', away[1] < 0 ? 'up' : 'down', away[1] < 0 ? 'down' : 'up', away[0] < 0 ? 'right' : 'left'];
  const place = (s) => {
    let lx, ly; // left edge, first baseline
    if (s === 'up' || s === 'down') { lx = x - w / 2; ly = s === 'up' ? y - gap - lh : y + gap + 9; }
    else { lx = s === 'left' ? x - gap - w : x + gap; ly = y - 3 + (corner ? 0 : 4); }
    lx = clamp(lx, 8, W - w - 8); ly = clamp(ly, 14, H - lh - 6);
    return [lx, ly];
  };
  const hits = ([lx, ly]) => avoid.some(([ax, ay, ar]) => ax + ar > lx - 3 && ax - ar < lx + w + 3 && ay + ar > ly - 12 && ay - ar < ly + lh + 4);
  const [lx, ly] = place(sides.find((s) => !hits(place(s))) ?? sides[0]);
  for (const [t, yy] of corner ? [[t1, ly], [t2, ly + lh]] : [[t1, ly]]) { t.setAttribute('x', lx.toFixed(1)); t.setAttribute('y', yy.toFixed(1)); }
  return g;
}
/** A unit vector from point b toward point a. */
const away = (a, b) => { const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };

export function mount() {
  const root = document.getElementById('kr');
  if (!root) return;
  const $ = (id) => document.getElementById('kr-' + id);
  const sizeSvg = (svg) => { const r = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`); svg.replaceChildren(); return [r.width, r.height]; };
  const narrow = () => innerWidth <= 620;
  const stacked = () => innerWidth <= 900; // one column: the roll's map is held at the top, the calendar stacks

  /* ---------- copy buttons ---------- */
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const src = document.getElementById(b.dataset.copy);
    try { await navigator.clipboard.writeText(src.textContent); b.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(src); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected'; }
    setTimeout(() => (b.textContent = 'Copy'), 1600);
  }));

  /* ---------- the Lab's back pill never rides over the page ---------- */
  // It steps aside while reading down. On the way up it comes back only where nothing of the page sits under it
  // (a heading, a map, a card): the gaps between sections and the top of the page. Keyboard focus always shows it.
  const hatch = document.querySelector('.hatch');
  const OPEN = new Set(['SECTION', 'MAIN', 'BODY', 'HTML']);
  const openSpace = (e) => !root.contains(e) || e === root || OPEN.has(e.tagName) || e.matches('.wrap,.roll-grid,.lay-grid,.sig-grid,.cal-grid,.bento,.hero-in,.hero-copy,.roll-head,.sig-copy,.sig-phone,.lay-side,.duo,.beadline');
  const clear = () => {
    if (!hatch) return true;
    const r = hatch.getBoundingClientRect(), h = r.height || 34, x0 = r.left, x1 = r.left + (r.width || 140) + 12, y0 = 8, y1 = 8 + h + 14;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) {
      const x = x0 + ((x1 - x0) * i) / 4, y = y0 + ((y1 - y0) * j) / 2;
      const e = document.elementsFromPoint(x, y).find((n) => n !== hatch && !hatch.contains(n));
      if (e && !openSpace(e)) return false;
    }
    return true;
  };
  let lastY = scrollY, down = false, pillRaf = 0;
  const pill = () => { pillRaf = 0; document.documentElement.classList.toggle('kr-down', scrollY > 120 && (down || !clear())); };
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - lastY) > 6) { down = y > lastY; lastY = y; }
    if (!pillRaf) pillRaf = requestAnimationFrame(pill);
  }, { passive: true });

  /* ================= roll ================= */
  const svgR = $('rollMap'), stage = $('stage'), playB = $('play'), bar = $('bar'), fillEl = $('fill'), knob = $('knob'), miEl = $('mi');
  const stepEl = $('step'), nowEl = $('now'), noteEl = $('note'), sel = $('to'), tryEl = $('try'), editedEl = $('edited'), editMsg = $('editmsg'), backB = $('back'), lastLen = $('lastlen');
  const rows = [...root.querySelectorAll('#kr-json li[data-k]')];
  const segs = [...bar.querySelectorAll('.track i')];
  let R = null;       // the drawn scene
  let edit = null;    // { coords (metres), miles, legMiles, to } once the visitor changes the last street
  let pos = 0;        // where the front is: leg k (0..N-1) and f (0..1) as k + f, 0..N
  let playing = false, raf = 0, glideRaf = 0, autoplayed = false, touched = false, drag = null, aim = null;
  const legMiles = (k) => (k === N - 1 && edit ? edit.legMiles : M.legs[k].miles);
  const totalMiles = () => (edit ? edit.miles : M.lengthMiles);
  const milesAt = (p) => { let m = 0; for (let k = 0; k < N; k++) { const f = clamp(p - k, 0, 1); m += legMiles(k) * f; } return m; };

  function drawRoll() {
    const [W, H] = sizeSvg(svgR);
    const small = W < 520;
    const coords = edit ? edit.coords : line;
    const padT = small ? 46 : 62, padB = small ? 50 : 66;
    const rect = { x: 14, y: padT, w: W - 28, h: Math.max(80, H - padT - padB) };
    // an edit keeps the real route's framing while its new end still lands on the map; only a far one zooms out
    let f = fit(ROUTE_BOX, rect, 0.02);
    if (edit && !edit.coords.map(f.P).every(([x, y]) => x > 12 && x < W - 12 && y > 34 && y < H - 30)) f = fit(boxOf([...line, ...edit.coords]), rect, 0.02);
    const P = f.P, pts = coords.map(P), c = cum(pts);
    const bw = clamp(f.s * 26, small ? 9 : 12, small ? 13 : 19);
    streets(svgR, f, { stroke: C.nightStreet, 'stroke-width': 1.2 });
    const defs = el('defs', {}, svgR);
    // the route still to come, faint; under an edit, the real last street dotted
    el('path', { d: pd(pts), fill: 'none', stroke: '#5b3d8f', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': '1 7' }, svgR);
    if (edit) el('path', { d: pd(line.slice(M.legs[N - 1].from).map(P)), fill: 'none', stroke: C.dim, 'stroke-width': 2.5, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round', opacity: 0.8 }, svgR);
    const B = band(svgR, pts, bw);
    // where each leg starts and ends along the drawn line
    const from = M.legs.map((l) => c[l.from]);
    const to = M.legs.map((l, i) => (i === N - 1 ? c.at(-1) : c[l.until]));
    // the street being rolled, named along itself (one at a time, so nothing collides)
    const labels = M.legs.map((l, i) => {
      const lp = pts.slice(l.from, (i === N - 1 ? pts.length - 1 : l.until) + 1);
      const Li = cum(lp).at(-1);
      const [a0, a1] = [lp[0], lp.at(-1)], ch = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1;
      const straight = lp.every(([x, y]) => Math.abs((a1[0] - a0[0]) * (a0[1] - y) - (a0[0] - x) * (a1[1] - a0[1])) / ch < 12);
      let tdp;
      if (straight) tdp = pd(readable([a0, a1]));
      else {
        const far = lp.reduce((b, q) => { const dv = Math.abs((a1[0] - a0[0]) * (a0[1] - q[1]) - (a0[0] - q[0]) * (a1[1] - a0[1])) / ch; return dv > b.dv ? { dv, q } : b; }, { dv: -1, q: lp[0] }).q;
        const [u0, u1] = readable([a0, a1]), mx = (u0[0] + u1[0]) / 2, my = (u0[1] + u1[1]) / 2;
        tdp = `M${u0[0].toFixed(1)} ${u0[1].toFixed(1)}Q${(2 * far[0] - mx).toFixed(1)} ${(2 * far[1] - my).toFixed(1)} ${u1[0].toFixed(1)} ${u1[1].toFixed(1)}`;
      }
      const id = 'krt' + uid++;
      el('path', { id, d: tdp, fill: 'none' }, defs);
      const name = i === N - 1 && edit ? l.along : l.along;
      for (const [w, fs] of [[name, small ? 13 : 16], [abbr(name), small ? 12 : 14]]) {
        const t = el('text', { 'font-size': fs, fill: C.text, 'letter-spacing': '0.08em', dy: -(bw / 2 + 7), 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: C.night, 'stroke-width': 5, 'stroke-linejoin': 'round', opacity: 0, class: 'stl' }, svgR);
        el('textPath', { href: '#' + id, startOffset: '50%' }, t).textContent = w.toUpperCase();
        if (t.getComputedTextLength() <= Li * 0.92) return t;
        t.remove();
      }
      return null;
    });
    const endTo = edit ? edit.to : M.legs[N - 1].to;
    const ahead = (i, d) => pts[clamp(i + d * 6, 0, pts.length - 1)];
    flag(svgR, pts[0], { word: 'START', corner: `${abbr(M.def.start.street)} at ${abbr(M.def.start.cross)}`, color: C.green, away: away(pts[0], ahead(0, 1)), W, H, small });
    flag(svgR, pts.at(-1), { word: edit ? 'END (YOUR EDIT)' : 'END', corner: `${abbr(M.legs[N - 1].along)} at ${abbr(endTo)}`, color: C.red, away: away(pts.at(-1), ahead(pts.length - 1, -1)), W, H, small });
    const throws = el('g', { 'pointer-events': 'none' }, svgR);
    const head = el('g', { 'pointer-events': 'none' }, svgR);
    el('circle', { r: bw * 1.9, fill: C.gold, opacity: 0.18 }, head);
    el('circle', { r: bw * 0.95, fill: C.night, stroke: C.gold, 'stroke-width': 4 }, head);
    el('circle', { r: bw * 0.4, fill: C.gold }, head);
    R = { pts, c, B, from, to, labels, head, throws, W, H, bw, last: null };
    paint();
  }

  /** Put the scene where `pos` says. */
  function paint() {
    if (!R) return;
    const k = Math.min(N - 1, Math.floor(pos)), f = pos >= N ? 1 : pos - k;
    const len = R.from[k] + (R.to[k] - R.from[k]) * f;
    R.B.set(pos <= 0 ? 0 : len);
    const [hx, hy] = at(R.pts, R.c, pos <= 0 ? 0 : len);
    R.head.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)})`);
    // the float throws: a bead off to either side every few pixels it rolls
    if (playing || drag !== null) {
      if (!R.last || Math.hypot(hx - R.last[0], hy - R.last[1]) > 7) {
        R.last = [hx, hy];
        if (R.throws.childNodes.length < 40) {
          const a = Math.random() * Math.PI * 2, v = R.bw * (1.6 + Math.random() * 2.2);
          const b = el('circle', { cx: hx.toFixed(1), cy: hy.toFixed(1), r: (R.bw * (0.2 + Math.random() * 0.14)).toFixed(1), fill: [C.violet, C.green, C.gold][(Math.random() * 3) | 0], class: 'throw', style: `--dx:${(Math.cos(a) * v).toFixed(1)}px;--dy:${(Math.sin(a) * v).toFixed(1)}px` }, R.throws);
          setTimeout(() => b.remove(), 1000);
        }
      }
    } else R.last = null;
    const cur = pos <= 0 ? -1 : k;
    R.labels.forEach((t, i) => t && t.setAttribute('opacity', i === cur && pos < N ? 1 : 0));
    const mi = milesAt(pos);
    miEl.textContent = `${mi.toFixed(2)} mi`;
    // the bar: the knob sits in the segment of the leg it is on
    const br = bar.getBoundingClientRect();
    let x = 0;
    if (pos > 0 && segs.length) { const s = segs[k].getBoundingClientRect(); x = s.left - br.left + s.width * f; }
    fillEl.style.width = x.toFixed(1) + 'px'; knob.style.left = x.toFixed(1) + 'px';
    // the slider's value: where a key glide is headed, never a value passed on the way
    const ap = aim ?? pos, ak = Math.min(N - 1, Math.floor(ap)), ami = milesAt(ap), al = M.legs[ak];
    bar.setAttribute('aria-valuenow', ami.toFixed(2));
    bar.setAttribute('aria-valuemax', totalMiles().toFixed(2));
    bar.setAttribute('aria-valuetext', ap <= 0 ? `At the start, ${M.def.start.street} and ${M.def.start.cross}` : `${ami.toFixed(2)} of ${totalMiles().toFixed(2)} miles, along ${al.along} to ${ak === N - 1 && edit ? edit.to : al.to}`);
    const l = M.legs[k], endTo = k === N - 1 && edit ? edit.to : l.to;
    if (cur < 0) { stepEl.textContent = 'At the start'; nowEl.textContent = `Start at ${M.def.start.street} and ${M.def.start.cross}`; noteEl.textContent = ''; }
    else if (pos >= N) { stepEl.textContent = edit ? 'Your edit' : 'All seven streets rolled'; nowEl.textContent = edit ? `Your edit: ${totalMiles().toFixed(2)} miles. Not a real route` : `${totalMiles().toFixed(2)} miles, seven streets, one sentence`; noteEl.textContent = edit ? `Ends at ${l.along} and ${edit.to}.` : `Ends at ${l.along} and ${l.to}.`; }
    else { stepEl.textContent = `Street ${k + 1} of ${N}`; nowEl.textContent = `Along ${l.along} to ${endTo}`; noteEl.textContent = NOTES[k] || ''; }
    rows.forEach((r) => { const rk = +r.dataset.k; r.classList.toggle('on', rk === cur || (rk === N - 1 && pos >= N)); r.classList.toggle('done', cur >= 0 && (rk < cur || (pos >= N && rk < N - 1)) || (rk === -1 && pos > 0)); });
  }
  function setPlay(state) {
    playing = state === 'playing';
    playB.classList.toggle('playing', playing);
    playB.classList.toggle('done', state === 'done');
    playB.setAttribute('aria-label', playing ? 'Pause the parade' : state === 'done' ? 'Roll the parade again' : 'Roll the parade');
  }
  /** Roll on at a steady pace: about 11 seconds for the route, a beat on each corner. */
  function play(fromStart = false) {
    cancelAnimationFrame(raf); cancelAnimationFrame(glideRaf); aim = null;
    if (fromStart || pos >= N) pos = 0;
    setPlay('playing');
    let last = performance.now(), dwell = last + 500;
    const MPS = totalMiles() / 9.5;
    const step = (now) => {
      const dt = Math.min(64, now - last); last = now;
      if (now >= dwell) {
        const k = Math.min(N - 1, Math.floor(pos));
        const before = Math.floor(pos);
        pos = Math.min(N, pos + (MPS * dt / 1000) / Math.max(0.05, legMiles(k)));
        if (Math.floor(pos) !== before && pos < N) dwell = now + 420;
      }
      paint();
      if (pos >= N) { setPlay('done'); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function pause() { cancelAnimationFrame(raf); setPlay(pos >= N ? 'done' : 'paused'); }
  function glide(to, ms = 650) {
    cancelAnimationFrame(raf); cancelAnimationFrame(glideRaf);
    const a = pos, t0 = performance.now();
    aim = to;
    setPlay(to >= N ? 'done' : 'paused');
    paint();
    const step = (now) => { const k = clamp((now - t0) / ms, 0, 1); pos = a + (to - a) * ease(k); if (k >= 1) { pos = to; aim = null; } paint(); if (k < 1) glideRaf = requestAnimationFrame(step); };
    glideRaf = requestAnimationFrame(step);
  }
  const takeOver = () => { touched = true; aim = null; cancelAnimationFrame(raf); cancelAnimationFrame(glideRaf); };
  playB.addEventListener('click', () => { touched = true; if (playing) pause(); else play(pos >= N); });
  // drag the float: the front follows the pointer along the line
  const posFromLen = (len) => { for (let k = 0; k < N; k++) if (len <= R.to[k] || k === N - 1) return clamp(k + (len - R.from[k]) / Math.max(1, R.to[k] - R.from[k]), 0, N); return N; };
  svgR.addEventListener('pointerdown', (e) => {
    if (!R) return;
    const s = svgR.getBoundingClientRect(), n = nearest(R.pts, R.c, [e.clientX - s.left, e.clientY - s.top]);
    if (n.d > 44) return;
    takeOver(); drag = e.pointerId; svgR.setPointerCapture(e.pointerId); svgR.classList.add('dragging');
    pos = posFromLen(n.t); setPlay(pos >= N ? 'done' : 'paused'); paint();
  });
  svgR.addEventListener('pointermove', (e) => {
    if (drag !== e.pointerId) return;
    const s = svgR.getBoundingClientRect(), n = nearest(R.pts, R.c, [e.clientX - s.left, e.clientY - s.top]);
    pos = posFromLen(n.t); setPlay(pos >= N ? 'done' : 'paused'); paint();
  });
  const endDrag = () => { drag = null; svgR.classList.remove('dragging'); };
  svgR.addEventListener('pointerup', endDrag); svgR.addEventListener('pointercancel', endDrag);
  // the bar
  const posFromX = (x) => {
    for (let k = 0; k < N; k++) { const s = segs[k].getBoundingClientRect(); if (x < s.right + 1.5 || k === N - 1) return clamp(k + (x - s.left) / Math.max(1, s.width), k === 0 ? 0 : k, N); }
    return N;
  };
  let bdrag = null;
  bar.addEventListener('pointerdown', (e) => { takeOver(); bdrag = e.pointerId; bar.setPointerCapture(e.pointerId); pos = posFromX(e.clientX); setPlay(pos >= N ? 'done' : 'paused'); paint(); });
  bar.addEventListener('pointermove', (e) => { if (bdrag !== e.pointerId) return; pos = posFromX(e.clientX); setPlay(pos >= N ? 'done' : 'paused'); paint(); });
  bar.addEventListener('pointerup', () => (bdrag = null)); bar.addEventListener('pointercancel', () => (bdrag = null));
  bar.addEventListener('keydown', (e) => {
    const k = e.key;
    // steps count from where a running key glide is headed, so quick presses add up
    const from = aim ?? pos;
    const to = k === 'ArrowRight' || k === 'ArrowUp' || k === 'PageUp' ? Math.min(N, Math.floor(from + 1e-6) + 1) : k === 'ArrowLeft' || k === 'ArrowDown' || k === 'PageDown' ? Math.max(0, Math.ceil(from - 1e-6) - 1) : k === 'Home' ? 0 : k === 'End' ? N : null;
    if (to === null) return;
    e.preventDefault(); takeOver(); glide(to, 280);
  });
  // a line of the JSON rolls the parade to the end of that street
  rows.forEach((r) => r.querySelector('button')?.addEventListener('click', () => { takeOver(); const k = +r.dataset.k; glide(k < 0 ? 0 : k + 1, 700); }));

  /* ---------- change the last street: the project's tracer, in the browser ---------- */
  const REAL = M.legs.at(-1).to;
  let livePromise = null;
  const loadLive = () => (livePromise ??= Promise.all([import('./data/live.json'), import('./route-line.mjs')]).then(([w, m]) => ({ L: w.default, buildLine: m.buildLine })));
  const project = ([lo, la]) => [(lo - M.proj.w) * M.proj.k, (M.proj.n - la) * M.proj.m];
  async function retrace(to) {
    takeOver();
    if (to === REAL) {
      edit = null; drawRoll(); lastLen.textContent = `${M.legs[N - 1].miles.toFixed(2)} mi`;
      editedEl.hidden = true; tryEl.hidden = false; pos = N - 1; glide(N, 900); return;
    }
    const { L, buildLine } = await loadLive();
    const def = { ...L.def, legs: [...L.def.legs.slice(0, -1), { along: L.def.legs.at(-1).along, to }] };
    let r;
    try { r = buildLine(def, L.ways); } catch (err) { editedEl.hidden = false; editMsg.textContent = `The tracer could not reach ${to}: ${err.message}`; return; }
    if (sel.value !== to) return;
    edit = { coords: r.coordinates.map(project), miles: +r.lengthMiles.toFixed(2), legMiles: +r.legs.at(-1).lengthMiles.toFixed(2), to };
    drawRoll();
    lastLen.textContent = `${edit.legMiles.toFixed(2)} mi`;
    tryEl.hidden = true; editedEl.hidden = false;
    editMsg.innerHTML = '';
    const b = document.createElement('b'); b.textContent = `Your edit: ${edit.miles.toFixed(2)} miles, ending at ${to}. Not a real route.`;
    editMsg.append(b, ' The tracer cannot know one-way streets or this year\'s changes, so every line it draws stays unreviewed until someone who knows the route checks it.');
    pos = N - 1; paint(); glide(N, 1100);
  }
  // on a phone the map is held at the top; once the line is redrawn, bring the street just picked back out from
  // under it (the readout above can grow by a line)
  const keepInView = (elx) => {
    if (!stacked()) return;
    requestAnimationFrame(() => {
      const sb = root.querySelector('.stagebox').getBoundingClientRect(), r = elx.getBoundingClientRect();
      const lo = sb.bottom + 12, hi = innerHeight - 76;
      if (r.top < lo) scrollBy({ top: r.top - lo, behavior: 'smooth' });
      else if (r.bottom > hi) scrollBy({ top: Math.min(r.bottom - hi, r.top - lo), behavior: 'smooth' });
    });
  };
  sel.addEventListener('change', async () => { await retrace(sel.value); keepInView(sel.closest('li')); });
  backB.addEventListener('click', async () => { sel.value = REAL; await retrace(REAL); sel.focus({ preventScroll: true }); keepInView(sel.closest('li')); });

  /* ---------- the route as words, or as the project's file ---------- */
  const codeEl = $('code'), viewBs = [...codeEl.querySelectorAll('.view [data-view]')];
  viewBs.forEach((b) => b.addEventListener('click', () => { codeEl.dataset.view = b.dataset.view; viewBs.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));

  // the first time the map is in view, the parade rolls once on its own; the tracer loads near it
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); loadLive(); } }, { rootMargin: '800px 0px' }).observe(stage);
  new IntersectionObserver((es, io) => {
    if (!es.some((e) => e.intersectionRatio >= 0.6)) return;
    io.disconnect();
    if (!autoplayed && !touched) { autoplayed = true; play(true); }
  }, { threshold: [0.6] }).observe(stage);
  $('go').addEventListener('click', (e) => {
    e.preventDefault();
    autoplayed = true; touched = true;
    const g = root.querySelector('.roll-grid'), y = g.getBoundingClientRect().top + scrollY - (stacked() ? 0 : 76);
    scrollTo({ top: y, behavior: 'smooth' });
    pos = 0; paint(); setPlay('paused');
    setTimeout(() => { play(true); playB.focus({ preventScroll: true }); }, 750);
  });

  /* ================= layers ================= */
  const svgL = $('layMap'), chips = [...root.querySelectorAll('#kr-chips .chip')], exps = [...root.querySelectorAll('#kr-explain .ex')];
  const layerOn = Object.fromEntries(chips.map((c) => [c.dataset.layer, false]));
  let G = {};
  function drawLayers() {
    const [W, H] = sizeSvg(svgL);
    const small = W < 520;
    const app = svgL.parentElement.querySelector('.inapp');
    const appW = app && getComputedStyle(app).display !== 'none' ? app.getBoundingClientRect().width + 28 : 0;
    const box = { x0: ROUTE_BOX.x0 - 260, y0: ROUTE_BOX.y0 - 520, x1: ROUTE_BOX.x1 + 260, y1: ROUTE_BOX.y1 + 520 };
    const f = fit(box, { x: 0, y: 0, w: W - appW, h: H }, 0.02), P = f.P;
    const pts = line.map(P);
    const bw = clamp(f.s * 22, 8, 15);
    streets(svgL, f, { stroke: C.street, 'stroke-width': 1.2 });
    const grp = (id) => el('g', { class: 'lyr', 'data-l': id, style: `transition:opacity .45s ease;opacity:${layerOn[id] ? 1 : 0}` }, svgL);
    G = {};
    G.wait = grp('wait');
    for (const [ptsW, col] of [[L.wait.first, '#8fe3b0'], [L.wait.last, '#7fb8ff']]) el('path', { d: pd(ptsW.map(P)), fill: 'none', stroke: col, 'stroke-width': (bw * 2.8).toFixed(1), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.5 }, G.wait);
    G.rings = grp('rings');
    for (const r of L.rings) for (const loop of r.loops) {
      const lp = loop.map(P);
      el('path', { d: pd(lp) + 'Z', fill: 'none', stroke: C.blue, 'stroke-width': 1.6, 'stroke-dasharray': '6 5', opacity: 0.85 }, G.rings);
      const top = lp.reduce((a, q) => (q[1] < a[1] ? q : a));
      if (top[1] > 16) { const t = el('text', { x: top[0].toFixed(1), y: (top[1] + 16).toFixed(1), 'text-anchor': 'middle', 'font-size': small ? 11.5 : 13, fill: C.blue, 'paint-order': 'stroke', stroke: C.lay, 'stroke-width': 4 }, G.rings); t.textContent = `${r.minutes} min walk`; }
    }
    G.boxed = grp('boxed');
    for (const s of M.boxedIn.streets) el('path', { d: pd(s.map(P)), fill: 'none', stroke: C.orange, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, G.boxed);
    G.closure = grp('closure');
    for (const ln of L.closure.lines) el('path', { d: pd(ln.map(P)), fill: 'none', stroke: C.red, 'stroke-width': 4.5, 'stroke-dasharray': '8 5' }, G.closure);
    for (const p of L.closure.points) { const [x, y] = P(p); el('circle', { cx: x, cy: y, r: 6, fill: C.red, stroke: C.lay, 'stroke-width': 2 }, G.closure); }
    const B = band(svgL, pts, bw); void B;
    const icons = []; // [x, y, r] of every icon drawn, so the START and END words can keep clear of them
    G.lots = grp('lots');
    for (const l of L.lots) {
      const [x, y] = P(l.at), s = small ? 13 : 16;
      icons.push([x, y, s / 2 + 1]);
      el('rect', { x: x - s / 2, y: y - s / 2, width: s, height: s, rx: 3.5, fill: C.lot, stroke: '#e8f3ff', 'stroke-width': 1.5 }, G.lots);
      const t = el('text', { x, y: y + s * 0.33, 'text-anchor': 'middle', 'font-size': s * 0.72, fill: '#fff', 'font-weight': 800 }, G.lots); t.textContent = 'P';
    }
    G.sit = grp('sit');
    for (const p of M.sitDown) {
      const [x, y] = P(p.at), g = el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, G.sit);
      icons.push([x, y, 10]);
      el('rect', { x: -9, y: -9, width: 18, height: 18, rx: 5, fill: '#c9f2d8', stroke: C.lay, 'stroke-width': 2 }, g);
      el('path', { d: 'M-5 -1h10M-5 2.5h10M-4 2.5v4M4 2.5v4', stroke: '#1a3d29', 'stroke-width': 1.8, 'stroke-linecap': 'round', fill: 'none' }, g);
    }
    G.sun = grp('sun');
    const DIR = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
    L.sun.legs.forEach((s, i) => {
      const side = /The (north|south|east|west) side\.$/.exec(s.text);
      if (!side || M.legs[i].miles < 0.2) return;
      const lp = pts.slice(M.legs[i].from, M.legs[i].until + 1), m = at(lp, cum(lp), cum(lp).at(-1) / 2), [dx, dy] = DIR[side[1]];
      const x = m[0] + dx * (bw / 2 + 15), y = m[1] + dy * (bw / 2 + 15);
      const g = el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, G.sun);
      icons.push([x, y, 13]);
      for (let a = 0; a < 8; a++) { const t = (a * Math.PI) / 4; el('line', { x1: Math.cos(t) * 8.5, y1: Math.sin(t) * 8.5, x2: Math.cos(t) * 12.5, y2: Math.sin(t) * 12.5, stroke: C.gold, 'stroke-width': 2, 'stroke-linecap': 'round' }, g); }
      el('circle', { r: 6, fill: C.gold, stroke: C.lay, 'stroke-width': 1.5 }, g);
    });
    // the route's ends and the visitor's pin go on top of every layer, so no icon covers their words
    const ahead = (i, d) => pts[clamp(i + d * 6, 0, pts.length - 1)];
    flag(svgL, pts[0], { word: 'START', corner: '', color: C.green, away: away(pts[0], ahead(0, 1)), W, H, small: true, avoid: icons });
    flag(svgL, pts.at(-1), { word: 'END', corner: '', color: C.red, away: away(pts.at(-1), ahead(pts.length - 1, -1)), W, H, small: true, avoid: icons });
    G.pin = el('g', { 'pointer-events': 'none' }, svgL);
    LF = f;
    drawPin();
  }
  const L = M.layers;
  const SUN_AT = (() => { const [h, m] = L.sun.time.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'} roll on ${new Date(L.sun.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`; })();
  function showEx(id) { exps.forEach((x) => (x.hidden = x.dataset.ex !== id)); chips.forEach((c) => c.classList.toggle('cur', c.dataset.layer === id)); }
  function setLayer(id, on) { layerOn[id] = on; const c = chips.find((x) => x.dataset.layer === id); c.setAttribute('aria-pressed', String(on)); if (G[id]) G[id].style.opacity = on ? 1 : 0; }
  let seq = 0;
  chips.forEach((c) => c.addEventListener('click', () => { clearTimeout(seq); seq = -1; const id = c.dataset.layer; setLayer(id, !layerOn[id]); showEx(id); }));
  chips.forEach((c) => setLayer(c.dataset.layer, false));
  showEx(chips[0].dataset.layer);
  new IntersectionObserver((es, io) => {
    if (!es.some((e) => e.intersectionRatio >= 0.45)) return;
    io.disconnect();
    let i = 0;
    const next = () => { if (seq === -1 || i >= chips.length) return; const id = chips[i++].dataset.layer; setLayer(id, true); showEx(id); seq = setTimeout(next, 1100); };
    seq = setTimeout(next, 300);
  }, { threshold: [0.45] }).observe(svgL);

  /* ---------- drop your spot: the project's own along and boxed-in code, in the browser ---------- */
  let LF = null, spot = null, spotPromise = null;
  const spotEl = $('spot'), hint = $('pinhint');
  const loadSpot = () => (spotPromise ??= Promise.all([import('./data/spot.json'), import('./lib/along.mjs'), import('./lib/boxed-in.mjs')]).then(([d, a, b]) => ({ D: d.default, ...a, ...b })));
  function drawPin() {
    if (!G.pin || !spot || !LF) return;
    G.pin.replaceChildren();
    const [x, y] = LF.P(spot.m);
    el('ellipse', { cx: x, cy: y + 1, rx: 7, ry: 3, fill: '#000', opacity: 0.35 }, G.pin);
    el('path', { d: `M${x} ${y}c-3-6-11-11-11-18a11 11 0 0 1 22 0c0 7-8 12-11 18z`, fill: C.gold, stroke: C.lay, 'stroke-width': 2.5 }, G.pin);
    el('circle', { cx: x, cy: y - 18, r: 4.5, fill: C.lay }, G.pin);
    // the word sits on its own dark tag above the pin, so a sun or a lot under it never reads through
    const tag = el('rect', { x: x - 22, y: y - 51, width: 44, height: 20, rx: 10, fill: C.lay, stroke: C.gold, 'stroke-width': 1.5 }, G.pin);
    const t = el('text', { x, y: y - 36.5, 'text-anchor': 'middle', 'font-size': 12, 'letter-spacing': '0.12em', fill: C.gold }, G.pin);
    t.textContent = 'YOU';
    const tw = t.getComputedTextLength() + 16;
    tag.setAttribute('x', (x - tw / 2).toFixed(1)); tag.setAttribute('width', tw.toFixed(1));
  }
  const hav = (a, b) => { const r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r, h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(h)); };
  svgL.addEventListener('click', async (e) => {
    if (!LF) return;
    const r = svgL.getBoundingClientRect(), m = LF.Q([e.clientX - r.left, e.clientY - r.top]);
    const lon = m[0] / M.proj.k + M.proj.w, lat = M.proj.n - m[1] / M.proj.m;
    spot = { m, lon, lat }; drawPin(); hint.classList.add('gone');
    clearTimeout(seq); seq = -1;
    const { D, alongRoute, alongText, whereNote } = await loadSpot();
    if (spot.lon !== lon) return;
    const a = alongRoute(D.coords, D.legs, { lat, lon });
    const items = [[alongText(a, D.legs, D.directionKnown), ''], [whereNote(D.boxedIn, D.coords, [lon, lat]), '']];
    if (a.offMetres <= 400) {
      const s2 = L.sun.legs[a.leg];
      if (s2) items.push([`With the sun out at the ${SUN_AT}, the side of ${D.legs[a.leg].along} that keeps it behind you: ${s2.text.replace(/^The /, 'the ').replace(/\.$/, '')}.`, 'an estimate']);
    }
    const near = D.lots.map((l) => hav([lon, lat], l.at)).sort((x, y) => x - y)[0];
    if (near !== undefined) items.push([`Nearest parking lot in open map data: about ${near >= 1000 ? (near / 1609.344).toFixed(1) + ' miles' : Math.round(near / 50) * 50 + ' metres'}, about ${Math.max(1, Math.round(near / 80))} minutes on foot in a straight line. Not checked.`, 'an estimate']);
    spotEl.replaceChildren(...items.map(([t, tag]) => { const li = document.createElement('li'); li.textContent = t + ' '; if (tag) { const em = document.createElement('em'); em.textContent = `(${tag})`; li.append(em); } return li; }));
    showEx('spot');
  });
  new IntersectionObserver((es, io) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); loadSpot(); } }, { rootMargin: '600px 0px' }).observe(svgL);

  /* ================= the signal ================= */
  const sigSec = $('signal'), sw = $('switch'), say = $('sigsay');
  const tabs = [...root.querySelectorAll('.tabs [data-tab]')], sps = [...root.querySelectorAll('.sp')];
  // Off: the bars fall on both phones, the drawn ordinary page fails, then the app opens each of its five screens
  // in turn from what the phone saved, ticking each one off. A tab pressed by the visitor stops the tour there.
  let sigT = [];
  const later = (fn, ms) => sigT.push(setTimeout(fn, ms));
  const show = (k, seen) => {
    tabs.forEach((x) => { x.setAttribute('aria-pressed', String(x.dataset.tab === k)); if (seen && x.dataset.tab === k) x.classList.add('seen'); });
    sps.forEach((s) => { const on = s.dataset.sp === k; s.classList.toggle('on', on); s.classList.remove('flip'); if (on && seen) { void s.offsetWidth; s.classList.add('flip'); } });
  };
  const seenCount = () => tabs.filter((x) => x.classList.contains('seen')).length;
  const tally = () => { const n = seenCount(); say.textContent = n < tabs.length ? `No service. Opening screens from what the phone saved: ${n} of ${tabs.length}.` : `No service. All ${tabs.length} screens opened from what the phone saved.`; };
  sw.addEventListener('click', () => {
    sigT.forEach(clearTimeout); sigT = [];
    const off = sw.getAttribute('aria-checked') === 'true';
    sw.setAttribute('aria-checked', String(!off));
    if (!off) {
      sigSec.classList.remove('dark', 'dying'); tabs.forEach((x) => x.classList.remove('seen'));
      say.textContent = 'On. Switch it off.';
      return;
    }
    sigSec.classList.add('dying');
    say.textContent = 'Losing the signal...';
    later(() => {
      sigSec.classList.add('dark');
      const order = [...tabs.map((x) => x.dataset.tab)];
      const cur = tabs.find((x) => x.getAttribute('aria-pressed') === 'true')?.dataset.tab ?? order[0];
      const seq = [cur, ...order.filter((k) => k !== cur)];
      show(seq[0], true); tally();
      seq.slice(1).forEach((k, i) => later(() => { show(k, true); tally(); }, 1500 * (i + 1)));
      later(() => { show(seq[0], false); }, 1500 * seq.length + 400);
    }, 700);
  });
  tabs.forEach((t) => t.addEventListener('click', () => {
    const dark = sigSec.classList.contains('dark');
    if (dark) { sigT.forEach(clearTimeout); sigT = []; }
    show(t.dataset.tab, dark);
    if (dark) tally();
  }));

  /* ================= bingo ================= */
  const bingo = $('bingo'), bstat = $('bstat'), cells = [...bingo.querySelectorAll('.cell')], tile = bingo.closest('.tile');
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  let had = 0;
  function burst() {
    const b = document.createElement('div'); b.className = 'burst';
    const r = tile.getBoundingClientRect(), s = bstat.getBoundingClientRect(), ox = s.left - r.left + 80, oy = s.top - r.top;
    for (let i = 0; i < 26; i++) {
      const d = document.createElement('i'), a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 190;
      d.style.cssText = `left:${ox}px;top:${oy}px;background:${[C.violet, C.green, C.gold][i % 3]};--dx:${(Math.cos(a) * v).toFixed(0)}px;--dy:${(Math.sin(a) * v - 60).toFixed(0)}px`;
      b.appendChild(d);
    }
    tile.appendChild(b); setTimeout(() => b.remove(), 1400);
  }
  function score() {
    const card = cells.map((c) => c.querySelector('input').checked);
    const won = LINES.filter((l) => l.every((i) => card[i]));
    const got = card.filter(Boolean).length;
    bstat.textContent = won.length ? `Bingo! ${won.length} ${won.length === 1 ? 'line' : 'lines'}.` : `${got} of ${cells.length} caught.`;
    bstat.classList.toggle('won', won.length > 0);
    if (won.length > had) { const ln = won.at(-1); ln.forEach((i) => { cells[i].classList.remove('win'); void cells[i].offsetWidth; cells[i].classList.add('win'); }); burst(); }
    had = won.length;
  }
  bingo.addEventListener('change', score);
  $('breset').addEventListener('click', () => { cells.forEach((c) => (c.querySelector('input').checked = false)); had = 0; score(); });

  /* ================= the dates ================= */
  // On a phone the day's parades open right under the week of the day tapped (the grid's next row), with a notch
  // pointing at the day, and the page scrolls only as far as it takes to show them. Wider, they sit beside the calendar.
  const days = [...root.querySelectorAll('.dc.has')], cds = [...root.querySelectorAll('#kr-catch .cd')], catchEl = $('catch');
  const weeksEl = root.querySelector('#kr-cal .weeks'), calGrid = catchEl.parentElement, dayCells = [...weeksEl.children];
  const placeCatch = (b) => {
    if (!stacked()) { if (catchEl.parentElement !== calGrid) calGrid.append(catchEl); return; }
    const i = dayCells.indexOf(b), after = dayCells[Math.min(dayCells.length - 1, Math.floor(i / 7) * 7 + 6)];
    catchEl.style.setProperty('--col', String(i % 7));
    if (after.nextElementSibling !== catchEl) after.after(catchEl);
  };
  const selDay = () => days.find((x) => x.getAttribute('aria-pressed') === 'true') ?? days[0];
  days.forEach((b) => b.addEventListener('click', () => {
    days.forEach((x) => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on)); });
    cds.forEach((x) => (x.hidden = x.dataset.cd !== b.dataset.day));
    placeCatch(b);
    catchEl.classList.remove('drop'); void catchEl.offsetWidth; catchEl.classList.add('drop');
    if (stacked()) {
      const r = catchEl.getBoundingClientRect(), row = b.getBoundingClientRect(), hi = innerHeight - 76;
      if (r.bottom > hi) scrollBy({ top: Math.max(0, Math.min(r.bottom - hi, row.top - 70)), behavior: 'smooth' });
    }
  }));
  placeCatch(selDay());

  /* ================= the doubloons drop in ================= */
  const coins = $('coins');
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); coins.classList.add('in'); } }, { threshold: 0.35 }).observe(coins);

  /* ---------- layout, now and on every resize ---------- */
  function all() { drawRoll(); drawLayers(); placeCatch(selDay()); }
  document.fonts.ready.then(() => { all(); pos = 0; paint(); });
  let rt, lw = innerWidth;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth === lw && narrow()) { paint(); return; } lw = innerWidth; all(); }, 150); });
}
