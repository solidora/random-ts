/** Deterministic random providers: arranged, or driven by a seed. Deterministic is a property,
 * not a test-only label: seeded providers suit production too, for games or simulations.
 * @module */
export { createDeterministicRandomProvider as createRandomProvider } from "./deterministic-builder.ts";
export {
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
} from "./pseudo-random-algorithms.ts";
export type {
  IArrangedRandomOptions,
  IArrangedRandomProviderBuilder,
  IDeterministicRandomProviderBuilder,
  IDrivenRandomOptions,
  IDrivenRandomProviderBuilder,
} from "./deterministic-builder.ts";
export type { ISequenceOptions, SequenceExhaustionBehavior } from "@solidora/core";
export type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IPseudoRandomAlgorithm,
  IRandomProvider,
  ISeededRandom as ISeeded,
  ISeededRandomProvider,
  IRandomShuffler,
  IWeightedChoice,
  Likelihood,
  LowerBound,
  RandomManyRange,
  RandomRange,
  UpperBound,
} from "./types.ts";
