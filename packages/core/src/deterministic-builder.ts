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
import { uint32Source } from "./sources.ts";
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
 * Declares the roles of a fixed random provider: each role returns its value on every call.
 * Each call checks the value against its arguments, and throws a `RangeError` if the system
 * provider could not return it.
 */
export interface IFixedRandomProviderBuilder<TRoles = unknown> {
  /** Declares `generate()`: the number must lie in the call's range. */
  withGeneratedValue(
    value: number,
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /**
   * Declares `generateMany()`: the list must hold `count` numbers, each in the call's range,
   * all different when `distinct` is `true`.
   */
  withManyGeneratedValues(
    values: readonly number[],
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomManyNumberGenerator>;
  /** Declares `pick()`: the index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndex(index: number): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomPicker>;
  /**
   * Declares `pickMany()` with indexes into `from`: `count` of them, each with chances above 0
   * if weighted, all different when `distinct` is `true`.
   */
  withManyPickedIndexes(
    indexes: readonly number[],
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomManyPicker>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensBeing(
    outcome: boolean,
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /**
   * Declares `shuffle()` and `toShuffled()` with the source index of each item, e.g. `[2, 0, 1]`.
   * The order must have as many indexes as `from` has items.
   */
  withShuffleOrder(
    order: readonly number[],
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomShuffler>;
}

/** A fixed builder with at least one role, ready to build. */
export interface IConfiguredFixedRandomProviderBuilder<
  TRoles,
> extends IFixedRandomProviderBuilder<TRoles> {
  /**
   * Builds a provider with exactly the declared roles.
   * @throws {TypeError | RangeError} If a declared value is invalid.
   */
  create(): TRoles;
}

/**
 * Declares the roles of a sequential random provider: each role returns its values in order,
 * then repeats the last one. Each call checks the value against its arguments, and throws a
 * `RangeError` if the system provider could not return it.
 */
export interface ISequentialRandomProviderBuilder<TRoles = unknown> {
  /** Declares `generate()`: each number must lie in the range of the call that returns it. */
  withGeneratedValues(
    values: readonly number[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /**
   * Declares `generateMany()`, one list per call: each list must hold `count` numbers in the
   * range of its call, all different when `distinct` is `true`.
   */
  withManyGeneratedValueLists(
    lists: readonly (readonly number[])[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomManyNumberGenerator>;
  /** Declares `pick()`: each index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndexes(
    indexes: readonly number[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomPicker>;
  /**
   * Declares `pickMany()`, one list of indexes into `from` per call: `count` of them, each with
   * chances above 0 if weighted, all different when `distinct` is `true`.
   */
  withManyPickedIndexLists(
    lists: readonly (readonly number[])[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomManyPicker>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensBeing(
    outcomes: readonly boolean[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /**
   * Declares `shuffle()` and `toShuffled()`, which take turns on the same orders. Each order
   * lists the source index of each item, e.g. `[2, 0, 1]`, and must match the length of `from`.
   */
  withShuffleOrders(
    orders: readonly (readonly number[])[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomShuffler>;
}

/** A sequential builder with at least one role, ready to build. */
export interface IConfiguredSequentialRandomProviderBuilder<
  TRoles,
> extends ISequentialRandomProviderBuilder<TRoles> {
  /**
   * Builds a provider with exactly the declared roles.
   * @throws {TypeError | RangeError} If a declared value is invalid, or a list is empty.
   */
  create(): TRoles;
}

/** Chooses how a deterministic random provider draws its values. */
export interface IDeterministicRandomProviderBuilder {
  /** Returns the same declared value on every call. */
  asFixed(): IFixedRandomProviderBuilder;
  /** Returns declared values in order, then repeats the last one. */
  asSequential(): ISequentialRandomProviderBuilder;
  /** Draws from a seeded algorithm: the same seed gives the same values. */
  asSeeded(): ISeededRandomProviderBuilder;
}

/** Validates each declared value of a role. */
function checked<T>(name: string, values: readonly T[], check: (value: T) => void): readonly T[] {
  if (values.length === 0) throw new RangeError(`\`${name}\` needs at least one value`);
  values.forEach(check);
  return values;
}

function assertNumberList(list: readonly number[]): void {
  if (!Array.isArray(list)) throw new TypeError("A declared list must be an array");
  for (const value of list) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new RangeError(`The declared value ${String(value)} cannot be generated`);
    }
  }
}

function assertIndexList(list: readonly number[]): void {
  if (!Array.isArray(list)) throw new TypeError("A declared list must be an array");
  for (const index of list) assertCount("index", index, 0);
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

/** Builds a role from its declared values, or nothing when the role was not declared. */
function role<T, R>(declared: T | undefined, build: (declared: T) => R): R | undefined {
  return declared === undefined ? undefined : build(declared);
}

/** Holds each role's declared values, then builds a provider with exactly those roles. */
class DeclaredRandomProviderBuilder {
  protected numbers: readonly number[] | undefined;
  protected numberLists: readonly (readonly number[])[] | undefined;
  protected indexes: readonly number[] | undefined;
  protected indexLists: readonly (readonly number[])[] | undefined;
  protected outcomes: readonly boolean[] | undefined;
  protected orders: readonly (readonly number[])[] | undefined;

  create(): object {
    const roles = [
      role(this.numbers, (values) =>
        deterministicGenerator(checked("generated values", values, assertGeneratable)),
      ),
      role(this.numberLists, (lists) =>
        deterministicManyGenerator(checked("generated value lists", lists, assertNumberList)),
      ),
      role(this.indexes, (indexes) =>
        deterministicPicker(checked("picked indexes", indexes, (i) => assertCount("index", i, 0))),
      ),
      role(this.indexLists, (lists) =>
        deterministicManyPicker(checked("picked index lists", lists, assertIndexList)),
      ),
      role(this.outcomes, (outcomes) =>
        deterministicEventDecider(checked("outcomes", outcomes, assertOutcome)),
      ),
      role(this.orders, (orders) =>
        deterministicShuffler(checked("shuffle orders", orders, assertPermutation)),
      ),
    ].filter((built) => built !== undefined);
    if (roles.length === 0) throw new TypeError("Declare at least one role before `create()`");
    return Object.assign({}, ...roles) as object;
  }
}

class FixedRandomProviderBuilder extends DeclaredRandomProviderBuilder {
  withGeneratedValue(value: number): this {
    this.numbers = [value];
    return this;
  }

  withManyGeneratedValues(values: readonly number[]): this {
    this.numberLists = copyLists([values]);
    return this;
  }

  withPickedIndex(index: number): this {
    this.indexes = [index];
    return this;
  }

  withManyPickedIndexes(indexes: readonly number[]): this {
    this.indexLists = copyLists([indexes]);
    return this;
  }

  withHappensBeing(outcome: boolean): this {
    this.outcomes = [outcome];
    return this;
  }

  withShuffleOrder(order: readonly number[]): this {
    this.orders = [order];
    return this;
  }
}

class SequentialRandomProviderBuilder extends DeclaredRandomProviderBuilder {
  withGeneratedValues(values: readonly number[]): this {
    this.numbers = [...values];
    return this;
  }

  withManyGeneratedValueLists(lists: readonly (readonly number[])[]): this {
    this.numberLists = copyLists(lists);
    return this;
  }

  withPickedIndexes(indexes: readonly number[]): this {
    this.indexes = [...indexes];
    return this;
  }

  withManyPickedIndexLists(lists: readonly (readonly number[])[]): this {
    this.indexLists = copyLists(lists);
    return this;
  }

  withHappensBeing(outcomes: readonly boolean[]): this {
    this.outcomes = [...outcomes];
    return this;
  }

  withShuffleOrders(orders: readonly (readonly number[])[]): this {
    this.orders = [...orders];
    return this;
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
  asFixed(): FixedRandomProviderBuilder {
    return new FixedRandomProviderBuilder();
  }

  asSequential(): SequentialRandomProviderBuilder {
    return new SequentialRandomProviderBuilder();
  }

  asSeeded(): SeededRandomProviderBuilder {
    return new SeededRandomProviderBuilder();
  }
}

/** Starts building a deterministic random provider: fixed, sequential or seeded. */
export function createDeterministicRandomProvider(): IDeterministicRandomProviderBuilder {
  return new DeterministicRandomProviderBuilder() as unknown as IDeterministicRandomProviderBuilder;
}
