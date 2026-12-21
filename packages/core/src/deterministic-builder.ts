import { createSequenceReader, declareSequence } from "@solidora/core";
import type { ISequenceDeclaration, ISequenceOptions, ISequenceReader } from "@solidora/core";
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

declare const seedSet: unique symbol;
declare const declaredRoles: unique symbol;

/**
 * Configures `asDrivenBy()`: `withSeed()` is required, `withAlgorithm()` optional, in any order.
 * `TSeeded` turns `true` once the seed is set: only then may the configuration end.
 */
export interface IDrivenRandomOptions<TSeeded extends boolean = false> {
  /** Type-only mark: never set at runtime. */
  readonly [seedSet]?: TSeeded;
  /**
   * Sets the seed every value derives from: a safe integer or a string.
   * @throws {TypeError} If the seed is not a number or a string.
   * @throws {RangeError} If a number seed is not a safe integer.
   */
  withSeed(seed: number | string): IDrivenRandomOptions<true>;
  /** Sets the pseudorandom algorithm, `sfc32PseudoRandomAlgorithm` by default. */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): IDrivenRandomOptions<TSeeded>;
}

/** Builds a random provider whose values derive from a seed. */
export interface IDrivenRandomProviderBuilder {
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
export interface IArrangedRandomOptions<TRoles = unknown> {
  /** Type-only mark of the declared roles: never set at runtime. */
  readonly [declaredRoles]?: TRoles;
  /** Declares `generate()`: the number must lie in the call's range. */
  withFixedGeneratedValue(value: number): IArrangedRandomOptions<TRoles & IRandomNumberGenerator>;
  /** Declares `generate()`: each number must lie in the range of the call that returns it. */
  withGeneratedValueSequence(
    values: readonly number[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomNumberGenerator>;
  /**
   * Declares `generateMany()`: the list must hold `count` numbers, each in the call's range,
   * all different when `distinct` is `true`.
   */
  withFixedManyGeneratedValues(
    values: readonly number[],
  ): IArrangedRandomOptions<TRoles & IRandomManyNumberGenerator>;
  /**
   * Declares `generateMany()`, one list per call: each list must hold `count` numbers in the
   * range of its call, all different when `distinct` is `true`.
   */
  withManyGeneratedValuesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomManyNumberGenerator>;
  /** Declares `pick()`: the index must exist in `from`, with chances above 0 if weighted. */
  withFixedPickedIndex(index: number): IArrangedRandomOptions<TRoles & IRandomPicker>;
  /** Declares `pick()`: each index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndexSequence(
    indexes: readonly number[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomPicker>;
  /**
   * Declares `pickMany()` with indexes into `from`: `count` of them, each with chances above 0
   * if weighted, all different when `distinct` is `true`.
   */
  withFixedManyPickedIndexes(
    indexes: readonly number[],
  ): IArrangedRandomOptions<TRoles & IRandomManyPicker>;
  /**
   * Declares `pickMany()`, one list of indexes into `from` per call: `count` of them, each with
   * chances above 0 if weighted, all different when `distinct` is `true`.
   */
  withManyPickedIndexesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomManyPicker>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withFixedHappensOutcome(outcome: boolean): IArrangedRandomOptions<TRoles & IRandomEventDecider>;
  /** Declares `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensOutcomeSequence(
    outcomes: readonly boolean[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomEventDecider>;
  /**
   * Declares `shuffle()` and `toShuffled()` with the source index of each item, e.g. `[2, 0, 1]`.
   * The order must have as many indexes as `from` has items.
   */
  withFixedShuffleOrder(order: readonly number[]): IArrangedRandomOptions<TRoles & IRandomShuffler>;
  /**
   * Declares `shuffle()` and `toShuffled()`, which take turns on the same orders. Each order
   * lists the source index of each item, e.g. `[2, 0, 1]`, and must match the length of `from`.
   */
  withShuffleOrderSequence(
    orders: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): IArrangedRandomOptions<TRoles & IRandomShuffler>;
}

/** Builds an arranged random provider. */
export interface IArrangedRandomProviderBuilder<TRoles> {
  /**
   * Builds a provider with exactly the declared roles.
   * @throws {TypeError | RangeError} If a declared value is invalid.
   */
  create(): TRoles;
}

/** Chooses how a deterministic random provider draws its values. */
export interface IDeterministicRandomProviderBuilder {
  /**
   * Returns the values `arrange` declares, fixed or in sequence, e.g.
   * `(arrange) => arrange.withFixedPickedIndex(2)`. Declare at least one role.
   * @throws {TypeError} If `arrange` is not a function, or declares no role.
   */
  asArranged<TRoles extends object>(
    arrange: (arrange: IArrangedRandomOptions) => IArrangedRandomOptions<TRoles>,
  ): IArrangedRandomProviderBuilder<TRoles>;
  /**
   * Derives every value from a seeded pseudorandom algorithm, e.g.
   * `(drive) => drive.withSeed(42)`: the same seed and algorithm give the same values on every
   * runtime.
   * @throws {TypeError} If `drive` is not a function, or sets no seed.
   */
  asDrivenBy(
    drive: (drive: IDrivenRandomOptions) => IDrivenRandomOptions<true>,
  ): IDrivenRandomProviderBuilder;
}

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

/** A fixed value: one value, returned on every call. */
const fixedValue = <T>(roleName: string, value: T): ISequenceDeclaration<T> =>
  declareSequence(roleName, [value], { whenExhausted: "repeatLast" });

/** Builds a role from its declared sequence, or nothing when the role was not declared. */
function role<T, R>(
  roleName: string,
  declared: ISequenceDeclaration<T> | undefined,
  check: (value: T) => void,
  build: (reader: ISequenceReader<T>) => R,
): R | undefined {
  if (declared === undefined) return undefined;
  declared.values.forEach(check);
  return build(createSequenceReader(roleName, declared));
}

/** Holds each role's declared values. */
class ArrangedRandomOptions {
  #numbers: ISequenceDeclaration<number> | undefined;
  #numberLists: ISequenceDeclaration<readonly number[]> | undefined;
  #indexes: ISequenceDeclaration<number> | undefined;
  #indexLists: ISequenceDeclaration<readonly number[]> | undefined;
  #outcomes: ISequenceDeclaration<boolean> | undefined;
  #orders: ISequenceDeclaration<readonly number[]> | undefined;

  withFixedGeneratedValue(value: number): this {
    this.#numbers = fixedValue(roleNames.numbers, value);
    return this;
  }

  withGeneratedValueSequence(values: readonly number[], options?: ISequenceOptions): this {
    this.#numbers = declareSequence(roleNames.numbers, values, options);
    return this;
  }

  withFixedManyGeneratedValues(values: readonly number[]): this {
    this.#numberLists = fixedValue(roleNames.numberLists, copyLists([values])[0]);
    return this;
  }

  withManyGeneratedValuesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#numberLists = declareSequence(roleNames.numberLists, copyLists(lists), options);
    return this;
  }

  withFixedPickedIndex(index: number): this {
    this.#indexes = fixedValue(roleNames.indexes, index);
    return this;
  }

  withPickedIndexSequence(indexes: readonly number[], options?: ISequenceOptions): this {
    this.#indexes = declareSequence(roleNames.indexes, indexes, options);
    return this;
  }

  withFixedManyPickedIndexes(indexes: readonly number[]): this {
    this.#indexLists = fixedValue(roleNames.indexLists, copyLists([indexes])[0]);
    return this;
  }

  withManyPickedIndexesSequence(
    lists: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#indexLists = declareSequence(roleNames.indexLists, copyLists(lists), options);
    return this;
  }

  withFixedHappensOutcome(outcome: boolean): this {
    this.#outcomes = fixedValue(roleNames.outcomes, outcome);
    return this;
  }

  withHappensOutcomeSequence(outcomes: readonly boolean[], options?: ISequenceOptions): this {
    this.#outcomes = declareSequence(roleNames.outcomes, outcomes, options);
    return this;
  }

  withFixedShuffleOrder(order: readonly number[]): this {
    this.#orders = fixedValue(roleNames.orders, order);
    return this;
  }

  withShuffleOrderSequence(
    orders: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#orders = declareSequence(roleNames.orders, orders, options);
    return this;
  }

  /** Builds a provider from the roles declared so far: later declarations don't change it. */
  creator(): () => object {
    const numbers = this.#numbers;
    const numberLists = this.#numberLists;
    const indexes = this.#indexes;
    const indexLists = this.#indexLists;
    const outcomes = this.#outcomes;
    const orders = this.#orders;
    if (![numbers, numberLists, indexes, indexLists, outcomes, orders].some(Boolean)) {
      throw new TypeError(
        "asArranged() needs at least one role, e.g. (arrange) => arrange.withFixedPickedIndex(0)",
      );
    }
    return () =>
      Object.assign(
        {},
        role(roleNames.numbers, numbers, assertGeneratable, deterministicGenerator),
        role(roleNames.numberLists, numberLists, assertNumberList, deterministicManyGenerator),
        role(roleNames.indexes, indexes, assertIndex, deterministicPicker),
        role(roleNames.indexLists, indexLists, assertIndexList, deterministicManyPicker),
        role(roleNames.outcomes, outcomes, assertOutcome, deterministicEventDecider),
        role(roleNames.orders, orders, assertPermutation, deterministicShuffler),
      ) as object;
  }
}

class DrivenRandomOptions {
  seed: number | string | undefined;
  algorithm: IPseudoRandomAlgorithm = sfc32PseudoRandomAlgorithm;

  withSeed(seed: number | string): this {
    seedToUint32(seed);
    this.seed = seed;
    return this;
  }

  withAlgorithm(algorithm: IPseudoRandomAlgorithm): this {
    this.algorithm = algorithm;
    return this;
  }
}

class DrivenRandomProviderBuilder implements IDrivenRandomProviderBuilder {
  readonly #seed: number | string;
  readonly #algorithm: IPseudoRandomAlgorithm;

  constructor(seed: number | string, algorithm: IPseudoRandomAlgorithm) {
    this.#seed = seed;
    this.#algorithm = algorithm;
  }

  create(): ISeededRandomProvider {
    const words = this.#algorithm.create(seedToUint32(this.#seed));
    return seeded(new RandomProvider(uint32Source(words)), this.#seed, this.#algorithm);
  }
}

/** @throws {TypeError} If `configure` is not a function. */
function assertConfigure(mode: string, configure: unknown, example: string): void {
  if (typeof configure !== "function") {
    throw new TypeError(`${mode}() takes a function, e.g. ${example}`);
  }
}

class DeterministicRandomProviderBuilder {
  asArranged(arrange: (arrange: ArrangedRandomOptions) => unknown): { create(): object } {
    assertConfigure("asArranged", arrange, "(arrange) => arrange.withFixedPickedIndex(0)");
    const options = new ArrangedRandomOptions();
    arrange(options);
    return { create: options.creator() };
  }

  asDrivenBy(drive: (drive: DrivenRandomOptions) => unknown): DrivenRandomProviderBuilder {
    assertConfigure("asDrivenBy", drive, "(drive) => drive.withSeed(42)");
    const options = new DrivenRandomOptions();
    drive(options);
    if (options.seed === undefined) {
      throw new TypeError("asDrivenBy() needs a seed, e.g. (drive) => drive.withSeed(42)");
    }
    return new DrivenRandomProviderBuilder(options.seed, options.algorithm);
  }
}

/** Starts building a deterministic random provider: arranged, or driven by a seed. */
export function createDeterministicRandomProvider(): IDeterministicRandomProviderBuilder {
  return new DeterministicRandomProviderBuilder() as unknown as IDeterministicRandomProviderBuilder;
}
