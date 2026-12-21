/** Native random providers: draw from `Math.random`, or from a native cryptographically secure
 * source with `asNative({ secureSource })`.
 * @module */
export { createRandomProvider } from "./system-builder.ts";
export type {
  INativeRandomProviderBuilder,
  INativeSecureOptions,
  IRandomProviderBuilder,
  ISecureRandomProviderBuilder,
} from "./system-builder.ts";
export type { ISecureRandomByteGenerator, ISecureRandomSource } from "@solidora/core";
export type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IRandomProvider,
  IRandomShuffler,
  ISecureRandomProvider,
  IWeightedChoice,
  Likelihood,
  LowerBound,
  RandomManyRange,
  RandomRange,
  UpperBound,
} from "./types.ts";
