// AR card, business site and SEO, analytics and privacy.
const LB = 'docs/lab-backlog.md';

export default [
  // ───────────────────────── AR card
  { k: 'ep-ar', t: 'The AR card', a: 'AR card', kind: 'Epic', s: 'Backlog', p: 'P2 Later', z: 'XL', w: 'Founder call', wow: 5, src: `${LB} (AR card)`,
    b: `The WebAR business card system. Context and architecture live in \`docs/ar-card/HANDOFF.md\`, which a session on this work reads first.

**Where it is:** the landing pages are live (\`/hello\` kraft, \`/showcase\` the break-screen QR, \`/greetings\` tier 1 wood) from one \`CardLanding\` component. The vCard downloads client-side, the scan beacon fires and fails silent. **AR itself is stubbed** (\`AR_ENABLED: false\`, no AR UI). Every card is QR; NFC was dropped because wood cards cannot be sourced with chips.

**Decisions not to relitigate:** the card carries a Voice line, not a personal mobile. If a second number is needed, get another Voice line.` },

  { k: 'ar-etch-gate', up: 'ep-ar', t: 'Gate: etch the tier 1 wood card', a: 'AR card', kind: 'Gate', s: 'Waiting', p: 'P2 Later', z: 'M', w: 'Founder call', labels: ['gate'], src: `${LB} (Open gates)`,
    b: `Ordering the physical run is the one-way door. \`/greetings\` is built and wired, but which path the etched card actually prints is deliberately undecided until etch time.

**Before it**
- [ ] The trademark knockout search on the name
- [ ] The card-trio call (WOW slate)
- [ ] The AR experience at least reaches the stubbed state \`/hello\` is in
- [ ] A wood design exists
- [ ] The showcase QR carries its trailing slash` },

  { k: 'ar-trademark', up: 'ep-ar', t: 'Trademark knockout search on the name', a: 'AR card', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'S', w: 'Founder hands', labels: ['gate'], src: LB,
    b: `Unchecked in the founding record. Worth doing before the name is etched into wood.` },

  { k: 'ar-wood-design', up: 'ep-ar', t: 'Design the wood card', a: 'AR card', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Founder call', wow: 4, src: LB,
    b: `The wood design does not exist yet. The tier 1 wood path stays undecided until etch time. A burn test comes with it if the numbered edition goes ahead.` },

  { k: 'ar-scene', up: 'ep-ar', t: 'AR scene (multi-target)', a: 'AR card', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Another item', wow: 5, src: LB,
    b: `Anchors for every target index in the compiled \`cards.mind\` (derived from the file), each triggering the identical logo experience: rise from the card, tap to open portfolio panels, clean teardown on close and on switching targets.

- Lazy-loaded from \`src/ar/\`, built to \`public/ar/card-ar.js\`, behind a user tap from the landing's \`#ar-root\` mount
- Card channels only (\`/hello\`, \`/greetings\`), never \`/showcase\`
- \`prefers-reduced-motion\`: skip the particle burst, shorten the rise

**Acceptance:** any compiled design locks and behaves identically; no orphaned Three.js objects.

The landing has a lazy import stub for a file that does not exist yet.` },

  { k: 'ar-pipeline', up: 'ep-ar', t: 'AR asset pipeline and tracking harness', a: 'AR card', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Another item', src: LB,
    b: `- [ ] \`scripts/ar-card/\` crunches the logo GLB under budget
- [ ] Settle the perf-budget flag in \`HANDOFF.md\`: is 1.5 MB assets-only, or assets plus framework
- [ ] The vendored MindAR and three 0.160 (about 3.9 MB) have no consumer yet, and the site's three is 0.186
- [ ] Several source images (QR zone flattened to solid fill, compiled from vector art, not photos) into one \`public/ar/assets/cards.mind\`
- [ ] A dev harness (\`/dev/track\` or similar) reporting fps and time-to-first-lock per target index
- [ ] Update the Target inventory in \`HANDOFF.md\` on every design change

**Acceptance:** each target locks under 2 s at 20 to 60 cm in indoor light.` },

  { k: 'ar-stats', up: 'ep-ar', t: 'Card-scan beacon: stats view, channel allowlist and rate limit', a: 'AR card', kind: 'Feature', s: 'Backlog', p: 'P2 Later', z: 'M', w: 'Nobody', labels: ['sensitive-code'], src: LB,
    b: `The beacon (\`POST /api/beacon\`, \`{ts, channel}\`, no PII, fail-silent) shipped 08-25-26.

- [ ] A stats view: totals by channel, by day
- [ ] A channel allowlist and a rate limit without storing raw IPs (any caller can write any channel today)

Sensitive code: the Worker. Opus \`medium\` to implement, Opus \`xhigh\` on review.` },

  { k: 'ar-durable', up: 'ep-ar', t: 'Decide durable storage for scan totals', a: 'AR card', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Founder call', labels: ['decision'], src: LB,
    b: `Analytics Engine keeps about three months. The interim is \`scripts/analytics/export-card-scans.mjs\`, which merges into a gitignored CSV. Decide whether per-tier totals need a durable store (aggregate on a schedule, or D1 or KV).` },

  { k: 'ar-export', up: 'ep-ar', t: 'Card-scan export: re-run only if the counts matter', a: 'AR card', kind: 'Chore', s: 'Parked', p: 'P3 Someday', z: 'XS', w: 'Founder call', labels: ['gate'], target: '2027-01-23', src: `${LB} (Open gates)`,
    b: `A clock, made optional. The last export was 11-17-26 (39 scans, 08-26 to 10-25). No business cards are printed yet, so it is not needed. Re-run only if the showcase and kraft counts matter, or once cards exist. Rows from 10-25 on start ageing out around 01-23-27.` },

  { k: 'ar-qa', up: 'ep-ar', t: 'AR card QA and hardening pass (TESTING.md)', a: 'AR card', kind: 'Task', s: 'Backlog', p: 'P3 Someday', z: 'M', w: 'Device pass', labels: ['device-pass'], src: LB,
    b: `Produces \`docs/ar-card/TESTING.md\`.

- [ ] Device matrix: recent and older iPhone Safari, mid-tier Android Chrome, low-power mode
- [ ] The multi-target tracking protocol from the dev harness (every compiled target locks under 2 s)
- [ ] Camera deny and re-grant
- [ ] vCard import on both platforms
- [ ] \`prefers-reduced-motion\` end to end
- [ ] Offline and asset-failure state with retry
- [ ] An error boundary around AR init that lands users back on the working landing page
- [ ] Lighthouse 90 or better on performance for the landing

Known deliberate layout gaps: at 320 px wide one action falls below the fold, and in landscape two do. Portrait phones from 375 by 667 up fit all three.` },

  { k: 'ar-showcase-qr', up: 'ep-ar', t: 'Point the client break-screen QR at /showcase/', a: 'AR card', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'XS', w: 'Upstream', src: LB,
    b: `The change is in the client's repo. Until then the \`showcase\` channel reads zero scans from that source, which is correct, not broken. The QR needs the trailing slash.` },

  { k: 'ar-og', up: 'ep-ar', t: 'Dedicated share card for the card landing', a: 'AR card', kind: 'Feature', s: 'Inbox', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `Nice to have. It reuses \`/og/home.png\` today, which unfurls fine. A \`scripts/og/\` manifest entry.` },

  { k: 'ar-per-lead', up: 'ep-ar', t: 'Per-lead custom AR and card easter eggs', a: 'AR card', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'L', w: 'Another item', wow: 4, src: '11-16-26 inventory',
    b: `Two ideas that exist only in the private prompt pack and in no tracked doc. Both need the base scene first. Logged so they are not lost.` },

  // ───────────────────────── Business site, SEO, conversion
  { k: 'ep-biz', t: 'Business site, SEO and conversion', a: 'Business site', kind: 'Epic', s: 'Backlog', p: 'P2 Later', z: 'L', w: 'Founder call', wow: 2, src: `${LB} (SEO and site quality)`,
    b: `The business pages are quiet luxury: Lighthouse 100s, restrained, no heavy motion. The 08-18-26 audit's plumbing all shipped, the copy pass landed in #134 (11-23-26), and the last Lighthouse baseline (11-17-26) read performance 99, accessibility 100, SEO 100, CLS 0.

What is left is mostly founder territory: how much identity the site publishes, local SEO, and a handful of code-side passes.

**Standing rules:** one voice, an unnamed studio "we". No individual is named anywhere on the site. No prices. \`robots.txt\` allows every crawler.` },

  { k: 'biz-identity-gate', up: 'ep-biz', t: 'Gate: identity surface on the business pages', a: 'Business site', kind: 'Gate', s: 'Waiting', p: 'P2 Later', z: 'S', w: 'Founder call', labels: ['gate', 'decision'], src: `${LB} (Open gates)`,
    b: `An LLC line in the footer, any address or phone on the business pages: each puts something real in public and is hard to take back. \`address\`, \`telephone\` and \`founder\` stay absent from structured data today, and Search Console's LocalBusiness report flagging a missing address is accepted.

This call gates local SEO (name, address and phone consistency) below.` },

  { k: 'biz-nap', up: 'ep-biz', t: 'Local SEO: NAP consistency with the Business Profile', a: 'Business site', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Founder call', labels: ['decision'], src: LB,
    b: `The Google Business Profile exists and is linked from structured data (\`sameAs\`, #124). Local SEO runs on a consistent name, address and phone, and the business pages publish none on purpose. Whether to publish more is the identity gate.

- [ ] Also unanswered: whether the profile is linked from the footer (structured data only for now)` },

  { k: 'biz-seo-recheck', up: 'ep-biz', t: 'Re-check the SEO copy list against the 11-23 copy pass', a: 'Business site', kind: 'Task', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', src: LB,
    b: `These were open before the copy pass (#134). Go through them against what shipped and close or keep each.

- [ ] The first 100 words of \`/services\` contain the query
- [ ] One plain-words \`<h2>\` per page
- [ ] \`/services\` could carry 200 to 300 more words (pages ran 394 to 675)
- [ ] "Answers when you call" sits oddly while the business pages publish no number
- [ ] A segment phrase on the money pages
- [ ] The Services H1 could carry the service keyword (low)
- [ ] "Studies" is plural with one entry (low)
- [ ] A no-numbers pricing reassurance line, or drop it
- [ ] A service-area line and a response-time promise on \`/contact\` or the footer` },

  { k: 'biz-towns', up: 'ep-biz', t: 'Name the towns once, in one honest sentence', a: 'Business site', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'XS', w: 'Founder copy', src: LB,
    b: `No town is named anywhere on the site today (checked 11-28-26). One natural sentence, once. The home node already declares \`areaServed\` "Mississippi Gulf Coast".` },

  { k: 'biz-verticals', up: 'ep-biz', t: 'A few genuinely distinct pages for the verticals the copy names', a: 'Business site', kind: 'Idea', s: 'Inbox', p: 'P3 Someday', z: 'L', w: 'Founder call', wow: 2, src: LB,
    b: `Restaurants, charters, venues. The zip-code doorway version would poison the brand; the defensible version is three good pages, not thirty thin ones.` },

  { k: 'biz-about-voice', up: 'ep-biz', t: 'About: singular voice against the unnamed-studio "we"', a: 'Business site', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'XS', w: 'Founder copy', labels: ['decision'], src: LB,
    b: `Flagged by two critics before the copy pass. The About section was rewritten in #134 and still speaks in the singular, and the meta description does the same. If that is the deliberate choice, close this. If not, it is one pass over \`src/content/copy/about.yaml\`. About's biographical specifics stay a founder copy call.` },

  { k: 'biz-about-design', up: 'ep-biz', t: 'About page design check', a: 'Business site', kind: 'Task', s: 'Ready', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `A brief pass against design guidance. A check, not a rework.

Note: About's bark hero uses \`lockAspect\`, which fixes dash shape, not scale, so About renders a different grain than Home by design. To re-weight it the knob is \`density\`, not dash width.` },

  { k: 'biz-contact-space', up: 'ep-biz', t: '/contact right-hand space', a: 'Business site', kind: 'Decision', s: 'Waiting', p: 'P3 Someday', z: 'S', w: 'Founder call', labels: ['decision'], src: LB,
    b: `A design note from the 08-18-26 audit. Only its name was ever recorded. Undesigned: ask what it meant before acting.` },

  { k: 'biz-linking', up: 'ep-biz', t: 'Internal-linking pass and image alt audit', a: 'Business site', kind: 'Task', s: 'Ready', p: 'P2 Later', z: 'S', w: 'Nobody', src: LB,
    b: `Code-side, no voice impact.

- [ ] Descriptive anchor text in place of "How we build ->"
- [ ] An image \`alt\` audit` },

  { k: 'biz-crawler', up: 'ep-biz', t: 'Crawler housekeeping left out of #124', a: 'Business site', kind: 'Chore', s: 'Ready', p: 'P3 Someday', z: 'XS', w: 'Nobody', src: LB,
    b: `\`favicon.ico\` and \`security.txt\` shipped in #124. Left out on purpose then:

- [ ] \`theme-color\` meta on the business pages
- [ ] Sitemap \`lastmod\`
- [ ] The sitemap filter hardcodes its noindex slugs
- [ ] \`/styleguide\` ships to production (keep it out, or noindex it)
- [ ] Lab layouts are not Latin-subset (CSS hygiene, not bytes; check the styleguide before trimming)` },

  { k: 'biz-handsync', up: 'ep-biz', t: 'Hand-synced copies and untested head plumbing', a: 'Business site', kind: 'Fix', s: 'Backlog', p: 'P3 Someday', z: 'S', w: 'Nobody', src: LB,
    b: `None blocking.

- [ ] \`public/site.webmanifest\` is static JSON and a third copy of the description (home meta and \`organization.ts\` derive from \`SITE_DESCRIPTION\`); it also hardcodes \`512x512\`
- [ ] \`scripts/og/\` logo exports exist for pixel tests that check self-consistency rather than fidelity to \`favicon.svg\`. The fix is a test that parses the SVG's rects
- [ ] Nothing automated covers \`StructuredData.astro\`, the head slot, or home-only JSON-LD placement` },

  // ───────────────────────── Analytics, privacy, contact path
  { k: 'ep-data', t: 'Analytics, privacy and the contact path', a: 'Analytics and privacy', kind: 'Epic', s: 'Backlog', p: 'P1 Next', z: 'M', w: 'Founder hands', wow: 1, src: LB,
    b: `Config of record: \`docs/analytics.md\`. GA4 and the Meta Pixel run through Cloudflare Zaraz at the edge with opt-in consent. The contact route runs honeypot, per-IP rate limit, validation, a soft daily cap, then email; a failed send is held in KV and retried by a daily cron, so a lead is never lost (#111).

Everything here is sensitive code or a dashboard: the Worker, \`wrangler.jsonc\`, Zaraz. Opus seats, and merges deploy.` },

  { k: 'data-pixel-lead', up: 'ep-data', t: 'Meta Pixel: Lead event on the sent page', a: 'Analytics and privacy', kind: 'Feature', s: 'Backlog', p: 'P1 Next', z: 'S', w: 'Founder hands', labels: ['sensitive-code'], src: LB,
    b: `The Pixel has been live since 10-22-26 with PageView only, so ad spend cannot be tied to inquiries. Add a Lead event on \`/contact/sent/\`. Zaraz is sensitive: Opus \`medium\` to implement, Opus \`xhigh\` on review.` },

  { k: 'data-consent-check', up: 'ep-data', t: 'Verify the Reject and Analytics-only consent paths', a: 'Analytics and privacy', kind: 'Task', s: 'Backlog', p: 'P1 Next', z: 'S', w: 'Founder hands', labels: ['sensitive-code'], src: LB,
    b: `Never verified. Confirm that with consent off nothing fires, and that Analytics-only fires GA and not the Pixel. The cookie question from the cutover checklists is still open.` },

  { k: 'data-alerts', up: 'ep-data', t: 'Turn on dashboard alerts: Worker errors and failed builds', a: 'Analytics and privacy', kind: 'Task', s: 'Waiting', p: 'P1 Next', z: 'XS', w: 'Founder hands', src: LB,
    b: `Owed from the contact safety net (#111). These are clicks in the Cloudflare dashboard, not code. A stuck build was once found by hand.` },

  { k: 'data-privacy', up: 'ep-data', t: 'Privacy page: voice and legal pass', a: 'Analytics and privacy', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'S', w: 'Founder hands', src: LB,
    b: `\`/privacy\` is a first draft. The scan beacon, KV-held failed sends and the per-connection spam check were added 11-22-26 (#125).

Waiting on:
- [ ] The GA retention setting, confirmed in GA Admin
- [ ] A Google Ads clause once Ads goes live
- [ ] A legal read if a client has compliance needs

\`src/pages/privacy.astro\`'s header comment lists every collector. Change it together with \`worker/index.ts\`.` },

  { k: 'data-dependabot', up: 'ep-data', t: 'Check whether Dependabot alerts are enabled', a: 'Platform', kind: 'Task', s: 'Waiting', p: 'P2 Later', z: 'XS', w: 'Founder hands', src: LB,
    b: `The API returns 404, which may be a permissions artefact rather than a disabled feature. A repo-settings look settles it.` },
];
