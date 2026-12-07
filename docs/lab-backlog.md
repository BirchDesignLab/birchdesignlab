# Lab records and standing rules

*The queue moved to the [GitHub Project](https://github.com/users/BirchDesignLab/projects/4) on 11-28-26. Open work, priorities, founder calls, parked items and the WOW slate are issues there, nested under their epics. This file keeps what an issue is the wrong home for: standing rules, never-claim lists, decisions not to relitigate, and the record of what shipped and why. The file keeps its name because code comments and other docs point at it.*

*Before 11-28-26 this was the only backlog file; the full queue as it stood is in git history (`7ee9b33`). The loader that built the Project is `scripts/github-project/`.*

## Where the queue lives

| Epic | Issue |
|---|---|
| The Lab wall | [#138](https://github.com/BirchDesignLab/birchdesignlab/issues/138) |
| The Portal: polish, device and access passes | [#153](https://github.com/BirchDesignLab/birchdesignlab/issues/153) |
| The Portal: front door | [#164](https://github.com/BirchDesignLab/birchdesignlab/issues/164) |
| The Portal: transitions, then tranche 2 | [#167](https://github.com/BirchDesignLab/birchdesignlab/issues/167) |
| Lab presentation layer: texture, motion, identity | [#177](https://github.com/BirchDesignLab/birchdesignlab/issues/177) |
| Lab pieces: owed work and revisits | [#187](https://github.com/BirchDesignLab/birchdesignlab/issues/187) |
| New Lab concepts | [#200](https://github.com/BirchDesignLab/birchdesignlab/issues/200) |
| The WOW slate | [#208](https://github.com/BirchDesignLab/birchdesignlab/issues/208) |
| The AR card | [#247](https://github.com/BirchDesignLab/birchdesignlab/issues/247) |
| Business site, SEO and conversion | [#260](https://github.com/BirchDesignLab/birchdesignlab/issues/260) |
| Analytics, privacy and the contact path | [#272](https://github.com/BirchDesignLab/birchdesignlab/issues/272) |
| Social pipeline | [#278](https://github.com/BirchDesignLab/birchdesignlab/issues/278) |
| Branded client documents | [#290](https://github.com/BirchDesignLab/birchdesignlab/issues/290) |
| Platform: dependencies, tests and the gate | [#295](https://github.com/BirchDesignLab/birchdesignlab/issues/295) |
| Housekeeping | [#304](https://github.com/BirchDesignLab/birchdesignlab/issues/304) |
| Shipped: the record so far | [#309](https://github.com/BirchDesignLab/birchdesignlab/issues/309) |

New work is an issue under its epic with its Project fields set. Every PR body says `Closes #N`. When something here and an issue disagree about what is open, the issue wins; when they disagree about a rule, this file wins.

## Open gates — check before shipping the thing they gate

The one-way doors and the clocks. Each is an issue with the `gate` label ([Gates view](https://github.com/users/BirchDesignLab/projects/4)); the list stays here too so a gate cannot be buried.

- **Etch the tier 1 wood card.** [#248](https://github.com/BirchDesignLab/birchdesignlab/issues/248). Ordering the physical run is the one-way door.
- **Card-scan export, optional.** [#255](https://github.com/BirchDesignLab/birchdesignlab/issues/255).
- **Identity surface.** [#261](https://github.com/BirchDesignLab/birchdesignlab/issues/261). An LLC line, any address or phone on the business pages.
- **Price sheet is frozen until the 02-15-27 review.** [#291](https://github.com/BirchDesignLab/birchdesignlab/issues/291). Do not exercise the document tooling by editing it.
- **What a study may say.** [#188](https://github.com/BirchDesignLab/birchdesignlab/issues/188). The publish-time check for genre studies, and the BDL-005 client clearance. Both below.

*Closed: the card's phone number (08-27-26); the deploy gate (CI `verify` is a required check, #109, 11-17-26); repo visibility (founder 11-22-26: stays public, README and charts showcase it); Stage 5 before the copy pass (Stage 5 #117 and Stage 6 #120 are on main).*

## Numbering vs build order

BDL-004 originally reserved the Painting. Reassigned 2026-07-16: the Loom took 004 (since retired, designation burned); the Painting returns to the backlog unnumbered and gets a number at its own build time. The next experiment takes the next free number.

## Genre studies: standing rules

*Pulled forward 09-06-26 from the `docs/specimen-demos-backlog` branch (deleted).*

**These are genre studies, not client case studies.** Magnolia & Mane (BDL-008) and Bayou Kitchen (BDL-009) are fictional businesses: no client, no engagement. They argue what a genre of site should do, with one of our own specimen builds as proof. **Reclassified 11-17-26 (#112, founder call):** they are experiments in the catalogue. They keep the study page layout; `genreStudy: true` in the schema (`src/lib/lab-schema.ts`, `src/lib/lab-sets.ts`) drops the client name and the Client plate row, badges them "genre study", and lists them with the experiments on `/lab` and `/lab/experiments`. `/lab/studies` is for real client work.

**Check at publish time what a study may say.** These describe how our own specimens are built, which is closer to the line than a normal writeup. No study may name the framework behind them, describe it as a shared or reusable spine, or cite build-speed figures. Run the check against the final copy every time; a draft that read clean weeks ago is not evidence. Compare the BDL-005 clearance entry below: same discipline, different subject.

**A fictional specimen's hero is a screenshot.** There is nothing to photograph. `scripts/lab/capture-study-hero.mjs` is the committed tool; `--clip-to` stops a shot short of placeholder imagery.

**The actionable version of specimen work lives with the specimens.** Their own repo's `docs/BACKLOG.md` holds prerequisites and gates; entries here exist so the Lab side is not lost. That repo is deliberately not named here or by path: this repo is public, and its name appears nowhere else in it.

## Piece records

### The Lab wall · v1 SHIPPED 11-24-26 (#137)


`/lab` shows every listed piece as a live tile in one mosaic, with the catalog list one switch away. Code: `src/components/LabWall.astro`, `src/lib/lab-wall/` (the engine in `wall.ts`, the first script in `boot.ts`), `src/styles/lab-wall.css`.

- **The miniatures are hand-made canvas drawings** of the pieces (`src/lib/lab-wall/minis/`). They do not update when a piece changes: change a piece, redraw its miniature.
- **The hang is a rule, not a drawing (12-03-26, #152).** A featured row leads (`wall.featured` in the entry: 1 is the lead; today the Portal, Parallax, Cheer and Chatter), then every other piece in date order, newest first. A tile's size is the entry's declared `wall.size` (small, medium, large; required, set when the entry is made), one size smaller for every six newer pieces ahead of it. `src/lib/lab-wall/hang.ts` makes the desktop, tablet and phone maps at build; do not hand-place tiles. The spill row is gone (and #338 with it).
- **A new Lab entry** declares its `wall.size` (and `wall.featured` if it leads) and hangs itself near the top. It shows as a still tile (its picture, or its title) until it gets a miniature in `minis/` and the registry in `minis/index.ts`; then re-shoot the posters (`scripts/lab-wall/posters.mjs`). It never breaks the wall.
- **After any change to the wall, run `scripts/lab-wall/robust.mjs`** against a build (`BASE=http://localhost:4400 node scripts/lab-wall/robust.mjs`; see its header). It drives GPU Chromium the way a careless hand would and exits 1 on any failure. The plain run is the quick one: the wall's core (layout, first paint against the engine, tiles as links, old links, the late font at 3 runs). Before a PR that touches the wall, run every check with `--full`. `SUITES=desktop,late` runs only the named suites (`--list` names them); each suite is a file under `scripts/lab-wall/robust/`.
- **A tile is a link straight to its piece (12-07-26).** The in-page card that used to open over the wall (Back, counter, arrows, "Visit", the "try it" chip) is gone, ruled out by the founder: it was an extra click between the wall and the piece, and a visitor learns about a piece on its own page. Do not bring it back. The captured site pages only that card drew went with it.
- **An old link to a piece** (`/lab/#bdl-007`, any case) goes straight to the piece's own page: the head script on `/lab/` replaces the address before first paint, so the wall takes no entry in the history. A hash that names no listed piece is left alone.
- **Lamp binned (11-30-26, #340):** the light on the wall did not work; removed with its toggle. Do not bring it back without a new design.

Open work: [#138](https://github.com/BirchDesignLab/birchdesignlab/issues/138).

### BDL-010 / BDL-011 · The Portal (theme schools)

**Where it is.** Stages 1 to 6 are on main (#88, #89, #93, #95, #117, #120), the four Stage 6 minors are fixed (#126) and the Field Guide is live (#129). Records: `docs/superpowers/specs/theme-schools-research/`. Open work: [#153](https://github.com/BirchDesignLab/birchdesignlab/issues/153) (polish and passes), [#164](https://github.com/BirchDesignLab/birchdesignlab/issues/164) (front door), [#167](https://github.com/BirchDesignLab/birchdesignlab/issues/167) (transitions, then tranche 2, both at the bottom of the backlog on purpose).

**Decisions on record.** Tier 1 and 2 done; the founder's decisions are in `tier3-briefs/stage0-decisions.md`, `tier3-stage3/stage3-decisions.md` and the stage 4/5 reports. Six tranche-1 schools built 09-23-26 (vaporwave, grandmillennial, glassmorphism, cottagecore, bauhaus, swiss); Research must come from trusted, reliable primary sources. Every school renders quiet's words verbatim (word parity). **Founder's first read of set B (09-23-26):** "Very impressed." Vaporwave and Bauhaus are great and personal favourites; Grandmillennial and Cottagecore are "absolutely selling what we can do"; Glassmorphism is the most lackluster, Swiss right behind it; mobile screenshots look good.

**Transitions are the next push after the schools** (founder, 09-23 and 10-02-26): crank up the transitions between schools and the motion within them; "this is a crown jewel for a while". Turn today's low-motion transitions into transformations, modelled on the wordmark morph (it transforms and moves while the page changes under it): possibly a distinct transition per pair, individual from any school to any other, no literal portal gesture, never stalling on loading (preloading and drawing ahead, even everything up front, is acceptable). Stalls are reduced where possible, never promised away. Measurements and the off-screen draw technique: `theme-schools-research/tier3-stage1/p4-trace.md`. Each school's research dossier records its motion vocabulary; use it when scoping this phase. The transitions phase absorbs the parked items below, plus a harness item from the Stage 6 gates (`tier3-stage6/stage6-report.md` section 8): re-baseline the unname negative control once arrivals change (it caught 4 of 6 at Stage 6, threshold 5, because grandmillennial's unfold no longer crosses the switcher crop). (The `--reuse` smoke verdict bug from the same gates is fixed.) Then **tranche 2** ("very likely"; candidates and the original ranking in `theme-schools-research/`, plus **TempleOS** added 10-02-26).

**Sequence after the schools (founder, 09-23-26):** ship the themes and transitions; run the big copy pass (see "Copy pass" below); then one reconciliation pass over Portal-versus-site weirdness. So: expect the copy pass to reflow layouts built around today's copy lengths (billboard splits, "From the lab" summaries, the process row); keep Portal-specific copy (first-load prompt, picker heading, BDL-010's lines) easy to find; fix structure, not line breaks.

### README charts to 11 · SHIPPED 11-21-26 (#118)

Five structural charts generated from their Mermaid source into brand SVGs (light, dark, phone) plus two showpieces (the Portal, the Timeline). Spec `docs/superpowers/specs/2026-11-17-readme-charts.md`; builder `scripts/readme/charts/`. A drift test fails `npm run verify` when a chart is stale: chart 2 hashes the school tokens, so **any Portal palette change needs `node scripts/readme/charts/build.mjs`** (Stage 6's merge tripped it). Covers the "Mermaid render check" item below.

### BDL-012 · The Data Map · SHIPPED 11-16-26 (#106)

The C&C owner-facing data map rebuilt as a Lab experiment in the studio voice, with BDL-005 refreshed in the same PR (ticketing copy, a map link, a miniature). Founder call: Lab over an anonymized copy on the share site, because BDL-005 already names the client and the owners cleared that page. Founder-approved as built, including the full copy pass (`docs/bdl-012-copy-pass.md`, all recommendations applied) and a real iPhone and Android pass (pinch, scroll-versus-pan hand-off, Safari double-tap: all fine).

- **Differs from the owners' copy on purpose:** visitor-facing voice; Plant deck art only; no prices, venue, addresses, rate-limit numbers or key scopes; no event flyer. The rules are at the top of `src/experiments/bdl-012/data.ts`; `tests/bdl-012-data.test.ts` enforces the checkable ones.
- **Lab additions:** Plain English / Under the hood switch, attract mode, a ticket desk and bingo caller you can drive, `?play=` deep links, its own OG card (`scripts/og/capture-bdl-012.mjs`), a phone camera on the main map, drawers per box, a noscript still (`scripts/lab/capture-bdl-012-still.mjs`; **re-run after any change to the map**). Probes: `scripts/lab/probe-bdl-012.mjs`, `probe-bdl-012-desk.mjs`.
- **Wall label docks in the plate strip on this page** (CSS at the top of `Experiment.astro`'s style block), because a fixed label covers body copy on a long page. If the Lab theme pass moves placard furniture, this override goes with it.
- **A study's registered extra may carry its own script** (BDL-005's miniature is the first); the layout and narrative still ship none.
- **Social takes:** four 4:5 journey takes (publish, ticket, game, form) rendered on the GPU from the built site by `social/scripts/render-bdl-012.mjs` after the copy pass, checked frame by frame, founder-approved, not posted (social is parked; see `docs/socials-backlog.md`). Files `V012-*-PT-*s.mp4` sit in gitignored `social/out/review/`. The square cut, sold-out close-up and loop were not picked. The OG card was not re-shot (its map is unchanged).
- **Only deployed things get described** (see the BDL-005 clearance entry).

### BDL-009 · Bayou Kitchen · LIVE as a menu-honesty genre study (09-23-26), order half blocked

Published as a working specimen (deployed at `https://demo-bayou-kitchen.birchdesignlab.workers.dev`) arguing the menu alone. The order-taking section is unwritten and blocked on a founder decision: **whether to enable ordering in Stripe test mode** (the right target, since it produces a real authorization and webhook). A second prerequisite is an access application for the kitchen screen, without which "the kitchen taps Accept and that is the moment the customer is charged" cannot be verified. If the answer is no, BDL-009 stays menu-only until a specimen can take an order. Today the specimen takes no orders: checkout rejects every request at the bot-verification gate, no card has been authorized, the kitchen board holds nothing. `tech` omits `stripe` and `durable-objects` for that reason.

**Never claim, on any version of this page:** that a card is authorized at checkout, that an unacknowledged order releases its hold, that an unverified request is prevented from holding a card, that the audit runs against the served build, that every page scores in the high 90s (SEO is 66-69 permanently, by noindex design), that accessibility is perfect, that a locked-down business type cannot leak a marketing script, that the contact form delivers mail (its sender is on a reserved `.example` domain), that SMS works, or that the Spanish site is complete.

**Verified, unused, waiting for that section:** checkout recomputes every price from the menu; the contact endpoint rejects cross-origin POSTs first; the kitchen board fails shut (401); bot verification is enforced server-side and is deliberately stricter at checkout than on the contact form, the most defensible security claim available.

### BDL-008 · Magnolia & Mane · SHIPPED 09-05-26 (genre study)

Genre study of a Gulf Coast salon site, live at `/lab/bdl-008`; the specimen (`https://demo-magnolia-mane-salon.birchdesignlab.workers.dev`) is deliberately `noindex`. Its first draft's false claims were rewritten against the deployed specimen, not copy-edited: booking (one Cal.com iframe behind a reveal button, no per-service durations), consent (the specimen ships opt-out and says so), and "nothing phoning home" (a first-party `POST /api/counter` fires on load; the zero-third-party-scripts claim stands separately). Two live-page errors were corrected in #85 (the translation does not reach the English-only legal routes; "perfect SEO" is false because the deployed specimen is noindexed). The Vietnamese is demo-grade with no native-speaker pass, which the page states. The publish-time confidentiality check was performed, with zero hits.

Still owed on BDL-008 and BDL-009 (Lighthouse on the deployed specimens, two accessibility defects in the shared chrome, the plate tick, the order-taking half): [#187](https://github.com/BirchDesignLab/birchdesignlab/issues/187).

### BDL-007 · The Shining Tree · SHIPPED 08-18-26

Interactive three.js stage for the organic 3D wordmark, live at `/lab/bdl-007`, featured on home via the three-newest rule. Weighted drag/flick/zoom, breathing moss, 40 fireflies that gather after stillness. Shipped timings differ from the spec (60 s idle yaw, 20 s breath, 20 s gather); read the code for what ships. Spec `docs/superpowers/specs/2026-08-18-bdl-007-shining-tree-design.md`; plan `docs/archive/superpowers/plans/2026-08-18-bdl-007-shining-tree.md`.

**All closed.** Mobile framing, aware of aspect (#48, #66). Cache headers, keyboard path (arrows/zoom/reset, `role=application`; #56, #63), live `reduceMotion`, the gltf leak, and GPU cuts (pixel ratio 1.5, 30 fps ambient throttle; #59) landed 08-23-26. **Flick momentum is now dt-scaled, so a 120 Hz flick coasts the same (c8f5642, #110, 11-17-26; `stage.ts`).** Verified in real Chrome; the preview pane cannot composite WebGL.

Two non-obvious model facts: the glb declares `EXT_mesh_gpu_instancing`, so surface sampling must go through `getMatrixAt` (the base geometry gives node pivots buried inside the letterforms); and a uniform added through `onBeforeCompile` must be declared in the GLSL by hand or the shader fails with no JS signal. Material names mislead: `canopy` is the moss and lichen cover, `stone` is the bark face.

## AR card

The WebAR business card system. Merged here 08-26-26 from `docs/ar-card/BACKLOG.md`. Context and architecture stay in `docs/ar-card/HANDOFF.md`, which a session on this project reads first. History stays inline (strikethrough + DONE), never deleted.

### Decisions not to relitigate

- [x] ~~**Get a Google Voice number and put it on the card.**~~ **DONE 08-27-26.** The card carries a Google Voice number in E.164, so `buildVcf` emits a `TEL`. Kept as a decision not to relitigate: putting a personal mobile in as a stopgap was **declined** (a vCard cannot be edited after someone saves it; the number would stay in git history; a personal mobile reverse-looks-up to a name, against the identity constraint). If a second number is needed, get another Voice line.
- [x] ~~**Choose + wire the tier 1 channel path.**~~ **DONE 08-28-26.** `/greetings` = tier 1 wood (AR card prompt pack v4, `docs/bdl-ar-card-prompt-pack-v4.md`; `src/pages/greetings.astro`, channel `wood`, excluded from the sitemap). The page is built and wired; **which path the etched card prints is deliberately undecided until etch time.** **Still a one-way gate: etching the URL into wood.** Do not order a run before the AR experience at least reaches the stubbed state `/hello` is in. Wood design does not exist yet.
- [x] **Landing page — DONE-WITH-CAVEAT 08-25-26, restyled 08-26-26.** `src/components/CardLanding.astro`, rendered by `/hello` (kraft) and `/showcase` (the Cheer and Chatter break-screen QR). Caveat: AR stubbed (`AR_ENABLED: false`, no AR UI). vCard downloads client-side, beacon fires and fails silent, interactive under 2 s on 4G. Marcellus is inlined as a woff2 subset (built page 21.9 KB, 13.3 KB gzipped, one round trip); the header comment has the reasoning.
- [x] ~~**NFC batch writer.**~~ **DROPPED 08-26-26.** Wood cards cannot be sourced with chips; every card is QR.

Open work (AR scene, asset pipeline, stats view, durable storage, QA pass, the showcase QR): [#247](https://github.com/BirchDesignLab/birchdesignlab/issues/247).

## Branded client documents

How BDL produces documents it sends to clients: proposals, quotes, reviews, estimates, the price sheet. One branded face, one render path, so a new document is written rather than assembled. Started 09-03-26; reusable internal tooling, ingested from two proven Cheer & Chatter approaches and generalized. The price sheet was the first document through it, not the point of it.

**The shape, as built.** A new document is a content file and nothing else.

- **`scripts/docs/check-pages.mjs <doc.html>`** measures every `.page` for clipped overflow and shoots each one; **`build-pdf.mjs <doc.html> [out.pdf]`** renders. Run the checker first: `.page` is `overflow:hidden`, so overflow is clipped, nothing errors, and the only print signal is text colliding with the footer.
- **`docs/_letterhead/`** is the shared face: `letterhead.css` (skeleton, role tokens) plus `theme-day.css` and `theme-night.css`. A document links theme, skeleton, then its own thin CSS (`docs/pricing/pricing.css` is the model: two column widths).
- **The wordmark is injected at render time** (`scripts/docs/letterhead.mjs`) from `assets/brand/logos/files/8b-horizontal-{day,night}.svg` into empty `<div class="letterhead" data-for="...">` placeholders; `<body data-letterhead="night">` picks the face. Opened straight in a browser, the letterhead is empty; expected.
- **Source material:** `scripts/docs/reference/cheer-chatter/` (three original scripts, byte-identical, plus a README).

Open work: [#290](https://github.com/BirchDesignLab/birchdesignlab/issues/290).

## Prod ops notes

### 08-19-26 — Safari "connection is not private" report

A visitor got Safari's certificate warning on birchdesignlab.com. Investigated same day: the live cert was valid from outside (Google Trust Services, SANs cover apex, wildcard and www; chain verifies; apex 200, www 301). Outcome: most likely the visitor's network re-signing HTTPS. For any repeat report the decisive tell is the warning cert's Issuer: a known filter or firewall vendor is benign, a self-signed or unknown CA is the network owner's problem. Ask for the exact URL, Wi-Fi versus cellular, and the device date before touching Cloudflare SSL/TLS. A visitor's network is never ours to probe.

### 11-17-26 — Lighthouse, Bot Fight Mode

First re-measure since 08-19-26: `scripts/lighthouse/run.mjs`, results in `docs/lighthouse/2026-11-17/summary.md` (mobile, median of 3, five business pages). Performance 99, accessibility 100, SEO 100 (66 on `/contact/sent/`, its intentional noindex), CLS 0.000 everywhere. **Best practices is 82 on every page, one cause:** Cloudflare's JavaScript detections inject `/cdn-cgi/challenge-platform/scripts/jsd/main.js`, which touches deprecated APIs. Bot Fight Mode is left off, but the JS detections still inject and the Free plan cannot toggle them. **Accepted 11-17-26**; revisit only if the plan changes.

### 11-17-26 — Contact safety net (#111)

`/api/contact` now runs honeypot, per-IP rate limit, validation, a **daily cap** (40, soft, fails open), then email. A failed send is **held in KV** (`CONTACT_KV`) and a **daily cron** (`17 14 * * *`) retries it, so a lead is never lost (`worker/index.ts`, `wrangler.jsonc`). No Turnstile, by decision. Owed from this: the privacy page should mention KV-held failed sends (founder copy), and the dashboard alerts (Worker errors, failed builds) are the founder's clicks, not code.

## Concepts

The concept list (the Orrery, the Type Instrument, the Software Renderer, the Painting, Tonight's Sky, One Kilobyte) is [#200](https://github.com/BirchDesignLab/birchdesignlab/issues/200). One record stays here:

- **~~BDL-004 · The Loom~~ · RETIRED 2026-07-29.** Built, shipped, then pulled: founder verdict visually unacceptable, redo unlikely. Lives in `attic/bdl-004/` with a resurrection note; out of the site, registry and tests. Spec: `docs/archive/superpowers/specs/2026-07-16-bdl-004-the-loom-design.md`. (`attic/` README paths are stale.)

## Standing direction (founder sessions, 07-29 to 08-13-26)

- **The Lab is the entire portfolio**: experiments plus studies of client work. `docs/archive/lab-architecture-handoff.md` (experiment/study split, accession numbers, filterable catalogue) is the live starting point, NOT stale; reconcile with the shipped schema when building. First case study: Cheer and Chatter (BDL-005); the director's-commentary voice is part of the format. The client said at the time publishing "basically anything short of extremely personal details" was fine; the later, narrower BDL-005 clearance below is the one that binds. Fictional genre studies are experiments (11-17-26).
- **The Lab rolls heavy** (08-03-26). Founder, verbatim: *"we need to roll heavy in the lab... smack people in the face with technical and artistic flex."* The test is what a **non-technical** visitor feels in the first five seconds. Grounds for revisiting shipped pieces. **Permission prompts are allowed** ("the lab is the lab and the lab is free"): location, camera, mic, accelerometer; design the prompt moment deliberately.
- **The animation line is redrawn** (08-13-26). Quiet luxury names the business pages (Lighthouse 100s, restrained, no heavy motion); **the Lab is unbound**: GSAP (approved, not installed) and anything else, "any and everything to flex technically", for every experiment. GSAP stays banned from the core site. In the C&C live app the slideshow screen is the one animated surface (zero animation elsewhere there), and the BDL slide rides it.
- **No one-colour mark, deliberately** (08-13-26). Single-colour versions were explored and none worked; the two overlapping strokes are the idea. Accepted cost: nothing to print or stamp in one ink. Do not reopen as an oversight.
- **BDL-003 gate** (07-29-26). Novgorod Letters needs a **complete visual rework** before the hand-trace pass is worth sitting down for; strokes are placeholder scribble, no page is generated. It survives as a thematic lynchpin. The WOW slate proposes reviving it as "Onfim".
- **Conversion path first, whole-hog copy pass wanted.** Copy is founder-led with mechanical support (the founder does not consider Claude Code the tool for good creative writing); sequencing is after the Lab and Stage 5 work.
- **No individual is named anywhere on the site** (founder constraint, 08-18-26). One register, an unnamed studio "we", keeps the accountability promise without "I". **About's biographical specifics stay under review** (open; founder copy call).
- **Brand kit status.** The 08-08 mark set, lockups and sponsor card were a bridge, the founder disliked them, and they are superseded, not shipping (so is the Cheer and Chatter brand kit copied from them). **Unconfirmed: whether the Cheer and Chatter re-export onto the locked mark has happened; check the C&C repo.**

### The Lab's four design passes

Recorded because the frames were once downloaded, deleted, and unreferenced, and recovering them cost a session. **Project** `027db389-4762-4e10-9ccd-6ab6a7752652` (files `CatalogFrame.dc.html`, `Lab Density Pass.dc.html`, `Lab Accent Pass.dc.html`); **design system** `birch-design-lab-design-system-9084dec9-3437-4b45-9433-4ff780cc0cf9`.

| Pass | State |
|---|---|
| Density | **Shipped 07-30-26** (`c9186df`), the loose variant |
| Accent | **Shipped 08-13-26**, the loud variant (frame 1c) |
| Texture | **On the bench, not picked** (11-22-26). Four candidates (paper, laid, hatch, bark) plus an amount dial, tuned live in BDL-006 section III. Ships at "none" until the founder sets one. Stages still show placeholder treatment. |
| Motion | **On the bench, not picked** (11-22-26). One motion budget and three row entrances (rise, draw, develop) on the catalog, tuned in BDL-006. Ships at "still". GSAP installed, Lab only, fetched only when an entrance runs. Still undrawn: transition grammar between Lab pages, entrance beats on entry pages and stages. |

**How the texture and motion pass runs (founder, 11-22-26):** tuned on the bench, not drawn as frames. The founder fiddles in `/lab/bdl-006/`, wears the setting on the real catalog (this browser only), pushes the crowns in, and the printed line is pasted over `LAB_PRESENTATION` in `src/lib/lab-presentation.ts`. After the pick: list BDL-006 (drop `noindex`, add a picture), then beef up BDL-001 and BDL-002 in the picked language. BDL-001: a fuller first view in light mode, the grow animation on typed seeds, more to touch (bark peel on tap, a shareable seed link). BDL-002: becomes a visitor-facing "swap the palette and faces, watch the page change" piece.

*"Loud accents with the relaxed spacing"* is the founder's summary of the first two. Spec and plan: `docs/superpowers/specs/2026-08-13-lab-accent-pass-design.md`, `docs/archive/superpowers/plans/2026-08-13-lab-accent-pass.md`. Not to relitigate: the forthcoming chip keeps the word "forthcoming" (a claim about right now has to stay true through quiet weeks); the working dash is sized in `em` on purpose.

## WOW slate (from the 11-16-26 inventory)

All 36 ideas, their three-judge scores, the dependency order and the ones ruled out (with reasons) are issues under [#208](https://github.com/BirchDesignLab/birchdesignlab/issues/208). The founder picks which ones; nothing builds without a go.

## Parked site notes (not experiments)

The parked notes are issues now: business-site items under [#260](https://github.com/BirchDesignLab/birchdesignlab/issues/260), Lab presentation items under [#177](https://github.com/BirchDesignLab/birchdesignlab/issues/177), piece follow-ups under [#187](https://github.com/BirchDesignLab/birchdesignlab/issues/187). Two records stay here:

- **Privacy page refinement.** `/privacy` shipped 08-19-26; first draft, founder voice-and-legal pass owed. Waiting on: (1) the GA retention setting, confirmed in GA Admin; (2) a Google Ads clause once Ads goes live; (3) a legal read if a client has compliance needs. The QR scan beacon, KV-held failed contact sends and the per-connection spam check were added 11-22-26 (founder-approved wording). File: `src/pages/privacy.astro`; its header comment lists every collector, so change it with `worker/index.ts`.
- **Brand mark LOCKED 08-13-26 (adoption DONE).** A stem with two chevron branches drawn twice at a 12 px offset: one stroke neutral, one canopy green, screen-blended on charcoal and multiplied on paper. Not horizontal dashes (every earlier candidate was). Files in `assets/brand/logos/`; outcome at the foot of `docs/brand-brief.md`. **Adoption is closed:** favicon, `icon-512`, manifest and the Organization `logo` use the mark (`public/`, `src/lib/seo/organization.ts`, #65); the three-dash placeholder is retired; header, footer and OG cards are the wordmark by design (brief: wordmark at 84 px). The mark is for social and paperwork. The asset pipeline is scripted and re-runnable: `scripts/brand/outline-logo-text.mjs` (**run first after any re-export**, or marks render in a fallback serif), `inline-logo-animations.mjs`, `rasterize-logos.mjs` (refuses live `<text>` or a dropped blend); `assets/brand/logos/README.md` is the manual.

### 08-28-26 — what the BDL-005 page is allowed to say about the client

Kept here because clearance gets lost in a merged PR body.

- **Owner-cleared:** the sixty presold tickets and the door walk-ups selling out at the second venue (#70). Anything further about their gate, pricing or headcount is not cleared; ask again.
- **The venue is not named and is not blamed.** The 08-20 lag was diagnosed to the iPad mirroring link, not the app; the page keeps the exoneration and the hardening, and states the constraint (screens out of reach, no borrowable HDMI, one bar of borrowed wifi) because it is the reason for the two-device design.
- **The numbers in "The shape of the work" are a dated snapshot with a fixed basis.** Re-pulled 11-16-26 with BDL-012: 815 commits / 245 merged PRs / 701 tests / 33,056 LOC at C&C `main` 11-11-26 (`e88ad3d`). LOC basis: tracked files, extensions `.ts/.tsx/.astro/.mjs/.css/.py`, under `src/` `scripts/` `tests/` `studio/` `workers/` plus root config; excludes docs, lockfile, dist, assets, binaries; tests are `vitest list` (counted, not run). BDL-012's closing figures are the same pull, and `src/studies/bdl-005/Extra.astro` draws the four figures plus commits by month: **refresh all three together, or none.** The page dates the figures in prose ("As of November 2026") because the frontmatter date stays the delivery date; keep that.
- **Only what is deployed gets described.** The C&C repo holds a nightly sold-out reconcile route and a cron Worker written but held (as of 11-16-26: PR #240 open, the cron Worker never deployed, the nightly rebuild runs from a GitHub Actions schedule); check the running system or the latest C&C handoff before a claim lands.
- **Testimonial.** The top trust lever (08-18-26 audit). Decision: the client quote goes inside the BDL-005 specimen as a pull-quote, not a testimonials page. **Founder 11-22-26: the client already sent one,** by text in the group thread from early in the project; blocked only on finding it (likely soon after the early-October ask). Once pasted in, placing it is small.

## Dependencies: newest stable, secure

Policy in `CLAUDE.md`. **Done:** Astro 7, `@astrojs/svelte` 9 and zod 4 (09-22-26, pixel-diffed against the Astro 5 build; two regressions fixed in `astro.config.mjs`: `compressHTML` pinned `true`, and a CSS-restore plugin to delete when Astro restores via `emitFile`). **In-range updates 11-17-26 (#113):** Astro 7.4.12 (Vite 8 underneath, so it got the major verification), wrangler 4.164, vitest 5.1; verify and a browser pass clean.

- **Held back: TypeScript 7.0.** No classic compiler API, and `@astrojs/check` 0.9.x peers on `typescript ^5 || ^6`; on TS 7 the typecheck gate would not run. Pinned to **6.0.x**. Revisit when `@astrojs/check` supports TS 7.
- **Open advisories, triaged.** `npm audit` still lists findings, mostly dev tooling. The Astro-5-era advisories are unreachable here (static output; no `define:vars`, spread props, `server:defer` or SSR). **picomatch ReDoS: triaged unreachable (11-17-26),** a build-time glob dependency that never sees untrusted patterns. Never `npm audit fix --force`.
- **Check on every Astro upgrade (the Portal leans on Astro internals):** `loadWarmed` in `src/themes/portal/runtime.ts` stands in for Astro's loader on a warmed swap; the arriving wordmark is found by matching Astro's inline `transition:name` style text (a change silently breaks the scrolled-swap fix); Astro's `@layer astro` wordmark fade (180 ms) is overridden by the README's `inherit` recipe (re-run `harness/stage-gates.mjs --steps wordmark`). None has a test.
- **Workarounds with an expiry:** the CSS-restore plugin, the Draco pruner (`astro.config.mjs`), the `compressHTML` pin, the TypeScript 6 pin.

## SEO and site quality

The 08-18-26 audit's plumbing all shipped (indexing, canonicals, BreadcrumbList and Service JSON-LD, focusable `main` and skip links, theme-toggle state, OG alt, immutable `/_astro/*` cache and a bounded `/draco/*` rule, `SITE_DESCRIPTION` de-dup, Latin-only business-page fonts, serialized JSON-LD); history is `docs/archive/handoff-8-19-26.md`. **Closed and verified against main 11-17-26:** voice unified to an unnamed studio "we"; geography and credibility lines; home links to `/services/` and `/contact/`; the Lab filter chips are real links; `/models/*` cache (the glb is content-hashed under `/_astro/`); **`sameAs`** (Instagram and Facebook in `SOCIAL_PROFILES`, `src/lib/seo/site.ts`, feeding footer links and structured data, 1c1f418); **name the bark** (the home hero carries the slashed `BarkCredit` linking BDL-001, #112); **`CreativeWork`** on every indexable Lab page (`src/pages/lab/[slug].astro`); **font preload and metric fallback** (preload 08-28-26; fontaine generates `Marcellus fallback` and `Spectral fallback` with `size-adjust` at build, `astro.config.mjs`; CLS 0.000 on all five pages in the 11-17 baseline); **Cloudflare Web Analytics beacon** (live, verified 10-22-26, `docs/analytics.md`); **slashless links** (every link now carries the trailing slash, #110; the 307 hop is gone); **provisional-copy markers** (gone from `src`); **titles** (home and services are query-first: `src/content/copy/home.yaml`, `services.yaml`); `WebSite` JSON-LD (no `SearchAction`, because there is no site search) and `og:locale`. **Declined with reasons:** markdown content negotiation and `llms.txt` (no major crawler uses them; keep `robots.txt` allowing every crawler, retrieval bots especially). **Accepted:** the bdl-007 keyboard question is moot, since the keyboard path shipped.

**Gulf Coast positioning (08-28-26, founder call).** The meta description names the region and the model in the founder's words (`SITE_DESCRIPTION`; 187 characters, the second sentence clips in results, accepted). The home node is `ProfessionalService` with `areaServed` "Mississippi Gulf Coast"; `/services` is a plain `Service` naming it as provider. `address`, `telephone` and `founder` stay absent (identity call unchanged); Search Console's LocalBusiness report will flag a missing `address`, which is accepted.

Founder territory that is still open (identity surface and NAP, the towns sentence, vertical pages, the SEO copy checks, the Pixel Lead event) is [#260](https://github.com/BirchDesignLab/birchdesignlab/issues/260) and [#272](https://github.com/BirchDesignLab/birchdesignlab/issues/272).

## Social

**Parked by the founder 11-17-26.** A few posts went out; the founder dislikes some of the tone and will revisit later. Q4 question (framing per clip, PHONE or SHORT) stays open: branch `feat/social-q4-screens` stays as it is. Pipeline work items live in `docs/socials-backlog.md`. Retire B2, C4, V005, V029 when it is picked up (the Q4 calendar no longer uses them). Postiz is on hold for Meta app review; posting is manual.

## Housekeeping

[#304](https://github.com/BirchDesignLab/birchdesignlab/issues/304).

## Documented renovation paths

Recorded in the website spec and core plan: contact form via Pages Functions (superseded: the Worker, `docs/deploy.md`), Sanity CMS via a Content Layer loader, Tailwind as a per-island addition, Google Workspace for send-as.
