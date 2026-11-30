// Step 1: project fields and repo labels. Safe to re-run.
//   node scripts/github-project/01-setup.mjs
import { OWNER, REPO, PROJECT_NUMBER, gql, rest, loadState, saveState } from './lib.mjs';

const o = (name, color, description = '') => ({ name, color, description });

const STATUS = [
  o('Inbox', 'GRAY', 'An idea or note, not triaged yet'),
  o('Backlog', 'BLUE', 'Agreed work, not started'),
  o('Ready', 'GREEN', 'Fully specified, nothing owed by the founder'),
  o('In progress', 'YELLOW', 'Being built now'),
  o('Waiting', 'ORANGE', 'Blocked on a call, a device, or upstream'),
  o('Parked', 'PINK', 'Set aside on purpose'),
  o('Done', 'PURPLE', 'Shipped'),
  o('Ruled out', 'RED', 'Decided against, reason on the issue'),
];

const SELECTS = {
  Area: [
    o('Lab wall', 'YELLOW'), o('Portal', 'PURPLE'), o('Lab presentation', 'PINK'), o('Lab pieces', 'GREEN'),
    o('Lab concepts', 'BLUE'), o('AR card', 'ORANGE'), o('Business site', 'GREEN'), o('Analytics and privacy', 'RED'),
    o('Social', 'PINK'), o('Client documents', 'GRAY'), o('Platform', 'BLUE'), o('Housekeeping', 'GRAY'),
  ],
  Kind: [
    o('Epic', 'PURPLE', 'A body of work with sub-issues'), o('Feature', 'GREEN'), o('Task', 'BLUE'), o('Fix', 'RED'),
    o('Decision', 'ORANGE', 'A call only the founder can make'), o('Gate', 'RED', 'A one-way door or a clock'),
    o('Idea', 'PINK'), o('Chore', 'GRAY'), o('Shipped', 'PURPLE', 'History: work that already landed'),
  ],
  Priority: [
    o('P0 Now', 'RED', 'In the current run'), o('P1 Next', 'ORANGE', 'Queued behind the current run'),
    o('P2 Later', 'YELLOW', 'Agreed, no slot yet'), o('P3 Someday', 'GRAY', 'Bottom of the backlog on purpose'),
  ],
  Size: [
    o('XS', 'GRAY', 'Under an hour'), o('S', 'BLUE', 'Half a day'), o('M', 'GREEN', 'One to two days'),
    o('L', 'ORANGE', 'About a week'), o('XL', 'RED', 'Multiple weeks'),
  ],
  'Waits on': [
    o('Nobody', 'GREEN', 'An agent can pick it up'), o('Founder call', 'ORANGE', 'A decision'),
    o('Founder hands', 'YELLOW', 'A dashboard, a login, a text thread'), o('Founder copy', 'PINK', 'Words in the studio voice'),
    o('Device pass', 'BLUE', 'A real phone or browser'), o('Upstream', 'GRAY', 'Another repo, vendor or release'),
    o('Another item', 'PURPLE', 'Sequenced behind other work'),
  ],
};
const PLAIN = { Wow: 'NUMBER', 'Judges /60': 'NUMBER', Start: 'DATE', Target: 'DATE', Source: 'TEXT' };

const LABELS = [
  ['epic', '5b3d8a', 'A body of work with sub-issues'],
  ['gate', 'b3261e', 'A one-way door or a clock: check before shipping what it gates'],
  ['decision', 'c9772b', 'A call only the founder can make'],
  ['wow', 'd4a017', 'From the WOW slate'],
  ['sensitive-code', '7a1f1f', 'Worker, contact route, headers, consent, verify gate'],
  ['device-pass', '2f5d8a', 'Needs a real phone or browser'],
  ['shipped', '467655', 'History: work that already landed'],
  ['area: lab wall', 'e3c567', ''], ['area: portal', '8e6bbf', ''], ['area: lab presentation', 'c98bb0', ''],
  ['area: lab pieces', '467655', ''], ['area: lab concepts', '6f93b8', ''], ['area: ar card', 'c9772b', ''],
  ['area: business site', '7a9c6b', ''], ['area: analytics and privacy', 'a8554e', ''], ['area: social', 'b98aa5', ''],
  ['area: client documents', '8a8378', ''], ['area: platform', '4f6d8a', ''], ['area: housekeeping', '9a958c', ''],
];

const state = loadState();

const proj = (await gql(`query{ user(login:"${OWNER}"){ projectV2(number:${PROJECT_NUMBER}){ id fields(first:50){ nodes{ __typename ... on ProjectV2FieldCommon{ id name dataType } ... on ProjectV2SingleSelectField{ options{ id name } } } } } } }`)).user.projectV2;
state.projectId = proj.id;
const existing = Object.fromEntries(proj.fields.nodes.map((f) => [f.name, f]));

const remember = (f) => {
  state.fields[f.name] = { id: f.id, type: f.dataType, ...(f.options ? { options: Object.fromEntries(f.options.map((x) => [x.name, x.id])) } : {}) };
};
const selectFrag = `projectV2Field{ ... on ProjectV2SingleSelectField{ id name dataType options{ id name } } ... on ProjectV2Field{ id name dataType } }`;

// Status: replace the three default options (keeps ids of same-named ones).
{
  const cur = existing.Status;
  const opts = STATUS.map((s) => ({ ...s, ...(cur.options.find((c) => c.name === s.name) ? { id: cur.options.find((c) => c.name === s.name).id } : {}) }));
  const r = await gql(`mutation($id:ID!,$opts:[ProjectV2SingleSelectFieldOptionInput!]){ updateProjectV2Field(input:{fieldId:$id,singleSelectOptions:$opts}){ ${selectFrag} } }`, { id: cur.id, opts });
  remember(r.updateProjectV2Field.projectV2Field);
  console.log('Status options set');
}
for (const [name, opts] of Object.entries(SELECTS)) {
  if (existing[name]) { remember(existing[name]); continue; }
  const r = await gql(`mutation($p:ID!,$n:String!,$opts:[ProjectV2SingleSelectFieldOptionInput!]){ createProjectV2Field(input:{projectId:$p,dataType:SINGLE_SELECT,name:$n,singleSelectOptions:$opts}){ ${selectFrag} } }`, { p: proj.id, n: name, opts });
  remember(r.createProjectV2Field.projectV2Field);
  console.log('field', name);
}
for (const [name, type] of Object.entries(PLAIN)) {
  if (existing[name]) { remember(existing[name]); continue; }
  const r = await gql(`mutation($p:ID!,$n:String!){ createProjectV2Field(input:{projectId:$p,dataType:${type},name:$n}){ ${selectFrag} } }`, { p: proj.id, n: name });
  remember(r.createProjectV2Field.projectV2Field);
  console.log('field', name);
}
for (const n of ['Title', 'Assignees', 'Labels', 'Linked pull requests', 'Parent issue', 'Sub-issues progress', 'Repository', 'Milestone']) {
  if (existing[n]) remember(existing[n]);
}
saveState(state);

for (const [name, color, description] of LABELS) {
  try {
    await rest('POST', `repos/${OWNER}/${REPO}/labels`, { name, color, description });
    console.log('label +', name);
  } catch (e) {
    if (!/already_exists/.test(e.message)) throw e;
    await rest('PATCH', `repos/${OWNER}/${REPO}/labels/${encodeURIComponent(name)}`, { color, description });
    console.log('label =', name);
  }
}

// Link the project to the repo so it shows on the repo's Projects tab.
const repo = (await gql(`query{ repository(owner:"${OWNER}",name:"${REPO}"){ id } }`)).repository;
state.repoId = repo.id;
try {
  await gql(`mutation($p:ID!,$r:ID!){ linkProjectV2ToRepository(input:{projectId:$p,repositoryId:$r}){ clientMutationId } }`, { p: proj.id, r: repo.id });
  console.log('project linked to repo');
} catch (e) { console.log('link:', e.message.slice(0, 160)); }
saveState(state);
console.log('setup done');
