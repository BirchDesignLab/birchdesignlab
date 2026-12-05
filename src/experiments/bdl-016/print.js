/**
 * BDL-016 prints: the project's sun-print shader (engine/photogram.js, its FRAG unchanged plus the photogram mask) drawn
 * for every print on the page through ONE WebGL context. Each print owns a visible 2D canvas; the shared context draws it
 * into the corner of an offscreen canvas and the result is copied across. One context for the page however many prints,
 * nothing drawn unless asked (no loops), a print that is off screen only marks itself dirty, the pixel ratio capped at
 * 1.5, and a lost context rebuilds itself and redraws. Without WebGL each print falls back to the project's own 2D
 * print (engine/src/sunprint.js makeSunPrint), which has no mask: the page then sets its type in plain cream.
 *
 * A print may also carry the visitor's light (setDose: a small grid of how much light has fallen where, which the shader
 * shows as the grey olive of exposed coat), a wash that rises from the foot (rise: 1), and a reprint: a new field that
 * takes over down the sheet behind the shader's own changeover front (uMix), the old one ahead of it.
 */
import { VERT, FRAG } from './engine/photogram.js';

const DPR_CAP = 1.5, MAX_PX = 4.6e6;
const FLAT = { cols: 1, rows: 1, b: new Uint8Array([128]) };
const DARK = { cols: 1, rows: 1, b: new Uint8Array([0]) };
const prints = new Set();
let G = null; // { gl, canvas, prog, U, ok }
let flat = false;

function buildGL() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: false });
  if (!gl) return null;
  const g = { gl, canvas, prog: null, U: null, ok: false };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); g.ok = false; });
  canvas.addEventListener('webglcontextrestored', () => { if (compile(g)) for (const p of prints) p._restore(); });
  return compile(g) ? g : null;
}

function compile(g) {
  const gl = g.gl;
  try {
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), prec = hp && hp.precision > 0 ? 'highp' : 'mediump';
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG(prec))); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const U = {}; for (const n of ['uRes', 'uGrid', 'uGrid0', 'uBox', 'uDev', 'uMix', 'uScale', 'uWash', 'uHalo', 'uBurn', 'uRise']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(gl.getUniformLocation(prog, 'uH'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'uH0'), 1); gl.uniform1i(gl.getUniformLocation(prog, 'uM'), 2); gl.uniform1i(gl.getUniformLocation(prog, 'uD'), 3);
    Object.assign(g, { prog, U, ok: true });
    return true;
  } catch (err) {
    console.warn('BDL-016: the print shader did not build; printing in 2D.', err?.message || err);
    return false;
  }
}

/** True once the page has fallen back to the project's 2D print (no WebGL, or the shader would not build). */
export const isFlat = () => flat;

/** Start the shared context. Returns false when the page must print in 2D. */
export function startPrints() {
  if (!G && !flat) { G = buildGL(); if (!G) flat = true; }
  return !flat;
}

const tex = (gl) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t; };

/**
 * A print on a visible canvas. pad(w, h): CSS px from the canvas edge to the sheet's box (negative runs the coat off
 * the canvas: full bleed). onLayout({ box, w, h }) after every layout; mask(W, H, dpr) returns the mask canvas (or null).
 */
export function makePrint(canvas, { pad = () => ({ x: -24, y: -12 }), dev = 0, wash = 0, halo = 1, burn = 1, rise = 0, onLayout, mask } = {}) {
  const st = { dev, wash, halo, burn, rise, mix: 1, grid: FLAT, grid0: null, dose: DARK, box: null, w: 0, h: 0, dpr: 1, W: 0, H: 0, maskCv: null, visible: true, dirty: true, laid: false };
  let ctx = null, fb = null, tH = null, tH0 = null, tM = null, tD = null, mixRaf = 0;

  function layout() {
    const r = canvas.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1, Math.sqrt(MAX_PX / (w * h)));
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const p = pad(w, h);
    st.box = { x0: p.x0 ?? p.x, y0: p.y0 ?? p.y, x1: w - (p.x1 ?? p.x), y1: h - (p.y1 ?? p.y) };
    Object.assign(st, { w, h, dpr, W, H, laid: true });
    onLayout?.({ box: st.box, w, h });
    remask();
  }
  function remask() {
    if (!mask || !st.laid) return;
    st.maskCv = mask(st.W, st.H, st.dpr);
    uploadMask();
  }
  function uploadMask() {
    if (flat || !G?.ok || !tM) return;
    const gl = G.gl; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tM);
    if (st.maskCv) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, st.maskCv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }
  function uploadField() {
    if (flat) { fb?.setField(st.grid === FLAT ? null : st.grid); return; }
    if (!G?.ok || !tH) return;
    const gl = G.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tH);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, st.grid.cols, st.grid.rows, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, st.grid.b);
  }
  function uploadDose() {
    if (flat || !G?.ok || !tD) return;
    const gl = G.gl, d = st.dose; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tD);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, d.cols, d.rows, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, d.b);
  }
  function textures() {
    const gl = G.gl; tH = tex(gl); tM = tex(gl); tD = tex(gl); tH0 = null; st.grid0 = null; st.mix = 1;
    uploadField(); uploadMask(); uploadDose();
  }

  async function startFlat() {
    const { makeSunPrint } = await import('./engine/src/sunprint.js');
    fb = makeSunPrint(canvas);
    if (fb.canvas && fb.canvas !== canvas) canvas = fb.canvas;
    uploadField(); draw();
  }

  function draw() {
    if (!st.visible) { st.dirty = true; return; }
    if (!st.laid) layout();
    st.dirty = false;
    const d = st.dpr, b = st.box, W = st.W, H = st.H;
    if (flat) { if (fb) fb.draw({ x0: b.x0 * d, y0: b.y0 * d, x1: b.x1 * d, y1: b.y1 * d }, Math.min(1, st.dev), d, 1); return; }
    if (!G?.ok) { st.dirty = true; return; }
    const gl = G.gl, gc = G.canvas;
    if (gc.width < W || gc.height < H) { gc.width = Math.max(gc.width, W); gc.height = Math.max(gc.height, H); }
    gl.useProgram(G.prog);
    gl.viewport(0, 0, W, H);
    const old = tH0 && st.grid0 && st.mix < 1;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tH);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, old ? tH0 : tH);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tM);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tD);
    const U = G.U, g0 = old ? st.grid0 : st.grid;
    gl.uniform2f(U.uRes, W, H); gl.uniform2f(U.uGrid, st.grid.cols, st.grid.rows); gl.uniform2f(U.uGrid0, g0.cols, g0.rows);
    gl.uniform4f(U.uBox, b.x0 * d, b.y0 * d, b.x1 * d, b.y1 * d); gl.uniform1f(U.uDev, st.dev); gl.uniform1f(U.uMix, old ? st.mix : 1); gl.uniform1f(U.uScale, 1.5 / d);
    gl.uniform1f(U.uWash, st.wash); gl.uniform1f(U.uHalo, st.halo); gl.uniform1f(U.uBurn, st.burn); gl.uniform1f(U.uRise, st.rise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!ctx) ctx = canvas.getContext('2d');
    ctx.drawImage(gc, 0, gc.height - H, W, H, 0, 0, W, H);
  }

  const self = {
    st,
    get canvas() { return canvas; },
    draw,
    relayout() { st.laid = false; layout(); draw(); },
    remask() { remask(); draw(); },
    setField(grid) { cancelAnimationFrame(mixRaf); st.mix = 1; st.grid = grid || FLAT; uploadField(); draw(); },
    /** A new field taking over down the sheet behind a front, over ms; the old one stays ahead of it. */
    reprint(grid, ms = 1500) {
      cancelAnimationFrame(mixRaf);
      if (flat || !G?.ok || !tH || st.grid === FLAT) { self.setField(grid); return; }
      tH0 = tH; st.grid0 = st.grid; tH = tex(G.gl); st.grid = grid; uploadField();
      const t0 = performance.now();
      const step = (now) => { st.mix = Math.min(1, (now - t0) / ms); draw(); if (st.mix < 1) mixRaf = requestAnimationFrame(step); else { G.gl.deleteTexture(tH0); tH0 = null; st.grid0 = null; } };
      st.mix = 0; mixRaf = requestAnimationFrame(step);
    },
    /** The light so far: { cols, rows, b } bytes 0..255, row 0 at the top of the sheet's box. */
    setDose(dose) { st.dose = dose || DARK; uploadDose(); draw(); },
    set(o) { Object.assign(st, o); draw(); },
    setVisible(v) { st.visible = v; if (v && st.dirty) draw(); },
    _restore() { textures(); draw(); },
  };
  prints.add(self);
  startPrints();
  if (flat) startFlat(); else { textures(); }
  new ResizeObserver(() => { st.laid = false; if (st.visible) { layout(); draw(); } else st.dirty = true; }).observe(canvas);
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { for (const e of es) self.setVisible(e.isIntersecting); }, { rootMargin: '25% 0px' }).observe(canvas);
  return self;
}

/* ------------------------------------------------------------------------------------------------------------------
   The mask: what lies on the sheet, drawn from the page's own boxes so it registers with the type the visitor sees.
   R  objects, hard: each character of an object's text at its own box, in its computed font; dots and rings by box.
   G  the objects blurred (a keyline after the wash).
   B  the burn, cut from the small type's own letters: each one drawn thick and blurred a few px, so the print goes deeper
      right round the words and nowhere else. It follows the letters, never a line's or a block's box, so no block of
      words prints as a card.
   Blur comes from canvas shadows (every browser draws them), cast from shapes drawn off to the left.
   ------------------------------------------------------------------------------------------------------------------ */
function chars(el, cb) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const cs = getComputedStyle(n.parentElement), up = cs.textTransform === 'uppercase';
    for (let i = 0; i < n.data.length; i++) {
      const ch = n.data[i]; if (/\s/.test(ch)) continue;
      const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1);
      const r = rg.getBoundingClientRect(); if (!r.width) continue;
      cb(up ? ch.toUpperCase() : ch, r, cs);
    }
  }
}
export function domMask(canvas, { objects = () => [], burn = () => [], keyline = 7 } = {}) {
  return (W, H, dpr) => {
    const cr = canvas.getBoundingClientRect();
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const g = out.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const OFF = W + 400;
    const paintObjects = (fill) => {
      for (const el of objects()) {
        const shape = el.dataset.shape;
        if (shape) {
          const r = el.getBoundingClientRect(); if (!r.width) continue;
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = r.width / 2;
          g.beginPath(); g.arc(cx, cy, shape === 'ring' ? rad - 1.5 : rad, 0, Math.PI * 2);
          if (shape === 'ring') { g.lineWidth = 3; g.strokeStyle = fill; g.stroke(); } else { g.fillStyle = fill; g.fill(); }
          continue;
        }
        chars(el, (ch, r, cs) => {
          g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          g.textBaseline = 'alphabetic'; g.fillStyle = fill;
          const asc = g.measureText('Hg').fontBoundingBoxAscent;
          g.fillText(ch, r.left, r.top + asc);
        });
      }
    };
    // G: the objects' shadow only (shapes drawn OFF px to the left, the shadow cast back onto the sheet)
    g.save(); g.setTransform(dpr, 0, 0, dpr, -cr.left * dpr - OFF, -cr.top * dpr);
    g.shadowColor = '#00ff00'; g.shadowOffsetX = OFF; g.shadowBlur = keyline * 2 * dpr;
    paintObjects('#fff');
    g.restore();
    // B: the burn, from the letters (drawn OFF px to the left, the blurred copy cast back): a stroke over two fifths of the
    // type size wide fills the counters and the gaps between letters, and a blur of about half the size feathers it out
    g.save(); g.setTransform(dpr, 0, 0, dpr, -cr.left * dpr - OFF, -cr.top * dpr);
    g.shadowColor = '#0000ff'; g.shadowOffsetX = OFF; g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
    for (const el of burn()) chars(el, (ch, r, cs) => {
      const fs = parseFloat(cs.fontSize) || 16;
      g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.lineWidth = fs * 0.44; g.shadowBlur = fs * 0.5 * dpr;
      const y = r.top + g.measureText('Hg').fontBoundingBoxAscent;
      g.strokeText(ch, r.left, y); g.fillText(ch, r.left, y);
    });
    g.restore();
    // R: the objects, hard
    g.save(); g.setTransform(dpr, 0, 0, dpr, -cr.left * dpr, -cr.top * dpr);
    paintObjects('#ff0000');
    g.restore();
    return out;
  };
}
