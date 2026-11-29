// Step 4: views, the Project README and description, and a status update.
// Group-by, sort and the roadmap's date fields are not in the API: set those by hand.
//   node scripts/github-project/04-views.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { OWNER, PROJECT_NUMBER, HERE, gql, loadState } from './lib.mjs';

const state = loadState();
const VSTATE = join(HERE, 'views-state.json');
const made = existsSync(VSTATE) ? JSON.parse(readFileSync(VSTATE, 'utf8')) : {};
const save = () => writeFileSync(VSTATE, JSON.stringify(made, null, 1));
const F = (...names) => names.map((n) => { if (!state.fields[n]) throw new Error(`no field ${n}`); return state.fields[n].id; });

const OPEN = '-status:Done,"Ruled out"';
const CARD = ['Title', 'Priority', 'Size', 'Waits on', 'Sub-issues progress'];
const ROW = ['Title', 'Status', 'Priority', 'Size', 'Waits on', 'Kind', 'Parent issue', 'Sub-issues progress'];
const area = (name, a, layout = 'BOARD_LAYOUT') => [name, layout, `area:"${a}" -kind:Shipped`, layout === 'BOARD_LAYOUT' ? CARD : ROW];

// [name, layout, filter, visible fields]
const VIEWS = [
  ['Now', 'BOARD_LAYOUT', `priority:"P0 Now","P1 Next" ${OPEN} -kind:Epic`, ['Title', 'Area', 'Priority', 'Size', 'Waits on']],
  ['Epics', 'TABLE_LAYOUT', 'kind:Epic', ['Title', 'Status', 'Sub-issues progress', 'Priority', 'Size', 'Area', 'Waits on', 'Wow']],
  ['Roadmap', 'ROADMAP_LAYOUT', 'kind:Shipped,Epic,Gate', ['Title', 'Area', 'Status']],
  ['Founder desk', 'TABLE_LAYOUT', `waits-on:"Founder call","Founder hands","Founder copy" ${OPEN} -kind:Epic`, ['Title', 'Waits on', 'Kind', 'Area', 'Priority', 'Size', 'Parent issue']],
  ['Agent-ready', 'TABLE_LAYOUT', `status:Ready waits-on:Nobody`, ['Title', 'Area', 'Priority', 'Size', 'Kind', 'Labels', 'Parent issue']],
  ['Gates', 'TABLE_LAYOUT', 'label:gate', ['Title', 'Status', 'Target', 'Area', 'Waits on', 'Parent issue']],
  ['Device passes', 'TABLE_LAYOUT', `label:device-pass ${OPEN}`, ['Title', 'Area', 'Status', 'Priority', 'Parent issue']],
  ['WOW slate', 'TABLE_LAYOUT', 'label:wow', ['Title', 'Judges /60', 'Wow', 'Size', 'Status', 'Area', 'Priority']],
  area('Lab wall', 'Lab wall'),
  area('Portal', 'Portal'),
  area('Lab presentation', 'Lab presentation'),
  area('Lab pieces', 'Lab pieces'),
  area('Lab concepts', 'Lab concepts', 'TABLE_LAYOUT'),
  area('AR card', 'AR card'),
  area('Business site', 'Business site'),
  area('Analytics and privacy', 'Analytics and privacy', 'TABLE_LAYOUT'),
  area('Social', 'Social', 'TABLE_LAYOUT'),
  ['Platform and housekeeping', 'TABLE_LAYOUT', 'area:Platform,Housekeeping,"Client documents" -kind:Shipped', ROW],
  ['Shipped', 'TABLE_LAYOUT', 'status:Done', ['Title', 'Target', 'Area', 'Kind', 'Linked pull requests']],
  ['Everything open', 'TABLE_LAYOUT', OPEN, ['Title', 'Status', 'Area', 'Kind', 'Priority', 'Size', 'Waits on', 'Parent issue', 'Wow']],
];

const existing = (await gql(`query{ user(login:"${OWNER}"){ projectV2(number:${PROJECT_NUMBER}){ views(first:50){ nodes{ id name } } } } }`)).user.projectV2.views.nodes;
for (const [name, layout, filter, fields] of VIEWS) {
  let id = made[name] ?? existing.find((v) => v.name === name)?.id;
  if (!id && name === 'Now') id = existing.find((v) => v.name === 'View 1')?.id; // reuse the default view
  if (!id) {
    const r = await gql(`mutation($p:ID!,$n:String!){ createProjectV2View(input:{projectId:$p,name:$n,layout:${layout}}){ projectV2View{ id } } }`, { p: state.projectId, n: name });
    id = r.createProjectV2View.projectV2View.id;
  }
  made[name] = id; save();
  if (layout === 'ROADMAP_LAYOUT') {
    await gql(`mutation($v:ID!,$n:String!,$f:String!){ updateProjectV2View(input:{viewId:$v,name:$n,layout:${layout},filter:$f}){ projectV2View{ id } } }`, { v: id, n: name, f: filter });
  } else {
    await gql(`mutation($v:ID!,$n:String!,$f:String!,$ids:[ID!]){ updateProjectV2View(input:{viewId:$v,name:$n,layout:${layout},filter:$f,configuration:{visibleFieldIds:$ids}}){ projectV2View{ id } } }`, { v: id, n: name, f: filter, ids: F(...fields) });
  }
  console.log('view', name);
}

const README = readFileSync(join(HERE, 'project-readme.md'), 'utf8');
await gql(`mutation($p:ID!,$r:String!,$d:String!){ updateProjectV2(input:{projectId:$p,readme:$r,shortDescription:$d}){ projectV2{ id } } }`, {
  p: state.projectId, r: README, d: 'Everything in flight, queued, parked and shipped for birchdesignlab.com: the site, the Lab, the Portal and the AR card.',
});
console.log('readme set');

if (!made.__status) {
  const r = await gql(`mutation($p:ID!,$b:String!){ createProjectV2StatusUpdate(input:{projectId:$p,status:ON_TRACK,startDate:"2026-11-28",body:$b}){ statusUpdate{ id } } }`, {
    p: state.projectId,
    b: readFileSync(join(HERE, 'status-update.md'), 'utf8'),
  });
  made.__status = r.createProjectV2StatusUpdate.statusUpdate.id; save();
  console.log('status update posted');
}
