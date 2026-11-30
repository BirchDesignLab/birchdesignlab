// Closing an issue trips the Project's built-in "closed -> Done" workflow, which
// overwrote Status on the ruled-out items. Put "Ruled out" back.
import { setFields, loadState } from './lib.mjs';
const state = loadState();
const files = ['01-wall-portal', '02-lab', '03-wow', '04-ar-biz-data', '05-social-docs-platform', '06-shipped'];
for (const f of files) for (const it of (await import(`./manifest/${f}.mjs`)).default) {
  if (it.s !== 'Ruled out') continue;
  await setFields(state, state.items[it.k].itemId, { Status: 'Ruled out' });
  console.log('ruled out:', it.t);
}
