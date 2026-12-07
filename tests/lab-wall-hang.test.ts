import { describe, expect, it } from 'vitest';
import { AGE_STEP, DESK_FILL_ROWS, DESK_ROW_RATIO, RULES, apportion, bandWidths, checkPieces, fallbackMaps, hangMaps, hangSize, orderPieces } from '../src/lib/lab-wall/hang';
import type { HangPiece, Size } from '../src/lib/lab-wall/hang';
import { layoutWall } from '../src/lib/lab-wall/layout';
import type { MapSpec, Rect, WallKind, WallMaps } from '../src/lib/lab-wall/layout';
import { FEATURED, IDS, MAPS, ONE_WINDOW, PIECES, SCROLLS, lab } from './helpers/lab-hang';

const KINDS: WallKind[] = ['desk', 'tablet', 'phone'];
const area = (c: [number, number, number, number]) => c[2] * c[3];

/** A synthetic Lab: n pieces, one a day back from 2026-12-01, sizes cycling, the first `f` featured. */
function synth(n: number, f = 3, sizes: Size[] = ['large', 'small', 'medium', 'small']): HangPiece[] {
  return Array.from({ length: n }, (_, i) => ({
    id: 'p-' + String(i).padStart(3, '0'),
    date: new Date(Date.UTC(2026, 11, 1 - i)).toISOString().slice(0, 10),
    size: sizes[i % sizes.length]!,
    ...(i < f ? { featured: i + 1 } : {}),
  }));
}

/** The real Lab with `n` new large pieces at the top, newest first: what a new entry's branch does to it. */
const plusLarge = (n: number): HangPiece[] => [...PIECES, ...Array.from({ length: n }, (_, i) => ({ id: `new-${i}`, date: `2027-01-${String(10 - i).padStart(2, '0')}`, size: 'large' as const }))];

/** Every map covers its whole mosaic exactly once, and holds every piece. */
function expectTiled(maps: WallMaps, ids: string[]) {
  for (const kind of KINDS) {
    const spec = maps[kind];
    const seen = new Map<string, string>();
    expect(Object.keys(spec.cells).sort(), `${kind} holds every piece`).toEqual([...ids].sort());
    for (const [id, [c, r, w, h]] of Object.entries(spec.cells)) {
      expect(w, `${kind} ${id} width`).toBeGreaterThan(0);
      expect(h, `${kind} ${id} height`).toBeGreaterThan(0);
      expect(c + w, `${kind} ${id} right`).toBeLessThanOrEqual(spec.cols);
      expect(r + h, `${kind} ${id} bottom`).toBeLessThanOrEqual(spec.rows);
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) {
        const at = x + ',' + y;
        expect(seen.has(at), `${kind}: ${id} overlaps ${seen.get(at)} at ${at}`).toBe(false);
        seen.set(at, id);
      }
    }
    expect(seen.size, `${kind}: no hole`).toBe(spec.cols * spec.rows);
  }
}

/** Reading order: top to bottom, then left to right, by each cell's top-left corner. */
const reading = (spec: MapSpec) => Object.entries(spec.cells).sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0]).map(([id]) => id);

describe('the hang: the rule', () => {
  it('puts the featured pieces first, by their number, then the rest newest first', () => {
    const p = (id: string, date: string, featured?: number): HangPiece => ({ id, date, size: 'small', ...(featured ? { featured } : {}) });
    const got = orderPieces([p('a', '2026-01-01'), p('b', '2026-06-01'), p('c', '2025-01-01', 2), p('d', '2026-03-01'), p('e', '2024-01-01', 1)]).map((x) => x.id);
    expect(got).toEqual(['e', 'c', 'b', 'd', 'a']);
    // a tie on the day goes to the higher designation, the newer piece
    expect(orderPieces([p('bdl-008', '2026-09-05'), p('bdl-009', '2026-09-05')]).map((x) => x.id)).toEqual(['bdl-009', 'bdl-008']);
  });

  it('hangs today\'s wall as the founder called it: the Portal, Parallax and the Data Map lead, then newest first', () => {
    expect(IDS.slice(0, 3)).toEqual(['bdl-010', 'bdl-014', 'bdl-012']);
    // Cheer and Chatter is pinned (wall.hangDate) to the slot the Data Map left: after the Drawing Set, ahead of the September pieces
    expect(IDS.slice(IDS.indexOf('bdl-013'), IDS.indexOf('bdl-013') + 3)).toEqual(['bdl-013', 'bdl-005', 'bdl-009']);
    const rest = PIECES.filter((p) => p.featured === undefined);
    const dates = IDS.slice(3).map((id) => rest.find((p) => p.id === id)!.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(IDS).not.toContain('bdl-003'); // hidden (noindex) until it is built
  });

  it('reads in hang order in every map: the reading order of the tiles is the order of the rule', () => {
    for (const kind of KINDS) expect(reading(MAPS[kind]), kind).toEqual(IDS);
    for (const n of [1, 4, 7, 12, 20, 33]) {
      const pieces = synth(n);
      const ids = orderPieces(pieces).map((p) => p.id);
      const maps = hangMaps(pieces);
      for (const kind of KINDS) expect(reading(maps[kind]), `${kind}, ${n} pieces`).toEqual(ids);
    }
  });

  it('gives the featured pieces their own row on the desktop, the lead the widest of them', () => {
    const cells = MAPS.desk.cells;
    const [lead, ...others] = IDS.slice(0, 3).map((id) => cells[id]!);
    for (const c of [lead!, ...others]) expect(c[1], 'the featured row is the top row').toBe(0);
    for (const c of others) expect(lead![2]).toBeGreaterThan(c[2]);
    // nothing else shares the featured row
    for (const id of IDS.slice(3)) expect(cells[id]![1]).toBeGreaterThanOrEqual(lead![3]);
  });

  it('makes the lead the biggest tile in every map, at any count', () => {
    // A new piece alone in the newest band used to be stretched across the whole row, past the lead (one large under the
    // founder's featured row: 24 x 4 = 96 cells against the lead's 12 x 7 = 84). It now takes the next piece up beside it.
    const featuredSizes: Size[] = [...FEATURED, 'medium', 'small', 'large', 'large', 'small'];
    const sweep = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((f) => [1, 2, 3, 4, 5, 7, 9, 13, 20, 30].flatMap((n) =>
      (['large', 'medium', 'small'] as const).map((s) => lab(featuredSizes.slice(0, f), Array<Size>(n).fill(s), `f${f}`))));
    const sets = [PIECES, plusLarge(1), plusLarge(2), plusLarge(3), ONE_WINDOW.pieces, SCROLLS.pieces, synth(8), synth(9), synth(12), synth(13), synth(20), synth(12, 1), synth(12, 5), synth(20, 7), synth(20, 10), ...sweep];
    for (const pieces of sets) {
      const maps = hangMaps(pieces);
      const lead = orderPieces(pieces)[0]!.id;
      for (const kind of KINDS) {
        const cells = maps[kind].cells;
        for (const [id, c] of Object.entries(cells)) if (id !== lead) expect(area(cells[lead]!), `${kind}, ${pieces.length} pieces: ${lead} vs ${id}`).toBeGreaterThan(area(c));
      }
    }
  });

  it('sizes a tile by its entry: in one band a larger piece is never narrower than a smaller one', () => {
    for (const pieces of [PIECES, synth(12), synth(20), synth(33)]) {
      const maps = hangMaps(pieces);
      const ordered = orderPieces(pieces).filter((p) => p.featured === undefined);
      const sizeOf = new Map(ordered.map((p, rank) => [p.id, hangSize(p.size, rank)]));
      const rank = (s: Size) => ['small', 'medium', 'large'].indexOf(s);
      for (const kind of KINDS) {
        const bands = new Map<number, string[]>();
        for (const [id, c] of Object.entries(maps[kind].cells)) if (sizeOf.has(id)) bands.set(c[1], [...(bands.get(c[1]) ?? []), id]);
        for (const ids of bands.values()) for (const a of ids) for (const b of ids) {
          if (rank(sizeOf.get(a)!) > rank(sizeOf.get(b)!)) expect(maps[kind].cells[a]![2], `${kind}: ${a} vs ${b}`).toBeGreaterThanOrEqual(maps[kind].cells[b]![2]);
        }
      }
    }
  });

  it('never gives an older piece more room than a newer one of the same size: the slack goes to the newest band', () => {
    // (one size throughout: all small at any count, which is where old pieces end up; medium and large while none has aged.
    // Where a band mixes sizes, its shorter member takes the band's height, so sizes are compared within one size only.)
    // (And the real Lab with one, two and three new large pieces, and both synthetic Labs: a band under the newest that
    // falls short of its row gives its spare columns to its newest pieces, so its older large pieces are not widened past
    // the new ones above them.)
    const sets = [PIECES, plusLarge(1), plusLarge(2), plusLarge(3), ONE_WINDOW.pieces, SCROLLS.pieces, ...[3, 5, 7, 9, 11, 13, 17, 23, 31].map((n) => synth(n, 0, ['small'])), ...[2, 3, 4, 5, 6].flatMap((n) => [synth(n, 0, ['medium']), synth(n, 0, ['large'])]), synth(20, 3, ['small'])];
    for (const pieces of sets) {
      const maps = hangMaps(pieces);
      const ordered = orderPieces(pieces).filter((p) => p.featured === undefined);
      for (const kind of KINDS) {
        const bySize = new Map<Size, string[]>();
        ordered.forEach((p, rank) => { const s = hangSize(p.size, rank); bySize.set(s, [...(bySize.get(s) ?? []), p.id]); });
        for (const ids of bySize.values()) for (let i = 1; i < ids.length; i++) {
          expect(area(maps[kind].cells[ids[i]!]!), `${kind}, ${pieces.length} pieces: ${ids[i]} vs newer ${ids[i - 1]}`).toBeLessThanOrEqual(area(maps[kind].cells[ids[i - 1]!]!));
        }
      }
    }
  });

  it('lets old pieces shrink: one size smaller for every AGE_STEP newer pieces ahead of them', () => {
    expect(AGE_STEP).toBe(6);
    expect(hangSize('large', 0)).toBe('large');
    expect(hangSize('large', AGE_STEP - 1)).toBe('large');
    expect(hangSize('large', AGE_STEP)).toBe('medium');
    expect(hangSize('large', 2 * AGE_STEP)).toBe('small');
    expect(hangSize('small', 50)).toBe('small');
    // all large: the tiles further down the order are never bigger than the ones above them
    const big = hangMaps(synth(24, 0, ['large']));
    for (const kind of KINDS) {
      const order = reading(big[kind]);
      const areas = order.map((id) => area(big[kind].cells[id]!));
      const first = areas.slice(0, AGE_STEP), late = areas.slice(2 * AGE_STEP);
      expect(Math.max(...late), kind).toBeLessThan(Math.min(...first));
    }
  });

  it('lands a new piece near the top on its own, and in its spot when it is featured', () => {
    const fresh: HangPiece = { id: 'bdl-099', date: '2027-01-15', size: 'medium' };
    const maps = hangMaps([...PIECES, fresh]);
    for (const kind of KINDS) {
      const order = reading(maps[kind]);
      expect(order.indexOf('bdl-099'), kind).toBe(3);
      // the first band under the featured pieces
      const featuredBottom = Math.max(...IDS.slice(0, 3).map((id) => maps[kind].cells[id]![1] + maps[kind].cells[id]![3]));
      expect(maps[kind].cells['bdl-099']![1], kind).toBe(featuredBottom);
    }
    const promoted = hangMaps([...PIECES.map((p) => (p.featured === 3 ? { ...p, featured: 4 } : p)), { ...fresh, featured: 3 }]);
    expect(reading(promoted.desk).slice(0, 4)).toEqual(['bdl-010', 'bdl-014', 'bdl-099', 'bdl-012']);
  });

  it('tiles every map exactly, with every piece and no hole, at any count', () => {
    expectTiled(MAPS, IDS);
    for (const n of [1, 2, 3, 4, 5, 9, 12, 13, 20, 33]) for (const f of [0, 1, 3, 6]) {
      const pieces = synth(n, Math.min(f, n));
      expectTiled(hangMaps(pieces), pieces.map((p) => p.id));
    }
  });

  it('keeps the desktop wall one window while it fits, and lets it scroll, at a row unit from the width, past that (#338)', () => {
    // both regimes, from synthetic Labs, whatever the real catalog holds today
    expect(ONE_WINDOW.maps.desk.rows).toBeLessThanOrEqual(DESK_FILL_ROWS);
    expect(ONE_WINDOW.maps.desk.ratio).toBeNull();
    expect(SCROLLS.maps.desk.rows).toBeGreaterThan(DESK_FILL_ROWS);
    expect(SCROLLS.maps.desk.ratio).toBe(DESK_ROW_RATIO);
    // the edge: a hang exactly DESK_FILL_ROWS tall is still one window, and one more piece makes it scroll
    const edge = hangMaps(lab(FEATURED, Array<Size>(6).fill('large')));
    expect(edge.desk.rows).toBe(DESK_FILL_ROWS);
    expect(edge.desk.ratio).toBeNull();
    const over = hangMaps(lab(FEATURED, Array<Size>(7).fill('large')));
    expect(over.desk.rows).toBeGreaterThan(DESK_FILL_ROWS);
    expect(over.desk.ratio).toBe(DESK_ROW_RATIO);
    // the rows alone decide it, at any count, the real Lab and the real Lab with new pieces included
    for (const pieces of [PIECES, plusLarge(1), plusLarge(2), plusLarge(3), ...[1, 4, 9, 12, 13, 14, 15, 16, 20, 30, 40].map((n) => synth(n))]) {
      const desk = hangMaps(pieces).desk;
      expect(desk.ratio, `${pieces.length} pieces, ${desk.rows} rows`).toBe(desk.rows <= DESK_FILL_ROWS ? null : DESK_ROW_RATIO);
    }
    // a wall that scrolls takes its height from its width alone: what sits above it (a late font) cannot move it
    const box = (top: number, vh = 900) => ({ width: 1440, viewportWidth: 1440, viewportHeight: vh, topHeight: top });
    for (const many of [SCROLLS.maps, hangMaps(synth(30))]) {
      const a = layoutWall(Object.keys(many.desk.cells), box(220), many);
      const b = layoutWall(Object.keys(many.desk.cells), box(244, 700), many);
      expect(a.fill).toBe(false);
      expect(a.height).toBe(b.height);
      expect(a.rects).toEqual(b.rects);
      // and it is taller than the room a 1440 x 900 window leaves it, so it does scroll
      expect(a.height).toBeGreaterThan(900 - 220);
    }
    // the tablet and the phone always follow the width
    for (const maps of [MAPS, ONE_WINDOW.maps, SCROLLS.maps]) {
      expect(maps.tablet.ratio).toBeGreaterThan(0);
      expect(maps.phone.ratio).toBeGreaterThan(0);
    }
  });

  it('keeps tiles wide enough as the Lab grows: 150px on a 1280 desktop, 180px on a tablet at 720, 170px on a 360 phone', () => {
    const minW = (maps: WallMaps, vw: number, wall = vw) => {
      const L = layoutWall(Object.keys(maps[vw < 720 ? 'phone' : vw < 1100 ? 'tablet' : 'desk'].cells), { width: wall, viewportWidth: vw, viewportHeight: 800, topHeight: 220 }, maps);
      return Math.min(...Object.values(L.rects).map((r: Rect) => r.w));
    };
    for (const pieces of [PIECES, synth(12), synth(20), synth(33)]) {
      const maps = hangMaps(pieces);
      expect(minW(maps, 1280), `desk, ${pieces.length}`).toBeGreaterThanOrEqual(150);
      expect(minW(maps, 720, 705), `tablet, ${pieces.length}`).toBeGreaterThanOrEqual(180);
      expect(minW(maps, 360), `phone, ${pieces.length}`).toBeGreaterThanOrEqual(170);
    }
  });

  it('gives each map its own column count and gap from one table', () => {
    for (const kind of KINDS) {
      expect(MAPS[kind].cols).toBe(RULES[kind].cols);
      expect(MAPS[kind].gap).toBe(RULES[kind].gap);
    }
  });
});

describe('the hang: its parts', () => {
  it('apportions whole columns that add up exactly, in proportion, ties to the earlier', () => {
    expect(apportion([6, 8, 8], 24)).toEqual([6, 9, 9]);
    expect(apportion([4, 4, 4, 4, 4, 4], 24)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(apportion([3, 2], 6)).toEqual([4, 2]);
    expect(apportion([1, 1, 1], 2)).toEqual([1, 1, 0]);
    expect(apportion([], 6)).toEqual([]);
    for (let t = 1; t < 30; t++) expect(apportion([5, 3, 2, 7], t).reduce((a, b) => a + b, 0)).toBe(t);
  });

  it('fills a band: the newest in proportion, an older one by giving its spare columns to its newest pieces first', () => {
    // the newest band: in proportion, by largest remainder (as apportion)
    expect(bandWidths([8], 24, true)).toEqual([24]);
    expect(bandWidths([8, 6], 24, true)).toEqual([14, 10]);
    expect(bandWidths([6, 8, 8], 24, true)).toEqual([6, 9, 9]);
    // an older band: its spare goes to its newest pieces, each up to the band's widest, before anything is shared out
    expect(bandWidths([6, 8, 8], 24, false)).toEqual([8, 8, 8]);
    expect(bandWidths([8, 4, 4, 6], 24, false)).toEqual([8, 6, 4, 6]);
    expect(bandWidths([4, 8, 4], 24, false)).toEqual([8, 8, 8]);
    // past that, in proportion; a tie for a column goes to the larger piece, then the newer
    expect(bandWidths([8, 8], 24, false)).toEqual([12, 12]);
    expect(bandWidths([4, 4, 4, 4, 4], 24, false)).toEqual([5, 5, 5, 5, 4]);
    expect(bandWidths([2, 3], 6, false)).toEqual([3, 3]);
    // every way: the row is filled exactly, and a larger piece is never narrower than a smaller one
    const sizes = [4, 6, 8];
    for (let n = 1; n <= 6; n++) for (let t = 0; t < 3 ** n; t++) {
      const want = Array.from({ length: n }, (_, i) => sizes[Math.floor(t / 3 ** i) % 3]!);
      if (want.reduce((a, b) => a + b, 0) > 24) continue;
      for (const newest of [true, false]) {
        const got = bandWidths(want, 24, newest);
        expect(got.reduce((a, b) => a + b, 0), `${want} ${newest}`).toBe(24);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (want[i]! > want[j]!) expect(got[i]!, `${want} ${newest}`).toBeGreaterThanOrEqual(got[j]!);
      }
    }
  });

  it('refuses two pieces in one featured spot, or a piece listed twice', () => {
    expect(() => checkPieces([{ id: 'a', date: '2026-01-01', size: 'small', featured: 1 }, { id: 'b', date: '2026-01-01', size: 'small', featured: 1 }])).toThrow(/featured spot 1/);
    expect(() => checkPieces([{ id: 'a', date: '2026-01-01', size: 'small' }, { id: 'a', date: '2026-02-01', size: 'small' }])).toThrow(/twice/);
    expect(() => checkPieces(PIECES)).not.toThrow();
  });

  it('hangs a page whose hang block is lost as plain small tiles, in the order given, still sound', () => {
    const maps = fallbackMaps(IDS);
    expectTiled(maps, IDS);
    for (const kind of KINDS) expect(reading(maps[kind]), kind).toEqual(IDS);
  });
});
