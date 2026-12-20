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

/** Draws random bytes from a cryptographically secure source. */
export interface ISecureRandomByteGenerator {
  /** Returns `length` bytes drawn from a cryptographically secure source. */
  generateBytes(options: { length: number }): Uint8Array;
}

/**
 * A native cryptographically secure byte source, such as the `secureRandomness` of a native
 * `@solidora/cryptography` provider. Its deterministic counterpart returns declared bytes and
 * doesn't carry the mark, so it can't be passed where a secure source is required.
 */
export interface ISecureRandomSource extends ISecureRandomByteGenerator {
  /** `true`: marks a native secure source. Never set it on a source that isn't one. */
  readonly "solidora.secureSource": true;
}

/** Tells whether `value` is a native secure source: it carries the mark and can draw bytes. */
export function isSecureRandomSource(value: unknown): value is ISecureRandomSource {
  const source = value as Partial<ISecureRandomSource> | null | undefined;
  return source?.["solidora.secureSource"] === true && typeof source.generateBytes === "function";
}

/** How many words the secure source fetches per `generateBytes` call. */
const SECURE_POOL_WORDS = 256;
const SECURE_POOL_BYTES = SECURE_POOL_WORDS * 4;

/** 32-bit word from `Math.random`. */
export function mathRandomUint32(): number {
  return (Math.random() * TWO_POW_32) >>> 0;
}

/**
 * 32-bit word from `bytes`. Words come from a pool refilled by one `generateBytes` call every
 * 256 words: the call costs far more than the words it fills.
 * @throws {TypeError} If `generateBytes` returns anything other than the 1024 bytes asked for.
 */
export function secureUint32(bytes: ISecureRandomByteGenerator): () => number {
  const pool = new Uint32Array(SECURE_POOL_WORDS);
  const poolBytes = new Uint8Array(pool.buffer);
  let next = SECURE_POOL_WORDS;
  return () => {
    if (next === SECURE_POOL_WORDS) {
      const drawn = bytes.generateBytes({ length: SECURE_POOL_BYTES });
      if (drawn?.length !== SECURE_POOL_BYTES) {
        throw new TypeError(
          `The secure source must return a Uint8Array of the ${SECURE_POOL_BYTES} bytes asked for`,
        );
      }
      poolBytes.set(drawn);
      next = 0;
    }
    return pool[next++];
  };
}
