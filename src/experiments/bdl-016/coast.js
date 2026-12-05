/**
 * BDL-016: the seven coasts the page can print (the README's seven, ported in engine/data), the one the page opens on,
 * and the one the coasts screen opens on. Pure (no DOM), so the page's static words (Experiment.astro, at build) and its
 * script (stage.js) read the same place.
 */
import stationsJson from './engine/data/stations-7.json';
import harmonics from './engine/data/harmonics-7.json';
import { fourOf, formFactor, tideKind } from './engine/src/swatch.js';
import { makeYear, rangeOf } from './tides.js';

/** The coast the page opens on: Eastport, Maine, the README's hero, whose two clean tides a day read at once. */
export const START = '8410140';
/** The coast the coasts screen and the poster open on: St. Louis Bay, one tide a day, bands where Eastport has columns. */
export const WALL = '8747437';

/**
 * The app's four words for a kind of tide, said plainly for a stranger: "two uneven tides a day" is two tides of
 * different sizes.
 */
export const plain = (kind) => (kind === 'two uneven tides a day' ? 'two tides a day, one bigger' : kind);

/** The seven, in the README's order, each with its kind of tide (the app's own test, on its four main tides). */
export const COASTS = stationsJson.stations.map(([id, name, state, lat, lng, tz, label]) => {
  const four = fourOf(harmonics.names, harmonics.stations[id]), kind = four ? tideKind(formFactor(four)) : '';
  return { id, name, state, lat, lng, tz, label, short: label.split(',')[0], kind, says: plain(kind) };
});
export const coast = (id) => COASTS.find((c) => c.id === id) || COASTS[0];

/** How far the water rises and falls over 2027 at a coast, lowest to highest (sampled every 10 minutes), in whole feet. */
const ranges = new Map();
export function rangeFt(id) {
  if (!ranges.has(id)) { const Y = makeYear(coast(id), harmonics, 2027, 1), r = rangeOf(Y, Y.span.start, Y.span.end); ranges.set(id, Math.round(r.hi - r.lo)); }
  return ranges.get(id);
}

/** One sentence on how often the sea comes in at a place, by its kind. */
export function howOften(kind) {
  if (kind === 'two tides a day') return 'The sea comes in twice a day here, a little later each day.';
  if (kind === 'two uneven tides a day') return 'The sea comes in twice a day here, one tide bigger than the other, a little later each day.';
  if (kind === 'mostly one tide a day') return 'The sea comes in about once a day here.';
  return 'The sea comes in once a day here.';
}
