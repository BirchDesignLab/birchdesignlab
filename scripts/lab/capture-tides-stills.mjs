/**
 * BDL-016 Year of the Tides: the printed stills that stand behind each print screen when JavaScript is off.
 *
 * Shoots the built page's own prints (GPU Chromium, 1440x900) with the words, marks and overlays hidden, and writes
 * src/experiments/bdl-016/stills/{jan,cut,coasts,poster}.webp. The page sets each as its print's background only when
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
const SHOTS = { tdJanStage: 'jan', tdCutStage: 'cut', 'tdCoasts-sec .stage': 'coasts', 'tdPoster .sheet': 'poster' };
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${BASE}/lab/bdl-016/`, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} .td .marks,.td canvas.over,.td .dayhandle,.td .ink{visibility:hidden!important} .hatch,details.label,details.plate{display:none!important}' });
for (const [id, name] of Object.entries(SHOTS)) {
  const loc = page.locator(`#${id}`);
  await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(id.startsWith('tdCut') ? 4600 : 1600);
  // the cut's words without the script say 24 hours: put the print back to 24 hours after its first-view shear
  if (id.startsWith('tdCut')) { await page.locator('#tdTrack .end[data-v="0"]').click(); await page.waitForTimeout(1800); }
  const png = await loc.screenshot();
  const info = await sharp(png).webp({ quality: 62 }).toFile(`${OUT}${name}.webp`);
  console.log(`wrote ${OUT}${name}.webp`, info.width, 'x', info.height, Math.round(info.size / 1024), 'KB');
}
await b.close();
