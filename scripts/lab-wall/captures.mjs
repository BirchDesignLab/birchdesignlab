// The Lab wall's site captures: each site piece's real page, top to bottom, for the open piece to scroll through (#143). The
// tile keeps its drawn miniature; an open Cheer and Chatter, Magnolia & Mane or Bayou Kitchen shows the site itself.
//
//   node scripts/lab-wall/captures.mjs            # all three
//   node scripts/lab-wall/captures.mjs bdl-008    # one
//
// For each site and device (desk: a 1280 window at 1.5x, for desktop and tablet; phone: a 390 window at 2x) it opens the
// live page in Chromium with reduced motion, walks down it so lazy pictures and scroll reveals arrive, then takes one
// full-page shot. The shot is cut into chunks CHUNK device px tall (WebP stops at 16383 px a side, and iOS will not decode
// or draw one picture that tall), saved as public/lab-wall/captures/<id>-<device>-<n>.webp, and described in
// src/lib/lab-wall/captures.json: the page's width and height in CSS px, the pixel ratio, and each chunk's height in CSS px.
// The engine loads only the chunks in view (wall.ts, env.capture). Run it again when a site changes, then rebuild.
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'lab-wall', 'captures');
const MANIFEST = join(ROOT, 'src', 'lib', 'lab-wall', 'captures.json');
const CHUNK = 2048;
const Q = 72;

const SITES = {
  'bdl-005': 'https://cheerandchatter.com/',
  'bdl-008': 'https://demo-magnolia-mane-salon.birchdesignlab.workers.dev/',
  'bdl-009': 'https://demo-bayou-kitchen.birchdesignlab.workers.dev/',
};
const DEVICES = {
  desk: { width: 1280, height: 800, dpr: 1.5, mobile: false },
  phone: { width: 390, height: 844, dpr: 2, mobile: true },
};

const only = process.argv.slice(2);
const ids = only.length ? only : Object.keys(SITES);
for (const id of ids) if (!SITES[id]) throw new Error(`unknown piece ${id}`);

mkdirSync(OUT, { recursive: true });
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
const browser = await chromium.launch();
let total = 0;

for (const id of ids) {
  manifest[id] = {};
  for (const [device, d] of Object.entries(DEVICES)) {
    const page = await browser.newPage({
      viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.dpr,
      isMobile: d.mobile, hasTouch: d.mobile, reducedMotion: 'reduce', colorScheme: 'light',
    });
    await page.goto(SITES[id], { waitUntil: 'networkidle' });
    // walk down so lazy pictures load and reveal-on-scroll sections show, then back to the top for the shot
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += Math.round(d.height * 0.7)) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    const shot = await page.screenshot({ fullPage: true, type: 'png' });
    await page.close();

    const meta = await sharp(shot).metadata();
    for (const f of readdirSync(OUT)) if (f.startsWith(`${id}-${device}-`)) unlinkSync(join(OUT, f));
    const chunks = [];
    for (let top = 0, n = 0, h = 0; top < meta.height; top += h, n++) {
      // a sliver left under a full chunk rides along with it rather than costing its own request
      const left = meta.height - top;
      h = left - CHUNK < CHUNK / 8 ? left : CHUNK;
      const buf = await sharp(shot).extract({ left: 0, top, width: meta.width, height: h }).webp({ quality: Q }).toBuffer();
      writeFileSync(join(OUT, `${id}-${device}-${n}.webp`), buf);
      chunks.push(Math.round((h / d.dpr) * 100) / 100);
      total += buf.length;
      console.log(`${id}-${device}-${n}.webp  ${meta.width}x${h}  ${(buf.length / 1024).toFixed(0)} KB`);
    }
    // the shot's own size, not the window's: a page wider than the window (a phone layout that overflows) is still drawn true
    manifest[id][device] = { w: Math.round((meta.width / d.dpr) * 100) / 100, h: Math.round((meta.height / d.dpr) * 100) / 100, dpr: d.dpr, chunks };
  }
}
await browser.close();

const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]));
writeFileSync(MANIFEST, JSON.stringify(sorted, null, 2) + '\n');
console.log(`total ${(total / 1024).toFixed(0)} KB; manifest ${MANIFEST}`);
