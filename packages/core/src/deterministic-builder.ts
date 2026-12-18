import { sfc32PseudoRandomAlgorithm, seedToUint32 } from "./pseudo-random-algorithms.ts";
import { RandomProvider, seeded } from "./random-provider.ts";
import {
  deterministicEventDecider,
  deterministicGenerator,
  deterministicManyGenerator,
  deterministicManyPicker,
  deterministicPicker,
  deterministicShuffler,
} from "./deterministic-roles.ts";
import { sequence, uint32Source } from "./sources.ts";
import type { ISequenceOptions, SequenceEnd } from "./sources.ts";
import type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IPseudoRandomAlgorithm,
  ISeededRandomProvider,
  IRandomShuffler,
} from "./types.ts";
import { assertArray, assertCount } from "./validation.ts";

/** Builds a seeded random provider. */
export interface ISeededRandomProviderBuilder {
  /**
   * Sets the seed, `0` by default.
   * @throws {RangeError} If a number seed is not a safe integer.
   */
  withSeed(seed: number | string): ISeededRandomProviderBuilder;
  /** Sets the algorithm, `sfc32` by default. */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): ISeededRandomProviderBuilder;
  /** Builds the random provider. */
  create(): ISeededRandomProvider;
}

/**
 * Declares the roles of an arranged random provider, from the values you give. A
 * `withFixed<Role>()` method returns its value on every call. A `with<Role>Sequence()` method
 * returns its values in order, then throws a `RangeError` unless `whenExhausted` says to `"cycle"` or
 * `"repeatLast"`. Fixed and sequenced roles mix freely, and the last call for a role wins.
 * Each call checks its value against its arguments, and throws a `RangeError` if the system
 * provider could not return it.
 */
export interface IArrangedRandomProviderBuilder<TRoles = unknown> {
  /** Declares `generate()`: the number must lie in the call's range. */
  withFixedGeneratedValue(
    value: number,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /** Declares `generate()`: each number must lie in the range of the call that returns it. */
  withGeneratedValueSequence(
    values: readonly number[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /**
   * Declares `generateMany()`: the list must hold `count` numbers, each in the call's range,
   * all different when `distinct` is `true`.
   */
  withFixedManyGeneratedValues(
    values: readonly number[],
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomManyNumberGenerator>;
  /**
   * Declares `generateMany()`, one list per call: each list must hold `count` numbers in the
   * range of its call, all different when `distinct` is `true`.
   */
  withManyGeneratedValuesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomManyNumberGenerator>;
  /** Declares `pick()`: the index must exist in `from`, with chances above 0 if weighted. */
  withFixedPickedIndex(
    index: number,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomPicker>;
  /** Declares `pick()`: each index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndexSequence(
    indexes: readonly number[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomPicker>;
  /**
   * Declares `pickMany()` with indexes into `from`: `count` of them, each with chances above 0
   * if weighted, all different when `distinct` is `true`.
   */
  withFixedManyPickedIndexes(
    indexes: readonly number[],
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomManyPicker>;
  /**
   * Declares `pickMany()`, one list of indexes into `from` per call: `count` of them, each with
   * chances above 0 if weighted, all different when `distinct` is `true`.
   */
  withManyPickedIndexesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomManyPicker>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withFixedHappensOutcome(
    outcome: boolean,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensOutcomeSequence(
    outcomes: readonly boolean[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /**
   * Declares `shuffle()` and `toShuffled()` with the source index of each item, e.g. `[2, 0, 1]`.
   * The order must have as many indexes as `from` has items.
   */
  withFixedShuffleOrder(
    order: readonly number[],
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomShuffler>;
  /**
   * Declares `shuffle()` and `toShuffled()`, which take turns on the same orders. Each order
   * lists the source index of each item, e.g. `[2, 0, 1]`, and must match the length of `from`.
   */
  withShuffleOrderSequence(
    orders: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IConfiguredArrangedRandomProviderBuilder<TRoles & IRandomShuffler>;
}

/** An arranged builder with at least one role, ready to build. */
export interface IConfiguredArrangedRandomProviderBuilder<
  TRoles,
> extends IArrangedRandomProviderBuilder<TRoles> {
  /**
   * Builds a provider with exactly the declared roles.
   * @throws {TypeError | RangeError} If a declared value is invalid.
   */
  create(): TRoles;
}

/** Chooses how a deterministic random provider draws its values. */
export interface IDeterministicRandomProviderBuilder {
  /** Returns the values you declare, fixed or in sequence. */
  asArranged(): IArrangedRandomProviderBuilder;
  /** Draws from a seeded algorithm: the same seed gives the same values. */
  asSeeded(): ISeededRandomProviderBuilder;
}

const sequenceEnds: readonly SequenceEnd[] = ["throw", "cycle", "repeatLast"];

/** The name of each role, as errors spell it. */
const roleNames = {
  numbers: "generated value",
  numberLists: "many generated values",
  indexes: "picked index",
  indexLists: "many picked indexes",
  outcomes: "happens outcome",
  orders: "shuffle order",
} as const;

function assertNumberList(list: readonly number[]): void {
  if (!Array.isArray(list)) throw new TypeError("A declared list must be an array");
  list.forEach(assertGeneratable);
}

function assertIndex(index: number): void {
  assertCount("index", index, 0);
}

function assertIndexList(list: readonly number[]): void {
  if (!Array.isArray(list)) throw new TypeError("A declared list must be an array");
  list.forEach(assertIndex);
}

/** Copies a list of lists, so later changes to the caller's arrays do not leak in. */
function copyLists(lists: readonly (readonly number[])[]): readonly (readonly number[])[] {
  return lists.map((list) => (Array.isArray(list) ? [...list] : list));
}

function assertPermutation(order: readonly number[]): void {
  assertArray(order);
  const sorted = [...order].sort((a, b) => a - b);
  if (!sorted.every((index, position) => index === position)) {
    throw new RangeError(`[${order.join(", ")}] is not an order of the indexes from 0`);
  }
}

function assertGeneratable(value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`The declared value ${String(value)} cannot be generated`);
  }
}

function assertOutcome(outcome: boolean): void {
  if (typeof outcome !== "boolean") throw new TypeError("Outcomes must be booleans");
}

/** The declared values of one role, and what happens after the last one. */
interface IDeclared<T> {
  readonly values: readonly T[];
  readonly whenExhausted: SequenceEnd;
}

const fixedValue = <T>(value: T): IDeclared<T> => ({
  values: [value],
  whenExhausted: "repeatLast",
});

/** @throws {TypeError} If `whenExhausted` is not a sequence end. */
function readSequenceEnd(what: string, options: ISequenceOptions | undefined): SequenceEnd {
  const whenExhausted = options?.whenExhausted ?? "throw";
  if (!sequenceEnds.includes(whenExhausted)) {
    throw new TypeError(
      `The ${what} sequence option whenExhausted must be "throw", "cycle" or "repeatLast", not ${String(whenExhausted)}`,
    );
  }
  return whenExhausted;
}

/**
 * @throws {TypeError} If `whenExhausted` is not a sequence end.
 * @throws {RangeError} If the sequence is empty and does not end with `"throw"`.
 */
function sequenceOf<T>(
  what: string,
  values: readonly T[],
  options: ISequenceOptions | undefined,
): IDeclared<T> {
  const whenExhausted = readSequenceEnd(what, options);
  if (values.length === 0 && whenExhausted !== "throw") {
    throw new RangeError(`An empty ${what} sequence can't use whenExhausted "${whenExhausted}"`);
  }
  return { values, whenExhausted };
}

/** Builds a role from its validated sequence, or nothing when the role was not declared. */
function role<T, R>(
  what: string,
  declared: IDeclared<T> | undefined,
  check: (value: T) => void,
  build: (next: () => T) => R,
): R | undefined {
  if (declared === undefined) return undefined;
  const { values, whenExhausted } = declared;
  values.forEach(check);
  return build(sequence(values, whenExhausted, what));
}

/** Holds each role's declared values, then builds a provider with exactly those roles. */
class ArrangedRandomProviderBuilder {
  #numbers: IDeclared<number> | undefined;
  #numberLists: IDeclared<readonly number[]> | undefined;
  #indexes: IDeclared<number> | undefined;
  #indexLists: IDeclared<readonly number[]> | undefined;
  #outcomes: IDeclared<boolean> | undefined;
  #orders: IDeclared<readonly number[]> | undefined;

  withFixedGeneratedValue(value: number): this {
    this.#numbers = fixedValue(value);
    return this;
  }

  withGeneratedValueSequence(values: readonly number[], options?: ISequenceOptions): this {
    this.#numbers = sequenceOf(roleNames.numbers, [...values], options);
    return this;
  }

  withFixedManyGeneratedValues(values: readonly number[]): this {
    this.#numberLists = fixedValue(copyLists([values])[0]);
    return this;
  }

  withManyGeneratedValuesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#numberLists = sequenceOf(roleNames.numberLists, copyLists(lists), options);
    return this;
  }

  withFixedPickedIndex(index: number): this {
    this.#indexes = fixedValue(index);
    return this;
  }

  withPickedIndexSequence(indexes: readonly number[], options?: ISequenceOptions): this {
    this.#indexes = sequenceOf(roleNames.indexes, [...indexes], options);
    return this;
  }

  withFixedManyPickedIndexes(indexes: readonly number[]): this {
    this.#indexLists = fixedValue(copyLists([indexes])[0]);
    return this;
  }

  withManyPickedIndexesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#indexLists = sequenceOf(roleNames.indexLists, copyLists(lists), options);
    return this;
  }

  withFixedHappensOutcome(outcome: boolean): this {
    this.#outcomes = fixedValue(outcome);
    return this;
  }

  withHappensOutcomeSequence(outcomes: readonly boolean[], options?: ISequenceOptions): this {
    this.#outcomes = sequenceOf(roleNames.outcomes, [...outcomes], options);
    return this;
  }

  withFixedShuffleOrder(order: readonly number[]): this {
    this.#orders = fixedValue(order);
    return this;
  }

  withShuffleOrderSequence(
    orders: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#orders = sequenceOf(roleNames.orders, [...orders], options);
    return this;
  }

  create(): object {
    const roles = [
      role(roleNames.numbers, this.#numbers, assertGeneratable, deterministicGenerator),
      role(roleNames.numberLists, this.#numberLists, assertNumberList, deterministicManyGenerator),
      role(roleNames.indexes, this.#indexes, assertIndex, deterministicPicker),
      role(roleNames.indexLists, this.#indexLists, assertIndexList, deterministicManyPicker),
      role(roleNames.outcomes, this.#outcomes, assertOutcome, deterministicEventDecider),
      role(roleNames.orders, this.#orders, assertPermutation, deterministicShuffler),
    ].filter((built) => built !== undefined);
    if (roles.length === 0) throw new TypeError("Declare at least one role before `create()`");
    return Object.assign({}, ...roles) as object;
  }
}

class SeededRandomProviderBuilder implements ISeededRandomProviderBuilder {
  #seed: number | string = 0;
  #algorithm: IPseudoRandomAlgorithm = sfc32PseudoRandomAlgorithm;

  withSeed(seed: number | string): this {
    seedToUint32(seed);
    this.#seed = seed;
    return this;
  }

  withAlgorithm(algorithm: IPseudoRandomAlgorithm): this {
    this.#algorithm = algorithm;
    return this;
  }

  create(): ISeededRandomProvider {
    const words = this.#algorithm.create(seedToUint32(this.#seed));
    return seeded(new RandomProvider(uint32Source(words)), this.#seed, this.#algorithm);
  }
}

class DeterministicRandomProviderBuilder {
  asArranged(): ArrangedRandomProviderBuilder {
    return new ArrangedRandomProviderBuilder();
  }

  asSeeded(): SeededRandomProviderBuilder {
    return new SeededRandomProviderBuilder();
  }
}

/** Starts building a deterministic random provider: arranged or seeded. */
export function createDeterministicRandomProvider(): IDeterministicRandomProviderBuilder {
  return new DeterministicRandomProviderBuilder() as unknown as IDeterministicRandomProviderBuilder;
}
