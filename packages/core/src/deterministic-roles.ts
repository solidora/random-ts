import { prepareRange } from "./range.ts";
import { replay } from "./sources.ts";
import type {
  IRandomEventDecider,
  IRandomNumberGenerator,
  IRandomPicker,
  IRandomShuffler,
  IWeightedChoice,
  Likelihood,
  RandomRange,
} from "./types.ts";
import { assertArray, readChoices, readLikelihood } from "./validation.ts";

// Each scripted value must be one the system provider could return for the same call:
// anything else throws, so a test never passes on a value production cannot produce.

/** Returns `values` in order, then the last one forever. */
export function deterministicGenerator(values: readonly number[]): IRandomNumberGenerator {
  const next = replay(values);
  return {
    generate(range: RandomRange): number {
      const prepared = prepareRange(range);
      const value = next();
      if (!prepared.admits(value)) {
        throw new RangeError(`The scripted value ${value} is outside the range`);
      }
      return value;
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
        throw new RangeError(`The scripted index ${index} is past the ${values.length} values`);
      }
      if (chances?.[index] === 0) {
        throw new RangeError(`The scripted index ${index} has no chances of being picked`);
      }
      return values[index];
    },
  } as IRandomPicker;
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
      throw new RangeError(`The scripted order has ${order.length} items, not ${from.length}`);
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
        throw new RangeError(`The scripted outcome ${outcome} cannot happen with this likelihood`);
      }
      return outcome;
    },
  };
}
