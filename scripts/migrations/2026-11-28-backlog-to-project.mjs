// One-off, 11-28-26: the queue moved from the backlog docs to GitHub Project #4
// (https://github.com/users/BirchDesignLab/projects/4). This trims
// docs/lab-backlog.md down to standing rules, records and decisions, and points
// each removed section at its epic. Line numbers are those of the file at
// 7ee9b33; the script refuses to run against anything else.
//   node scripts/migrations/2026-11-28-backlog-to-project.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'docs/lab-backlog.md';
const EOL = String.fromCharCode(13, 10);
const src = readFileSync(FILE, 'utf8').split(EOL);
if (src.length !== 287 || !src[36].startsWith('### The Lab wall') || !src[208].startsWith('## WOW slate')) {
  throw new Error('docs/lab-backlog.md is not the file this migration was written against');
}
const L = (a, b = a) => src.slice(a - 1, b); // 1-based, inclusive
const P = 'https://github.com/users/BirchDesignLab/projects/4';
const I = (n) => `[#${n}](https://github.com/BirchDesignLab/birchdesignlab/issues/${n})`;

const out = [
  '# Lab records and standing rules',
  '',
  `*The queue moved to the [GitHub Project](${P}) on 11-28-26. Open work, priorities, founder calls, parked items and the WOW slate are issues there, nested under their epics. This file keeps what an issue is the wrong home for: standing rules, never-claim lists, decisions not to relitigate, and the record of what shipped and why. The file keeps its name because code comments and other docs point at it.*`,
  '',
  '*Before 11-28-26 this was the only backlog file; the full queue as it stood is in git history (`7ee9b33`). The loader that built the Project is `scripts/github-project/`.*',
  '',
  '## Where the queue lives',
  '',
  '| Epic | Issue |',
  '|---|---|',
  `| The Lab wall | ${I(138)} |`,
  `| The Portal: polish, device and access passes | ${I(153)} |`,
  `| The Portal: front door | ${I(164)} |`,
  `| The Portal: transitions, then tranche 2 | ${I(167)} |`,
  `| Lab presentation layer: texture, motion, identity | ${I(177)} |`,
  `| Lab pieces: owed work and revisits | ${I(187)} |`,
  `| New Lab concepts | ${I(200)} |`,
  `| The WOW slate | ${I(208)} |`,
  `| The AR card | ${I(247)} |`,
  `| Business site, SEO and conversion | ${I(260)} |`,
  `| Analytics, privacy and the contact path | ${I(272)} |`,
  `| Social pipeline | ${I(278)} |`,
  `| Branded client documents | ${I(290)} |`,
  `| Platform: dependencies, tests and the gate | ${I(295)} |`,
  `| Housekeeping | ${I(304)} |`,
  `| Shipped: the record so far | ${I(309)} |`,
  '',
  'New work is an issue under its epic with its Project fields set. Every PR body says `Closes #N`. When something here and an issue disagree about what is open, the issue wins; when they disagree about a rule, this file wins.',
  '',
  '## Open gates — check before shipping the thing they gate',
  '',
  `The one-way doors and the clocks. Each is an issue with the \`gate\` label ([Gates view](${P})); the list stays here too so a gate cannot be buried.`,
  '',
  `- **Etch the tier 1 wood card.** ${I(248)}. Ordering the physical run is the one-way door.`,
  `- **Card-scan export, optional.** ${I(255)}.`,
  `- **Identity surface.** ${I(261)}. An LLC line, any address or phone on the business pages.`,
  `- **Price sheet is frozen until the 02-15-27 review.** ${I(291)}. Do not exercise the document tooling by editing it.`,
  `- **What a study may say.** ${I(188)}. The publish-time check for genre studies, and the BDL-005 client clearance. Both below.`,
  '',
  ...L(17, 34),
  '## Piece records',
  '',
  '### The Lab wall · v1 SHIPPED 11-24-26 (#137)',
  '',
  ...L(38, 43),
  ...L(45, 46),
  `Open work: ${I(138)}.`,
  '',
  '### BDL-010 / BDL-011 · The Portal (theme schools)',
  '',
  `**Where it is.** Stages 1 to 6 are on main (#88, #89, #93, #95, #117, #120), the four Stage 6 minors are fixed (#126) and the Field Guide is live (#129). Records: \`docs/superpowers/specs/theme-schools-research/\`. Open work: ${I(153)} (polish and passes), ${I(164)} (front door), ${I(167)} (transitions, then tranche 2, both at the bottom of the backlog on purpose).`,
  '',
  ...L(53, 58),
  ...L(77, 103),
  `Still owed on BDL-008 and BDL-009 (Lighthouse on the deployed specimens, two accessibility defects in the shared chrome, the plate tick, the order-taking half): ${I(187)}.`,
  '',
  ...L(109, 120),
  '### Decisions not to relitigate',
  '',
  ...L(123, 124),
  ...L(129),
  ...L(132),
  '',
  `Open work (AR scene, asset pipeline, stats view, durable storage, QA pass, the showcase QR): ${I(247)}.`,
  '',
  ...L(141, 151),
  `Open work: ${I(290)}.`,
  '',
  ...L(159, 172),
  '## Concepts',
  '',
  `The concept list (the Orrery, the Type Instrument, the Software Renderer, the Painting, Tonight's Sky, One Kilobyte) is ${I(200)}. One record stays here:`,
  '',
  ...L(175).map((l) => l.replace(/^1\. /, '- ')),
  '',
  ...L(183, 208),
  '## WOW slate (from the 11-16-26 inventory)',
  '',
  `All 36 ideas, their three-judge scores, the dependency order and the ones ruled out (with reasons) are issues under ${I(208)}. The founder picks which ones; nothing builds without a go.`,
  '',
  '## Parked site notes (not experiments)',
  '',
  `The parked notes are issues now: business-site items under ${I(260)}, Lab presentation items under ${I(177)}, piece follow-ups under ${I(187)}. Two records stay here:`,
  '',
  ...L(229),
  ...L(233),
  '',
  ...L(237, 261),
  `Founder territory that is still open (identity surface and NAP, the towns sentence, vertical pages, the SEO copy checks, the Pixel Lead event) is ${I(260)} and ${I(272)}.`,
  '',
  ...L(276, 279),
  '## Housekeeping',
  '',
  `${I(304)}.`,
  '',
  ...L(284, 287),
];

writeFileSync(FILE, out.join(EOL));
console.log(`${FILE}: ${src.length - 1} lines -> ${out.length - 1}`);
