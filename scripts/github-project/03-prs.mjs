// Step 3: put every merged PR on the Project as shipped history (Status Done,
// Kind Shipped, an Area from its title, Start and Target = merge date).
//   node scripts/github-project/03-prs.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { OWNER, REPO, HERE, gql, setFields, loadState, sleep } from './lib.mjs';

const state = loadState(); // read-only here: fields and projectId
const PSTATE = join(HERE, 'prs-state.json');
const done = existsSync(PSTATE) ? JSON.parse(readFileSync(PSTATE, 'utf8')) : {};
const save = () => writeFileSync(PSTATE, JSON.stringify(done, null, 1));

const RULES = [
  [/lab wall|lab catalog|home: show the six/i, 'Lab wall'],
  [/portal|theme.schools|tier 3|vaporwave|field guide|BDL-01[01]/i, 'Portal'],
  [/ar-card|card-landing|AR card/i, 'AR card'],
  [/social asset|\bsocial\b pipeline/i, 'Social'],
  [/branded client document/i, 'Client documents'],
  [/accent pass|BDL-006|chiaroscuro|density/i, 'Lab presentation'],
  [/analytics|GA4|pixel|zaraz|privacy|contact|\(security\)|safari cert/i, 'Analytics and privacy'],
  [/BDL-0|bdl-0|\(lab\)|^lab:|genre studies|magnolia|study/i, 'Lab pieces'],
  [/\bdeps\b|dependenc|^CI:|verify|typecheck|\bNode\b|workflows|dev watcher|^test\(|^perf\(|README/i, 'Platform'],
  [/seo|copy|home|brand|\(og\)|404|about|footer|\bmarks?\b|wordmark|favicon|trailing|\(site\)|crawler/i, 'Business site'],
];
const area = (title) => (RULES.find(([re]) => re.test(title)) ?? [null, 'Housekeeping'])[1];

const prs = readFileSync(join(HERE, 'prs.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
  .map((l) => { const [number, st, merged, ...t] = l.split('|'); return { number: +number, st, merged, title: t.join('|') }; })
  .filter((p) => p.st === 'MERGED').sort((a, b) => a.number - b.number);

if (process.argv.includes('--dry')) {
  for (const p of prs) console.log(String(p.number).padStart(4), area(p.title).padEnd(22), p.title);
  process.exit(0);
}

// node ids, 40 at a time
for (let i = 0; i < prs.length; i += 40) {
  const chunk = prs.slice(i, i + 40).filter((p) => !done[p.number]?.id);
  if (!chunk.length) continue;
  const q = `query{ repository(owner:"${OWNER}",name:"${REPO}"){ ${chunk.map((p) => `p${p.number}: pullRequest(number:${p.number}){ id }`).join(' ')} } }`;
  const r = (await gql(q)).repository;
  for (const p of chunk) done[p.number] = { id: r[`p${p.number}`].id };
  save();
}

let n = 0;
for (const p of prs) {
  const st = done[p.number];
  n++;
  if (!st.itemId) {
    const r = await gql(`mutation($p:ID!,$c:ID!){ addProjectV2ItemById(input:{projectId:$p,contentId:$c}){ item{ id } } }`, { p: state.projectId, c: st.id });
    st.itemId = r.addProjectV2ItemById.item.id; save();
  }
  if (!st.fields) {
    await setFields(state, st.itemId, { Status: 'Done', Kind: 'Shipped', Area: area(p.title), Start: p.merged, Target: p.merged });
    st.fields = true; save();
    console.log(`[${n}/${prs.length}] #${p.number} ${area(p.title)}`);
    await sleep(500);
  }
}
console.log('prs done');
