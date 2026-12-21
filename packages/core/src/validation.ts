import type { IRandomSource } from "./sources.ts";
import type { IWeightedChoice, Likelihood, RandomContract } from "./types.ts";

/** @throws {RangeError} If `value` is not a safe integer of at least `min`. */
export function assertCount(name: string, value: unknown, min: number): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < min) {
    throw new RangeError(`\`${name}\` must be an integer of at least ${min}, got ${String(value)}`);
  }
}

/** @throws {TypeError} If `from` is not an array. */
export function assertArray(from: unknown): asserts from is unknown[] {
  if (!Array.isArray(from)) throw new TypeError("`from` must be an array");
}

function isWeighted(item: unknown): boolean {
  return typeof item === "object" && item !== null && "chances" in item;
}

/** What `pick` chooses among. */
export interface IChoices<T> {
  /** The values, in order. */
  readonly values: readonly T[];
  /** Each value's chances, or `undefined` when they all have the same. */
  readonly chances: readonly number[] | undefined;
}

/**
 * Reads plain or weighted choices. A single item with `chances` makes the whole array
 * weighted, as the types already do.
 * @throws {TypeError | RangeError} If `from` is not a non-empty array of valid choices.
 */
export function readChoices<T>(from: readonly (T | IWeightedChoice<T>)[]): IChoices<T> {
  assertArray(from);
  if (from.length === 0) throw new RangeError("Cannot pick from an empty array");
  if (!from.some(isWeighted)) return { values: from as readonly T[], chances: undefined };

  let total = 0;
  for (const choice of from) {
    if (!isWeighted(choice)) throw new TypeError("Every weighted choice needs `chances`");
    assertCount("chances", (choice as IWeightedChoice<T>).chances, 0);
    total += (choice as IWeightedChoice<T>).chances;
  }
  assertCount("total chances", total, 1);
  const choices = from as readonly IWeightedChoice<T>[];
  return {
    values: choices.map(({ value }) => value),
    chances: choices.map(({ chances }) => chances),
  };
}

/** A validated likelihood. */
export interface ILikelihood {
  /** `true` when the event can never happen. */
  readonly impossible: boolean;
  /** `true` when the event always happens. */
  readonly certain: boolean;
  /** Draws whether the event happens. */
  readonly decide: (source: IRandomSource) => boolean;
}

/** @throws {TypeError | RangeError} If the likelihood is malformed or out of bounds. */
export function readLikelihood(likelihood: Likelihood): ILikelihood {
  const { chances, outOf, probability } = likelihood as Partial<Record<string, unknown>>;
  if (probability === undefined) return readChances(chances, outOf);
  if (chances !== undefined || outOf !== undefined) {
    throw new TypeError("`happens` takes `chances` and `outOf`, or `probability`, not both");
  }
  return readProbability(probability);
}

function readChances(chances: unknown, outOf: unknown): ILikelihood {
  if (chances === undefined || outOf === undefined) {
    throw new TypeError("`happens` needs either `chances` and `outOf`, or `probability`");
  }
  assertCount("outOf", outOf, 1);
  assertCount("chances", chances, 0);
  if (chances > outOf) throw new RangeError("`chances` cannot exceed `outOf`");
  return {
    impossible: chances === 0,
    certain: chances === outOf,
    decide: (source) => source.generateWhole(outOf) < chances,
  };
}

function readProbability(probability: unknown): ILikelihood {
  if (typeof probability !== "number") throw new TypeError("`probability` must be a number");
  if (!(probability >= 0 && probability <= 1)) {
    throw new RangeError(`\`probability\` must be from 0 to 1, got ${probability}`);
  }
  return {
    impossible: probability === 0,
    certain: probability === 1,
    decide: (source) => source.generateFractional() < probability,
  };
}

/** How many values a `generateMany` or `pickMany` call asks for. */
export interface IManyRequest {
  readonly count: number;
  readonly distinct: boolean;
}

/**
 * Reads `count` and `distinct` from the options of `generateMany` or `pickMany`.
 * @throws {TypeError} If `count` is missing or `distinct` is not a boolean.
 * @throws {RangeError} If `count` is not a safe integer of at least 0.
 */
export function readMany(options: unknown): IManyRequest {
  if (typeof options !== "object" || options === null) {
    throw new TypeError("The options must be an object");
  }
  const { count, distinct = false } = options as Partial<Record<string, unknown>>;
  if (count === undefined) throw new TypeError("`count` is required");
  assertCount("count", count, 0);
  if (typeof distinct !== "boolean") throw new TypeError("`distinct` must be a boolean");
  return { count, distinct };
}

/**
 * @throws {RangeError} If `distinct` asks for more values than `available`.
 */
export function assertEnough(request: IManyRequest, available: number, what: string): void {
  if (request.distinct && request.count > available) {
    throw new RangeError(`Cannot draw ${request.count} distinct values from ${available} ${what}`);
  }
}

/** @throws {TypeError} If `contract` is not one `conformTo()` takes. */
export function assertContract(contract: unknown): asserts contract is RandomContract {
  if (contract !== "secure") {
    const shown = typeof contract === "string" ? `"${contract}"` : String(contract);
    throw new TypeError(`conformTo() takes "secure", not ${shown}`);
  }
}

/**
 * @throws {TypeError} If a mode's function returned something other than the options it was given.
 */
export function assertReturnsOptions(
  mode: string,
  returned: unknown,
  options: object,
  example: string,
): void {
  if (returned !== options) {
    throw new TypeError(
      `${mode}() needs its function to return what it was given, e.g. ${example}`,
    );
  }
}
