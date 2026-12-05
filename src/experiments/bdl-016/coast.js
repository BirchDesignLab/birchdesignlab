/**
 * BDL-016: the seven coasts the page can print (the README's seven, ported in engine/data) and the one it opens on.
 * Pure (no DOM), so the page's static words (Experiment.astro, at build) and its script (stage.js) read the same place.
 */
import stationsJson from './engine/data/stations-7.json';
import harmonics from './engine/data/harmonics-7.json';
import { fourOf, formFactor, tideKind } from './engine/src/swatch.js';

/** The coast the page opens on: Eastport, Maine, the README's hero, whose two clean tides a day read at once. One of the seven ids below. */
export const START = '8410140';

/** The seven, in the README's order, each with its plain kind of tide (the app's own words, from its four main tides). */
export const COASTS = stationsJson.stations.map(([id, name, state, lat, lng, tz, label]) => {
  const four = fourOf(harmonics.names, harmonics.stations[id]);
  return { id, name, state, lat, lng, tz, label, short: label.split(',')[0], kind: four ? tideKind(formFactor(four)) : '' };
});
export const coast = (id) => COASTS.find((c) => c.id === id) || COASTS[0];

/** One sentence on how often the sea comes in at a place, by its kind. */
export function howOften(kind) {
  if (kind === 'two tides a day') return 'The sea comes in twice a day here, a little later each day.';
  if (kind === 'two uneven tides a day') return 'The sea comes in twice a day here, one tide bigger than the other, a little later each day.';
  if (kind === 'mostly one tide a day') return 'The sea comes in about once a day here.';
  return 'The sea comes in once a day here.';
}
