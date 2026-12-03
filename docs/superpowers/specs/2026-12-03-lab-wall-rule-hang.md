# Lab wall: the rule-driven hang (#152, folds in #338)

Plan, 12-03-26. Status: **go given 12-03-26**; the founder's calls are below and override anything in the plan that
disagrees with them.

## The founder's calls (12-03-26)

- **A featured row, then the rest chronological.** The featured pieces sit in their own row; everything else follows in
  date order, newest first, and the reading order is never shuffled to pack the tiles.
- **Entry size is declared when the entry is made**: `wall.size: small | medium | large`, required. Starting values:
  small for 001, 002, 005, 006, 007, 008, 009 (and the hidden 003); medium for 011; large for 010, 012, 013, 014.
  Featured: 010 (1), 014 (2), 005 (3).
- **Parallax's miniature is grabbed from its page**: the hero (the stereo field of terms and the focus plane that
  sharpens the wordmark) ported to a canvas miniature, `src/lib/lab-wall/minis/bdl-014.ts`.
- **Chronological wins**: no look-ahead pairing; within a band, widths follow size, and a piece only ever sits after
  every newer piece. Old pieces shrink by stepping down one size for every six newer pieces ahead of them.

What changed from the draft below: the desktop has a featured row (lead two shares, the others one) rather than a lead
spanning two bands; the desktop's row count is the sum of its bands (14 today) rather than a fixed 12; the phone pairs
in strict order (a lone small piece at a break goes full width).

## The rule (founder, 12-03-26)

A couple of featured spots lead (today the Portal BDL-010, Parallax BDL-014, Cheer and Chatter BDL-005). Every other
piece follows in date order, newest first. A tile's size follows the size of its Lab entry. Old pieces drift to the
bottom and shrink; a new piece is either featured or lands near the top on its own. Desktop, tablet and phone maps are
generated from that, not drawn by hand. The spill row goes away, and #338 with it.

## What "entry size" is measured from (call 1)

Measured today, body words / images in the body / hero:

| Entry | Words | Images | Hero |
|---|---|---|---|
| BDL-005 Cheer and Chatter | 1922 | 10 | yes |
| BDL-011 Field Guide | 1074 | 6 | yes |
| BDL-009 Bayou Kitchen | 620 | 0 | yes |
| BDL-008 Magnolia & Mane | 349 | 0 | yes |
| BDL-006 The Regulator | 233 | 0 | no |
| BDL-013 The Drawing Set | 217 | 0 | no |
| BDL-012 The Data Map | 173 | 0 | no |
| BDL-014 Parallax | 160 | 0 | no |
| BDL-007 The Shining Tree | 130 | 0 | no |
| BDL-001 The Bark Engine | 113 | 0 | no |
| BDL-002 The Styleguide | 96 | 0 | no |
| BDL-010 The Portal | 65 | 0 | no |

A measure derived from the writeup only sorts studies from experiments: every experiment's entry is a short wall label
around a piece you play, so the Portal (the biggest piece in the Lab) measures smallest and the Data Map and the Drawing
Set (today two of the three next pieces) measure the same as the Styleguide.

**Recommended: an explicit size on the entry**, `wall.size: l | m | s` in the frontmatter, defaulting to `m`, so a new
entry needs nothing and the founder sizes a piece in one line. Proposed starting values (today's tiers):

| Size | Pieces |
|---|---|
| l | BDL-011 Field Guide, BDL-012 Data Map, BDL-013 Drawing Set |
| m | BDL-001 Bark Engine, BDL-002 Styleguide, BDL-006 Regulator, BDL-007 Shining Tree |
| s | BDL-008 Magnolia & Mane, BDL-009 Bayou Kitchen |

(Featured pieces carry a size too; it only matters on the day they stop being featured.)

The alternative, if the founder means the writeup literally: derive it (words / 300 + images, bucketed into l/m/s),
with `wall.size` as an override. Today that makes 005 and 011 large, 009 and 008 medium, everything else small.

## Schema

`src/lib/lab-schema.ts`, on the shared base (both branches), optional:

```yaml
wall:
  featured: 1   # featured spot, 1 leads; absent = not featured
  size: l       # l | m | s, default m
```

Schema tests: unknown keys rejected (the branches are strict), featured is a positive integer, two entries may not share
a featured number (a collection-level check in the test over the real content, and a build-time throw in the generator).

## The generator

New pure module `src/lib/lab-wall/hang.ts`: `orderPieces(pieces)` and `hangMaps(pieces) -> Record<WallKind, MapSpec>`,
where a piece is `{ id, date, featured?, size }`. No DOM, no Astro.

1. **Order.** Featured by number, then the rest by date, newest first (ties: designation, higher first).
2. **Bands.** Each map is a stack of bands, top to bottom; a band is a run of the order laid side by side at one height.
   Band heights step down the page, so a piece's tile shrinks as newer pieces push it down. Within a band, widths
   follow size (l : m : s about 3 : 2 : 1.5, then a small step down for age), rounded to whole columns by largest
   remainder so every band fills its row exactly: no holes, nothing overlaps, by construction.
3. **Desktop** (24 columns, fills the window under the header, as now). The lead takes the left half and spans the
   first two bands; the other featured pieces share the right half of band one; the next three share the right half of
   band two; the rest go full width below in bands of up to six. The rows are shared out so the lead keeps about 40% of
   the wall. Today that is roughly:

   ```
   cols 0-11            12-17      18-23
   Portal (12x9)        Parallax   C&C        rows 0-4
                        FG  DS  DM (4x4 each) rows 5-8
   009 008 007 006 002 001 (one band, 3-5 cols wide, 3 rows)   rows 9-11
   ```

   While every tile clears a floor at 1280x720 (about 150 px wide; the current smallest is 4 columns, about 205 px at
   1280), the desktop wall stays one window. Past that count it grows below the fold with a row unit taken from the
   column width (as the tablet's is), never from the window height minus the wall's top: that is the #338 rule, so no
   future growth can bring the bug back. At 12 pieces it is one window.
4. **Tablet** (6 columns, scrolls): the lead full width, then featured and `l` pieces two up (3 + 3), `m` and `s` three
   up (2 + 2 + 2), band heights stepping down. No tile under 2 columns (225 px at 720), as now.
5. **Phone** (2 columns, scrolls): the lead full width and 7 units tall; the other featured and `l` pieces full width, 4
   tall; `m` and `s` two up in order, a pair as tall as its larger member. A lone piece at a pair break pairs with the
   next one (a one-step look-ahead) rather than leaving a hole; the reading order moves by one at most.

## Where the maps live at run time (and why wall.ts is not touched)

`LabWall.astro` runs `hangMaps` at build over the listed entries and writes the result in a second JSON block,
`data-lw="hang"`, next to the existing data block. `layoutWall(ids, box, maps)` takes the maps as an argument instead of
the hand-drawn constants; `measureWall` in `reserve.ts` (already the browser-side reader) reads the block once and
passes it. The inline first-paint script reads the same block instead of the baked `MAPS`. The engine (`wall.ts`) and
`boot.ts` only call `measureWall(wallEl, ids)`, so neither changes, and `WallEntry` in `types.ts` keeps its shape. That
keeps this PR off every file #350 touches (`wall.ts`, `types.ts`, `minis/shared.ts`, the 005/008/009 minis).

A piece in the list but missing from the maps cannot happen (both come from the same entries at build), and a test holds
it. If the hang block is unreadable, `measureWall` hangs the ids itself with every piece `m` in list order, so a broken
block still gives a sound wall.

Removed: `DESK`, `TABLET`, `PHONE`, `SPILL_*`, the spill branch in `layoutWall` and its copy in the inline script.
`fill` becomes "desktop and the wall fits one window", true today.

## #338

The six failing robust checks (late font at 1440 and 1280, held box) come from the spill band's row unit following the
wall top. With no spill row, the whole desktop wall is the fill row again, whose lower edge never moves when a font
lands (that path passed before #336). Done when `BASE=... node scripts/lab-wall/robust.mjs` is green twice at 1440
and 1280.

## Parallax (BDL-014) in a featured spot (call 2)

It has no miniature. Options: (a) ship the hang with Parallax as a still tile (its thumb, as it shows today) and build
its miniature as its own task and PR through `bdl-task` (Opus critic), recommended: a miniature is visual work with its
own review loop, and the hang is reviewable without it; (b) build the miniature in this PR.

## Tests (`tests/lab-wall-layout.test.ts`, `tests/lab-wall-hang.test.ts`)

The hand-map tier tests go; the rule tests replace them, run over the real content and over synthetic sets (4, 12, 20
pieces):

- order: featured by number first, then newest first;
- every listed piece has a rectangle; none overlap; every map tiles its mosaic with no hole;
- the lead is the largest tile in every map (about 40% of the desktop wall, about 70% of a phone screen);
- area: among unfeatured pieces of one size, an older one is never larger than a newer one;
- a new unfeatured entry dated today lands in the first band under the featured ones; marking it featured moves it to
  its spot;
- tile floors: 180 px on the tablet at 720 to 1099, 170 px on the phone, 150 px on the desktop at 1280x720;
- the desktop wall is one window (fill) at today's count; past the floor count its height comes from the width alone;
- the inline script still matches `layoutWall` at every map, a scrollbar or not (the existing harness, fed the block).

## Posters

The rest-frame posters (`public/lab-wall/posters/`, `scripts/lab-wall/posters.mjs`) are shot from the live wall per map
and scheme, so every tile whose shape changes needs its poster shot again. Re-run after the hang lands; GPU Chromium.

## Execution

Done in this session (the generator is design work), on `feat/lab-wall-rule-hang` from `main`:

1. Schema + frontmatter values + schema tests.
2. `hang.ts` + its tests (TDD).
3. `layout.ts` / `reserve.ts` switched to the generated maps; spill removed; layout tests rewritten.
4. `LabWall.astro` writes the hang block.
5. Posters re-shot; robust at 1440 and 1280 (twice) with `BASE=` set; screenshots at 1440, 820, 390 in both schemes.
6. One review agent, Opus 5.5 at `high`, over the whole diff (not sensitive code, so not `xhigh`); one fix pass.
7. `npm run verify`, rebase on main once #350 merges, PR with `Closes #152` and `Closes #338`. No merge.

Probe scripts in gitignored `scripts/scratch/lab-wall-hang/`.

## Calls for the founder

1. **Entry size**: explicit `wall.size` with the starting values above (recommended), or derived from the writeup?
2. **Parallax**: still tile now and its miniature as its own task (recommended), or the miniature in this PR?
3. **Size beats age within a band**: by the rule as written, an older `m` sits wider than a newer `s` in the same band
   (today: the Shining Tree wider than Bayou Kitchen). Keep that, or let age win inside a band?
