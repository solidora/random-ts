import { sfc32PseudoRandomAlgorithm, seedToUint32 } from "./pseudo-random-algorithms.ts";
import { RandomProvider, seeded } from "./random-provider.ts";
import {
  deterministicEventDecider,
  deterministicGenerator,
  deterministicPicker,
  deterministicShuffler,
} from "./deterministic-roles.ts";
import { uint32Source } from "./sources.ts";
import type {
  IRandomEventDecider,
  IRandomNumberGenerator,
  IRandomPicker,
  IPseudoRandomAlgorithm,
  ISeededRandomProvider,
  IRandomShuffler,
} from "./types.ts";
import { assertArray, assertCount } from "./validation.ts";

/** Builds a seeded Random-Provider. */
export interface ISeededRandomProviderBuilder {
  /**
   * Sets the seed, `0` by default.
   * @throws {RangeError} If a number seed is not a safe integer.
   */
  withSeed(seed: number | string): ISeededRandomProviderBuilder;
  /** Sets the algorithm, `sfc32` by default. */
  withAlgorithm(algorithm: IPseudoRandomAlgorithm): ISeededRandomProviderBuilder;
  /** Builds the Random-Provider. */
  create(): ISeededRandomProvider;
}

/**
 * Scripts the roles of a fixed Random-Provider: each role returns its value on every call.
 * Each call checks the value against its arguments, and throws a `RangeError` if the system
 * provider could not return it.
 */
export interface IFixedRandomProviderBuilder<TRoles = unknown> {
  /** Scripts `generate()`: the number must lie in the call's range. */
  withGeneratedValue(
    value: number,
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /** Scripts `pick()`: the index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndex(index: number): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomPicker>;
  /** Scripts `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensBeing(
    outcome: boolean,
  ): IConfiguredFixedRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /**
   * Scripts `shuffle()` and `toShuffled()` with the source index of each item, e.g. `[2, 0, 1]`.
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
   * Builds a provider with exactly the scripted roles.
   * @throws {TypeError | RangeError} If a scripted value is invalid.
   */
  create(): TRoles;
}

/**
 * Scripts the roles of a sequential Random-Provider: each role returns its values in order,
 * then repeats the last one. Each call checks the value against its arguments, and throws a
 * `RangeError` if the system provider could not return it.
 */
export interface ISequentialRandomProviderBuilder<TRoles = unknown> {
  /** Scripts `generate()`: each number must lie in the range of the call that returns it. */
  withGeneratedValues(
    values: readonly number[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomNumberGenerator>;
  /** Scripts `pick()`: each index must exist in `from`, with chances above 0 if weighted. */
  withPickedIndexes(
    indexes: readonly number[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomPicker>;
  /** Scripts `happens()`: `true` needs chances above 0, `false` chances below certainty. */
  withHappensBeing(
    outcomes: readonly boolean[],
  ): IConfiguredSequentialRandomProviderBuilder<TRoles & IRandomEventDecider>;
  /**
   * Scripts `shuffle()` and `toShuffled()`, which take turns on the same orders. Each order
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
   * Builds a provider with exactly the scripted roles.
   * @throws {TypeError | RangeError} If a scripted value is invalid, or a list is empty.
   */
  create(): TRoles;
}

/** Chooses how a deterministic Random-Provider draws its values. */
export interface IDeterministicRandomProviderBuilder {
  /** Returns the same scripted value on every call. */
  asFixed(): IFixedRandomProviderBuilder;
  /** Returns scripted values in order, then repeats the last one. */
  asSequential(): ISequentialRandomProviderBuilder;
  /** Draws from a seeded algorithm: the same seed gives the same values. */
  asSeeded(): ISeededRandomProviderBuilder;
}

/** Validates each scripted value of a role. */
function checked<T>(name: string, values: readonly T[], check: (value: T) => void): readonly T[] {
  if (values.length === 0) throw new RangeError(`\`${name}\` needs at least one value`);
  values.forEach(check);
  return values;
}

function assertPermutation(order: readonly number[]): void {
  assertArray(order);
  const sorted = [...order].sort((a, b) => a - b);
  if (!sorted.every((index, position) => index === position)) {
    throw new RangeError(`[${order.join(", ")}] is not an order of the indexes from 0`);
  }
}

/** Holds each role's scripted values, then builds a provider with exactly those roles. */
class ScriptedRandomProviderBuilder {
  protected numbers: readonly number[] | undefined;
  protected indexes: readonly number[] | undefined;
  protected outcomes: readonly boolean[] | undefined;
  protected orders: readonly (readonly number[])[] | undefined;

  create(): object {
    const roles = [
      this.numbers &&
        deterministicGenerator(
          checked("generated values", this.numbers, (value) => {
            if (typeof value !== "number" || !Number.isFinite(value)) {
              throw new RangeError(`The scripted value ${String(value)} cannot be generated`);
            }
          }),
        ),
      this.indexes &&
        deterministicPicker(
          checked("picked indexes", this.indexes, (i) => assertCount("index", i, 0)),
        ),
      this.outcomes &&
        deterministicEventDecider(
          checked("outcomes", this.outcomes, (outcome) => {
            if (typeof outcome !== "boolean") throw new TypeError("Outcomes must be booleans");
          }),
        ),
      this.orders &&
        deterministicShuffler(checked("shuffle orders", this.orders, assertPermutation)),
    ].filter((role) => role !== undefined);
    if (roles.length === 0) throw new TypeError("Script at least one role before `create()`");
    return Object.assign({}, ...roles) as object;
  }
}

class FixedRandomProviderBuilder extends ScriptedRandomProviderBuilder {
  withGeneratedValue(value: number): this {
    this.numbers = [value];
    return this;
  }

  withPickedIndex(index: number): this {
    this.indexes = [index];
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

class SequentialRandomProviderBuilder extends ScriptedRandomProviderBuilder {
  withGeneratedValues(values: readonly number[]): this {
    this.numbers = [...values];
    return this;
  }

  withPickedIndexes(indexes: readonly number[]): this {
    this.indexes = [...indexes];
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

/** Starts building a deterministic Random-Provider: fixed, sequential or seeded. */
export function createDeterministicRandomProvider(): IDeterministicRandomProviderBuilder {
  return new DeterministicRandomProviderBuilder() as unknown as IDeterministicRandomProviderBuilder;
}
