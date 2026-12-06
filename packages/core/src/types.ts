/** Inclusive (`atLeast`) or exclusive (`above`) lower bound. */
export type LowerBound = { atLeast: number; above?: never } | { above: number; atLeast?: never };

/** Inclusive (`atMost`) or exclusive (`below`) upper bound. */
export type UpperBound = { atMost: number; below?: never } | { below: number; atMost?: never };

/**
 * An interval to draw from: exactly one lower bound, one upper bound, and what to draw.
 * `"whole"` draws an integer inside the interval, `"fractional"` any number inside it.
 */
export type RandomRange = LowerBound & UpperBound & { as: "whole" | "fractional" };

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

/** Draws numbers, picks values, shuffles arrays and decides events. */
export interface IRandomProvider
  extends IRandomNumberGenerator, IRandomPicker, IRandomShuffler, IRandomEventDecider {}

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
  /** The seed given to `withSeed()`, `0` by default. */
  get seed(): number | string;
  /** The algorithm given to `withAlgorithm()`, `sfc32` by default. */
  get algorithm(): IPseudoRandomAlgorithm;
}

/** A provider drawing from a seeded algorithm: the same seed gives the same values. */
export interface ISeededRandomProvider extends IRandomProvider, ISeededRandom {}
