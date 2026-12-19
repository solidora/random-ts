import type { ISequenceReader } from "@solidora/core";
import { prepareRange } from "./range.ts";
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

/** Returns the numbers from `reader`. */
export function deterministicGenerator(reader: ISequenceReader<number>): IRandomNumberGenerator {
  return {
    generate(range: RandomRange): number {
      const prepared = prepareRange(range);
      const value = reader.readNext();
      if (!prepared.admits(value)) {
        throw new RangeError(`The declared value ${value} is outside the range`);
      }
      return value;
    },
  };
}

/** Returns the lists of numbers from `reader`. */
export function deterministicManyGenerator(
  reader: ISequenceReader<readonly number[]>,
): IRandomManyNumberGenerator {
  return {
    generateMany(range: RandomManyRange): number[] {
      const request = readMany(range);
      const prepared = prepareRange(range);
      const list = reader.readNext();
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

/** Picks the values at the indexes from `reader`. */
export function deterministicPicker(reader: ISequenceReader<number>): IRandomPicker {
  return {
    pick<T>(options: { from: readonly (T | IWeightedChoice<T>)[] }): T {
      const { values, chances } = readChoices(options.from);
      const index = reader.readNext();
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

/** Picks the values at each list of indexes from `reader`. */
export function deterministicManyPicker(
  reader: ISequenceReader<readonly number[]>,
): IRandomManyPicker {
  return {
    pickMany<T>(options: {
      from: readonly (T | IWeightedChoice<T>)[];
      count: number;
      distinct?: boolean;
    }): T[] {
      const request = readMany(options);
      const list = reader.readNext();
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

/** Shuffles into the orders from `reader`: `shuffle` and `toShuffled` consume the same orders. */
export function deterministicShuffler(reader: ISequenceReader<readonly number[]>): IRandomShuffler {
  const toShuffled = <T>(options: { from: readonly T[] }): T[] => {
    const { from } = options;
    assertArray(from);
    const order = reader.readNext();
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

/** Answers with the outcomes from `reader`. */
export function deterministicEventDecider(reader: ISequenceReader<boolean>): IRandomEventDecider {
  return {
    happens(likelihood: Likelihood): boolean {
      const { impossible, certain } = readLikelihood(likelihood);
      const outcome = reader.readNext();
      if (outcome ? impossible : certain) {
        throw new RangeError(`The declared outcome ${outcome} cannot happen with this likelihood`);
      }
      return outcome;
    },
  };
}
