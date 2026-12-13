import { prepareRange } from "./range.ts";
import { replay } from "./sources.ts";
import type {
  IRandomEventDecider,
  IRandomManyNumberGenerator,
  IRandomManyPicker,
  IRandomNumberGenerator,
  IRandomPicker,
  IRandomShuffler,
  IWeightedChoice,
  Likelihood,
  RandomManyRange,
  RandomRange,
} from "./types.ts";
import { assertArray, readChoices, readLikelihood, readMany } from "./validation.ts";

// Each declared value must be one the system provider could return for the same call:
// anything else throws, so a test never passes on a value production cannot produce.

/** @throws {RangeError} If `list` does not hold `count` values, or repeats one while `distinct`. */
function assertDeclaredList(
  list: readonly number[],
  request: { count: number; distinct: boolean },
  what: string,
): void {
  if (list.length !== request.count) {
    throw new RangeError(`The declared ${what} hold ${list.length} values, not ${request.count}`);
  }
  // A Set compares with SameValueZero, as the distinct draws do: 0 and -0 are the same value.
  if (request.distinct && new Set(list).size !== list.length) {
    throw new RangeError(`The declared ${what} [${list.join(", ")}] are not distinct`);
  }
}

/** Returns `values` in order, then the last one forever. */
export function deterministicGenerator(values: readonly number[]): IRandomNumberGenerator {
  const next = replay(values);
  return {
    generate(range: RandomRange): number {
      const prepared = prepareRange(range);
      const value = next();
      if (!prepared.admits(value)) {
        throw new RangeError(`The declared value ${value} is outside the range`);
      }
      return value;
    },
  };
}

/** Returns the `lists` of numbers in order, then the last one forever. */
export function deterministicManyGenerator(
  lists: readonly (readonly number[])[],
): IRandomManyNumberGenerator {
  const next = replay(lists);
  return {
    generateMany(range: RandomManyRange): number[] {
      const request = readMany(range);
      const prepared = prepareRange(range);
      const list = next();
      assertDeclaredList(list, request, "values");
      for (const value of list) {
        if (!prepared.admits(value)) {
          throw new RangeError(`The declared value ${value} is outside the range`);
        }
      }
      return [...list];
    },
  };
}

/** Picks the values at `indexes`, in order, then at the last index forever. */
export function deterministicPicker(indexes: readonly number[]): IRandomPicker {
  const next = replay(indexes);
  return {
    pick<T>(options: { from: readonly (T | IWeightedChoice<T>)[] }): T {
      const { values, chances } = readChoices(options.from);
      const index = next();
      if (index >= values.length) {
        throw new RangeError(`The declared index ${index} is past the ${values.length} values`);
      }
      if (chances?.[index] === 0) {
        throw new RangeError(`The declared index ${index} has no chances of being picked`);
      }
      return values[index];
    },
  } as IRandomPicker;
}

/** Picks the values at each list of `lists`, in order, then at the last list forever. */
export function deterministicManyPicker(lists: readonly (readonly number[])[]): IRandomManyPicker {
  const next = replay(lists);
  return {
    pickMany<T>(options: {
      from: readonly (T | IWeightedChoice<T>)[];
      count: number;
      distinct?: boolean;
    }): T[] {
      const request = readMany(options);
      const list = next();
      if (Array.isArray(options.from) && options.from.length === 0 && request.count === 0) {
        assertDeclaredList(list, request, "indexes");
        return [];
      }
      const { values, chances } = readChoices(options.from);
      assertDeclaredList(list, request, "indexes");
      return list.map((index) => {
        if (index >= values.length) {
          throw new RangeError(`The declared index ${index} is past the ${values.length} values`);
        }
        if (chances?.[index] === 0) {
          throw new RangeError(`The declared index ${index} has no chances of being picked`);
        }
        return values[index];
      });
    },
  } as IRandomManyPicker;
}

/**
 * Shuffles into the `orders`, in order, then into the last one forever. `shuffle` and
 * `toShuffled` consume the same orders.
 */
export function deterministicShuffler(orders: readonly (readonly number[])[]): IRandomShuffler {
  const next = replay(orders);
  const toShuffled = <T>(options: { from: readonly T[] }): T[] => {
    const { from } = options;
    assertArray(from);
    const order = next();
    if (order.length !== from.length) {
      throw new RangeError(`The declared order has ${order.length} items, not ${from.length}`);
    }
    return order.map((index) => from[index]);
  };
  return {
    shuffle<T>(options: { from: T[] }): void {
      options.from.splice(0, options.from.length, ...toShuffled(options));
    },
    toShuffled,
  };
}

/** Answers with the `outcomes`, in order, then with the last one forever. */
export function deterministicEventDecider(outcomes: readonly boolean[]): IRandomEventDecider {
  const next = replay(outcomes);
  return {
    happens(likelihood: Likelihood): boolean {
      const { impossible, certain } = readLikelihood(likelihood);
      const outcome = next();
      if (outcome ? impossible : certain) {
        throw new RangeError(`The declared outcome ${outcome} cannot happen with this likelihood`);
      }
      return outcome;
    },
  };
}
