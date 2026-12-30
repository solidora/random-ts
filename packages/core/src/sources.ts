import type { IRandomByteGenerator, ISecureRandomByteGenerator } from "@solidora/core";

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

/** How many words the secure source fetches per `generateBytes` call. */
const SECURE_POOL_WORDS = 256;
const SECURE_POOL_BYTES = SECURE_POOL_WORDS * 4;
const EMPTY_POOL = new Uint32Array(0);

/** 32-bit word from `Math.random`. */
export function mathRandomUint32(): number {
  return (Math.random() * TWO_POW_32) >>> 0;
}

/**
 * 32-bit word from `bytes`. Words come from a pool refilled by one `generateBytes` call every
 * 256 words: the call costs far more than the words it fills.
 * @throws {TypeError} If `generateBytes` returns anything other than the 1024 bytes asked for.
 */
function secureUint32(bytes: ISecureRandomByteGenerator): () => number {
  // Allocated by the first draw: a buffer this large can take longer to reserve than the rest of
  // the provider takes to create.
  let pool = EMPTY_POOL;
  let next = SECURE_POOL_WORDS;
  return () => {
    if (next === SECURE_POOL_WORDS) {
      const drawn = bytes.generateBytes({ length: SECURE_POOL_BYTES });
      if (drawn?.length !== SECURE_POOL_BYTES) {
        throw new TypeError(
          `The secure source must return a Uint8Array of the ${SECURE_POOL_BYTES} bytes asked for`,
        );
      }
      if (pool === EMPTY_POOL) pool = new Uint32Array(SECURE_POOL_WORDS);
      new Uint8Array(pool.buffer).set(drawn);
      next = 0;
    }
    return pool[next++];
  };
}

/**
 * 32-bit word from the 4 bytes `bytes` returns for it, little-endian: no pooling, so a
 * deterministic byte source gives the same words whatever was drawn before.
 * @throws {TypeError} If `generateBytes` returns anything other than the 4 bytes asked for.
 */
export function exactUint32(bytes: IRandomByteGenerator): () => number {
  return () => {
    const drawn = bytes.generateBytes({ length: 4 });
    if (!(drawn instanceof Uint8Array) || drawn.length !== 4) {
      throw new TypeError("The byte source must return a Uint8Array of the 4 bytes asked for");
    }
    return (drawn[0] | (drawn[1] << 8) | (drawn[2] << 16) | (drawn[3] << 24)) >>> 0;
  };
}

/** 32-bit words from `crypto.getRandomValues`, or `undefined` where the runtime lacks it. */
export function webCryptoUint32(): (() => number) | undefined {
  const crypto = globalThis.crypto;
  if (typeof crypto?.getRandomValues !== "function") return undefined;
  return secureUint32({
    generateBytes: ({ length }) => crypto.getRandomValues(new Uint8Array(length)),
  });
}
