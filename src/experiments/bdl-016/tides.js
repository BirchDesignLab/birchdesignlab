/**
 * BDL-016 glue over the Year of the Tides engine (engine/src/*.js, copied unchanged by scripts/lab/port-tides.mjs).
 * Pure: no DOM and no loading, so a probe can run it in Node with the same data the page imports.
 */
import { computeHourly, series } from './engine/src/data.js';
import { yearSpan, layout, fieldGrid, turns, MOON_DAY_H, HOUR, DAY } from './engine/src/field.js';
import { fourOf, formFactor, tideKind } from './engine/src/swatch.js';

export { MOON_DAY_H, HOUR, DAY, turns, layout };

/** stations-7.json rows to objects. */
export const stationsOf = (j) => j.stations.map(([id, name, state, lat, lng, tz, label]) => ({ id, name, state, lat, lng, tz, label }));

/**
 * One station's year, as the app computes it: hourly values from NOAA's harmonic constants (the engine's computeHourly),
 * from padDays before the year in local standard time to padDays past it, so rows that bleed off a print's edge still
 * have water under them (the opening sheet runs whole weeks past both ends).
 */
export function makeYear(station, harmonics, yr = 2027, padDays = 4) {
  const packed = harmonics.stations[station.id];
  const span = yearSpan(station, yr), t0 = Math.floor(span.start / DAY) * DAY - padDays * DAY, days = span.days + 2 * padDays + 2;
  const s = series(station, t0, computeHourly(harmonics.names, packed, t0, days), harmonics.fetched, 'computed');
  const four = fourOf(harmonics.names, packed);
  return { station, span, s, constituents: (packed.length - 1) / 3, kind: four ? tideKind(formFactor(four)) : '', fetched: harmonics.fetched };
}

/** The print's grid for a row length in hours (24 clock day .. 24.8412 moon day), over the year or a shorter span. */
export function grid(Y, rowH, cols = 128, span = null) {
  const lay = layout(span ? { ...Y.span, ...span } : Y.span, rowH);
  return { lay, grid: fieldGrid(Y.s, lay, cols) };
}

/**
 * A print's grid over any span with its levels set to a stretch of time's own range (norm, {start, end}) rather than
 * the year's: a month prints to its own range, as the app prints each place to its own.
 */
export function gridIn(Y, rowH, cols, span, norm) {
  const lay = layout({ ...Y.span, ...span }, rowH);
  let lo = Infinity, hi = -Infinity;
  for (let t = norm.start; t <= norm.end; t += 10 * 60e3) { const v = Y.s.feet(t); if (v < lo) lo = v; if (v > hi) hi = v; }
  const f = new Float32Array(lay.rows * cols), b = new Uint8Array(lay.rows * cols), k = 1 / (hi - lo || 1);
  for (let r = 0; r < lay.rows; r++) for (let c = 0; c < cols; c++) {
    const v = Math.min(1, Math.max(0, (Y.s.feet(lay.timeAt(r, c / (cols - 1))) - lo) * k)), i = r * cols + c;
    f[i] = v; b[i] = Math.round(v * 255);
  }
  return { lay, grid: { cols, rows: lay.rows, f, b }, lo, hi };
}

/**
 * The same grid with each row held flat and only a short step between rows, so a print of a few dozen rows reads as rows
 * rather than soft cloud (the shader samples the grid linearly). Row r stays centred where it was: at r / (rows - 1).
 */
export function terrace(g, R = 8, edge = 0.2) {
  const rows = (g.rows - 1) * R + 1, cols = g.cols, f = new Float32Array(rows * cols), b = new Uint8Array(rows * cols);
  for (let j = 0; j < rows; j++) {
    const i = Math.min(g.rows - 2, Math.floor(j / R)), x = j / R - i;
    let t = Math.min(1, Math.max(0, (x - 0.5) / edge + 0.5)); t = t * t * (3 - 2 * t);
    for (let c = 0; c < cols; c++) { const v = g.f[i * cols + c] * (1 - t) + g.f[(i + 1) * cols + c] * t, k = j * cols + c; f[k] = v; b[k] = Math.round(v * 255); }
  }
  return { cols, rows, f, b };
}

/**
 * Rows of whole calendar days (local standard time, the clock days of the project's field.js), row r being day d0 + r
 * (day 0 is Jan 1; negative days run into the year before), each row running from h0 to h1 hours of its day. h0 may be
 * below 0 and h1 above 24, so a print can bleed off its canvas while midnight sits exactly where its hour scale says.
 * Levels are the series' own (the place printed to its own range, as the app prints it) unless norm { lo, hi } is given.
 */
export function dayGrid(Y, { d0 = 0, n = 365, h0 = 0, h1 = 24, cols = 192, norm = null } = {}) {
  const f = new Float32Array(n * cols), b = new Uint8Array(n * cols), k = norm ? 1 / (norm.hi - norm.lo || 1) : 0;
  for (let r = 0; r < n; r++) {
    const t0 = Y.span.start + (d0 + r) * DAY;
    for (let c = 0; c < cols; c++) {
      const t = t0 + (h0 + ((h1 - h0) * c) / (cols - 1)) * HOUR, raw = norm ? (Y.s.feet(t) - norm.lo) * k : Y.s.level(t);
      const v = Math.min(1, Math.max(0, raw)), i = r * cols + c; f[i] = v; b[i] = Math.round(v * 255);
    }
  }
  return { cols, rows: n, f, b };
}

/** The lowest and highest water over a stretch of time (sampled every 10 minutes). */
export function rangeOf(Y, start, end) {
  let lo = Infinity, hi = -Infinity;
  for (let t = start; t <= end; t += 10 * 60e3) { const v = Y.s.feet(t); if (v < lo) lo = v; if (v > hi) hi = v; }
  return { lo, hi };
}

/** January, in local standard time: the span the January and cut screens print. */
export const january = (Y) => ({ start: Y.span.start, end: Y.span.start + 31 * DAY });

/**
 * How much later each row's highest water comes than the row before's, measured off the rows themselves (minutes, the
 * median over the rows). Real for whatever place and row length is showing.
 */
export function measuredSlip(Y, lay) {
  const C = 480, peaks = [];
  for (let r = 0; r < lay.rows; r++) {
    let best = -Infinity, bi = 0; const v = new Float32Array(C);
    for (let c = 0; c < C; c++) { v[c] = Y.s.feet(lay.timeAt(r, c / C)); if (v[c] > best) { best = v[c]; bi = c; } }
    const l = v[(bi + C - 1) % C], m = v[bi], n = v[(bi + 1) % C], den = l - 2 * m + n, off = den ? 0.5 * (l - n) / den : 0;
    peaks.push((bi + off) / C);
  }
  const rowMin = lay.rowH * 60, d = [];
  for (let r = 1; r < peaks.length; r++) { let x = peaks[r] - peaks[r - 1]; if (x > 0.5) x -= 1; if (x < -0.5) x += 1; d.push(x * rowMin); }
  d.sort((p, q) => p - q);
  return d[d.length >> 1];
}

/**
 * One calendar day (local standard time, day 0 = Jan 1): how far the water rises and falls (highest minus lowest, sampled
 * every 10 minutes) and how many highs it has (the engine's turns()).
 */
export function dayOf(Y, d) {
  const t0 = Y.span.start + d * DAY;
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= 144; k++) { const v = Y.s.feet(t0 + k * 10 * 60e3); if (v < lo) lo = v; if (v > hi) hi = v; }
  const ts = turns(Y.s, t0, t0 + DAY - 1);
  return { range: hi - lo, hi, lo, highs: ts.filter((p) => p.high).length, ts };
}

/** The sweep: worst hourly difference from NOAA per station, after and before the fix. j = sweep-2027.json. */
export function sweepStats(j) {
  const rows = j.rows.filter((r) => r[4] != null);
  const by = (k) => { const s = [...rows].sort((a, b) => a[k] - b[k]); return { worst: s[s.length - 1], median: s[s.length >> 1][k], over: s.filter((r) => r[k] > 0.05).length }; };
  return { n: rows.length, after: by(3), before: by(4) };
}
