import { describe, expect, test } from "vite-plus/test";
import {
  createRandomProvider,
  type IDrivenRandomOptions,
  type ISeedDrivenRandomOptions,
  type IPseudoRandomAlgorithm,
  type ISeededRandomProvider,
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
} from "../src/deterministic.ts";
import { describeRandomProviderContract } from "./contract.ts";
import { expectUniform } from "./statistics.ts";

const driven = (options: { seed: number | string; algorithm?: IPseudoRandomAlgorithm }) =>
  createRandomProvider()
    .asDrivenBy((drive) =>
      options.algorithm === undefined
        ? drive.withSeed(options.seed)
        : drive.withSeed(options.seed).withAlgorithm(options.algorithm),
    )
    .create();
const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;

describeRandomProviderContract("Seeded sfc32 provider", () => driven({ seed: 42 }));
describeRandomProviderContract("Seeded mulberry32 provider", () =>
  driven({ seed: 42, algorithm: mulberry32PseudoRandomAlgorithm }),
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

  test("sfc32 with seed 0", () => {
    const provider = driven({ seed: 0 });
    expect([1, 2, 3, 4, 5].map(() => provider.generate(d6))).toEqual([3, 3, 1, 5, 2]);
  });

  test("fractional draws", () => {
    const provider = driven({ seed: 42 });
    const range = { atLeast: 0, below: 1, as: "fractional" } as const;
    expect([1, 2, 3].map(() => provider.generate(range))).toEqual([
      0.13822577589763485, 0.05910691206164831, 0.5018586691787451,
    ]);
  });

  test("string seeds with mulberry32", () => {
    const provider = driven({ seed: "hello", algorithm: mulberry32PseudoRandomAlgorithm });
    const range = { atLeast: 1, atMost: 100, as: "whole" } as const;
    expect([1, 2, 3, 4, 5].map(() => provider.generate(range))).toEqual([12, 39, 41, 47, 39]);
  });

  test("whole draws beyond 32 bits, shuffle, pick and happens", () => {
    const provider = driven({ seed: 7 });
    const range = { atLeast: 0, atMost: 2 ** 40, as: "whole" } as const;
    expect([provider.generate(range), provider.generate(range)]).toEqual([
      104939627925, 567864375479,
    ]);
    expect(provider.toShuffled({ from: [1, 2, 3, 4, 5] })).toEqual([5, 3, 4, 1, 2]);
    // 0.2: shuffles draw once per item, so the values after a shuffle moved on by one word.
    expect(provider.pick({ from: ["a", "b", "c"] })).toBe("a");
    expect(provider.happens({ probability: 0.5 })).toBe(false);
  });

  test("generateMany and pickMany", () => {
    const provider = driven({ seed: 42 });
    expect(provider.generateMany({ count: 5, atLeast: 1, atMost: 6, as: "whole" })).toEqual([
      2, 2, 1, 3, 5,
    ]);
    expect(
      provider.generateMany({ count: 5, atLeast: 1, atMost: 100, as: "whole", distinct: true }),
    ).toEqual([68, 22, 28, 42, 71]);
    expect(
      provider.generateMany({ count: 3, atLeast: 0, atMost: 2 ** 40, as: "whole", distinct: true }),
    ).toEqual([355585724931, 552040238609, 67229608856]);
    expect(
      provider.generateMany({ count: 3, atLeast: 0, below: 1, as: "fractional", distinct: true }),
    ).toEqual([0.23419718284633795, 0.8399247768464715, 0.35166482405659283]);
    expect(
      provider.pickMany({ from: ["a", "b", "c", "d", "e"], count: 3, distinct: true }),
    ).toEqual(["e", "d", "b"]);
    const from = [
      { value: "x", chances: 1 },
      { value: "y", chances: 0 },
      { value: "z", chances: 3 },
    ];
    expect(provider.pickMany({ from, count: 2, distinct: true })).toEqual(["z", "x"]);
  });

  test("pickMany of every item with mulberry32 and a string seed", () => {
    const provider = driven({ seed: "hello", algorithm: mulberry32PseudoRandomAlgorithm });
    expect(provider.pickMany({ from: [1, 2, 3, 4, 5, 6], count: 6, distinct: true })).toEqual([
      2, 5, 3, 1, 4, 6,
    ]);
  });
});

/** A seeded provider that counts the 32-bit words it consumes. */
function counted(seed: number) {
  let words = 0;
  const algorithm = {
    name: "counted sfc32",
    create(value: number) {
      const next = sfc32PseudoRandomAlgorithm.create(value);
      return () => {
        words++;
        return next();
      };
    },
  };
  const provider = driven({ seed: seed, algorithm: algorithm });
  return { provider, words: () => words };
}

describe("One draw per value", () => {
  test.each<[string, (provider: ISeededRandomProvider) => unknown, number]>([
    ["a forced whole number", (p) => p.generate({ atLeast: 5, atMost: 5, as: "whole" }), 1],
    [
      "a forced fractional number",
      (p) => p.generate({ atLeast: 2, atMost: 2, as: "fractional" }),
      2,
    ],
    ["a pick from one item", (p) => p.pick({ from: ["only"] }), 1],
    ["a certain event by chances", (p) => p.happens({ chances: 3, outOf: 3 }), 1],
    ["an impossible event by probability", (p) => p.happens({ probability: 0 }), 2],
    ["a shuffle of 5 items", (p) => p.toShuffled({ from: [1, 2, 3, 4, 5] }), 5],
    ["a shuffle of 1 item", (p) => p.shuffle({ from: ["only"] }), 1],
    ["a shuffle of nothing", (p) => p.shuffle({ from: [] }), 0],
    ["5 numbers", (p) => p.generateMany({ count: 5, atLeast: 1, atMost: 6, as: "whole" }), 5],
    [
      "5 distinct numbers",
      (p) => p.generateMany({ count: 5, atLeast: 1, atMost: 6, as: "whole", distinct: true }),
      5,
    ],
    [
      "all 6 distinct numbers",
      (p) => p.generateMany({ count: 6, atLeast: 1, atMost: 6, as: "whole", distinct: true }),
      6,
    ],
    ["0 numbers", (p) => p.generateMany({ count: 0, atLeast: 1, atMost: 6, as: "whole" }), 0],
    [
      "one distinct pick from one item",
      (p) => p.pickMany({ from: ["only"], count: 1, distinct: true }),
      1,
    ],
    [
      "2 distinct weighted picks",
      (p) =>
        p.pickMany({
          from: [
            { value: 1, chances: 1 },
            { value: 2, chances: 1 },
          ],
          count: 2,
          distinct: true,
        }),
      2,
    ],
  ])("%s", (_, call, expected) => {
    const { provider, words } = counted(9);
    call(provider);
    expect(words()).toBe(expected);
  });
});

describe("Distinct draws match a shuffle", () => {
  // The distinct algorithm runs the shuffle loop for `count` steps only: from the same draws, it
  // must return the last `count` items of the shuffled range.
  test.each([0, 1, 2, 3, 42, 1000])("with seed %i", (seed) => {
    for (const count of [0, 1, 3, 9, 10]) {
      const range = Array.from({ length: 10 }, (_, i) => i + 1);
      const shuffled = driven({ seed: seed }).toShuffled({ from: range });
      const drawn = driven({ seed: seed }).generateMany({
        count,
        atLeast: 1,
        atMost: 10,
        as: "whole",
        distinct: true,
      });
      const picked = driven({ seed: seed }).pickMany({ from: range, count, distinct: true });
      expect(drawn).toEqual(shuffled.slice(10 - count));
      expect(picked).toEqual(shuffled.slice(10 - count));
    }
  });

  test("without distinct, many draws are single draws in a row", () => {
    const many = driven({ seed: 5 });
    const single = driven({ seed: 5 });
    expect(many.generateMany({ count: 4, atLeast: 0, below: 1, as: "fractional" })).toEqual(
      [1, 2, 3, 4].map(() => single.generate({ atLeast: 0, below: 1, as: "fractional" })),
    );
    const from = [
      { value: "a", chances: 2 },
      { value: "b", chances: 5 },
    ];
    expect(many.pickMany({ from, count: 4 })).toEqual(
      [1, 2, 3, 4].map(() => single.pick({ from })),
    );
  });
});

describe("Seeded provider", () => {
  const draws = (provider: { generate(range: typeof d6): number }) =>
    Array.from({ length: 20 }, () => provider.generate(d6));

  test("the same seed draws the same values", () => {
    expect(draws(driven({ seed: 42 }))).toEqual(draws(driven({ seed: 42 })));
  });

  test("different seeds draw different values", () => {
    expect(draws(driven({ seed: 1 }))).not.toEqual(draws(driven({ seed: 2 })));
    expect(draws(driven({ seed: -1 }))).not.toEqual(draws(driven({ seed: 2 ** 32 - 1 })));
    expect(draws(driven({ seed: "a" }))).not.toEqual(draws(driven({ seed: "b" })));
  });

  test("exposes its seed and algorithm", () => {
    const byDefault = driven({ seed: 0 });
    expect(byDefault.seed).toBe(0);
    expect(byDefault.algorithm).toBe(sfc32PseudoRandomAlgorithm);
    const configured = driven({ seed: "level-1", algorithm: mulberry32PseudoRandomAlgorithm });
    expect(configured.seed).toBe("level-1");
    expect(configured.algorithm.name).toBe("mulberry32");
    expect(Object.keys(configured)).toEqual(["seed", "algorithm"]);
  });

  test.each([
    [0.5, RangeError],
    [Number.NaN, RangeError],
    [2 ** 53, RangeError],
    [{}, TypeError],
  ])("rejects the seed %o", (seed, error) => {
    expect(() =>
      createRandomProvider().asDrivenBy((drive) => drive.withSeed(seed as number)),
    ).toThrow(error);
  });

  test("rejects a function that sets no seed", () => {
    const noSeed = (drive: IDrivenRandomOptions) =>
      drive.withAlgorithm(mulberry32PseudoRandomAlgorithm) as unknown as ISeedDrivenRandomOptions;
    expect(() => createRandomProvider().asDrivenBy(noSeed)).toThrow(
      new TypeError("asDrivenBy() needs a seed or a source, e.g. (drive) => drive.withSeed(42)"),
    );
  });

  test.each([[undefined], [{ seed: 42 }]])("rejects %o in place of a function", (drive) => {
    expect(() => createRandomProvider().asDrivenBy(drive as never)).toThrow(
      new TypeError("asDrivenBy() takes a function, e.g. (drive) => drive.withSeed(42)"),
    );
  });

  test("withSeed and withAlgorithm come in any order, and the last seed wins", () => {
    const a = createRandomProvider()
      .asDrivenBy((drive) => drive.withSeed(3).withAlgorithm(mulberry32PseudoRandomAlgorithm))
      .create();
    const b = createRandomProvider()
      .asDrivenBy((drive) =>
        drive.withAlgorithm(mulberry32PseudoRandomAlgorithm).withSeed(1).withSeed(3),
      )
      .create();
    expect(draws(a)).toEqual(draws(b));
  });

  test("calls made after asDrivenBy() returns change nothing", () => {
    let kept: IDrivenRandomOptions | undefined;
    const builder = createRandomProvider().asDrivenBy((drive) => {
      kept = drive;
      return drive.withSeed(3);
    });
    kept!.withSeed(4).withAlgorithm(mulberry32PseudoRandomAlgorithm);
    expect(builder.create().seed).toBe(3);
    expect(builder.create().algorithm).toBe(sfc32PseudoRandomAlgorithm);
  });

  test.each([sfc32PseudoRandomAlgorithm, mulberry32PseudoRandomAlgorithm])(
    "%o draws evenly",
    (algorithm) => {
      const provider = driven({ seed: 123, algorithm: algorithm });
      expectUniform(() => provider.generate({ atLeast: 0, atMost: 9, as: "whole" }), 10);
      expectUniform(() => provider.pick({ from: [0, 1, 2, 3, 4, 5] }), 6);
    },
  );
});
