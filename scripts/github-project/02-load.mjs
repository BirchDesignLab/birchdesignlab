// Step 2: create the issues, nest them under their epics, add them to the Project
// and set every field. Re-runnable: state.json remembers what exists.
//   node scripts/github-project/02-load.mjs --dry     (validate only)
//   node scripts/github-project/02-load.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { OWNER, REPO, HERE, gql, rest, setFields, loadState, saveState, sleep } from './lib.mjs';

const DRY = process.argv.includes('--dry');
const files = ['01-wall-portal', '02-lab', '03-wow', '04-ar-biz-data', '05-social-docs-platform', '06-shipped'];
const items = [];
for (const f of files) items.push(...(await import(`./manifest/${f}.mjs`)).default);

// ── validate before touching GitHub
const state = loadState();
const keys = new Set();
const AREA_LABEL = (a) => `area: ${a.toLowerCase()}`;
const KIND_LABEL = { Epic: 'epic', Gate: 'gate', Decision: 'decision' };
const forbiddenPath = join(HERE, '..', '..', 'docs', 'private', 'forbidden-words.txt');
const forbidden = existsSync(forbiddenPath)
  ? readFileSync(forbiddenPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  : [];
let bad = 0;
const fail = (k, m) => { bad++; console.error(`  ! ${k}: ${m}`); };
for (const it of items) {
  if (keys.has(it.k)) fail(it.k, 'duplicate key');
  keys.add(it.k);
  if (it.up && !keys.has(it.up)) fail(it.k, `parent ${it.up} must come first`);
  for (const [field, val] of [['Area', it.a], ['Kind', it.kind], ['Status', it.s], ['Priority', it.p], ['Size', it.z], ['Waits on', it.w]]) {
    if (val !== undefined && !state.fields[field]?.options?.[val]) fail(it.k, `${field}=${val} is not an option`);
  }
  const text = `${it.t}\n${it.b}`;
  if (/[—–]/.test(text)) fail(it.k, 'em or en dash in public copy');
  if (it.t.length > 120) fail(it.k, 'title over 120 chars');
  for (const w of forbidden) if (text.toLowerCase().includes(w.toLowerCase())) fail(it.k, `forbidden word #${forbidden.indexOf(w) + 1}`);
}
const epics = items.filter((i) => i.kind === 'Epic').length;
console.log(`${items.length} items, ${epics} epics, ${items.filter((i) => i.closed).length} closed, ${forbidden.length} forbidden words checked`);
if (bad) { console.error(`${bad} problems`); process.exit(1); }
if (DRY) { for (const a of Object.keys(state.fields.Area.options)) console.log(String(items.filter((i) => i.a === a).length).padStart(4), a); process.exit(0); }

// ── load
const body = (it) => `${it.b}\n\n---\n<sub>Source: ${it.src}. Loaded from the backlog docs on 11-28-26.</sub>`;
let n = 0;
for (const it of items) {
  const st = (state.items[it.k] ??= {});
  n++;
  if (!st.number) {
    const labels = [...new Set([AREA_LABEL(it.a), KIND_LABEL[it.kind], ...(it.labels ?? [])].filter(Boolean))];
    const r = await rest('POST', `repos/${OWNER}/${REPO}/issues`, { title: it.t, body: body(it), labels });
    Object.assign(st, { number: r.number, id: r.node_id });
    saveState(state);
    console.log(`[${n}/${items.length}] #${r.number} ${it.t}`);
    await sleep(2200);
  }
  if (it.closed && !st.closed) {
    await rest('PATCH', `repos/${OWNER}/${REPO}/issues/${st.number}`, { state: 'closed', state_reason: it.closed });
    st.closed = true; saveState(state);
  }
  if (it.up && !st.linked) {
    await gql(`mutation($p:ID!,$c:ID!){ addSubIssue(input:{issueId:$p,subIssueId:$c}){ clientMutationId } }`, { p: state.items[it.up].id, c: st.id });
    st.linked = true; saveState(state);
  }
  if (!st.itemId) {
    try {
      const r = await gql(`mutation($p:ID!,$c:ID!){ addProjectV2ItemById(input:{projectId:$p,contentId:$c}){ item{ id } } }`, { p: state.projectId, c: st.id });
      st.itemId = r.addProjectV2ItemById.item.id;
    } catch (e) {
      // A sub-issue can land on the Project on its own, just after its parent is linked.
      if (!/already exists/.test(e.message)) throw e;
      const r = await gql(`query($c:ID!){ node(id:$c){ ... on Issue{ projectItems(first:10){ nodes{ id project{ id } } } } } }`, { c: st.id });
      st.itemId = r.node.projectItems.nodes.find((x) => x.project.id === state.projectId).id;
    }
    saveState(state);
  }
  if (!st.fields) {
    await setFields(state, st.itemId, {
      Status: it.s, Area: it.a, Kind: it.kind, Priority: it.p, Size: it.z, 'Waits on': it.w,
      Wow: it.wow, 'Judges /60': it.j60, Start: it.start, Target: it.target, Source: it.src,
    });
    st.fields = true; saveState(state);
  }
}
console.log('load done');
