#!/usr/bin/env node
/**
 * Port the Parallax showcase page into the Lab as BDL-014.
 *
 * Source: the single-file page built in the Parallax repo
 * (C:\git\parallax\.superpowers\agents\opus-merge\merged.html, gitignored
 * there, three critique rounds in its NOTES.md). Output:
 *   src/experiments/bdl-014/Experiment.astro  markup + scoped styles
 *   src/experiments/bdl-014/stage.js          the page script as mount()
 *
 * What the port changes, and why:
 *   - Every selector is scoped under .px (the stage root), because the page
 *     was written for a document of its own: html/body/:root rules land on
 *     .px, element rules (h2, a, footer) get the prefix so nothing leaks to
 *     the Lab chrome. Keyframes are renamed px-*.
 *   - body's overflow-x:hidden becomes clip: on a non-root element hidden
 *     makes a scroll container and kills the sticky schematic.
 *   - The page's own <main> and <h1> become divs: ExperimentLayout owns both.
 *   - Google Fonts are replaced by the Fontsource variable packages (the
 *     site self-hosts every face); the family names gain "Variable".
 *   - The .js hook is stamped on the stage root (px-js), not on <html>.
 *   - The card templates hook on data-card, not data-face: the site retired
 *     data-face (tests/built/attributes.test.ts).
 *   - The grain overlay drops under the Lab chrome (z 15 < 20).
 *   - Every :hover rule is gated behind (hover: hover) and (pointer: fine),
 *     the site's rule (tests/hover-guard.test.ts).
 *   - Head tags, favicon and the nav wordmark slot are dropped; the Lab
 *     layout provides title, OG and the back pill.
 *
 * Re-runnable: if the page changes in the Parallax repo, run this again and
 * review the diff. Anything hand-edited in the outputs is overwritten, so
 * put lasting changes here (or stop using this script and say so).
 *
 *   node scripts/lab/port-parallax.mjs [path/to/merged.html]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = process.argv[2] ?? 'C:/git/parallax/.superpowers/agents/opus-merge/merged.html';
const outDir = resolve(root, 'src/experiments/bdl-014');
const html = readFileSync(src, 'utf8').replace(/\r\n/g, '\n');

function between(s, a, b) {
  const i = s.indexOf(a);
  if (i < 0) throw new Error(`missing ${a}`);
  const j = s.indexOf(b, i + a.length);
  if (j < 0) throw new Error(`missing ${b}`);
  return s.slice(i + a.length, j);
}

/* ---------------- CSS ---------------- */

const KEYFRAMES = ['beckon', 'capIn'];

/** Split a stylesheet into top-level {prelude, body} blocks, honouring strings. */
function blocks(css) {
  const out = [];
  let depth = 0, start = 0, bodyStart = 0, q = null;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (q) { if (c === q && css[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '{') { if (depth === 0) bodyStart = i + 1; depth++; }
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        out.push({ prelude: css.slice(start, bodyStart - 1).trim(), body: css.slice(bodyStart, i) });
        start = i + 1;
      }
    }
  }
  if (css.slice(start).trim()) throw new Error('trailing css: ' + css.slice(start, start + 80));
  return out;
}

function splitSelectors(p) {
  const out = [];
  let depth = 0, cur = '';
  for (const c of p) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function scopeSelector(s) {
  if (s === ':root' || s === 'html' || s === 'body') return '.px';
  if (s.startsWith('.js ')) return '.px.px-js ' + s.slice(4);
  if (s === '.hero h1') return '.px .hero .h1';
  return '.px ' + s;
}

function scope(css) {
  return blocks(css).map(({ prelude, body }) => {
    if (prelude.startsWith('@keyframes')) {
      const name = prelude.split(/\s+/)[1];
      return `@keyframes px-${name}{${body.trim()}}`;
    }
    if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
      return `${prelude}{\n${scope(body)}\n}`;
    }
    let b = body.trim();
    if (prelude === 'body') b = b.replace('overflow-x:hidden', 'overflow-x:clip');
    if (prelude === '.grain') b = b.replace('z-index:60', 'z-index:15');
    for (const k of KEYFRAMES) b = b.replace(new RegExp(`\\b${k}\\b`, 'g'), `px-${k}`);
    const rule = `${splitSelectors(prelude).map(scopeSelector).join(',')}{${b}}`;
    // site rule (tests/hover-guard.test.ts): a touch tap must not leave a hover state stuck on
    return prelude.includes(':hover') ? `@media (hover: hover) and (pointer: fine){${rule}}` : rule;
  }).join('\n');
}

function fonts(s) {
  return s
    .replace(/"Archivo",/g, '"Archivo Variable","Archivo",')
    .replace(/'Archivo,/g, '\'"Archivo Variable",Archivo,')
    .replace(/"JetBrains Mono",/g, '"JetBrains Mono Variable","JetBrains Mono",');
}

const rawCss = between(html, '<style>', '</style>').replace(/\/\*[\s\S]*?\*\//g, '');
const css = fonts(scope(rawCss));

/* Lab fit: undo the site's base rules the page never expected, keep the
   specimen strip clear of the footer, and dress the Lab chrome (back pill,
   wall label, specimen plate) in the page's own colours. */
const fitCss = `
/* ---- Lab fit (scripts/lab/port-parallax.mjs) ---- */
.px{position:relative;padding-bottom:4.5rem}
.px :where(p,ul,ol,dl,dd,h1,h2,h3,pre,figure){margin:revert}
.px :where(h1,h2,h3){font-family:inherit;line-height:inherit}
.px .wrap{max-width:none;padding-inline:0}
.px img,.px svg,.px canvas{max-width:none}
.px .focus-label svg{display:inline-block}
/* below 900px the schematic caption docks to the bottom edge, where the
   fixed specimen strip would cover Back and Next: dock it above the strip */
@media (max-width: 900px){.px .cap{bottom:calc(12px + 3.5rem)}}
html:has(#px) body{background:#0c1726}
html:has(#px) .hatch,html:has(#px) details.label,html:has(#px) details.plate{
  --field:#0c1726;--mark:#e9eff6;--mark-muted:#c3d0de;--accent:#f5b041;--link:#5cc8f2;
  --line:color-mix(in srgb,#e9eff6 22%,transparent);
  --line-accent:color-mix(in srgb,#f5b041 45%,transparent);
}`;

/* ---------------- markup ---------------- */

let body = between(html, '<body>\n', '\n<script>\n(function(){');
body = body
  .replace('<main id="top">', '<div class="px-main">')
  .replace('</main>', '</div>')
  .replace('<h1>', '<div class="h1">')
  .replace('</h1>', '</div>')
  .replace(/data-face=/g, 'data-card=');
if (/[{}]/.test(body)) throw new Error('markup has braces: Astro would read them as expressions');

/* ---------------- script ---------------- */

let js = between(html, '\n<script>\n(function(){', '\n})();\n</script>');
js = fonts(js).replace(/data-face=/g, 'data-card=');

const header = `/**
 * BDL-014 stage: the Parallax showcase page's script, as one mount().
 * Generated by scripts/lab/port-parallax.mjs from the page in the Parallax
 * repo; edit there (or in the port script), not here.
 *
 * Drives: the stereo hero field and its focus plane, the sticky schematic
 * (scroll or Back/Next through nine steps), the folded dispute card and its
 * viewing angle, the ruling buttons, the printed receipt, the three run
 * plates and the copy buttons.
 */
/* eslint-disable */
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'stage.js'), `${header}export function mount() {${js}\n}\n`);

const astro = `---
/**
 * BDL-014, Parallax. The showcase page for Parallax, our open-source
 * conductor that pairs Claude Code and Codex on every change, hung in the Lab.
 *
 * GENERATED by scripts/lab/port-parallax.mjs from the Parallax repo's page;
 * re-run it rather than editing here. Styles are global and scoped under .px
 * because stage.js builds most of the drawing (canvases, the schematic SVG,
 * the card faces) where Astro's scoped attributes never reach.
 */
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
---
{/* The wall label is fixed over the bottom-left corner; on anything short of
    a very wide screen it would sit over the page's copy, so it starts folded.
    Same rule as BDL-012 and BDL-013. */}
<script is:inline>
  if (window.innerWidth < 1760) {
    var pxLabel = document.querySelector('details.label');
    if (pxLabel) pxLabel.removeAttribute('open');
  }
</script>

<div class="px" id="px">
<script is:inline>document.currentScript.parentElement.classList.add('px-js');</script>
${body}
</div>

<script>
  import { mount } from './stage.js';
  mount();
</script>

<style is:global>
${css}
${fitCss}
</style>
`;
writeFileSync(resolve(outDir, 'Experiment.astro'), astro);
console.log('wrote', outDir);
