/** Native random providers: draw from `crypto.getRandomValues` with a `Math.random` fallback by
 * default, only from the source `asNative((native) => native.withSource(source))` sets, or only
 * from `crypto.getRandomValues` with `asNative().conformTo("secure")`.
 * @module */
export {
  bestEffortRandomSource,
  createRandomProvider,
  cryptoRandomSource,
  mathRandomSource,
} from "./system-builder.ts";
export type {
  IBestEffortRandomSource,
  IBestEffortSourcedNativeRandomOptions,
  ICryptoRandomSource,
  ICryptoSourcedNativeRandomOptions,
  IMathRandomSource,
  IMathRandomSourcedNativeRandomOptions,
  INativeRandomOptions,
  INativeRandomProviderBuilder,
  INativeRandomSource,
  INativeRandomSourceSetter,
  IRandomProviderBuilder,
  ISourcedRandomProviderBuilder,
} from "./system-builder.ts";
export type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IRandomProvider,
  IRandomShuffler,
  IConformedRandomProviderBuilder,
  ISecureRandom,
  ISecureRandomProvider,
  RandomContract,
  IWeightedChoice,
  Likelihood,
  LowerBound,
  RandomManyRange,
  RandomRange,
  UpperBound,
} from "./types.ts";
