// Social pipeline, branded client documents, platform, housekeeping.
const LB = 'docs/lab-backlog.md';
const SB = 'docs/socials-backlog.md';

export default [
  // ───────────────────────── Social
  { k: 'ep-social', t: 'Social pipeline', a: 'Social', kind: 'Epic', s: 'Parked', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 2, src: SB,
    b: `**Parked 11-17-26.** A few posts went out; some of the tone missed, and it gets revisited later. Posting is manual.

The pipeline lives in \`social/\`, deliberately self-contained: no imports out of it, no edits to \`src/\`, no build hooks. It reads the site over HTTP from the local dev server the way a visitor does. How it works: \`social/README.md\`. The findings that cost a day each (the fake clock, the 30 fps throttle, measuring the seam on PNGs not mp4, H.264 level 4.2) are in \`${SB}\`; read them before any render.

**Always render on the GPU** (\`BDL_GPU=1\`), and never mix software and GPU files in one delivery. Never run two renders at once.` },

  { k: 'soc-resume', up: 'ep-social', t: 'Social: decide when and how it resumes', a: 'Social', kind: 'Decision', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Founder call', labels: ['decision'], src: LB,
    b: `The tone gets a second look first. One idea per screen, a poster-grade first frame, and pieces that wait for the viewer: the autoplay loops read as too quick and busy.` },
  { k: 'soc-q4', up: 'ep-social', t: 'Social: Q4 screens branch, PHONE or SHORT per clip', a: 'Social', kind: 'Decision', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Founder call', labels: ['decision'], src: LB,
    b: `\`feat/social-q4-screens\` stays as it is: a screen recorder, the Q4 calendar, three clip pairs and 14 cards rendered as drafts. No PR. The open question is the framing per clip. The calendar's dated slots have passed and main still carries the September calendar.` },
  { k: 'soc-vt', up: 'ep-social', t: 'Social: VT is only supersampled 1.125x, not 2x (fix first)', a: 'Social', kind: 'Fix', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Nobody', src: SB,
    b: `\`CAPTURE\` in \`render/framing.mjs\` normalises the long edge to 1440 CSS, which gives a true 2x only for square.

| | CSS | buffer | output | supersample |
|---|---|---|---|---|
| SQ | 1440x1440 | 2160x2160 | 1080x1080 | 2.00x |
| PT | 1152x1440 | 1728x2160 | 1080x1350 | 1.60x |
| VT | 810x1440 | 1215x2160 | 1080x1920 | 1.125x |

The right rule is buffer = 2x output in both dimensions, CSS = buffer / 1.5. VT wants CSS 1440x2560 and a 2160x3840 buffer. VT is the format that matters, so this is first when social resumes.` },
  { k: 'soc-tokens', up: 'ep-social', t: 'Social: tokens.json and the card template', a: 'Social', kind: 'Feature', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Nobody', src: SB,
    b: `Not started. Plain typographic work: no scene, no clock, no loop seam.

- [ ] \`social/tokens.json\`: a snapshot of the site's real CSS custom properties with a timestamp and the commit SHA. The template reads only that file, never live tokens, so a copy pass cannot restyle an asset that has already been posted
- [ ] \`social/render/cards.mjs\` is scaffolded but prints its targets and exits non-zero. It needs the template page and its type scale
- [ ] The 14 rendered Q4 cards came from a route that is not in the repo: bring the generator in` },
  { k: 'soc-retire', up: 'ep-social', t: 'Social: retire B2, C4, V005 and V029', a: 'Social', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `The Q4 calendar no longer uses them. B2 and C4 were rendered with a synthetic tap that stopped the rotation and are gone; V005 (a scroll capture of the BDL-005 page) and V029 (kinetic type) were never attempted. Retire them when social is picked up. The picked framings for B2 and C4 stay recorded in \`${SB}\` in case they come back.` },
  { k: 'soc-013', up: 'ep-social', t: 'Social: BDL-013 The Drawing Set 4:5 takes', a: 'Social', kind: 'Task', s: 'Parked', p: 'P3 Someday', z: 'S', w: 'Another item', src: SB,
    b: `Candidates: PT stills of sheet 1 and Detail 1 in Day and Night, plus Detail 3 in Hood. The piece is still by design, so stills or a slow click-through carousel, not a loop. Deep links \`?detail=N&hood=1&scheme=dark\` reach every state.` },
  { k: 'soc-012', up: 'ep-social', t: 'Social: post the four BDL-012 journey takes', a: 'Social', kind: 'Task', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Another item', src: LB,
    b: `Four 4:5 takes (publish, ticket, game, form) are rendered on the GPU, checked frame by frame and approved. Not posted. The square cut, the sold-out close-up and the loop were not picked.` },
  { k: 'soc-assets', up: 'ep-social', t: 'Social: asset coverage gaps (VP3, VMM, VBK, the 12-30 card)', a: 'Social', kind: 'Task', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Another item', src: '11-16-26 inventory',
    b: `Four calendar assets were never built. VP3 wanted the full set of schools, which now exists.` },
  { k: 'soc-deadlock', up: 'ep-social', t: 'Social: astro dev deadlock blocks WebGL loop re-renders', a: 'Social', kind: 'Fix', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Nobody', src: '11-16-26 inventory',
    b: `Worked around for page captures on this machine. It still blocks any re-render of the WebGL loops through the dev server harness.` },
  { k: 'soc-finals', up: 'ep-social', t: 'Social: give rendered finals a durable home, prune the scratch', a: 'Social', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Founder call', src: '11-16-26 inventory',
    b: `\`social/out/\` is gitignored and holds the only copies of the rendered drafts (about 600 MB, with about 20 scratch folders).` },
  { k: 'soc-postiz', up: 'ep-social', t: 'Social: Postiz scheduling', a: 'Social', kind: 'Task', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Upstream', src: LB,
    b: `On hold for Meta app review.` },

  // ───────────────────────── Branded client documents
  { k: 'ep-docs', t: 'Branded client documents', a: 'Client documents', kind: 'Epic', s: 'Backlog', p: 'P3 Someday', z: 'M', w: 'Another item', wow: 1, src: `${LB} (Branded client documents)`,
    b: `How the studio produces documents it sends to clients: proposals, quotes, reviews, estimates, the price sheet. One branded face, one render path, so a new document is written rather than assembled. Reusable internal tooling.

**As built:** a new document is a content file and nothing else. \`scripts/docs/check-pages.mjs\` measures every \`.page\` for clipped overflow (run it first: overflow is clipped silently), \`build-pdf.mjs\` renders, \`docs/_letterhead/\` is the shared face with day and night themes, and the wordmark is injected at render time. The letterhead has been proven on a second document.` },
  { k: 'docs-price-gate', up: 'ep-docs', t: 'Gate: the price sheet is frozen until the 02-15-27 review', a: 'Client documents', kind: 'Gate', s: 'Parked', p: 'P2 Later', z: 'XS', w: 'Founder call', labels: ['gate'], target: '2027-02-15', src: `${LB} (Open gates)`,
    b: `Do not exercise the document tooling by editing it. No prices on the site either: that was decided 08-18-26.` },
  { k: 'docs-docx', up: 'ep-docs', t: 'Port the DOCX builder when a real DOCX deliverable is needed', a: 'Client documents', kind: 'Feature', s: 'Parked', p: 'P3 Someday', z: 'M', w: 'Another item', src: LB,
    b: `Port \`build-manual-docx.mjs\` from the reference scripts (\`scripts/docs/reference/\`). The likely first use is the one-page proposal template. \`docx\` stays out of \`package.json\`; a scratch \`NODE_PATH\` install is the pattern.` },
  { k: 'docs-rule', up: 'ep-docs', t: 'Decide the light or dark default for client documents', a: 'Client documents', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'XS', w: 'Founder call', labels: ['decision'], src: LB,
    b: `The price sheet has both faces and there is no rule yet for which goes out by default. One candidate: night for pitch decks and leave-behinds, day for print-and-read.` },
  { k: 'docs-backup', up: 'ep-docs', t: 'Back up the one-disk documents', a: 'Client documents', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Founder call', src: LB,
    b: `Some working documents exist only on one machine. Accepted risk as of 11-17-26, no external copy. Kept open so the risk stays visible.` },

  // ───────────────────────── Platform
  { k: 'ep-platform', t: 'Platform: dependencies, tests and the gate', a: 'Platform', kind: 'Epic', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', wow: 0, src: `${LB} (Dependencies)`,
    b: `Policy: newest stable, and no sitting on known advisories. Not bleeding edge, not frozen. Never \`npm audit fix --force\`. Each major is its own PR with \`npm run verify\` clean plus a real browser pass.

**Where it is:** Astro 7.4, \`@astrojs/svelte\` 9, zod 4, Vite 8 underneath. CI runs \`npm run verify\` on every PR as a required check (#109). Merging to \`main\` deploys.` },
  { k: 'plat-project', up: 'ep-platform', t: 'Point the backlog docs at this Project', a: 'Platform', kind: 'Chore', s: 'Ready', p: 'P1 Next', z: 'S', w: 'Founder call', src: 'This migration, 11-28-26',
    b: `The backlog docs were loaded into the Project on 11-28-26. Until the docs are trimmed there are two sources of truth.

- [ ] Decide what stays in \`docs/lab-backlog.md\`: the standing rules, the never-claim lists and the "do not relitigate" decisions belong in the repo; the queue belongs here
- [ ] Replace the queue sections with a pointer to the Project
- [ ] Same for \`docs/socials-backlog.md\` (keep the findings, move the open work)
- [ ] Add the PR convention to \`CLAUDE.md\`: every PR body says \`Closes #N\` so it links and the item moves to Done
- [ ] Turn on the Project's built-in workflows (auto-add from the repo, closed to Done)
- [ ] Commit the loader in \`scripts/scratch/github-project/\` to \`scripts/github-project/\`` },
  { k: 'plat-ts7', up: 'ep-platform', t: 'TypeScript 7 is held back', a: 'Platform', kind: 'Chore', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Upstream', src: LB,
    b: `No classic compiler API, and \`@astrojs/check\` 0.9.x peers on \`typescript ^5 || ^6\`. On TS 7 the typecheck gate would not run. Pinned to 6.0.x. Revisit when \`@astrojs/check\` supports TS 7.` },
  { k: 'plat-workarounds', up: 'ep-platform', t: 'Workarounds with an expiry', a: 'Platform', kind: 'Chore', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Upstream', src: LB,
    b: `Check each on every Astro upgrade and delete it the day upstream makes it unnecessary.

- [ ] The CSS-restore plugin in \`astro.config.mjs\` (delete when Astro restores via \`emitFile\`)
- [ ] The Draco pruner
- [ ] The \`compressHTML\` pin
- [ ] The TypeScript 6 pin` },
  { k: 'plat-astro-coupling', up: 'ep-platform', t: 'Tests for the three places the Portal leans on Astro internals', a: 'Platform', kind: 'Task', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', src: LB,
    b: `None has a test, and a change upstream breaks them silently.

- [ ] \`loadWarmed\` in \`src/themes/portal/runtime.ts\` stands in for Astro's loader on a warmed swap
- [ ] The arriving wordmark is found by matching Astro's inline \`transition:name\` style text
- [ ] Astro's \`@layer astro\` wordmark fade (180 ms) is overridden by the \`inherit\` recipe (re-run \`harness/stage-gates.mjs --steps wordmark\`)` },
  { k: 'plat-test-holes', up: 'ep-platform', t: 'Test holes', a: 'Platform', kind: 'Task', s: 'Ready', p: 'P2 Later', z: 'M', w: 'Nobody', src: LB,
    b: `Nothing covers:

- [ ] The Regulator (BDL-006)
- [ ] The BDL-007 controls
- [ ] The \`BarkEngine\` component
- [ ] \`public/_headers\` (sensitive)
- [ ] \`seo/jsonld\`
- [ ] The studies registry` },
  { k: 'plat-audit', up: 'ep-platform', t: 'Re-triage npm audit findings on each upgrade', a: 'Platform', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `Findings get triaged, not obeyed. The Astro-5-era advisories are unreachable here (static output; no \`define:vars\`, spread props, \`server:defer\` or SSR). picomatch ReDoS was triaged unreachable 11-17-26: a build-time glob dependency that never sees untrusted patterns. Record the reasoning each time.` },
  { k: 'plat-phone-shots', up: 'ep-platform', t: 'Harden the phone-shot importer blur before the next reshoot', a: 'Platform', kind: 'Fix', s: 'Ready', p: 'P2 Later', z: 'XS', w: 'Nobody', src: LB,
    b: `\`scripts/import-phone-shots.mjs\` blurs the on-TV pairing line with a weak blur. Make the redaction solid before it is used again.` },
  { k: 'plat-lighthouse', up: 'ep-platform', t: 'Re-measure Lighthouse after the copy pass and the Lab wall', a: 'Platform', kind: 'Task', s: 'Ready', p: 'P2 Later', z: 'XS', w: 'Nobody', src: 'Suggested during the 11-28-26 migration',
    b: `The last baseline is 11-17-26 (\`docs/lighthouse/2026-11-17/summary.md\`). Since then the copy pass (#134) and the Lab wall (#137) landed. \`scripts/lighthouse/run.mjs\` does the five business pages; add \`/lab/\` against its 300 KB budget.

Known and accepted: best practices reads 82 on every page from one cause, Cloudflare's injected JavaScript detections, which the Free plan cannot toggle. Revisit only if the plan changes.` },

  // ───────────────────────── Housekeeping
  { k: 'ep-house', t: 'Housekeeping', a: 'Housekeeping', kind: 'Epic', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Nobody', wow: 0, src: `${LB} (Housekeeping)`,
    b: `Dead weight and loose ends. Nothing here is urgent; all of it is cheap.

Rule that stands: one-off probes live in gitignored \`scripts/scratch/\`; a script worth running twice gets promoted to its real folder and committed.` },
  { k: 'house-refs', up: 'ep-house', t: 'Find what writes refs/gbt/snap/*, then delete them', a: 'Housekeeping', kind: 'Chore', s: 'Backlog', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `About 239 local refs. No unique work in the ones inspected. Check what writes them before deleting, so they do not just come back.` },
  { k: 'house-aplus', up: 'ep-house', t: 'Remove the one-off workflow scripts under the theme-schools research docs', a: 'Housekeeping', kind: 'Chore', s: 'Ready', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `About 20 \`aplus-*-workflow.js\` files under \`docs/superpowers/specs/theme-schools-research/\`. Multi-agent work runs through the saved workflows now.` },
  { k: 'house-orphans', up: 'ep-house', t: 'Orphan scripts, unused exports and stale leftovers', a: 'Housekeeping', kind: 'Chore', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Founder call', src: '11-16-26 inventory',
    b: `- [ ] Seven unreferenced scripts
- [ ] Three unused 3D exports (keep the raw model export only if the modelling source exists nowhere else)
- [ ] Three unused font packages
- [ ] The dormant \`Analytics.astro\`
- [ ] \`attic/bdl-004\` README paths are stale
- [ ] A stale \`.gitignore\` rule and a stale comment
- [ ] The tool hook in the tracked \`.claude/settings.json\`: confirm it is gone` },
  { k: 'house-branches', up: 'ep-house', t: 'Prune stale remote branches', a: 'Housekeeping', kind: 'Chore', s: 'Waiting', p: 'P3 Someday', z: 'XS', w: 'Founder call', src: 'Checked 11-28-26',
    b: `On the remote besides \`main\`:

- [ ] \`BirchDesignLab-patch-1\`
- [ ] \`docs/backlog-cleanup-11-17\` (merged as #114)
- [ ] \`feat/social-q4-screens\` (kept on purpose while social is parked)

After a PR merges: pull \`main\`, delete the branch locally and on the remote.` },
];
