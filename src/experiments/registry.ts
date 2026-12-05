/**
 * designation → experiment component. One line per experiment.
 * Entries with no component here render specimen plate + notice only
 * (used for `forthcoming` status or copy-only specimens).
 */
import BDL001 from './bdl-001/Experiment.astro';
import BDL002 from './bdl-002/Experiment.astro';
import BDL003 from './bdl-003/Experiment.astro';
import BDL006 from './bdl-006/Experiment.astro';
import BDL007 from './bdl-007/Experiment.astro';
import BDL012 from './bdl-012/Experiment.astro';
import BDL013 from './bdl-013/Experiment.astro';
import BDL014 from './bdl-014/Experiment.astro';
import BDL015 from './bdl-015/Experiment.astro';
import BDL016 from './bdl-016/Experiment.astro';
import BDL017 from './bdl-017/Experiment.astro';

// Values are Astro component imports; typed loosely because Astro's
// component factory type lives at an internal path that shifts between minors.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const experimentComponents: Record<string, any> = {
  'BDL-001': BDL001,
  'BDL-002': BDL002,
  'BDL-003': BDL003,
  'BDL-006': BDL006,
  'BDL-007': BDL007,
  'BDL-012': BDL012,
  'BDL-013': BDL013,
  'BDL-014': BDL014,
  'BDL-015': BDL015,
  'BDL-016': BDL016,
  'BDL-017': BDL017,
};
