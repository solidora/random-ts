import { prepareRange } from "./range.ts";
import type { IRandomSource } from "./sources.ts";
import { assertArray, readChoices, readLikelihood } from "./validation.ts";
import type {
  IPseudoRandomAlgorithm,
  IRandomProvider,
  ISeededRandom,
  IWeightedChoice,
  Likelihood,
  RandomRange,
} from "./types.ts";

/** Draws every value from one source. */
export class RandomProvider implements IRandomProvider {
  readonly #source: IRandomSource;

  constructor(source: IRandomSource) {
    this.#source = source;
  }

  generate(range: RandomRange): number {
    return prepareRange(range).sample(this.#source);
  }

  pick<T>(options: { from: readonly (T | IWeightedChoice<T>)[] }): T {
    const { values, chances } = readChoices(options.from);
    if (chances === undefined) return values[this.#source.generateWhole(values.length)];
    let ticket = this.#source.generateWhole(chances.reduce((total, value) => total + value));
    // `findIndex` always succeeds: the tickets of all choices add up to the total.
    return values[chances.findIndex((value) => (ticket -= value) < 0)];
  }

  shuffle<T>(options: { from: T[] }): void {
    const items = options.from;
    assertArray(items);
    // Fisher-Yates: every permutation is equally likely.
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.#source.generateWhole(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
  }

  toShuffled<T>(options: { from: readonly T[] }): T[] {
    assertArray(options.from);
    const items = [...options.from];
    this.shuffle({ from: items });
    return items;
  }

  happens(likelihood: Likelihood): boolean {
    return readLikelihood(likelihood).decide(this.#source);
  }
}

/** Adds what a seeded provider was built with to `provider`. */
export function seeded<T extends object>(
  provider: T,
  seed: number | string,
  algorithm: IPseudoRandomAlgorithm,
): T & ISeededRandom {
  return Object.defineProperties(provider, {
    seed: { get: () => seed, enumerable: true },
    algorithm: { get: () => algorithm, enumerable: true },
  }) as T & ISeededRandom;
}
