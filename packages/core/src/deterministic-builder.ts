import { createSequenceReader, declareSequence, isSecureRandomSource } from "@solidora/core";
import type {
  ISecureRandomByteGenerator,
  ISecureRandomSource,
  ISequenceDeclaration,
  ISequenceOptions,
  ISequenceReader,
} from "@solidora/core";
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
import { exactUint32, uint32Source } from "./sources.ts";
import type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IConformedRandomProviderBuilder,
  IPseudoRandomAlgorithm,
  IRandomProvider,
  ISecureRandom,
  ISeededRandomProvider,
  IRandomShuffler,
  RandomContract,
} from "./types.ts";
import { assertArray, assertContract, assertCount, assertReturnsOptions } from "./validation.ts";

declare const driveState: unique symbol;
declare const declaredRoles: unique symbol;

/**
 * Configures `asDrivenBy()`: values derive either from a seed (`withSeed()`, plus
 * `withAlgorithm()` if you like) or from a deterministic byte source (`withSource()`), never both.
 */
export interface IDrivenRandomOptions {
  /** Type-only mark: never set at runtime. */
  readonly [driveState]?: "none";
  /**
   * Sets the seed every value derives from: a safe integer or a string.
   * @throws {TypeError} If the seed is not a number or a string, or a source was set.
   * @throws {RangeError} If a number seed is not a safe integer.
   */
  withSeed(seed: number | string): ISeedDrivenRandomOptions;
  /**
   * Sets the pseudorandom algorithm, `sfc32PseudoRandomAlgorithm` by default. Needs a seed too.
   * @throws {TypeError} If `algorithm` is not one, or a source was set.
   */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): IAlgorithmDrivenRandomOptions;
  /**
   * Derives every value from the bytes `source` returns, 4 bytes per 32-bit word, such as the
   * `secureRandomness` of a deterministic `@solidora/cryptography` provider. A native secure
   * source is refused: its values would not be deterministic.
   * @throws {TypeError} If `source` can't draw bytes, is a native secure source, or a seed or
   * algorithm was set.
   */
  withSource<TSource extends ISecureRandomByteGenerator>(
    source: TSource & (TSource extends ISecureRandomSource ? never : unknown),
  ): ISourceDrivenRandomOptions;
}

/** `asDrivenBy()` once `withAlgorithm()` was called: it still needs `withSeed()`. */
export interface IAlgorithmDrivenRandomOptions {
  /** Type-only mark: never set at runtime. */
  readonly [driveState]?: "algorithm";
  /** {@inheritDoc IDrivenRandomOptions.withSeed} */
  withSeed(seed: number | string): ISeedDrivenRandomOptions;
  /** {@inheritDoc IDrivenRandomOptions.withAlgorithm} */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): IAlgorithmDrivenRandomOptions;
}

/** `asDrivenBy()` once `withSeed()` was called: complete. */
export interface ISeedDrivenRandomOptions {
  /** Type-only mark: never set at runtime. */
  readonly [driveState]?: "seed";
  /** {@inheritDoc IDrivenRandomOptions.withSeed} */
  withSeed(seed: number | string): ISeedDrivenRandomOptions;
  /** {@inheritDoc IDrivenRandomOptions.withAlgorithm} */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): ISeedDrivenRandomOptions;
}

/** `asDrivenBy()` once `withSource()` was called: complete. */
export interface ISourceDrivenRandomOptions {
  /** Type-only mark: never set at runtime. */
  readonly [driveState]?: "source";
  /** {@inheritDoc IDrivenRandomOptions.withSource} */
  withSource<TSource extends ISecureRandomByteGenerator>(
    source: TSource & (TSource extends ISecureRandomSource ? never : unknown),
  ): ISourceDrivenRandomOptions;
}

/** Builds a random provider whose values derive from a seed or a byte source. */
export interface IDrivenRandomProviderBuilder<TProvider extends IRandomProvider> {
  /**
   * Builds the random provider.
   * @throws {TypeError} If the algorithm doesn't start a generator.
   */
  create(): TProvider;
  /**
   * Types the provider as `"secure"`, a test double for code asking for an
   * `ISecureRandomProvider`. Its values stay deterministic.
   * @throws {TypeError} If `contract` is not `"secure"`.
   */
  conformTo(contract: RandomContract): IConformedRandomProviderBuilder<TProvider & ISecureRandom>;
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
  /**
   * Types the declared roles as `"secure"`, a test double for code asking for them with
   * `ISecureRandom`, e.g. `IRandomPicker & ISecureRandom`.
   * @throws {TypeError} If `contract` is not `"secure"`.
   */
  conformTo(contract: RandomContract): IConformedRandomProviderBuilder<TRoles & ISecureRandom>;
}

/** Chooses how a deterministic random provider draws its values. */
export interface IDeterministicRandomProviderBuilder {
  /**
   * Returns the values `arrange` declares, fixed or in sequence, e.g.
   * `(arrange) => arrange.withFixedPickedIndex(2)`. Declare at least one role.
   * @throws {TypeError} If `arrange` is not a function, declares no role, or returns something
   * other than the options it was given.
   */
  asArranged<TRoles extends object>(
    arrange: (arrange: IArrangedRandomOptions) => IArrangedRandomOptions<TRoles>,
  ): IArrangedRandomProviderBuilder<TRoles>;
  /**
   * Derives every value from a seeded pseudorandom algorithm, e.g.
   * `(drive) => drive.withSeed(42)`: the same seed and algorithm give the same values on every
   * runtime.
   * @throws {TypeError} If `drive` is not a function, sets no seed, or returns something other
   * than the options it was given.
   */
  asDrivenBy(
    drive: (drive: IDrivenRandomOptions) => ISeedDrivenRandomOptions,
  ): IDrivenRandomProviderBuilder<ISeededRandomProvider>;
  /**
   * Derives every value from a deterministic byte source, e.g.
   * `(drive) => drive.withSource(cryptography.secureRandomness)` with a deterministic
   * `@solidora/cryptography` provider.
   * @throws {TypeError} If `drive` is not a function, sets no source, or returns something
   * other than the options it was given.
   */
  asDrivenBy(
    drive: (drive: IDrivenRandomOptions) => ISourceDrivenRandomOptions,
  ): IDrivenRandomProviderBuilder<IRandomProvider>;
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
    this.#orders = fixedValue(roleNames.orders, copyLists([order])[0]);
    return this;
  }

  withShuffleOrderSequence(
    orders: readonly (readonly number[])[],
    options?: ISequenceOptions,
  ): this {
    this.#orders = declareSequence(roleNames.orders, copyLists(orders), options);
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

const mixError = "asDrivenBy() takes a seed or a source, not both";

class DrivenRandomOptions {
  seed: number | string | undefined;
  algorithm: IPseudoRandomAlgorithm | undefined;
  source: ISecureRandomByteGenerator | undefined;

  withSeed(seed: number | string): this {
    if (this.source !== undefined) throw new TypeError(mixError);
    seedToUint32(seed);
    this.seed = seed;
    return this;
  }

  withAlgorithm(algorithm: IPseudoRandomAlgorithm): this {
    if (this.source !== undefined) throw new TypeError(mixError);
    assertAlgorithm(algorithm);
    this.algorithm = algorithm;
    return this;
  }

  withSource(source: ISecureRandomByteGenerator): this {
    if (this.seed !== undefined || this.algorithm !== undefined) throw new TypeError(mixError);
    assertDeterministicBytes(source);
    this.source = source;
    return this;
  }
}

/** @throws {TypeError} If `source` can't draw bytes, or is a native secure source. */
function assertDeterministicBytes(source: unknown): asserts source is ISecureRandomByteGenerator {
  if (typeof (source as Partial<ISecureRandomByteGenerator> | null)?.generateBytes !== "function") {
    throw new TypeError("withSource() takes a byte source: an object with generateBytes()");
  }
  if (isSecureRandomSource(source)) {
    throw new TypeError(
      "withSource() refuses a native secure source: its values would not be deterministic; use the secureRandomness of a deterministic @solidora/cryptography provider",
    );
  }
}

/** @throws {TypeError} If `algorithm` has no `create()`. */
function assertAlgorithm(algorithm: unknown): asserts algorithm is IPseudoRandomAlgorithm {
  if (typeof (algorithm as Partial<IPseudoRandomAlgorithm> | null)?.create !== "function") {
    throw new TypeError(
      "withAlgorithm() takes a pseudorandom algorithm, e.g. sfc32PseudoRandomAlgorithm",
    );
  }
}

/** The words of a seeded algorithm. @throws {TypeError} If it doesn't start a generator. */
function algorithmWords(algorithm: IPseudoRandomAlgorithm, seed: number | string): () => number {
  assertAlgorithm(algorithm);
  const words = algorithm.create(seedToUint32(seed));
  if (typeof words !== "function") {
    throw new TypeError(
      `The ${String(algorithm.name)} algorithm must return a function from create()`,
    );
  }
  return words;
}

/** Builds a provider from `make`; `conformTo()` only changes its type. */
class DeterministicProviderBuilder<T> {
  readonly create: () => T;

  constructor(make: () => T) {
    this.create = make;
  }

  conformTo(contract: RandomContract): { create(): T } {
    assertContract(contract);
    return { create: this.create };
  }
}

/** @throws {TypeError} If `configure` is not a function. */
function assertConfigure(mode: string, configure: unknown, example: string): void {
  if (typeof configure !== "function") {
    throw new TypeError(`${mode}() takes a function, e.g. ${example}`);
  }
}

class DeterministicRandomProviderBuilder {
  asArranged(
    arrange: (arrange: ArrangedRandomOptions) => unknown,
  ): DeterministicProviderBuilder<object> {
    const example = "(arrange) => arrange.withFixedPickedIndex(0)";
    assertConfigure("asArranged", arrange, example);
    const options = new ArrangedRandomOptions();
    assertReturnsOptions("asArranged", arrange(options), options, example);
    return new DeterministicProviderBuilder(options.creator());
  }

  asDrivenBy(drive: (drive: DrivenRandomOptions) => unknown): DeterministicProviderBuilder<object> {
    const example = "(drive) => drive.withSeed(42)";
    assertConfigure("asDrivenBy", drive, example);
    const options = new DrivenRandomOptions();
    assertReturnsOptions("asDrivenBy", drive(options), options, example);
    const { seed, source } = options;
    if (source !== undefined) {
      return new DeterministicProviderBuilder(
        () => new RandomProvider(uint32Source(exactUint32(source))),
      );
    }
    if (seed === undefined) {
      throw new TypeError(
        "asDrivenBy() needs a seed or a source, e.g. (drive) => drive.withSeed(42)",
      );
    }
    const algorithm = options.algorithm ?? sfc32PseudoRandomAlgorithm;
    return new DeterministicProviderBuilder(() =>
      seeded(new RandomProvider(uint32Source(algorithmWords(algorithm, seed))), seed, algorithm),
    );
  }
}

/** Starts building a deterministic random provider: arranged, or driven by a seed. */
export function createDeterministicRandomProvider(): IDeterministicRandomProviderBuilder {
  return new DeterministicRandomProviderBuilder() as unknown as IDeterministicRandomProviderBuilder;
}
