// drawn-desk: every tile drawn at 1440, dark and light
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/drawn-desk.mjs).
import { drawn, finish } from './lib.mjs';
await drawn(1440, 900, 'dark', false);
await drawn(1440, 900, 'light', false);

await finish();
