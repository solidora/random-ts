import { describe, expect, test } from "vite-plus/test";
import {
  createRandomProvider as createDeterministicProvider,
  type IArrangedRandomOptions,
  type IRandomProvider,
  mulberry32PseudoRandomAlgorithm,
} from "../src/deterministic.ts";
import { createRandomProvider } from "../src/index.ts";

// The message of each error a caller can get: it has to say what is wrong with the call.

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
/** Accepts the calls the types reject: plain JavaScript callers can make them. */
const untyped = (value: unknown) => value as never;

type ErrorCase<T> = [message: string, type: typeof TypeError | typeof RangeError, act: T];

function expectError(act: () => unknown, type: typeof Error, message: string): void {
  let thrown: unknown;
  try {
    act();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(type);
  expect((thrown as Error).message).toBe(message);
}

describe("Provider errors", () => {
  const provider = createRandomProvider().asNative().create();
  const { MAX_SAFE_INTEGER, EPSILON } = Number;

  test.each<ErrorCase<(provider: IRandomProvider) => unknown>>([
    // Ranges
    ["The range must be an object", TypeError, (p) => p.generate(untyped(undefined))],
    ["The range must be an object", TypeError, (p) => p.generate(untyped(null))],
    [
      "The range needs exactly one of `atLeast` or `above`",
      TypeError,
      (p) => p.generate(untyped({ atMost: 6, as: "whole" })),
    ],
    [
      "The range needs exactly one of `atMost` or `below`",
      TypeError,
      (p) => p.generate(untyped({ ...d6, below: 7 })),
    ],
    [
      "The range bounds must be numbers",
      TypeError,
      (p) => p.generate(untyped({ ...d6, atMost: "6" })),
    ],
    ["The range bounds must be finite", RangeError, (p) => p.generate({ ...d6, atMost: Infinity })],
    [
      'The range `as` must be "whole" or "fractional"',
      TypeError,
      (p) => p.generate(untyped({ ...d6, as: "integer" })),
    ],
    [
      "The lower bound 6 is above the upper bound 1",
      RangeError,
      (p) => p.generate({ atLeast: 6, atMost: 1, as: "whole" }),
    ],
    [
      "A whole range must stay within safe integers",
      RangeError,
      (p) => p.generate({ atLeast: 0, atMost: MAX_SAFE_INTEGER, as: "whole" }),
    ],
    [
      "The range holds no whole number",
      RangeError,
      (p) => p.generate({ above: 1, below: 2, as: "whole" }),
    ],
    [
      "The range holds no fractional number",
      RangeError,
      (p) => p.generate({ above: 1, below: 1 + EPSILON, as: "fractional" }),
    ],
    // Counts
    ["The options must be an object", TypeError, (p) => p.generateMany(untyped(undefined))],
    ["The options must be an object", TypeError, (p) => p.generateMany(untyped(null))],
    ["`count` is required", TypeError, (p) => p.generateMany(untyped(d6))],
    [
      "`count` must be an integer of at least 0, got -1",
      RangeError,
      (p) => p.generateMany({ count: -1, ...d6 }),
    ],
    [
      "`distinct` must be a boolean",
      TypeError,
      (p) => p.generateMany(untyped({ count: 1, distinct: "yes", ...d6 })),
    ],
    [
      "Cannot draw 7 distinct values from 6 whole numbers in the range",
      RangeError,
      (p) => p.generateMany({ count: 7, distinct: true, ...d6 }),
    ],
    [
      "Cannot draw 3 distinct values from 2 values",
      RangeError,
      (p) => p.pickMany({ from: ["a", "b"], count: 3, distinct: true }),
    ],
    [
      "Cannot draw 2 distinct values from 1 values with chances",
      RangeError,
      (p) => {
        const from = [
          { value: "a", chances: 1 },
          { value: "b", chances: 0 },
        ];
        return p.pickMany({ from, count: 2, distinct: true });
      },
    ],
    // Choices
    ["`from` must be an array", TypeError, (p) => p.pick({ from: untyped("abc") })],
    ["`from` must be an array", TypeError, (p) => p.shuffle({ from: untyped("abc") })],
    ["Cannot pick from an empty array", RangeError, (p) => p.pick({ from: [] })],
    [
      "Every weighted choice needs `chances`",
      TypeError,
      (p) => p.pick({ from: untyped([{ value: "a", chances: 1 }, "b"]) }),
    ],
    [
      "`chances` must be an integer of at least 0, got -1",
      RangeError,
      (p) => p.pick({ from: [{ value: "a", chances: -1 }] }),
    ],
    [
      // No value is picked, but the choices still have to be valid.
      "`chances` must be an integer of at least 0, got -1",
      RangeError,
      (p) => p.pickMany({ from: [{ value: "a", chances: -1 }], count: 0 }),
    ],
    [
      "`total chances` must be an integer of at least 1, got 0",
      RangeError,
      (p) => p.pick({ from: [{ value: "a", chances: 0 }] }),
    ],
    // Likelihoods
    [
      "`happens` takes `chances` and `outOf`, or `probability`, not both",
      TypeError,
      (p) => p.happens(untyped({ probability: 0.5, chances: 1 })),
    ],
    [
      "`happens` takes `chances` and `outOf`, or `probability`, not both",
      TypeError,
      (p) => p.happens(untyped({ probability: 0.5, outOf: 2 })),
    ],
    [
      "`happens` needs either `chances` and `outOf`, or `probability`",
      TypeError,
      (p) => p.happens(untyped({ chances: 1 })),
    ],
    [
      "`happens` needs either `chances` and `outOf`, or `probability`",
      TypeError,
      (p) => p.happens(untyped({ outOf: 2 })),
    ],
    [
      "`outOf` must be an integer of at least 1, got 0",
      RangeError,
      (p) => p.happens({ chances: 0, outOf: 0 }),
    ],
    [
      "`chances` must be an integer of at least 0, got -1",
      RangeError,
      (p) => p.happens({ chances: -1, outOf: 2 }),
    ],
    ["`chances` cannot exceed `outOf`", RangeError, (p) => p.happens({ chances: 3, outOf: 2 })],
    [
      "`probability` must be a number",
      TypeError,
      (p) => p.happens({ probability: untyped("0.5") }),
    ],
    [
      "`probability` must be from 0 to 1, got -0.1",
      RangeError,
      (p) => p.happens({ probability: -0.1 }),
    ],
  ])("%s", (message, type, act) => {
    expectError(() => act(provider), type, message);
  });
});

describe("Arranged provider errors", () => {
  const arrange = <TRoles extends object>(
    declare: (arrange: IArrangedRandomOptions) => IArrangedRandomOptions<TRoles>,
  ) => createDeterministicProvider().asArranged(declare).create();
  const abc = ["a", "b", "c"];
  const weighted = [
    { value: "a", chances: 0 },
    { value: "b", chances: 1 },
  ];

  test.each<ErrorCase<() => unknown>>([
    [
      "The declared value NaN cannot be generated",
      RangeError,
      () => arrange((a) => a.withFixedGeneratedValue(Number.NaN)),
    ],
    [
      "`index` must be an integer of at least 0, got -1",
      RangeError,
      () => arrange((a) => a.withFixedPickedIndex(-1)),
    ],
    [
      "A declared list must be an array",
      TypeError,
      () => arrange((a) => a.withFixedManyGeneratedValues(untyped(5))),
    ],
    [
      "A declared list must be an array",
      TypeError,
      () => arrange((a) => a.withFixedManyPickedIndexes(untyped(5))),
    ],
    [
      "Outcomes must be booleans",
      TypeError,
      () => arrange((a) => a.withFixedHappensOutcome(untyped(1))),
    ],
    [
      "[0, 2] is not an order of the indexes from 0",
      RangeError,
      () => arrange((a) => a.withFixedShuffleOrder([0, 2])),
    ],
    [
      "The declared value 0 is outside the range",
      RangeError,
      () => arrange((a) => a.withFixedGeneratedValue(0)).generate(d6),
    ],
    [
      "The declared value 7 is outside the range",
      RangeError,
      () =>
        arrange((a) => a.withFixedManyGeneratedValues([1, 7])).generateMany({ count: 2, ...d6 }),
    ],
    [
      "The declared values hold 1 values, not 2",
      RangeError,
      () => arrange((a) => a.withFixedManyGeneratedValues([1])).generateMany({ count: 2, ...d6 }),
    ],
    [
      "The declared values [1, 1] are not distinct",
      RangeError,
      () =>
        arrange((a) => a.withFixedManyGeneratedValues([1, 1])).generateMany({
          count: 2,
          distinct: true,
          ...d6,
        }),
    ],
    [
      "The declared index 5 is past the 3 values",
      RangeError,
      () => arrange((a) => a.withFixedPickedIndex(5)).pick({ from: abc }),
    ],
    [
      "The declared index 0 has no chances of being picked",
      RangeError,
      () => arrange((a) => a.withFixedPickedIndex(0)).pick({ from: weighted }),
    ],
    [
      "The declared indexes hold 1 values, not 0",
      RangeError,
      () => arrange((a) => a.withFixedManyPickedIndexes([0])).pickMany({ from: [], count: 0 }),
    ],
    [
      "The declared indexes hold 1 values, not 2",
      RangeError,
      () => arrange((a) => a.withFixedManyPickedIndexes([0])).pickMany({ from: abc, count: 2 }),
    ],
    [
      // No value is picked, but the choices still have to be valid.
      "`chances` must be an integer of at least 0, got -1",
      RangeError,
      () =>
        arrange((a) => a.withFixedManyPickedIndexes([])).pickMany({
          from: [{ value: "a", chances: -1 }],
          count: 0,
        }),
    ],
    [
      "The declared index 5 is past the 3 values",
      RangeError,
      () => arrange((a) => a.withFixedManyPickedIndexes([5])).pickMany({ from: abc, count: 1 }),
    ],
    [
      "The declared index 0 has no chances of being picked",
      RangeError,
      () =>
        arrange((a) => a.withFixedManyPickedIndexes([0])).pickMany({ from: weighted, count: 1 }),
    ],
    [
      "The declared order has 2 items, not 3",
      RangeError,
      () => arrange((a) => a.withFixedShuffleOrder([1, 0])).toShuffled({ from: abc }),
    ],
    [
      "The declared outcome true cannot happen with this likelihood",
      RangeError,
      () => arrange((a) => a.withFixedHappensOutcome(true)).happens({ probability: 0 }),
    ],
  ])("%s", (message, type, act) => {
    expectError(act, type, message);
  });

  test("a shuffle order that is not an array", () => {
    expect(() => arrange((a) => a.withFixedShuffleOrder(untyped("01")))).toThrow(TypeError);
  });
});

describe("Seeded provider errors", () => {
  const seeded = (seed: number | string) =>
    createDeterministicProvider().asDrivenBy((drive) => drive.withSeed(seed));

  test("name an invalid seed", () => {
    expectError(() => seeded(untyped(true)), TypeError, "The seed must be a number or a string");
    expectError(() => seeded(0.5), RangeError, "The seed must be a safe integer, got 0.5");
  });

  test("name an algorithm that lost its create() since it was given", () => {
    const algorithm: Partial<typeof mulberry32PseudoRandomAlgorithm> = {
      ...mulberry32PseudoRandomAlgorithm,
    };
    const builder = createDeterministicProvider().asDrivenBy((drive) =>
      drive.withSeed(42).withAlgorithm(untyped(algorithm)),
    );
    Object.assign(algorithm, { create: undefined });
    expectError(
      () => builder.create(),
      TypeError,
      "withAlgorithm() takes a pseudorandom algorithm, e.g. sfc32PseudoRandomAlgorithm",
    );
  });
});
