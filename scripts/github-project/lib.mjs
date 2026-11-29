// Shared helpers for loading the backlog docs into GitHub Project #4.
// Everything goes through the `gh` CLI (whichever account is active).
// State lives in state.json beside this file so every step can be re-run.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const OWNER = 'BirchDesignLab';
export const REPO = 'birchdesignlab';
export const PROJECT_NUMBER = 4;
export const HERE = dirname(fileURLToPath(import.meta.url));
const STATE = join(HERE, 'state.json');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function loadState() {
  return existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { fields: {}, items: {}, prs: {}, views: {} };
}
export function saveState(s) {
  writeFileSync(STATE, JSON.stringify(s, null, 1));
}

async function gh(args, input) {
  for (let attempt = 0; ; attempt++) {
    try {
      const out = execFileSync('gh', args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
      return out ? JSON.parse(out) : {};
    } catch (e) {
      const msg = `${e.stderr || ''}${e.stdout || ''}`;
      if (attempt < 5 && /rate limit|abuse|timeout|502|503|ECONNRESET/i.test(msg)) {
        const wait = /secondary|abuse/i.test(msg) ? 90000 : 15000;
        console.error(`  .. backing off ${wait / 1000}s (${msg.slice(0, 120).trim()})`);
        await sleep(wait);
        continue;
      }
      throw new Error(msg || e.message);
    }
  }
}

export async function gql(query, variables = {}) {
  const res = await gh(['api', 'graphql', '--input', '-'], JSON.stringify({ query, variables }));
  if (res.errors) throw new Error(JSON.stringify(res.errors));
  return res.data;
}

export async function rest(method, path, body) {
  return gh(['api', '-X', method, path, '--input', '-'], JSON.stringify(body ?? {}));
}

// One aliased mutation that sets several project fields on one item.
export async function setFields(state, itemId, values) {
  const parts = [];
  let i = 0;
  for (const [name, raw] of Object.entries(values)) {
    if (raw === undefined || raw === null || raw === '') continue;
    const f = state.fields[name];
    if (!f) throw new Error(`unknown field ${name}`);
    let value;
    if (f.options) {
      const id = f.options[raw];
      if (!id) throw new Error(`unknown option ${name}=${raw}`);
      value = `{singleSelectOptionId:${JSON.stringify(id)}}`;
    } else if (f.type === 'NUMBER') value = `{number:${Number(raw)}}`;
    else if (f.type === 'DATE') value = `{date:${JSON.stringify(raw)}}`;
    else value = `{text:${JSON.stringify(String(raw))}}`;
    parts.push(`f${i++}: updateProjectV2ItemFieldValue(input:{projectId:${JSON.stringify(state.projectId)},itemId:${JSON.stringify(itemId)},fieldId:${JSON.stringify(f.id)},value:${value}}){clientMutationId}`);
  }
  if (parts.length) await gql(`mutation{${parts.join('\n')}}`);
}
