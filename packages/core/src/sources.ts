/** Where a provider takes its randomness from. */
export interface IRandomSource {
  /** Returns an integer from 0 to `below - 1`, `below` being a positive safe integer. */
  generateWhole(below: number): number;
  /** Returns a number from 0 (included) to 1 (excluded). */
  generateFractional(): number;
}

const TWO_POW_31 = 2 ** 31;
const TWO_POW_32 = 2 ** 32;
const TWO_POW_53 = 2 ** 53;

/** A source reading 32-bit unsigned integers from `next`. */
export function uint32Source(next: () => number): IRandomSource {
  // Rejection sampling: draws past the last multiple of `count` are discarded, so `% count`
  // never favors small values.
  const below = (limit: number, draw: () => number, count: number): number => {
    let value: number;
    do value = draw();
    while (value >= limit - (limit % count));
    return value % count;
  };
  const word53 = (): number => (next() >>> 11) * TWO_POW_32 + next();
  return {
    generateWhole: (belowValue) => {
      // Powers of two up to 2^32 divide 2^32: no draw is ever rejected, so skip the check.
      if (belowValue === TWO_POW_32) return next();
      if (belowValue <= TWO_POW_31 && (belowValue & (belowValue - 1)) === 0) {
        return next() & (belowValue - 1);
      }
      return belowValue <= TWO_POW_32
        ? below(TWO_POW_32, next, belowValue)
        : below(TWO_POW_53, word53, belowValue);
    },
    generateFractional: () => ((next() >>> 5) * 2 ** 26 + (next() >>> 6)) / TWO_POW_53,
  };
}

/** What a sequence does once each of its values was returned. */
export type SequenceEnd = "throw" | "cycle" | "repeatLast";

/** Options of a declared sequence. */
export interface ISequenceOptions {
  /**
   * What happens after the last value: `"throw"` (default) throws a `RangeError`, `"cycle"`
   * starts again from the first value, `"repeatLast"` returns the last value forever.
   */
  readonly whenExhausted?: SequenceEnd;
}

/**
 * Returns `values` one call at a time, then ends as `whenExhausted` says.
 * @throws {RangeError} On a call past the last value when `whenExhausted` is `"throw"`.
 */
export function sequence<T>(
  values: readonly T[],
  whenExhausted: SequenceEnd,
  what: string,
): () => T {
  let index = 0;
  return () => {
    if (index < values.length) return values[index++];
    if (whenExhausted === "cycle") {
      index = 1;
      return values[0];
    }
    if (whenExhausted === "repeatLast") return values[values.length - 1];
    throw new RangeError(
      `The ${what} sequence has no value left after ${values.length} calls; pass { whenExhausted: "cycle" } or { whenExhausted: "repeatLast" } to keep going`,
    );
  };
}

/** How many words the system source fetches per `crypto.getRandomValues` call. */
const SYSTEM_POOL_WORDS = 256;

/**
 * 32-bit word from `crypto.getRandomValues` when the runtime has it, else from `Math.random`.
 * Words come from a pool refilled by one call every 256 words: the call costs far more than
 * the words it fills.
 */
export function systemUint32(): () => number {
  const crypto = globalThis.crypto;
  if (typeof crypto?.getRandomValues === "function") {
    const pool = new Uint32Array(SYSTEM_POOL_WORDS);
    let next = SYSTEM_POOL_WORDS;
    return () => {
      if (next === SYSTEM_POOL_WORDS) {
        crypto.getRandomValues(pool);
        next = 0;
      }
      return pool[next++];
    };
  }
  return () => Math.floor(Math.random() * TWO_POW_32);
}
