// The WOW slate: all 36 ideas from the 11-16-26 inventory, plus the judges' extras.
const SRC = 'WOW slate, 11-16-26 inventory (36 ideas, three judges)';
const AREA = { portal: 'Portal', card: 'AR card', business: 'Business site', lab: 'Lab concepts', cross: 'Lab concepts' };
const scores = (r) => `\n\n| Judges /60 | Wow | Trust | Feasibility | Cost safety | Originality | Fit |\n|---|---|---|---|---|---|---|\n| **${r[1]}** | ${r[5]} | ${r[6]} | ${r[7]} | ${r[8]} | ${r[9]} | ${r[10]} |`;
const NO_DETAIL = 'Only the name and the scores survive: the full write-up was in the raw ideation output, which was not kept. Re-pitch it before weighing it.';

// [rank, /60, name, zone, effort, wow, trust, feas, cost, orig, fit, status, priority, body, extra]
const IDEAS = [
  [1, 47, 'The Seam', 'portal', 'L', 9, 8, 6, 8, 7, 9, 'Backlog', 'P3 Someday',
    `Top total, and the second choice of all three judges. A brass seam splits the screen. Drag it and one side of the live page is another school: same words, same scroll. Reuses the drawing-ahead iframe that already exists.\n\nHonest cost is L, not M: section-mapped scroll sync, and the far side runs without scripts, so WebGL pieces blank there. Doubles as the filming rig for every later Portal clip, so it belongs with the transitions phase.`],
  [2, 46, 'The Fan Deck, with Your Name, Seven Coats', 'portal', 'L', 9, 9, 6, 7, 6, 9, 'Backlog', 'P2 Later',
    `All three judges proposed this merge independently. A paint-chip fan of the seven schools is the Portal's arrival. Type a business name and each chip wears it. Tap one and it blooms into the live Portal with that name as the morphing wordmark. It ends on a dealt sheet of seven cards and a "this one" link into a prefilled contact form.\n\nOn-device only: no fetching, no model. The visitor judge: "Typed my shop's name, saw it in seven styles... I'm calling."\n\nIt gives the Portal the front door it lacks and gives \`/t/\` a share card. Real work: fitting 3 to 40 characters into seven headers. (Scores shown are for Your Name, Seven Coats; the Fan Deck alone scored 46 at size S.)`],
  [4, 46, 'The Contact Photo', 'card', 'S', 5, 8, 9, 9, 6, 9, 'Ready', 'P1 Next',
    `The vCard carries a contact photo of the mark on bark, so the studio's tree shows on every later call and text. Builder 9 and 9. The curator: "nobody does it, ship it this week."\n\nShips first on the slate. Needs a real-device test on both platforms.`],
  [5, 44, 'The Card Unfolds', 'card', 'S', 8, 8, 7, 8, 5, 8, 'Waiting', 'P2 Later',
    `The card's page opens as a drawing of that card, unfolds, and grows its tree. Two judges merged it with Edition of Fifty as "one seed, three surfaces". Decide the trio before the wood etch.`],
  [6, 44, 'Edition of Fifty', 'card', 'M', 7, 6, 6, 7, 8, 10, 'Waiting', 'P2 Later',
    `Each numbered wood card is etched with its own bark tree; its page grows the same tree; the saved contact photo is the same tree. The curator's top pick.\n\nRisks: laser char at card scale, per-card cost, and per-card paths against the per-tier-only analytics decision. M plus a burn test. Decide before the wood etch.`],
  [7, 44, 'The Triadic Ballet', 'portal', 'L', 8, 5, 6, 8, 8, 9, 'Inbox', 'P3 Someday',
    `Pull a cord on the bauhaus page and the page's own blocks, numerals and rules perform a three-act mechanical ballet, then snap back to the readable page. On a favourite school, and a natural first GSAP piece. Trust is low: it delights, it does not sell.`],
  [8, 43, 'The Sealed Letter', 'business', 'M', 6, 8, 7, 6, 7, 9, 'Backlog', 'P3 Someday',
    `On Send, the visitor's first line is etched into a strip of bark, rolled, and sealed with a seal grown from their words. The sent page shows the seal. About 3 KB on the contact page only.\n\nIt intercepts the only lead path, so it needs a hard watchdog and ships alongside failure alerting. Sensitive: the contact route.`],
  [9, 43, 'Carved in the Bark (the 404)', 'business', 'S', 4, 6, 9, 9, 6, 9, 'Backlog', 'P2 Later',
    `The 404 carves the mistyped address into the bark and offers the page they meant. Small, safe, on brand.`],
  [10, 42, 'Your Site, Seven Ways', 'cross', 'XL', 9, 9, 5, 3, 7, 9, 'Ruled out', 'P3 Someday',
    `Phase two is ruled out: fetching a stranger's site and running a model over it brings abuse risk and other people's text under the studio's chrome. Phase one lives on as Your Name, Seven Coats.`],
  [11, 41, 'The Firefly Jar', 'lab', 'M', 7, 3, 7, 8, 7, 9, 'Backlog', 'P3 Someday',
    `The phone is a jar. Tilt and forty fireflies tumble against the glass. Hold still and their blinks fall into one shared pulse (real synchronous-firefly maths). The builder's first pick: it reuses \`fireflies.ts\` and films well. Reads as a toy to a prospect, which is fine for the Lab.`],
  [12, 41, 'Carved in Birch', 'lab', 'M', 7, 5, 7, 7, 6, 9, 'Inbox', 'P3 Someday', NO_DETAIL],
  [13, 41, 'Thirteen Days to Sold Out', 'lab', 'L', 7, 8, 6, 5, 7, 8, 'Backlog', 'P3 Someday',
    `The real client build replayed on the Shining Tree: drag a day dial, moss spreads with each day, and on night thirteen one firefly arrives per presold ticket. Fixes the buried-proof problem with the studio's own flagship.\n\nHard rule: use owner-cleared milestones, never commit counts.`],
  [14, 40, 'Climbing the Trunk', 'business', 'M', 4, 6, 6, 8, 7, 9, 'Backlog', 'P3 Someday',
    `Every business page is a height on one trunk; navigating slides the bark up or down. About 1.3 KB, no load cost. The curator: "real structure, not decoration." The trailing-slash fix it needed is done. Still needs a 2D still for Safari's canvas snapshot.`],
  [15, 40, 'The Room Tree', 'cross', 'XL', 8, 7, 5, 5, 7, 8, 'Inbox', 'P3 Someday', NO_DETAIL],
  [16, 39, 'The Bark Phonograph', 'lab', 'M', 6, 3, 7, 9, 6, 8, 'Inbox', 'P3 Someday', NO_DETAIL],
  [17, 39, 'Every Scan Leaves a Mark', 'card', 'M', 5, 6, 7, 6, 7, 8, 'Inbox', 'P3 Someday',
    `Builder correction worth keeping: show marks, never the count. "You are the 31st" undersells. ${NO_DETAIL}`],
  [18, 39, 'The Sound, Right Now', 'lab', 'L', 7, 5, 6, 8, 6, 7, 'Inbox', 'P3 Someday', NO_DETAIL],
  [19, 38, 'Print Is a Feature', 'business', 'S', 1, 5, 9, 8, 6, 9, 'Inbox', 'P3 Someday', NO_DETAIL],
  [20, 38, 'Lit by the Coast', 'business', 'M', 4, 6, 5, 8, 6, 9, 'Inbox', 'P3 Someday',
    `Builder correction: this is M, not S. The bark has no lighting model, so it would be a tint shift. ${NO_DETAIL}`],
  [21, 37, 'The Sound in Your Hand', 'lab', 'XL', 9, 5, 4, 6, 6, 7, 'Inbox', 'P3 Someday',
    `The moonshot. One WebGL2 shallow-water tray, no WebGPU backend: tilt and the Mississippi Sound sloshes with weight and glows where it churns, with rest level and wind fed by a public tide gauge. The water material is make-or-break; this is where the Loom lesson bites.`],
  [22, 37, 'Room Tone', 'portal', 'M', 5, 4, 7, 8, 6, 7, 'Inbox', 'P3 Someday', NO_DETAIL],
  [23, 36, 'Strike a Match', 'lab', 'M', 8, 4, 6, 7, 5, 6, 'Inbox', 'P3 Someday', NO_DETAIL],
  [24, 36, 'The Tree Everyone Peels', 'lab', 'M', 6, 3, 6, 6, 7, 8, 'Inbox', 'P3 Someday', NO_DETAIL],
  [25, 35, 'Race Your Site', 'business', 'M', 7, 8, 5, 5, 5, 5, 'Ruled out', 'P3 Someday',
    `Ruled out. It insults the prospect's current site, and it is a common agency lead trap.`],
  [26, 34, 'Seven Lights', 'portal', 'L', 5, 3, 5, 8, 6, 7, 'Inbox', 'P3 Someday', NO_DETAIL],
  [27, 33, 'Breath on the Window', 'lab', 'L', 7, 3, 5, 7, 5, 6, 'Inbox', 'P3 Someday', NO_DETAIL],
  [28, 33, 'Lanterns in the Tree', 'lab', 'M', 6, 3, 6, 6, 6, 6, 'Ruled out', 'P3 Someday',
    `Ruled out. At a small studio's traffic, live presence mostly shows an empty tree.`],
  [29, 33, 'The Overnight Commission', 'cross', 'XL', 10, 7, 3, 3, 6, 4, 'Ruled out', 'P3 Someday',
    `Ruled out. Auto-generated sites undercut a custom studio, and a public subdomain needs moderating forever.`],
  [30, 31, 'Hold It to the Light', 'lab', 'L', 4, 2, 3, 5, 8, 9, 'Ruled out', 'P3 Someday',
    `Ruled out. A camera prompt for a subtle sheen reads as creepy.`],
  [31, 31, 'Weighed at the Door', 'business', 'M', 1, 5, 7, 5, 5, 8, 'Inbox', 'P3 Someday', NO_DETAIL],
  [32, 31, 'The Ledger in the Bark', 'business', 'M', 2, 4, 7, 3, 7, 8, 'Ruled out', 'P3 Someday',
    `Ruled out: identity exposure. A commit-pattern ledger is not something this site publishes.`],
  [33, 30, 'Your Own Tree', 'cross', 'XL', 3, 4, 4, 5, 6, 8, 'Ruled out', 'P3 Someday',
    `Ruled out. XL effort across surfaces nobody notices.`],
  [34, 30, 'The Grove', 'cross', 'XL', 7, 4, 3, 4, 5, 7, 'Ruled out', 'P3 Someday',
    `Ruled out. At a small studio's traffic, live presence mostly shows an empty tree.`],
  [35, 29, 'Two Phones, One Tree', 'lab', 'L', 5, 3, 4, 6, 5, 6, 'Ruled out', 'P3 Someday',
    `Ruled out. Visitors arrive alone with one phone.`],
  [36, 27, 'The Card in Your Wallet', 'card', 'M', 5, 6, 4, 2, 6, 4, 'Ruled out', 'P3 Someday',
    `Ruled out by all three judges: identity exposure. A wallet pass is off the table.`],
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export default [
  { k: 'ep-wow', t: 'The WOW slate', a: 'Lab concepts', kind: 'Epic', s: 'Waiting', p: 'P2 Later', z: 'XL', w: 'Founder call', wow: 5, labels: ['wow'], src: SRC,
    b: `36 ideas were generated on six lenses and scored by three judges: a non-technical visitor (wow, trust), a builder-sceptic (feasibility, cost safety) and a curator (originality, fit). Total out of 60. **The founder picks which ones; nothing builds without a go.**

**Dependency order of the slate**
1. The Contact Photo in the vCard (ships first). Decide the card trio before the wood etch.
2. The Portal front door: the Fan Deck with Your Name, Seven Coats.
3. The BDL-001 revisit.
4. The Lab presentation layer, before any new showpiece.
5. BDL-003 as Onfim, the AR scene, transitions (The Seam doubles as the filming rig).
6. Candidates for slots: Be My Customer, Thirteen Days to Sold Out, The Sealed Letter, The Firefly Jar, Carved in the Bark, Climbing the Trunk.

Judge the Lab ideas on wow and showing the work. Brand fit does not matter in the Lab.` },

  ...IDEAS.map((r) => ({
    k: `wow-${slug(r[2])}`, up: 'ep-wow', t: `WOW idea: ${r[2]}`, a: AREA[r[3]], kind: 'Idea', s: r[11], p: r[12], z: r[4],
    w: r[11] === 'Ruled out' ? undefined : r[11] === 'Ready' ? 'Device pass' : 'Founder call', wow: Math.round(r[5] / 2), j60: r[1], labels: ['wow'],
    closed: r[11] === 'Ruled out' ? 'not_planned' : undefined, src: SRC,
    b: `${r[13]}${scores(r)}\n\nRank ${r[0]} of 36. Zone: ${r[3]}. Effort: ${r[4]}.`,
  })),

  { k: 'wow-be-my-customer', up: 'ep-wow', t: 'WOW idea: Be My Customer', a: 'Business site', kind: 'Idea', s: 'Backlog', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 5, labels: ['wow'], src: SRC,
    b: `The visitor judge's "best idea nobody proposed". Pick a trade (charter, salon, restaurant). The phone becomes the customer booking a Friday slot, and a split view shows what lands on the owner's screen the instant they tap. "That's the thing I'd actually buy, shown working in ten seconds."\n\nBuilds on the two specimen demos and the host-console-to-TV know-how. M to L.` },
  { k: 'wow-haptics', up: 'ep-wow', t: 'WOW idea: an iPhone haptics layer', a: 'Lab concepts', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'S', w: 'Device pass', wow: 3, labels: ['wow', 'device-pass'], src: SRC,
    b: `The builder's missing idea. Safari's switch control fires a system tick when toggled through its label. Wire it into collisions, the seal stamp, the bauhaus clacks. Undocumented, so it must fail silently. Verify on a device before believing it.` },
  { k: 'wow-card-trio', up: 'ep-wow', t: 'Decide the card trio before the wood etch', a: 'AR card', kind: 'Decision', s: 'Waiting', p: 'P2 Later', z: 'XS', w: 'Founder call', labels: ['wow', 'decision', 'gate'], src: SRC,
    b: `The Contact Photo, Edition of Fifty and The Card Unfolds are "one seed, three surfaces". Whether the numbered edition and the unfolding page happen changes what gets etched, and etching is a one-way door. Decide before ordering the run.` },
];
