/**
 * BDL-016 Year of the Tides: the printed stills that stand behind each print screen when JavaScript is off.
 *
 * Shoots the built page's own prints (GPU Chromium, 1440x900) with the words, marks and overlays hidden, and writes
 * src/experiments/bdl-016/stills/{jan,cut,sweep,close}.webp. The page sets each as its section's background only when
 * its script never ran (.td:not(.td-js)), so a visitor with JavaScript gets none of these bytes.
 *
 *   npm run build, serve dist/, then: BASE=http://localhost:4482 node scripts/lab/capture-tides-stills.mjs
 *   then build again so the page picks the new files up.
 */
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:4321';
const OUT = 'src/experiments/bdl-016/stills/';
const SHOTS = { tdJan: 'jan', tdCut: 'cut', tdSweep: 'sweep', tdClose: 'close' };
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${BASE}/lab/bdl-016/`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} .td .lay,.td .marks,.td .axis,.td canvas.over,.td .dayhandle{visibility:hidden!important} .hatch,details.label,details.plate{display:none!important}' });
for (const [id, name] of Object.entries(SHOTS)) {
  await page.evaluate((i) => document.getElementById(i).scrollIntoView(), id);
  await page.waitForTimeout(1400);
  const box = await page.locator(`#${id}`).boundingBox();
  const png = await page.screenshot({ clip: { x: 0, y: Math.max(0, box.y), width: 1440, height: Math.min(900, box.height) } });
  const info = await sharp(png).webp({ quality: 62 }).toFile(`${OUT}${name}.webp`);
  console.log(`wrote ${OUT}${name}.webp`, info.width, 'x', info.height, Math.round(info.size / 1024), 'KB');
}
await b.close();
