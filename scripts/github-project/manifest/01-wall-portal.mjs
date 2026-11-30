// Lab wall and the Portal. Sources: docs/lab-backlog.md, the 11-24 lab wall plan,
// handoff and ledger, the 11-16 inventory.
const LB = 'docs/lab-backlog.md';
const LW = 'Lab wall plan, ledger and handoff, 11-24-26';

export default [
  // ───────────────────────── The Lab wall
  { k: 'ep-wall', t: 'The Lab wall', a: 'Lab wall', kind: 'Epic', s: 'In progress', p: 'P0 Now', z: 'L', w: 'Nobody', wow: 5, start: '2026-11-23', src: LW,
    b: `\`/lab\` shows every listed piece as a live tile in one lamp-lit mosaic, with the catalog List one switch away. Version one shipped in #137 (11-24-26). What is left is the second half of scope C: the hover, the flight, the open piece, then the re-frame wave, then a real phone.

**Code:** \`src/components/LabWall.astro\`, \`src/lib/lab-wall/\`, \`src/styles/lab-wall.css\`.

**Rules that hold for every task here**
- After any change run \`scripts/lab-wall/robust.mjs\` against a build. It exits 1 on any failure.
- Tasks 12 to 14 all rewrite \`wall.ts\`, so they run one after another, never in parallel.
- One task per PR, one task per sitting. Films trimmed to 1440 and 390.
- The miniatures are hand-made canvas drawings. Change a piece, redraw its miniature.
- Budget: keep \`/lab/\` under 300 KB.` },

  { k: 'wall-12', up: 'ep-wall', t: 'Lab wall task 12: one hover signal, clamped inside the wall', a: 'Lab wall', kind: 'Task', s: 'In progress', p: 'P0 Now', z: 'S', w: 'Nobody', wow: 3, src: LW,
    b: `- One hover signal: scale about 1.035, a ring, a caption change. No neighbour tilt.
- The lifted tile is clamped inside the wall at every edge.
- BDL numbers come off the awake tile (they still show on phones today).
- Filtered-state code goes with the filter.

The descender fix from the original brief is already done. Branch \`feat/lab-wall-hover\`, one \`bdl-task\` run, its own PR.` },

  { k: 'wall-13', up: 'ep-wall', t: 'Lab wall task 13: the flight (FLIP on the Web Animations API)', a: 'Lab wall', kind: 'Task', s: 'Ready', p: 'P0 Now', z: 'M', w: 'Another item', wow: 5, src: LW,
    b: `Runtime task (Opus \`medium\` implementer).

- Open is a FLIP transform on WAAPI with the canvas frozen in flight. Zero added bytes; GSAP stays off the wall.
- Caption morphs to the title. Chrome assembles at about 60 percent, staggered from the edges.
- Close runs in about 320 ms with the chrome out first. Step words swap at zero opacity.
- Add a pace check at 4x CPU throttle to \`robust.mjs\`.

Should also remove the hard swap on Bayou Kitchen and Magnolia & Mane, which cut from detail strip to whole page on the frame the face crosses \`SMALL_AREA\` because \`resize\` runs every flight frame.

Runs after task 12 (same file).` },

  { k: 'wall-14', up: 'ep-wall', t: 'Lab wall task 14: the open piece says try me', a: 'Lab wall', kind: 'Task', s: 'Ready', p: 'P0 Now', z: 'S', w: 'Another item', wow: 4, src: LW,
    b: `- The open piece holds still until first input.
- An in-canvas "try it" chip at every width, never hidden.
- Safe insets so the controls clear the piece's content. Back and the arrows still overlap content at 768.
- The Wall / List entrance no longer replays.

Standing rule this serves: every interactive piece needs an obvious "try it / next" signifier.` },

  { k: 'wall-w3-head', up: 'ep-wall', t: 'Lab wall wave 3: headline, quiet controls row, lamp toggle out of the header', a: 'Lab wall', kind: 'Task', s: 'Backlog', p: 'P1 Next', z: 'M', w: 'Another item', wow: 3, src: LW,
    b: `- A visible headline in Wall view at display size, with one sentence. No count.
- One quiet text row: Wall / List and Lamp. No filled blocks, no tracked capitals.
- The Lamp toggle moves out of the site header into that row. The \`header-controls\` slot goes back to empty, and every other page's header must stay byte-identical.
- Tracked caps come out of labels, captions, meta and controls (sentence case, Spectral). The wordmark keeps its caps.
- BDL numbers sit at the end of the open piece's meta line, muted.
- The filter comes off the wall and stays on the List.

Touches \`BaseLayout\` and \`SiteHeader\`, so the whole-branch review is one Opus \`xhigh\` agent.` },

  { k: 'wall-w3-captures', up: 'ep-wall', t: 'Lab wall wave 3: the three site pieces open to real captures', a: 'Lab wall', kind: 'Task', s: 'Backlog', p: 'P1 Next', z: 'S', w: 'Another item', wow: 3, src: LW,
    b: `Cheer and Chatter, Bayou Kitchen and Magnolia & Mane open to real captures of the sites. The miniature stays on the tile. Add the invented-client clause where a piece is a genre study.` },

  { k: 'wall-w3-phone', up: 'ep-wall', t: 'Lab wall wave 3: phone layout, thumb bar and tilt-to-light', a: 'Lab wall', kind: 'Task', s: 'Backlog', p: 'P1 Next', z: 'M', w: 'Device pass', wow: 4, labels: ['device-pass'], src: LW,
    b: `- Lead pieces full-bleed, two-up between them.
- Open-piece controls in a bottom thumb bar with a peek of the next piece.
- 44 px touch targets. One-line header under 480 px.
- Tilt-to-light, with the iOS permission asked from the Lamp toggle and a scroll-speed fallback.

Tilt needs a real iPhone to verify. Emulation cannot grant the permission.` },

  { k: 'wall-w3-words', up: 'ep-wall', t: 'Lab wall wave 3: "Talk to us" in the open bar, hash kept in the address bar', a: 'Lab wall', kind: 'Task', s: 'Backlog', p: 'P1 Next', z: 'S', w: 'Another item', src: LW,
    b: `- A quiet "Talk to us" in the open piece's bar.
- \`#bdl-xxx\` stays in the address bar while a linked piece is open (replace, not push, so Back still leaves in one press). Handle \`hashchange\`.
- Page title and description.

The copy drafts, count line and contact band already shipped with #137.` },

  { k: 'wall-phone-pass', up: 'ep-wall', t: 'Lab wall: real phone pass, Safari and Firefox', a: 'Lab wall', kind: 'Task', s: 'Waiting', p: 'P1 Next', z: 'S', w: 'Device pass', labels: ['device-pass'], src: LW,
    b: `Never done. The wall has only been driven in GPU Chromium.

- [ ] A real iPhone and a real Android phone
- [ ] Safari desktop
- [ ] Firefox
- [ ] A look with always-visible scrollbars (only checked with emulated ones; the layout follows the window width so the two cannot disagree between 720 and 736)` },

  { k: 'wall-taste', up: 'ep-wall', t: 'Lab wall: six open taste calls', a: 'Lab wall', kind: 'Decision', s: 'Waiting', p: 'P1 Next', z: 'XS', w: 'Founder call', labels: ['decision'], src: LW,
    b: `Flagged by the critics, not ruled on yet.

- [ ] The lamp starts on the Field Guide, not the Portal (\`reserve.ts\` lampStart). Recommendation: the Portal.
- [ ] The dark pool reads faint.
- [ ] The 1920 edge reads as a vignette. Nothing visible in the header lines up with the wall edge.
- [ ] In the light scheme the List's Portal frame barely shows on the cream field.
- [ ] The Novgorod still's letters are thin and fill only the top third.
- [ ] The List's only hover signal is a 1 px underline on the title. Quiet next to the old tint plus zoom.` },

  { k: 'wall-tab-order', up: 'ep-wall', t: 'Lab wall: Tab order follows date, not position on the wall', a: 'Lab wall', kind: 'Fix', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', src: LW,
    b: `Keyboard focus walks the tiles in date order, so it jumps around the mosaic. \`wall.ts\` around lines 315 to 320, and \`reserve.ts\`. Review minor from #137, not fixed.` },

  { k: 'wall-raf-idle', up: 'ep-wall', t: 'Lab wall: the rAF loop never idles', a: 'Lab wall', kind: 'Fix', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', src: LW,
    b: `The wall's animation loop keeps ticking when nothing is lit, hovered or open. It should stop when the wall is at rest and off-screen or hidden, the way the WebGL fields already do. Review minor from #137.` },

  { k: 'wall-minors-engine', up: 'ep-wall', t: 'Lab wall: deferred engine and miniature minors', a: 'Lab wall', kind: 'Fix', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', src: LW,
    b: `Deferred by the critics across tasks 6 to 16 and the #137 review.

- [ ] A \`#bdl-\` link to a hidden piece flashes the wall (inline head script in \`src/pages/lab/index.astro\`)
- [ ] \`.lw-soon\` contrast
- [ ] \`destroy()\` is dead code
- [ ] \`KIND_LABEL\` duplicates \`KIND_WORDS\`
- [ ] BDL-003's still ships unreferenced
- [ ] Tablet-width windows without touch (720 to 1099) keep the desktop lamp maths, so the lamp sits below the fold most of the time (\`lamp.ts\` 89, 94)
- [ ] At 1100 the three-column mid tiles (Styleguide, Shining Tree) are about 128 px wide, narrower than every small tile
- [ ] The 360 caption fix shrinks every phone caption under 380 px to 10.5 px instead of fixing the one long caption
- [ ] Styleguide miniature: \`bestLines\` has no size floor, text drops under 9 px in short desktop windows (\`minis/bdl-002.ts\` 199)
- [ ] Novgorod opened in a phone-portrait window shows 4 glyphs a line, not 9
- [ ] \`capture-bdl-003-still.mjs --scheme dark\` with no \`--out\` overwrites the kept light thumb` },

  { k: 'wall-minors-list', up: 'ep-wall', t: 'Lab List view: deferred minors', a: 'Lab wall', kind: 'Fix', s: 'Backlog', p: 'P2 Later', z: 'S', w: 'Nobody', src: LW,
    b: `- [ ] The filter's "All" link sits left in a 44 px box, so the gap after it is about twice the gap between the others (\`lab-list.css\` 29)
- [ ] \`PortalEntrance\` still declares \`sizes\` of 22rem while the List draws it about 500 px wide, so the lead piece is the softest picture on a retina screen
- [ ] The click veil clones the shot at 100vw, upscaled past 1280 px since the widths dropped
- [ ] The first Portal cycle only starts at 40 percent visibility; the shared Field Guide still shows until then
- [ ] \`SpecimenCard\` lost its scoped styles and is unstyled if used outside \`SpecimenCatalog\`
- [ ] Two stacked hairlines of different width and colour under the catalog in List view (band border on catalog border)
- [ ] BDL-012's summary dropped "drawn for a client", so next to two "we invented" summaries it can read as invented
- [ ] Test: "every filter link and card a touch target" only checks the filter
- [ ] Test: card statuses pinned to exactly \`['forthcoming','live']\`, which fails when BDL-003 ships
- [ ] Test title "counts the pieces with the words the cards use" is now wrong` },

  { k: 'wall-new-pieces', up: 'ep-wall', t: 'Lab wall: hang the next pieces (BDL-006, BDL-003, Parallax)', a: 'Lab wall', kind: 'Feature', s: 'Parked', p: 'P2 Later', z: 'M', w: 'Another item', src: LW,
    b: `A new entry shows as a still tile in the spill row until it gets a miniature and a place in the two layout maps (\`layout.ts\` desktop and phone, plus the registry in \`minis/index.ts\`).

- [ ] BDL-006 The Regulator, once it is ready to list
- [ ] BDL-003 when it is built (its still and capture script are kept)
- [ ] Parallax: later, nothing written down yet` },

  // ───────────────────────── Portal: polish and passes
  { k: 'ep-portal-polish', t: 'The Portal: polish, device and access passes', a: 'Portal', kind: 'Epic', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Founder call', wow: 3, src: LB,
    b: `BDL-010, the theme schools. Stages 1 to 6 are on main (#88, #89, #93, #95, #117, #120) and the Field Guide (BDL-011) is live (#129). This epic holds what the run left behind: the phone checklist, the open picks, the nitpicks, and the passes nobody has done yet.

Records live under \`docs/superpowers/specs/theme-schools-research/\`.` },

  { k: 'pp-iphone', up: 'ep-portal-polish', t: 'Portal: the iPhone pass checklist', a: 'Portal', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'S', w: 'Device pass', labels: ['device-pass'], src: LB,
    b: `Accumulated across Stages 3 to 5. One sitting on a real iPhone.

- [ ] Glass and vaporwave interactables after deploy
- [ ] Bauhaus shape dragging by touch
- [ ] Bauhaus press states on iOS Safari
- [ ] The swiss grid key held by touch
- [ ] Stage 5's phone fireflies (now rare)
- [ ] Touch-scroll kicking the cottagecore seeds` },

  { k: 'pp-bauhaus-pick', up: 'ep-portal-polish', t: 'Portal: pick the bauhaus assembly and remove the switch', a: 'Portal', kind: 'Decision', s: 'Waiting', p: 'P2 Later', z: 'XS', w: 'Founder call', labels: ['decision'], src: LB,
    b: `\`?bh-assembly=b|c\` still ships, with \`a\` as the default. Kept open on purpose (10-04-26). The end state is to pick a feel, make it the default and delete the switch.` },

  { k: 'pp-glass-desktop', up: 'ep-portal-polish', t: 'Portal: glass on desktop "doesn\'t look right"', a: 'Portal', kind: 'Decision', s: 'Waiting', p: 'P2 Later', z: 'M', w: 'Founder call', labels: ['decision'], src: LB,
    b: `Said 10-02-26, specifics never given. Glassmorphism is also the weakest school by the founder's own read, with Swiss right behind it. First step is a five-minute look that names what is wrong.` },

  { k: 'pp-nitpicks', up: 'ep-portal-polish', t: 'Portal: bauhaus Services diagonal and swiss dark Home red bands', a: 'Portal', kind: 'Fix', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Founder call', src: LB,
    b: `End-of-run nitpicks from Stage 4.

- [ ] The bauhaus Services diagonal reads as a slash rather than a cross
- [ ] Swiss dark Home has two red bands close together` },

  { k: 'pp-vapor-button', up: 'ep-portal-polish', t: 'Portal: vaporwave pressed task button switches instantly', a: 'Portal', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'XS', w: 'Founder call', labels: ['decision'], src: LB,
    b: `On an in-school swap the pressed task button changes with no animation on its group. The alternative is a 250 ms fade of the pressed button. "Address later"; the pair stage has passed.` },

  { k: 'pp-screen-reader', up: 'ep-portal-polish', t: 'Portal: human screen-reader audit across the seven schools', a: 'Portal', kind: 'Task', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', src: LB,
    b: `Parity and \`aria-hidden\` rules are enforced by guards, but no human screen-reader pass is recorded for any school. Report per school and page. A volunteer could take this one (it came in with PR 96).` },

  { k: 'pp-keyframes', up: 'ep-portal-polish', t: 'Portal: root pages inline 1 to 2 KB of unused view-transition keyframes', a: 'Portal', kind: 'Fix', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Nobody', src: LB,
    b: `Inert. The router's CSS was bundled with quiet's Header. Fixing it moves live CSS files, so it waits for a quiet moment with a before and after pixel diff (\`scripts/themes/diff-captures.mjs\`).` },

  { k: 'pp-reconcile', up: 'ep-portal-polish', t: 'Portal: one reconciliation pass after the copy pass', a: 'Portal', kind: 'Task', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', src: LB,
    b: `The copy pass landed in #134 (11-23-26) and reflowed seven schools by five pages by two schemes. The agreed sequence was: schools, copy pass, then one pass over Portal-versus-site weirdness. Fix structure, not line breaks.

- [ ] Billboard splits, "From the lab" summaries, the process row against the new copy lengths
- [ ] Cottagecore's two-column cards from 860 to about 1000 px set at 30 to 40 characters a line: look at the copy lengths and that breakpoint together
- [ ] About's pull quote in cottagecore's hoop against the README, which dropped "solo"
- [ ] The bauhaus placard's lesson opens with a Sullivan quote: copy call
- [ ] Vaporwave's text window that echoes the shared About heading` },

  { k: 'pp-typophoto', up: 'ep-portal-polish', t: 'Portal: bauhaus lab-band typophoto trial', a: 'Portal', kind: 'Idea', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Another item', src: LB,
    b: `Dropped until a case study has a real photograph to set.` },

  { k: 'pp-011-leftovers', up: 'ep-portal-polish', t: 'BDL-011 Field Guide: phone hero and the date line', a: 'Portal', kind: 'Fix', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Nobody', src: 'Handoff 11-22-26',
    b: `- [ ] The phone hero shows two schools (cover crop). A phone-specific asset needs a \`<picture>\` in the shared study page.
- [ ] Check the \`date\` field, which showed "Delivered September 2026" in the draft.` },

  // ───────────────────────── Portal: front door
  { k: 'ep-portal-door', t: 'The Portal: front door', a: 'Portal', kind: 'Epic', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Founder call', wow: 5, src: LB,
    b: `A pasted Portal link unfurls anonymously: \`/lab/bdl-010\` is a 404 by design, every \`/t/\` page is noindex and shares the generic Experiment share card. The Lab catalog's Portal row became the way in with #133; the arrival itself is still undesigned.

The WOW slate's answer is the Fan Deck with Your Name, Seven Coats (tracked under the WOW slate epic).` },

  { k: 'pd-share-card', up: 'ep-portal-door', t: 'Portal: give /t/ pages their own share card', a: 'Portal', kind: 'Feature', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', wow: 2, src: LB,
    b: `\`PortalLayout.astro\` passes \`ogImage="lab-experiment"\`, so every school page unfurls with the generic card. Give the Portal (or each school) its own card through \`scripts/og/\`.` },

  { k: 'pd-entrance', up: 'ep-portal-door', t: 'Portal: a real entrance', a: 'Portal', kind: 'Idea', s: 'Parked', p: 'P3 Someday', z: 'L', w: 'Founder call', src: 'Handoff 11-24-26',
    b: `Mentioned, never written down anywhere. "Doesn't matter" for now (11-24-26). Kept so it is not lost. See the Fan Deck idea on the WOW slate.` },

  // ───────────────────────── Portal: transitions and tranche 2
  { k: 'ep-portal-trans', t: 'The Portal: transitions, then tranche 2', a: 'Portal', kind: 'Epic', s: 'Parked', p: 'P3 Someday', z: 'XL', w: 'Founder call', wow: 5, src: LB,
    b: `"This is a crown jewel for a while." Turn today's low-motion swaps between schools into transformations, modelled on the wordmark morph: possibly a distinct transition per pair, no literal portal gesture, never stalling on loading. Then tranche 2 of schools.

**Both sit at the bottom of the backlog on purpose** (11-22-26). The order between them stands.

Starting material: each school's research dossier records its motion vocabulary; measurements and the off-screen draw technique are in \`theme-schools-research/tier3-stage1/p4-trace.md\`. The Seam (WOW slate) doubles as the filming rig.` },

  { k: 'pt-brief', up: 'ep-portal-trans', t: 'Transitions: scope the phase and write the per-pair brief', a: 'Portal', kind: 'Task', s: 'Parked', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 5, src: LB,
    b: `No brief and no per-pair design exist yet, only sidenotes and the p4 trace. Decide: one transition per pair or a shared grammar, how much is preloaded up front, and what "never stalling" is measured against. Stalls are reduced where possible, never promised away.` },

  { k: 'pt-own-gesture', up: 'ep-portal-trans', t: 'Transitions: each school gets its own in-school swap gesture, glass first', a: 'Portal', kind: 'Feature', s: 'Parked', p: 'P3 Someday', z: 'L', w: 'Another item', wow: 4, src: LB,
    b: `Four schools' in-school swaps converged on one safe fade. Glassmorphism's plain fade is the clearest case: its gesture should be its material.` },

  { k: 'pt-first-draw', up: 'ep-portal-trans', t: 'Transitions: first-draw freeze on phones and on a school\'s own links', a: 'Portal', kind: 'Fix', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Another item', src: LB,
    b: `Drawing ahead on a 400 ms mouse rest cut the freeze (grandmillennial 432 to 37 ms; \`tier3-stage2/freeze-investigation.md\`). Left: a school's own links (grandmillennial About still holds about 260 ms) and phones, which never draw ahead, so a tap gets the full freeze. By earlier calls there is no drawing on a press or on the page's own links.` },

  { k: 'pt-back-scrolled', up: 'ep-portal-trans', t: 'Transitions: Back to a scrolled page morphs the wordmark toward an off-screen box', a: 'Portal', kind: 'Fix', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Nobody', src: LB,
    b: `The forward direction was fixed at portal level. The repro harness is \`harness/wm-close-back.mjs\`.` },

  { k: 'pt-glass-arrival', up: 'ep-portal-trans', t: 'Transitions: glass arrival polish (lens poster and first paint)', a: 'Portal', kind: 'Fix', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Another item', src: LB,
    b: `The CSS poster cannot refract, so the orb edge bends when the live lens takes over about 850 ms after the click. Glass's first paint also holds the old page until its first GPU raster (one 198 ms task): a feel issue, not a delay.

Levers: drawing glass ahead on cold clicks (portal-wide, with the known text-thinning risk) or fewer paint kinds in the first view. A baked raster poster was weighed and rejected. Read gate timing with \`land90\` beside \`firstVisible\`.` },

  { k: 'pt-webkit', up: 'ep-portal-trans', t: 'Transitions: WebKit capture lane and Safari notes per school', a: 'Portal', kind: 'Task', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Nobody', labels: ['device-pass'], src: LB,
    b: `Every film and trace so far is Chromium, and an iPhone pass found some transitions "a little stuttery or buggy".

- [ ] A WebKit capture lane in \`scripts/themes/\` (Playwright WebKit; on Windows it is not iOS Safari, so a real device stays the final word)
- [ ] Safari and iOS notes per school and page, film style
- [ ] Check Safari's view-transition support against each school's choreography

A volunteer could take either half.` },

  { k: 'pt-unname', up: 'ep-portal-trans', t: 'Transitions: re-baseline the unname negative control', a: 'Portal', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Another item', src: LB,
    b: `It caught 4 of 6 at Stage 6 against a threshold of 5, because grandmillennial's unfold no longer crosses the switcher crop. Re-baseline once arrivals change (\`tier3-stage6/stage6-report.md\` section 8).` },

  { k: 'pt-t2-pick', up: 'ep-portal-trans', t: 'Tranche 2: pick the schools', a: 'Portal', kind: 'Decision', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Founder call', labels: ['decision'], src: LB,
    b: `"Very likely." Seven candidates and the original ranking are in \`theme-schools-research/\`, plus TempleOS (added 10-02-26). Research must come from trusted primary sources, and every school renders quiet's words verbatim.` },

  { k: 'pt-t2-build', up: 'ep-portal-trans', t: 'Tranche 2: build the schools', a: 'Portal', kind: 'Feature', s: 'Parked', p: 'P3 Someday', z: 'XL', w: 'Another item', wow: 4, src: LB,
    b: `Runs on \`bdl-task\` and \`bdl-wave\` with hard stops, an adversarial critique before every taste call, and an Opus critic on every wave. Stretch interactables are always in scope, never parked.` },
];
