// Lab presentation layer, Lab pieces, new concepts.
const LB = 'docs/lab-backlog.md';

export default [
  // ───────────────────────── Lab presentation layer
  { k: 'ep-pres', t: 'Lab presentation layer: texture, motion, identity', a: 'Lab presentation', kind: 'Epic', s: 'Waiting', p: 'P1 Next', z: 'L', w: 'Founder hands', wow: 5, src: LB,
    b: `The Lab's four design passes. Density shipped 07-30-26 and Accent shipped 08-13-26 ("loud accents with the relaxed spacing"). Texture and Motion are **on the bench, not picked**: they are tuned live in BDL-006 The Regulator (#136), not drawn as frames.

The standing direction: the Lab rolls heavy. The test is what a non-technical visitor feels in the first five seconds. Do this layer before any new showpiece, because it multiplies every piece that follows.

| Pass | State |
|---|---|
| Density | Shipped, the loose variant |
| Accent | Shipped, the loud variant |
| Texture | Four candidates (paper, laid, hatch, bark) plus an amount dial. Ships at "none" |
| Motion | One motion budget and three row entrances (rise, draw, develop). Ships at "still". GSAP is installed, Lab only |` },

  { k: 'pres-pick', up: 'ep-pres', t: 'Pick the Lab texture and motion on the BDL-006 bench', a: 'Lab presentation', kind: 'Decision', s: 'Waiting', p: 'P1 Next', z: 'XS', w: 'Founder hands', labels: ['decision'], wow: 4, src: LB,
    b: `Starts with a five-minute look at \`/lab/bdl-006/\`, which has not happened yet.

1. Fiddle on the bench.
2. Wear the setting on the real catalog (this browser only).
3. Push the crowns in. The printed line gets pasted over \`LAB_PRESENTATION\` in \`src/lib/lab-presentation.ts\`.

Also settles the fate of BDL-006 itself: list it, demote it or retire it.` },

  { k: 'pres-list-006', up: 'ep-pres', t: 'List BDL-006 The Regulator after the pick', a: 'Lab presentation', kind: 'Task', s: 'Backlog', p: 'P2 Later', z: 'S', w: 'Another item', src: LB,
    b: `Drop \`noindex\`, add a picture, give it a wall miniature and a place in the layout maps. Its heading order skips a level today (h1 to h3). Not ready as of 11-24-26; it stays unlisted until the pick.` },

  { k: 'pres-stages', up: 'ep-pres', t: 'Lab stages still show placeholder texture treatment', a: 'Lab presentation', kind: 'Task', s: 'Backlog', p: 'P2 Later', z: 'S', w: 'Another item', src: LB,
    b: `The texture candidates are wired on the catalog. The experiment stages still wear a placeholder. Apply the picked texture there once it is picked.` },

  { k: 'pres-grammar', up: 'ep-pres', t: 'Draw the Lab transition grammar and entrance beats', a: 'Lab presentation', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Founder call', wow: 5, src: LB,
    b: `Still undrawn: the transition grammar between Lab pages, and entrance beats on entry pages and stages. The 07-16 browse of award sites found the concepts' substance strong and their arrival, motion and material feel modest. Define entrance beats, a transition grammar and a motion budget, optionally after a session naming which techniques to steal.` },

  { k: 'pres-identity', up: 'ep-pres', t: 'Lab visual identity: branch from the professional theme', a: 'Lab presentation', kind: 'Decision', s: 'Parked', p: 'P2 Later', z: 'L', w: 'Founder call', labels: ['decision'], wow: 4, src: LB,
    b: `The Lab will grow its own style. Decide before it has many live pieces, since each experiment inherits site tokens. Open since 07-29-26.

Quiet luxury names the business pages (Lighthouse 100s, restrained). The Lab is unbound.` },

  { k: 'pres-triage', up: 'ep-pres', t: 'Lab theme-pass triage: shell, filter count, empty states, headings', a: 'Lab presentation', kind: 'Fix', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', src: LB,
    b: `- [ ] Extract the shared chrome-free shell: \`StudyLayout\` duplicates \`ExperimentLayout\`'s hatch and head, and the hatch pill has two sources of truth
- [ ] An \`aria-live\` count on the catalogue filter
- [ ] A deliberate empty state for \`/lab/studies\`
- [ ] The study loud band ships static; decide its motion
- [ ] Capture study heroes at 1920 px and up
- [ ] \`bdl-006\` runs h1 to h3, and the styleguide's h1 is a styled \`p\`
- [ ] BDL-012's wall label docks in the plate strip through a page-level override; if placard furniture moves, that override moves with it` },

  { k: 'pres-placards', up: 'ep-pres', t: "Curator's note placards on studies", a: 'Lab presentation', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'S', w: 'Another item', src: LB,
    b: `An optional \`note\` field on the study schema, rendered as a wall label near the plate. Decide during the theme pass, which owns placard furniture.` },

  { k: 'pres-mdx', up: 'ep-pres', t: 'MDX for study narratives, after theming', a: 'Lab presentation', kind: 'Idea', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Another item', src: LB,
    b: `Studies stay plain markdown until the theme pass is done (07-29-26).` },

  { k: 'pres-og', up: 'ep-pres', t: 'Per-experiment share art', a: 'Lab presentation', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', wow: 2, src: LB,
    b: `BDL-012 has its own card; the rest share the catalogue's. The threshold was "about a dozen live pieces" and the Lab is nearly there.

A daily OG rebuild (a deploy hook on a cron) only matters if platform OG caching ever stops making it moot.` },

  // ───────────────────────── Lab pieces
  { k: 'ep-pieces', t: 'Lab pieces: owed work and revisits', a: 'Lab pieces', kind: 'Epic', s: 'Backlog', p: 'P1 Next', z: 'L', w: 'Founder call', wow: 4, src: LB,
    b: `Follow-ups on pieces that already shipped, and the three early pieces whose fate is open (BDL-001, BDL-002, BDL-003).

**Standing rules**
- Only what is deployed gets described.
- A fictional specimen's hero is a screenshot (\`scripts/lab/capture-study-hero.mjs\`).
- Every experiment ships with a how-to-operate placard.
- Genre studies (BDL-008, BDL-009) are experiments in the catalogue. \`/lab/studies\` is for real client work.` },

  { k: 'p-study-gate', up: 'ep-pieces', t: 'Gate: check at publish time what a study may say', a: 'Lab pieces', kind: 'Gate', s: 'Parked', p: 'P1 Next', z: 'XS', w: 'Nobody', labels: ['gate'], src: LB,
    b: `A standing check, kept open so it cannot be buried. Run it against the **final** copy every time; a draft that read clean weeks ago is not evidence.

- No study may name the framework behind the specimens, describe it as a shared or reusable spine, or cite build-speed figures.
- For BDL-005, only owner-cleared facts go on the page. Anything further about gate, pricing or headcount is not cleared: ask again.
- The venue is not named and is not blamed.` },

  { k: 'p-005-testimonial', up: 'ep-pieces', t: 'BDL-005: find the client testimonial and place it as a pull-quote', a: 'Lab pieces', kind: 'Task', s: 'Waiting', p: 'P1 Next', z: 'S', w: 'Founder hands', wow: 3, src: LB,
    b: `The top trust lever from the 08-18-26 audit. The client already sent one, by text, early in the project. It is blocked only on finding it. Once pasted in, placing it inside the BDL-005 specimen as a pull-quote is small. It goes there, not on a testimonials page.` },

  { k: 'p-005-result', up: 'ep-pieces', t: 'BDL-005: add a Result row', a: 'Lab pieces', kind: 'Task', s: 'Backlog', p: 'P2 Later', z: 'XS', w: 'Founder copy', src: LB,
    b: `The home proof line shipped ("One recent build went live on day thirteen. Its first nights sold out."). The case study itself still has no Result row carrying the same proof.` },

  { k: 'p-005-shots', up: 'ep-pieces', t: 'BDL-005: the remaining captures', a: 'Lab pieces', kind: 'Task', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Founder hands', src: LB,
    b: `Do them when cheap.

- [ ] The installed-PWA look (doubles as the owed on-device verification)
- [ ] Sanity Studio captures: the event editor and the Caller readiness tool. They need a Studio login during a capture session and slot into "The controls they keep"
- [ ] \`host-console.png\` shows a localhost URL in frame

**Do not reshoot the announce frame.** It was shot and dropped on purpose.` },

  { k: 'p-005-numbers', up: 'ep-pieces', t: 'BDL-005 and BDL-012: refresh the dated figures together, or not at all', a: 'Lab pieces', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Nobody', src: LB,
    b: `"The shape of the work" on BDL-005, BDL-012's closing figures, and the drawing in \`src/studies/bdl-005/Extra.astro\` are one pull with one fixed basis (11-16-26). Refresh all three together or none. The page dates the figures in prose ("As of November 2026"); keep that.` },

  { k: 'p-008-lighthouse', up: 'ep-pieces', t: 'BDL-008 and BDL-009: Lighthouse on the deployed specimens, dead canonical hosts, heavy hero', a: 'Lab pieces', kind: 'Fix', s: 'Backlog', p: 'P2 Later', z: 'S', w: 'Upstream', src: LB,
    b: `- [ ] The BDL-008 page says every build clears 95 / 95 / 95. True of the enforced budget, not of a measured run. Run it on the deployed specimen.
- [ ] Both demos point canonical and share image at dead \`.example\` hosts
- [ ] Bayou Kitchen's hero is about 800 KB
- [ ] Real imagery would allow a fuller hero crop

The fixes belong in the specimens' own repo.` },

  { k: 'p-008-a11y', up: 'ep-pieces', t: 'Specimen template: two accessibility defects in the shared chrome', a: 'Lab pieces', kind: 'Fix', s: 'Backlog', p: 'P1 Next', z: 'XS', w: 'Upstream', src: LB,
    b: `Byte-identical on both specimens, so they will reach real client sites.

- [ ] The About-section link sits at 4.23 contrast (\`#b5502d\` on \`#f1eae0\`, against a 4.5 threshold)
- [ ] \`role="button"\` on a \`<label>\` in the mobile nav toggle

They belong upstream, in the specimens' own repo.` },

  { k: 'p-plate-tick', up: 'ep-pieces', t: 'Study plate: the tick orphans when a long hostname wraps', a: 'Lab pieces', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'XS', w: 'Founder call', labels: ['decision'], src: LB,
    b: `A baseline-aligned flex row made it worse and was reverted. The real options are design choices, not CSS:

- Move the tick beside the "Living specimen" label
- Lead with the tick
- Shorten the displayed URL

Hits BDL-008 and BDL-009.` },

  { k: 'p-009-order', up: 'ep-pieces', t: 'BDL-009 Bayou Kitchen: the order-taking half', a: 'Lab pieces', kind: 'Decision', s: 'Waiting', p: 'P2 Later', z: 'M', w: 'Founder call', labels: ['decision'], wow: 2, src: LB,
    b: `Published as a menu-honesty study. The order section is unwritten and blocked on one call: **enable ordering in Stripe test mode or not** (the right target, since it produces a real authorization and webhook). Second prerequisite: an access application for the kitchen screen, without which the Accept moment cannot be verified.

If the answer is no, BDL-009 stays menu-only until a specimen can take an order.

Verified and waiting for that section: checkout recomputes every price from the menu; the contact endpoint rejects cross-origin POSTs first; the kitchen board fails shut; bot verification is enforced server-side and is stricter at checkout than on the contact form.

The page's never-claim list is in \`docs/lab-backlog.md\`. It binds every version of this page.` },

  { k: 'p-001', up: 'ep-pieces', t: 'BDL-001 Bark Engine: the revisit', a: 'Lab pieces', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Another item', wow: 4, labels: ['wow'], src: LB,
    b: `The bark engine page is where the home bark credit sends people, and it is a seed box and sliders, untouched since 07-16. Beef it up in the picked Lab language (after the texture and motion pick).

- [ ] A fuller first view in light mode
- [ ] The grow animation plays on typed seeds (today typing a seed skips it)
- [ ] More to touch: a tap on the living bark becomes the shed trigger
- [ ] A shareable seed link

Judge it on wow and showing the work.` },

  { k: 'p-002', up: 'ep-pieces', t: 'BDL-002 Styleguide: rebuild as a visitor-facing piece, demote or retire', a: 'Lab pieces', kind: 'Decision', s: 'Waiting', p: 'P2 Later', z: 'M', w: 'Founder call', labels: ['decision'], wow: 3, src: LB,
    b: `Designer-facing, fixes only since 07-20. The proposal on the table: it becomes a visitor-facing "swap the palette and faces, watch the page change" piece, in the picked Lab language.

Separate question: \`/styleguide\` (the internal instrument) still ships to production.` },

  { k: 'p-003', up: 'ep-pieces', t: 'BDL-003 Novgorod Letters: rework as "Onfim"', a: 'Lab pieces', kind: 'Feature', s: 'Parked', p: 'P2 Later', z: 'L', w: 'Founder call', wow: 4, j60: null, labels: ['wow'], src: LB,
    b: `Hidden until it is built (\`noindex\`, miniature unregistered; its still and capture script are kept). The engine, schema, coverage maths, extractor and tests exist. The strokes are placeholder scribble and no page is generated. It needs a complete visual rework before the hand-trace pass is worth sitting down for.

**The proposal:** open on blank bark. Scratch, and the doodles of a real 13th-century Novgorod boy surface (he drew himself as a knight; public domain), then walk off and fight across the screen. The visitor's own scratches stay beside his.

The museum-grade bar applies in full.` },

  // ───────────────────────── New Lab concepts
  { k: 'ep-concepts', t: 'New Lab concepts', a: 'Lab concepts', kind: 'Epic', s: 'Inbox', p: 'P3 Someday', z: 'XL', w: 'Founder call', wow: 4, src: LB,
    b: `Experiment concepts agreed 07-16-26, ranked by projected effort. Each concept gets its own spec at its own build time and takes the next free BDL number then. Nothing builds without a go.

BDL-004 The Loom was built, shipped and retired; its number is burned.` },

  { k: 'c-orrery', up: 'ep-concepts', t: 'The Orrery', a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 4, src: LB,
    b: `Artistic, mobile-native. A working solar system at real ephemeris accuracy; drag time across centuries; a brass-and-ink instrument look. The effort is in the Kepler-element maths (unit-testable) and making the scrub feel like handling an instrument. Overlaps Tonight's Sky, so sequence them.` },
  { k: 'c-type', up: 'ep-concepts', t: 'The Type Instrument', a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 3, src: LB,
    b: `Technical, desktop-forward. A sibling of the styleguide for typography: paste text, play with scale, pairing, measure and leading; copy tokens out. A full internal tool first, a curated public room when the controls prove interesting. The one deliberately reusable tool in the batch, since every client site needs type decisions. Phones get a reduced view.` },
  { k: 'c-renderer', up: 'ep-concepts', t: 'The Software Renderer', a: 'Lab concepts', kind: 'Idea', s: 'Parked', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 3, src: LB,
    b: `Technical, mobile-usable. A 3D scene rasterized from scratch on canvas2D: projection, z-buffer and lighting, all readable. Low-poly for phones. Needs art direction. Parked on purpose unless a slot opens.` },
  { k: 'c-painting', up: 'ep-concepts', t: 'The Painting', a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'XL', w: 'Founder call', wow: 5, src: LB,
    b: `The view-source CSS feat: one museum-grade illustration in pure CSS (no images, no SVG, no JS), hundreds of hand-placed gradients and shadows in a commented, human stylesheet. The gasp is in devtools. Subject parked until spec time. The most expensive item on the list.` },
  { k: 'c-sky', up: 'ep-concepts', t: "Tonight's Sky", a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 4, src: LB,
    b: `A star chart of the visitor's actual sky. Unshelved 08-03-26. Permission prompts are allowed in the Lab; design the prompt moment deliberately. Overlaps the Orrery.` },
  { k: 'c-kilobyte', up: 'ep-concepts', t: 'One Kilobyte', a: 'Lab concepts', kind: 'Idea', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Founder call', wow: 3, src: LB,
    b: `An entire experiment under 1024 bytes with a live counter. A someday treat, only if a slot opens.` },
  { k: 'c-parallax', up: 'ep-concepts', t: 'Parallax', a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'M', w: 'Founder call', src: 'Handoff 11-24-26',
    b: `Named as a next piece for the wall. Later. Nothing is written down yet.` },
];
