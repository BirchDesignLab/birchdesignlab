// drawn-phone: every tile drawn at 390, dark and light
// One suite of the Lab wall's careless-hand check (scripts/lab-wall/robust.mjs runs it; alone: BASE=... node scripts/lab-wall/robust/drawn-phone.mjs).
import { drawn, finish } from './lib.mjs';
await drawn(390, 844, 'dark', true);
await drawn(390, 844, 'light', true);

await finish();
