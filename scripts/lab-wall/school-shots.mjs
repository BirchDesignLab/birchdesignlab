// The Lab wall's school pictures: the top of each Portal style's real home page, twice (a wide window and a phone's), as
// small webps for the two tiles that show the styles (BDL-010 The Portal, BDL-011 Field Guide; src/lib/lab-wall/minis/shared.ts).
// A wide box on the wall draws the wide one, a tall box the tall one, so the page's own wordmark is whole in either.
//
//   BASE=http://localhost:4400 node scripts/lab-wall/school-shots.mjs [school ...]
//
// BASE is a built site (npm run build, then any static server on dist/). Light scheme, GPU rasteriser so the WebGL pieces
// draw. Writes public/lab-wall/schools/<school>-wide.webp and -tall.webp (OUT overrides the folder). Run it again when a
// style's home page changes, then rebuild.
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { suppressPrompt } from '../themes/lib/portal-prompt.mjs';

const BASE = (process.env.BASE || 'http://localhost:4400').replace(/\/$/, '');
const OUT = process.env.OUT || join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'lab-wall', 'schools');
const ALL = ['bauhaus', 'swiss', 'vaporwave', 'cottagecore', 'grandmillennial', 'glassmorphism'];
const schools = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
// [name, window, device scale, width written]
const SHOTS = [['wide', { width: 1440, height: 810 }, 1, 960], ['tall', { width: 430, height: 800 }, 2, 520]];
const QUALITY = 72;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--hide-scrollbars', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let total = 0;
for (const [name, viewport, dsf, width] of SHOTS) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, colorScheme: 'light' });
  await suppressPrompt(ctx);
  await ctx.addInitScript(() => { try { localStorage.setItem('scheme', 'light'); } catch { /* storage blocked */ } });
  for (const s of schools) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/t/${s}/`, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'bdl-switcher{display:none!important}' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const file = join(OUT, `${s}-${name}.webp`);
    const info = await sharp(await page.screenshot()).resize({ width }).webp({ quality: QUALITY }).toFile(file);
    total += info.size;
    console.log(`${s}-${name}.webp`, info.width + 'x' + info.height, info.size);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log('total bytes', total);
