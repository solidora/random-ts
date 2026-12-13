import { prepareRange } from "./range.ts";
import {
  drawDistinctNumbers,
  drawDistinctPositions,
  drawDistinctWeightedPositions,
  drawIndex,
  shuffleInPlace,
} from "./sampling.ts";
import type { IRandomSource } from "./sources.ts";
import { assertArray, assertEnough, readChoices, readLikelihood, readMany } from "./validation.ts";
import type {
  IPseudoRandomAlgorithm,
  IRandomProvider,
  ISeededRandom,
  IWeightedChoice,
  Likelihood,
  RandomManyRange,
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

  generateMany(range: RandomManyRange): number[] {
    const request = readMany(range);
    const prepared = prepareRange(range);
    assertEnough(request, prepared.size, `${prepared.as} numbers in the range`);
    if (request.distinct) return drawDistinctNumbers(this.#source, prepared, request.count);
    return Array.from({ length: request.count }, () => prepared.sample(this.#source));
  }

  pick<T>(options: { from: readonly (T | IWeightedChoice<T>)[] }): T {
    const { values, chances } = readChoices(options.from);
    return values[drawIndex(this.#source, values.length, chances)];
  }

  pickMany<T>(options: {
    from: readonly (T | IWeightedChoice<T>)[];
    count: number;
    distinct?: boolean;
  }): T[] {
    const request = readMany(options);
    if (Array.isArray(options.from) && options.from.length === 0 && request.count === 0) return [];
    const { values, chances } = readChoices(options.from);
    let indexes: number[];
    if (!request.distinct) {
      indexes = Array.from({ length: request.count }, () =>
        drawIndex(this.#source, values.length, chances),
      );
    } else if (chances === undefined) {
      assertEnough(request, values.length, "values");
      indexes = drawDistinctPositions(this.#source, values.length, request.count);
    } else {
      assertEnough(request, chances.filter((c) => c > 0).length, "values with chances");
      indexes = drawDistinctWeightedPositions(this.#source, chances, request.count);
    }
    return indexes.map((index) => values[index]);
  }

  shuffle<T>(options: { from: T[] }): void {
    assertArray(options.from);
    shuffleInPlace(this.#source, options.from);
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
