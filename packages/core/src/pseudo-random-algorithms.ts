import type { IPseudoRandomAlgorithm } from "./types.ts";

// The outputs of these functions are a public contract:
// a seed must give the same values in every release.

/** Expands one 32-bit seed into well-mixed 32-bit words. */
function generateWithSplitmix32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let z = Math.imul(state ^ (state >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** Small Fast Counting generator (Chris Doty-Humphrey), 128-bit state. The default algorithm. */
export const sfc32PseudoRandomAlgorithm: IPseudoRandomAlgorithm = {
  name: "sfc32",
  create(seed) {
    const generate = generateWithSplitmix32(seed);
    let a = generate();
    let b = generate();
    let c = generate();
    let d = 1;
    return () => {
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (((c << 21) | (c >>> 11)) + t) | 0;
      return t >>> 0;
    };
  },
};

/** Mulberry32 (Tommy Ettinger), 32-bit state: smaller and faster, with a shorter period. */
export const mulberry32PseudoRandomAlgorithm: IPseudoRandomAlgorithm = {
  name: "mulberry32",
  create(seed) {
    let a = generateWithSplitmix32(seed)();
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
  },
};

/**
 * Turns a seed into 32 bits. Safe integers keep their low 32 bits, mixed with the high ones;
 * strings are hashed with FNV-1a over their UTF-16 code units.
 * @throws {RangeError} If a number seed is not a safe integer.
 * @throws {TypeError} If the seed is neither a number nor a string.
 */
export function seedToUint32(seed: number | string): number {
  if (typeof seed === "string") {
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
      hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193);
    }
    return hash >>> 0;
  }
  if (typeof seed !== "number") {
    throw new TypeError("The seed must be a number or a string");
  }
  if (!Number.isSafeInteger(seed)) {
    throw new RangeError(`The seed must be a safe integer, got ${seed}`);
  }
  return ((seed >>> 0) ^ Math.imul(Math.floor(seed / 2 ** 32), 0x9e3779b9)) >>> 0;
}
