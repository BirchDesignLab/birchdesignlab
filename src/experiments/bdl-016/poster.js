/**
 * BDL-016: the poster file, as the tool makes it. The year's sun print at one place on an 18 x 24 in sheet, drawn
 * offscreen by the tool's own poster renderer (engine/src/sunprint.js renderSunPrint), then the type set onto the pixels
 * and saved as a PNG. The layout, the words and the moon marks are the app's own (yearOfTheTides app/src/print.js
 * typeset and paint), ported here with rows fixed to moon days and the year fixed to 2027, the year this page prints
 * (the moons come from engine/data/quarters-2027.json). Loaded on the first click, never with the page.
 */
import { renderSunPrint } from './engine/src/sunprint.js';
import { palette } from './engine/src/palette.js';
import { layout, fieldGrid, yearSpan, ft1, MOON_DAY_H, HOUR } from './engine/src/field.js';
import quartersJson from './engine/data/quarters-2027.json';

// The sheet in hundredths of an inch; the print's box on it (app/src/print.js).
const PW = 1800, PH = 2400, X0 = 240, X1 = 1560, Y0 = 260, Y1 = 1840;
const BRUSH = 1.6, SERIF = 'Gelasio, Georgia, serif';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
const day = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return m ? `${MONTHS[m - 1]} ${d}, ${y}` : String(iso); };
export const slug = (s) => s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_-]+/g, '-');

const meter = document.createElement('canvas').getContext('2d');
const width = (txt, size, it) => { meter.font = `${it ? 'italic ' : ''}100px ${SERIF}`; return (meter.measureText(txt).width * size) / 100; };
function wrap(txt, size, w) {
  const lines = [''];
  for (const word of txt.split(' ')) { const t = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word; if (width(t, size) <= w || !lines[lines.length - 1]) lines[lines.length - 1] = t; else lines.push(word); }
  return lines;
}

function typeset({ station, year, series, lay, quarters }) {
  const out = [], text = (txt, x, y, size, o, it = false, anchor = 'start') => out.push({ text: txt, x, y, size, o, it, anchor });
  const yOf = (ms) => Y0 + (lay.rowOf(ms) / (lay.rows - 1)) * (Y1 - Y0), BW = X1 - X0;
  text('each row: one moon day, 24 h 50 min', PW / 2, Y0 - 30, 22, 0.72, true, 'middle');
  for (let m = 0; m < 12; m++) text(MONTHS[m], X0 - 30, yOf(Date.UTC(year, m, 1) - station.tz * HOUR + 12 * HOUR) + 8, 25, 0.76, true, 'end');
  for (const q of quarters) { const y = yOf(q.ms); if (y >= Y0 - 2 && y <= Y1 + 2) out.push({ moon: q.quarter, x: X1 + 34, y, r: 6.5, north: station.lat >= 0 }); }
  const name = station.label, yw = width(String(year), 72, true) + 60, room = BW - yw;
  let lines = [name], size = Math.min(92, (92 * room) / width(name, 92));
  if (size < 64) {
    const parts = name.split(', '); let best = 0;
    for (let i = 1; i < parts.length; i++) { const l = [parts.slice(0, i).join(', ') + ',', parts.slice(i).join(', ')], s = Math.min(76, (92 * room) / Math.max(...l.map((t) => width(t, 92)))); if (s > best) { best = s; lines = l; } }
    size = Math.max(best, size);
    if (lines.length === 1) lines = [name];
  }
  const tb = Y1 + 92 + size * 0.72;
  lines.forEach((l, i) => text(l, X0, tb + i * size * 1.08, size, 0.94));
  text(String(year), X1, tb, 72, 0.8, true, 'end');
  const sub = tb + (lines.length - 1) * size * 1.08 + 58;
  text('Predicted tides through the year, printed as a sun print. Pale is high water, deep blue is low.', X0, sub, 24, 0.8, true);
  text(`${Math.abs(station.lat).toFixed(3)}° ${station.lat < 0 ? 'S' : 'N'}, ${Math.abs(station.lng).toFixed(3)}° ${station.lng < 0 ? 'W' : 'E'}`, X1, sub, 22, 0.66, true, 'end');
  const src = `computed from NOAA CO-OPS harmonic constants for station ${station.id}, fetched ${day(series.fetched)}`;
  const cols = [
    'Each row is one moon day of 24 h 50 min, the time the moon takes to come round again, so its tides stack into columns. January is at the top. Across each row the water rises and falls: pale where it stands high, deep blue where it falls away. Months at the left; at the right the moon, new, first quarter, full and last quarter, on its days.',
    `Predicted tides, not measurements: wind, weather and rivers move the water too. Not for navigation. Printed to this place's own range, ${ft1(series.min)} to ${ft1(series.max)} ft above mean lower low water, so a small tide prints as strongly as a large one and no two places share a scale. Tides ${src}. Moon from astronomy-engine. Not a NOAA product.`,
  ];
  const cw = (BW - 80) / 2, cy = sub + 76;
  cols.forEach((c, i) => wrap(c, 16.5, cw).forEach((l, k) => text(l, X0 + i * (cw + 80), cy + k * 25, 16.5, 0.72)));
  return out;
}

function paint(g, marks, k) {
  g.fillStyle = g.strokeStyle = palette().ink; g.textBaseline = 'alphabetic';
  for (const m of marks) {
    if (m.text != null) { g.globalAlpha = m.o; g.font = `${m.it ? 'italic ' : ''}${m.size * k}px ${SERIF}`; g.textAlign = { start: 'left', middle: 'center', end: 'right' }[m.anchor]; g.fillText(m.text, m.x * k, m.y * k); continue; }
    const x = m.x * k, y = m.y * k, r = m.r * k; g.globalAlpha = 0.6; g.lineWidth = 1.6 * k; g.beginPath();
    if (m.moon === 0) { g.arc(x, y, r + 0.8 * k, 0, 7); g.fill(); continue; }
    g.arc(x, y, r, 0, 7); g.stroke(); if (m.moon === 2) continue;
    g.beginPath(); g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, (m.moon === 1) === m.north); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}

/**
 * The poster as a PNG Blob. station: a coast from coast.js; series: its hourly tides over the year (from a day before
 * it, as the app loads them). Returns { png, name, size }.
 */
export async function posterPng(station, series, year = 2027) {
  const lay = layout(yearSpan(station, year), MOON_DAY_H);
  if (document.fonts) await Promise.all([`100px ${SERIF}`, `italic 100px ${SERIF}`].map((f) => document.fonts.load(f))).catch(() => {});
  const quarters = quartersJson.map(([ms, quarter]) => ({ ms, quarter }));
  const marks = typeset({ station, year, series, lay, quarters }), k0 = phone() ? 1.12 : 1.5;
  const { canvas } = renderSunPrint(fieldGrid(series, lay, 256), Math.round(PW * k0), Math.round(PH * k0), { x0: X0 / PW, y0: Y0 / PH, x1: X1 / PW, y1: Y1 / PH }, k0 * BRUSH);
  try {
    paint(canvas.getContext('2d'), marks, canvas.width / PW);
    const png = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('the poster did not encode'))), 'image/png'));
    return { png, name: `${slug(station.label)}-tides-${year}`, size: [canvas.width, canvas.height] };
  } finally { canvas.width = canvas.height = 1; }
}
