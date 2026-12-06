import type { IRandomSource } from "./sources.ts";
import type { RandomRange } from "./types.ts";

/** A validated range. */
export interface IPreparedRange {
  /** Draws a number from the range. */
  readonly sample: (source: IRandomSource) => number;
  /** Tells whether the range holds `value`. */
  readonly admits: (value: number) => boolean;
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
  if (typeof range !== "object" || range === null) {
    throw new TypeError("The range must be an object");
  }
  const lower = readBound(range, "atLeast", "above");
  const upper = readBound(range, "atMost", "below");
  if (lower.value > upper.value) {
    throw new RangeError(`The lower bound ${lower.value} is above the upper bound ${upper.value}`);
  }
  switch (range.as) {
    case "whole":
      return prepareWhole(lower, upper);
    case "fractional":
      return prepareFractional(lower, upper);
    default:
      throw new TypeError('The range `as` must be "whole" or "fractional"');
  }
}

function prepareWhole(lower: Bound, upper: Bound): IPreparedRange {
  const min = lower.exclusive ? Math.floor(lower.value) + 1 : Math.ceil(lower.value);
  const max = upper.exclusive ? Math.ceil(upper.value) - 1 : Math.floor(upper.value);
  const count = max - min + 1;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || !Number.isSafeInteger(count)) {
    throw new RangeError("A whole range must stay within safe integers");
  }
  if (count < 1) {
    throw new RangeError("The range holds no whole number");
  }
  return {
    sample: (source) => min + source.generateWhole(count),
    admits: (value) => Number.isInteger(value) && value >= min && value <= max,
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
  };
}

/** The smallest number above `value`. */
function nextUp(value: number): number {
  if (value === 0) return Number.MIN_VALUE;
  const bits = new BigInt64Array(new Float64Array([value]).buffer);
  bits[0] += value > 0 ? 1n : -1n;
  return new Float64Array(bits.buffer)[0];
}
