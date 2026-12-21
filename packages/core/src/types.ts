/** Inclusive (`atLeast`) or exclusive (`above`) lower bound. */
export type LowerBound = { atLeast: number; above?: never } | { above: number; atLeast?: never };

/** Inclusive (`atMost`) or exclusive (`below`) upper bound. */
export type UpperBound = { atMost: number; below?: never } | { below: number; atMost?: never };

/**
 * An interval to draw from: exactly one lower bound, one upper bound, and what to draw.
 * `"whole"` draws an integer inside the interval, `"fractional"` any number inside it.
 */
export type RandomRange = LowerBound & UpperBound & { as: "whole" | "fractional" };

/**
 * A range for `generateMany`: the range of `generate`, how many numbers to draw, and whether
 * they must all differ.
 */
export type RandomManyRange = RandomRange & {
  /** How many numbers to draw: a safe integer of at least 0. */
  count: number;
  /** `true` to draw numbers that all differ, `false` by default. */
  distinct?: boolean;
};

/** A value with its relative chances of being picked. */
export interface IWeightedChoice<T> {
  /** The value returned when picked. */
  value: T;
  /** Relative chances: a non-negative integer, compared to the total of all chances. */
  chances: number;
}

/** How likely `happens()` is to return `true`. */
export type Likelihood =
  | { chances: number; outOf: number; probability?: never }
  | { probability: number; chances?: never; outOf?: never };

/** Draws numbers. */
export interface IRandomNumberGenerator {
  /**
   * Draws a number uniformly from a range.
   * @throws {RangeError} If the range holds no such number, a bound is not finite, or a
   * whole range goes beyond safe integers.
   */
  generate(range: RandomRange): number;
}

/** Picks values. */
export interface IRandomPicker {
  /**
   * Picks one value, each according to its relative chances.
   * @throws {RangeError} If a chance is not a non-negative integer, or they add up to 0.
   */
  pick<T>(options: { from: readonly IWeightedChoice<T>[] }): T;
  /**
   * Picks one value, each with the same chances.
   * @throws {RangeError} If `from` is empty.
   */
  pick<T>(options: { from: readonly T[] }): T;
}

/** Draws several numbers at once. */
export interface IRandomManyNumberGenerator {
  /**
   * Draws `count` numbers uniformly from a range, all different when `distinct` is `true`.
   * Each number costs one draw, so `generateMany` without `distinct` returns what `count` calls
   * to `generate` would.
   * @throws {TypeError} If `count` is missing or `distinct` is not a boolean.
   * @throws {RangeError} If `count` is not a safe integer of at least 0, the range is invalid as
   * in `generate`, or `distinct` asks for more numbers than the range holds.
   */
  generateMany(range: RandomManyRange): number[];
}

/** Picks several values at once. */
export interface IRandomManyPicker {
  /**
   * Picks `count` values, each according to its relative chances. With `distinct`, a position
   * of `from` is picked at most once.
   * @throws {TypeError} If `count` is missing or `distinct` is not a boolean.
   * @throws {RangeError} If `count` is not a safe integer of at least 0, a chance is invalid as
   * in `pick`, or `distinct` asks for more values than `from` has with chances above 0.
   */
  pickMany<T>(options: {
    from: readonly IWeightedChoice<T>[];
    count: number;
    distinct?: boolean;
  }): T[];
  /**
   * Picks `count` values, each with the same chances. With `distinct`, a position of `from` is
   * picked at most once.
   * @throws {TypeError} If `count` is missing or `distinct` is not a boolean.
   * @throws {RangeError} If `count` is not a safe integer of at least 0, `from` is empty while
   * `count` is above 0, or `distinct` asks for more values than `from` has.
   */
  pickMany<T>(options: { from: readonly T[]; count: number; distinct?: boolean }): T[];
}

/** Shuffles arrays. */
export interface IRandomShuffler {
  /** Shuffles `from` itself, like `Array.prototype.sort`. */
  shuffle<T>(options: { from: T[] }): void;
  /** Returns a shuffled copy of `from`, like `Array.prototype.toSorted`. */
  toShuffled<T>(options: { from: readonly T[] }): T[];
}

/** Decides whether events happen. */
export interface IRandomEventDecider {
  /**
   * Tells whether an event happens, given `chances` out of `outOf`, or a `probability` from 0 to 1.
   * @throws {RangeError} If the likelihood is out of bounds, or `chances`/`outOf` are not integers.
   */
  happens(likelihood: Likelihood): boolean;
}

/** Draws numbers, picks values, shuffles arrays and decides events, one or several at once. */
export interface IRandomProvider
  extends
    IRandomNumberGenerator,
    IRandomManyNumberGenerator,
    IRandomPicker,
    IRandomManyPicker,
    IRandomShuffler,
    IRandomEventDecider {}

/** A seeded pseudorandom number generator. */
export interface IPseudoRandomAlgorithm {
  /** The algorithm name. */
  readonly name: string;
  /**
   * Starts a generator.
   * @param seed A 32-bit unsigned integer.
   * @returns A function returning the next 32-bit unsigned integer.
   */
  create(seed: number): () => number;
}

/** What a seeded provider was built with. */
export interface ISeededRandom {
  /** The seed given to `asDrivenBy()`. */
  get seed(): number | string;
  /** The algorithm given to `asDrivenBy()`, `sfc32` by default. */
  get algorithm(): IPseudoRandomAlgorithm;
}

/** A provider drawing from a seeded algorithm: the same seed gives the same values. */
export interface ISeededRandomProvider extends IRandomProvider, ISeededRandom {}

declare const secureMark: unique symbol;

/**
 * Marks a provider, or some of its roles, as fit where randomness must not be guessable (tokens,
 * identifiers, keys). Only `conformTo("secure")` adds it: a native provider then draws from
 * `crypto.getRandomValues` only, a deterministic one becomes a test double for that slot. Ask for
 * `IRandomPicker & ISecureRandom` where a service needs only some roles.
 */
export interface ISecureRandom {
  /** Type-only mark: never set at runtime. */
  readonly [secureMark]: true;
}

/**
 * A provider fit where randomness must not be guessable, built by
 * `createRandomProvider().asNative().conformTo("secure").create()`. A plain `IRandomProvider`
 * doesn't fit it.
 */
export interface ISecureRandomProvider extends IRandomProvider, ISecureRandom {}

/** The contracts `conformTo()` takes. */
export type RandomContract = "secure";

/** Builds a provider conforming to a contract. */
export interface IConformedRandomProviderBuilder<TProvider> {
  /** Builds the random provider. */
  create(): TProvider;
}
