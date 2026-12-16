// The deterministic providers, from the package's deterministic entry.
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "@solidora/random/deterministic";
import { checkSame, exerciseProvider, step } from "./scenario.ts";

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
const seeded = () => createRandomProvider().asSeeded();
const draws = (provider: { generate: (range: typeof d6) => number }) =>
  [1, 2, 3, 4, 5].map(() => provider.generate(d6));

exerciseProvider("seeded sfc32", seeded().withSeed(42).create());
exerciseProvider(
  "seeded mulberry32",
  seeded().withSeed(42).withAlgorithm(mulberry32PseudoRandomAlgorithm).create(),
);

step("seeded golden values", () => {
  // The same values as the unit tests: the packed build draws what the sources draw.
  checkSame(draws(seeded().create()), [3, 3, 1, 5, 2], "default seed, d6");
});

step("seeded replays", () => {
  const run = () => {
    const provider = seeded().withSeed("solidora").create();
    return [
      ...draws(provider),
      provider.pick({ from: ["a", "b", "c"] }),
      ...provider.toShuffled({ from: [1, 2, 3, 4] }),
      ...provider.generateMany({ ...d6, count: 3 }),
      ...provider.pickMany({ from: ["a", "b", "c"], count: 2, distinct: true }),
    ];
  };
  checkSame(run(), run(), "same seed, same calls");
});

step("fixed", () => {
  const provider = createRandomProvider()
    .asFixed()
    .withGeneratedValue(4)
    .withManyGeneratedValues([2, 5])
    .withPickedIndex(1)
    .withManyPickedIndexes([2, 0])
    .withHappensBeing(true)
    .withShuffleOrder([2, 0, 1])
    .create();
  checkSame([provider.generate(d6)], [4], "generate");
  checkSame(provider.generateMany({ ...d6, count: 2 }), [2, 5], "generateMany");
  checkSame([provider.pick({ from: ["a", "b", "c"] })], ["b"], "pick");
  checkSame(provider.pickMany({ from: ["a", "b", "c"], count: 2 }), ["c", "a"], "pickMany");
  checkSame([provider.happens({ probability: 0.5 })], [true], "happens");
  checkSame(provider.toShuffled({ from: ["a", "b", "c"] }), ["c", "a", "b"], "toShuffled");
});

step("sequential", () => {
  const provider = createRandomProvider().asSequential().withGeneratedValues([1, 6]).create();
  checkSame(draws(provider).slice(0, 3), [1, 6, 6], "values in order, then the last again");
});
