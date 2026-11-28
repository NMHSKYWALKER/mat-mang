import type { ActionFlags, InputFrame } from '../../src/input/input.ts';
import { tuning, TUNING_DEFAULTS, type Tuning } from '../../src/sim/tuning.ts';

export const flags = (p: Partial<ActionFlags> = {}): ActionFlags => ({ left: false, right: false, jump: false, duck: false, ...p });
export const frame = (held: Partial<ActionFlags> = {}, pressed: Partial<ActionFlags> = {}): InputFrame => ({
  held: flags(held),
  pressed: flags(pressed),
});

/** A fresh copy of the default tuning, with overrides. */
export const tune = (p: Partial<Tuning> = {}): Tuning => ({ ...TUNING_DEFAULTS, ...p });

/** The live tuning object, for tests that drive the real input path. */
export { tuning };
