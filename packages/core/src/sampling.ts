import type { IPreparedRange } from "./range.ts";
import type { IRandomSource } from "./sources.ts";

// Internal sampling algorithms. Their draw order is a public contract shared with every
// language port: a seed must give the same values in every release and every language.

/**
 * Draws a position from `0` to `chances.length - 1`, each according to its chances, or each
 * with the same chances when `chances` is `undefined`. One draw.
 */
export function drawIndex(
  source: IRandomSource,
  length: number,
  chances: readonly number[] | undefined,
): number {
  if (chances === undefined) return source.generateWhole(length);
  let ticket = source.generateWhole(chances.reduce((total, value) => total + value));
  // `findIndex` always succeeds: the tickets of all positions add up to the total.
  return chances.findIndex((value) => (ticket -= value) < 0);
}

/**
 * Fisher-Yates over `items`, from the last position down to the first: one draw per item, the
 * last one always `generateWhole(1)`. Every permutation is equally likely.
 */
export function shuffleInPlace<T>(source: IRandomSource, items: T[]): void {
  for (let i = items.length - 1; i >= 0; i--) {
    const j = source.generateWhole(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
}

/**
 * Draws `count` distinct positions from `0` to `size - 1`: the last `count` positions that
 * `shuffleInPlace` would give over `[0, ..., size - 1]`, in the same order, from the same draws.
 * It runs that loop for `count` steps only, keeping just the positions it moved, so it costs
 * `count` draws and memory whatever `size` is.
 */
export function drawDistinctPositions(
  source: IRandomSource,
  size: number,
  count: number,
): number[] {
  const moved = new Map<number, number>();
  const at = (position: number): number => moved.get(position) ?? position;
  for (let i = size - 1; i >= size - count; i--) {
    const j = source.generateWhole(i + 1);
    const atI = at(i);
    moved.set(i, at(j));
    moved.set(j, atI);
  }
  return Array.from({ length: count }, (_, k) => at(size - count + k));
}

/**
 * Draws `count` distinct positions, each step picking among the positions left according to
 * their chances: one draw per position.
 */
export function drawDistinctWeightedPositions(
  source: IRandomSource,
  chances: readonly number[],
  count: number,
): number[] {
  const left = [...chances];
  return Array.from({ length: count }, () => {
    const index = drawIndex(source, left.length, left);
    left[index] = 0;
    return index;
  });
}

/** Ranges holding at most this many floats draw distinct fractional numbers by enumeration. */
const ENUMERATED_FLOATS = 2 ** 16;

/**
 * Draws `count` distinct numbers from `range`, which must hold at least `count` numbers.
 * Whole ranges, and fractional ranges of at most 2^16 floats, draw distinct positions among the
 * numbers of the range. Wider fractional ranges draw again on a repeat, which takes two equal
 * 53-bit draws: each attempt costs one draw.
 */
export function drawDistinctNumbers(
  source: IRandomSource,
  range: IPreparedRange,
  count: number,
): number[] {
  if (range.as === "whole" || range.size <= ENUMERATED_FLOATS) {
    return drawDistinctPositions(source, range.size, count).map(range.at);
  }
  // A Set compares with SameValueZero: 0 and -0 are the same number.
  const drawn = new Set<number>();
  while (drawn.size < count) drawn.add(range.sample(source));
  return [...drawn];
}
