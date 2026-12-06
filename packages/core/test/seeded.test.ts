import { describe, expect, test } from "vite-plus/test";
import {
  createRandomProvider,
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
} from "../src/deterministic.ts";
import { describeRandomProviderContract } from "./contract.ts";
import { expectUniform } from "./statistics.ts";

const seeded = () => createRandomProvider().asSeeded();
const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;

describeRandomProviderContract("Seeded sfc32 provider", () => seeded().withSeed(42).create());
describeRandomProviderContract("Seeded mulberry32 provider", () =>
  seeded().withSeed(42).withAlgorithm(mulberry32PseudoRandomAlgorithm).create(),
);

// Golden values: a seed must draw the same values in every release.
// If one of these tests fails, the change breaks every user's recorded seeds!
// Revert it rather than update the values!
describe("Golden values", () => {
  test.each([
    [sfc32PseudoRandomAlgorithm, 0, [3483439874, 813757616, 3322532406, 3395545402, 1431711397]],
    [sfc32PseudoRandomAlgorithm, 42, [593675185, 2542696717, 253862268]],
    [
      mulberry32PseudoRandomAlgorithm,
      0,
      [2673918951, 1525398398, 1851933717, 1087923286, 744930619],
    ],
    [mulberry32PseudoRandomAlgorithm, 42, [763744907, 2711839145, 2121928412]],
  ])("%o with seed %i", (algorithm, seed, expected) => {
    const next = algorithm.create(seed);
    expect(expected.map(() => next())).toEqual(expected);
  });

  test("the default provider: sfc32, seed 0", () => {
    const provider = seeded().create();
    expect([1, 2, 3, 4, 5].map(() => provider.generate(d6))).toEqual([3, 3, 1, 5, 2]);
  });

  test("fractional draws", () => {
    const provider = seeded().withSeed(42).create();
    const range = { atLeast: 0, below: 1, as: "fractional" } as const;
    expect([1, 2, 3].map(() => provider.generate(range))).toEqual([
      0.13822577589763485, 0.05910691206164831, 0.5018586691787451,
    ]);
  });

  test("string seeds with mulberry32", () => {
    const provider = seeded()
      .withSeed("hello")
      .withAlgorithm(mulberry32PseudoRandomAlgorithm)
      .create();
    const range = { atLeast: 1, atMost: 100, as: "whole" } as const;
    expect([1, 2, 3, 4, 5].map(() => provider.generate(range))).toEqual([12, 39, 41, 47, 39]);
  });

  test("whole draws beyond 32 bits, shuffle, pick and happens", () => {
    const provider = seeded().withSeed(7).create();
    const range = { atLeast: 0, atMost: 2 ** 40, as: "whole" } as const;
    expect([provider.generate(range), provider.generate(range)]).toEqual([
      104939627925, 567864375479,
    ]);
    expect(provider.toShuffled({ from: [1, 2, 3, 4, 5] })).toEqual([5, 3, 4, 1, 2]);
    expect(provider.pick({ from: ["a", "b", "c"] })).toBe("c");
    expect(provider.happens({ probability: 0.5 })).toBe(true);
  });
});

describe("Seeded provider", () => {
  const draws = (provider: { generate(range: typeof d6): number }) =>
    Array.from({ length: 20 }, () => provider.generate(d6));

  test("the same seed draws the same values", () => {
    expect(draws(seeded().withSeed(42).create())).toEqual(draws(seeded().withSeed(42).create()));
  });

  test("different seeds draw different values", () => {
    expect(draws(seeded().withSeed(1).create())).not.toEqual(draws(seeded().withSeed(2).create()));
    expect(draws(seeded().withSeed(-1).create())).not.toEqual(
      draws(
        seeded()
          .withSeed(2 ** 32 - 1)
          .create(),
      ),
    );
    expect(draws(seeded().withSeed("a").create())).not.toEqual(
      draws(seeded().withSeed("b").create()),
    );
  });

  test("exposes its seed and algorithm", () => {
    const byDefault = seeded().create();
    expect(byDefault.seed).toBe(0);
    expect(byDefault.algorithm).toBe(sfc32PseudoRandomAlgorithm);
    const configured = seeded()
      .withSeed("level-1")
      .withAlgorithm(mulberry32PseudoRandomAlgorithm)
      .create();
    expect(configured.seed).toBe("level-1");
    expect(configured.algorithm.name).toBe("mulberry32");
  });

  test.each([
    [0.5, RangeError],
    [Number.NaN, RangeError],
    [2 ** 53, RangeError],
    [{}, TypeError],
  ])("rejects the seed %o", (seed, error) => {
    expect(() => seeded().withSeed(seed as number)).toThrow(error);
  });

  test("withSeed and withAlgorithm come in any order", () => {
    const a = seeded().withSeed(3).withAlgorithm(mulberry32PseudoRandomAlgorithm).create();
    const b = seeded().withAlgorithm(mulberry32PseudoRandomAlgorithm).withSeed(3).create();
    expect(draws(a)).toEqual(draws(b));
  });

  test.each([sfc32PseudoRandomAlgorithm, mulberry32PseudoRandomAlgorithm])(
    "%o draws evenly",
    (algorithm) => {
      const provider = seeded().withSeed(123).withAlgorithm(algorithm).create();
      expectUniform(() => provider.generate({ atLeast: 0, atMost: 9, as: "whole" }), 10);
      expectUniform(() => provider.pick({ from: [0, 1, 2, 3, 4, 5] }), 6);
    },
  );
});
