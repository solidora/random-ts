import type { IRandomSource } from "./sources.ts";
import type { RandomRange } from "./types.ts";

/** A validated range. */
export interface IPreparedRange {
  /** Draws a number from the range. */
  readonly sample: (source: IRandomSource) => number;
  /** Tells whether the range holds `value`. */
  readonly admits: (value: number) => boolean;
  /**
   * How many numbers the range holds: whole numbers, or floating-point numbers for a
   * fractional range. Past 2^53 the count is approximate, which only matters for comparisons
   * against counts nobody can draw.
   */
  readonly size: number;
  /** The number at `position` among the numbers of the range, in increasing order. */
  readonly at: (position: number) => number;
  /** Whether the range holds whole or fractional numbers. */
  readonly as: "whole" | "fractional";
}

type Bound = { value: number; exclusive: boolean };

function readBound(range: object, inclusiveKey: string, exclusiveKey: string): Bound {
  const inclusive = (range as Record<string, unknown>)[inclusiveKey];
  const exclusive = (range as Record<string, unknown>)[exclusiveKey];
  if ((inclusive === undefined) === (exclusive === undefined)) {
    throw new TypeError(
      `The range needs exactly one of \`${inclusiveKey}\` or \`${exclusiveKey}\``,
    );
  }
  const value = inclusive ?? exclusive;
  if (typeof value !== "number") {
    throw new TypeError(`The range bounds must be numbers`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`The range bounds must be finite`);
  }
  return { value, exclusive: exclusive !== undefined };
}

/**
 * Validates a range once, for any number of draws.
 * @throws {TypeError} If the range does not have one lower bound, one upper bound and `as`.
 * @throws {RangeError} If the range is empty, a bound is not finite, or a whole range
 * goes beyond safe integers.
 */
export function prepareRange(range: RandomRange): IPreparedRange {
  const { lower, upper } = readBounds(range);
  switch (range.as) {
    case "whole":
      return prepareWhole(lower, upper);
    case "fractional":
      return prepareFractional(lower, upper);
    default:
      throw new TypeError('The range `as` must be "whole" or "fractional"');
  }
}

function readBounds(range: RandomRange): { lower: Bound; upper: Bound } {
  if (typeof range !== "object" || range === null) {
    throw new TypeError("The range must be an object");
  }
  const lower = readBound(range, "atLeast", "above");
  const upper = readBound(range, "atMost", "below");
  if (lower.value > upper.value) {
    throw new RangeError(`The lower bound ${lower.value} is above the upper bound ${upper.value}`);
  }
  return { lower, upper };
}

/** The smallest whole number the lower bound admits. */
function firstWhole(lower: Bound): number {
  return lower.exclusive ? Math.floor(lower.value) + 1 : Math.ceil(lower.value);
}

/** The largest whole number the upper bound admits. */
function lastWhole(upper: Bound): number {
  return upper.exclusive ? Math.ceil(upper.value) - 1 : Math.floor(upper.value);
}

function prepareWhole(lower: Bound, upper: Bound): IPreparedRange {
  const min = firstWhole(lower);
  const max = lastWhole(upper);
  const count = max - min + 1;
  if (![min, max, count].every((n) => Number.isSafeInteger(n))) {
    throw new RangeError("A whole range must stay within safe integers");
  }
  if (count < 1) {
    throw new RangeError("The range holds no whole number");
  }
  return {
    sample: (source) => min + source.generateWhole(count),
    admits: (value) => Number.isInteger(value) && value >= min && value <= max,
    size: count,
    at: (position) => min + position,
    as: "whole",
  };
}

function prepareFractional(lower: Bound, upper: Bound): IPreparedRange {
  const min = lower.exclusive ? nextUp(lower.value) : lower.value;
  const max = upper.exclusive ? -nextUp(-upper.value) : upper.value;
  if (min > max) {
    throw new RangeError("The range holds no fractional number");
  }
  return {
    // Interpolating instead of `min + (max - min) * u` cannot overflow; clamping absorbs rounding.
    sample: (source) => {
      const u = source.generateFractional();
      return Math.min(Math.max(lower.value * (1 - u) + upper.value * u, min), max);
    },
    admits: (value) => value >= min && value <= max,
    size: Number(orderedKey(max) - orderedKey(min) + 1n),
    at: (position) => fromOrderedKey(orderedKey(min) + BigInt(position)),
    as: "fractional",
  };
}

/**
 * Maps a float to an integer that keeps the order of floats, one apart for neighbors:
 * its bits when positive, minus the bits of its opposite when negative. `-0` maps to `0`.
 */
function orderedKey(value: number): bigint {
  const bits = new BigInt64Array(new Float64Array([Math.abs(value)]).buffer)[0];
  return value < 0 ? -bits : bits;
}

function fromOrderedKey(key: bigint): number {
  const value = new Float64Array(new BigInt64Array([key < 0n ? -key : key]).buffer)[0];
  return key < 0n ? -value : value;
}

/** The smallest number above `value`. */
function nextUp(value: number): number {
  if (value === 0) return Number.MIN_VALUE;
  const bits = new BigInt64Array(new Float64Array([value]).buffer);
  bits[0] += value > 0 ? 1n : -1n;
  return new Float64Array(bits.buffer)[0];
}
