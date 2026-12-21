// The deterministic providers, from the package's deterministic entry.
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "@solidora/random/deterministic";
import { checkSame, exerciseProvider, step } from "./scenario.ts";

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
const driven = (seed: number | string) =>
  createRandomProvider()
    .asDrivenBy((drive) => drive.withSeed(seed))
    .create();
const draws = (provider: { generate: (range: typeof d6) => number }) =>
  [1, 2, 3, 4, 5].map(() => provider.generate(d6));

exerciseProvider("seeded sfc32", driven(42));
exerciseProvider(
  "seeded mulberry32",
  createRandomProvider()
    .asDrivenBy((drive) => drive.withSeed(42).withAlgorithm(mulberry32PseudoRandomAlgorithm))
    .create(),
);

let state = 1;
exerciseProvider(
  "byte-driven, typed as secure",
  createRandomProvider()
    .asDrivenBy((drive) =>
      drive.withSource({
        generateBytes: ({ length }) =>
          Uint8Array.from({ length }, () => {
            state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
            return state >>> 24;
          }),
      }),
    )
    .conformTo("secure")
    .create(),
);

step("seeded golden values", () => {
  // The same values as the unit tests: the packed build draws what the sources draw.
  checkSame(draws(driven(0)), [3, 3, 1, 5, 2], "default seed, d6");
});

step("seeded replays", () => {
  const run = () => {
    const provider = driven("solidora");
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

step("arranged, fixed roles", () => {
  const provider = createRandomProvider()
    .asArranged((arrange) =>
      arrange
        .withFixedGeneratedValue(4)
        .withFixedManyGeneratedValues([2, 5])
        .withFixedPickedIndex(1)
        .withFixedManyPickedIndexes([2, 0])
        .withFixedHappensOutcome(true)
        .withFixedShuffleOrder([2, 0, 1]),
    )
    .create();
  checkSame([provider.generate(d6)], [4], "generate");
  checkSame(provider.generateMany({ ...d6, count: 2 }), [2, 5], "generateMany");
  checkSame([provider.pick({ from: ["a", "b", "c"] })], ["b"], "pick");
  checkSame(provider.pickMany({ from: ["a", "b", "c"], count: 2 }), ["c", "a"], "pickMany");
  checkSame([provider.happens({ probability: 0.5 })], [true], "happens");
  checkSame(provider.toShuffled({ from: ["a", "b", "c"] }), ["c", "a", "b"], "toShuffled");
});

step("arranged, sequenced roles", () => {
  const repeating = createRandomProvider()
    .asArranged((arrange) =>
      arrange.withGeneratedValueSequence([1, 6], { whenExhausted: "repeatLast" }),
    )
    .create();
  checkSame(draws(repeating).slice(0, 3), [1, 6, 6], "values in order, then the last again");
  const cycling = createRandomProvider()
    .asArranged((arrange) => arrange.withGeneratedValueSequence([1, 6], { whenExhausted: "cycle" }))
    .create();
  checkSame(draws(cycling).slice(0, 3), [1, 6, 1], "values in order, then from the first again");
});
