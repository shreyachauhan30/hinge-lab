import type { Probes } from '../lab/probes';

export type ImplProps = {
  probes: Probes;
  /** Debounce for the tabletop flag in ms (0 = none). */
  stableMs: number;
};
