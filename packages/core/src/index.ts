/** System random provider: draws from `crypto.getRandomValues` when available, else `Math.random`.
 * Not meant for cryptographic use.
 * @module */
export { createRandomProvider } from "./system-builder.ts";
export type { IRandomProviderBuilder } from "./system-builder.ts";
export type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IRandomProvider,
  IRandomShuffler,
  IWeightedChoice,
  Likelihood,
  LowerBound,
  RandomManyRange,
  RandomRange,
  UpperBound,
} from "./types.ts";
