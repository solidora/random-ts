import { expect, expectTypeOf, test } from "vite-plus/test";
import { createRandomProvider as createSystem } from "../src/index.ts";
import {
  createRandomProvider,
  type IRandomEventDecider,
  type IRandomManyNumberGenerator,
  type IRandomManyPicker,
  type IRandomNumberGenerator,
  type IRandomPicker,
  type IRandomShuffler,
  type IRandomProvider,
  type ISeededRandomProvider,
} from "../src/deterministic.ts";

// These tests run in the type checker (`vp check`): each @ts-expect-error must stay an error.
test("generate needs exactly one lower bound, one upper bound and `as`", () => {
  const provider = createSystem().create();
  provider.generate({ atLeast: 1, atMost: 6, as: "whole" });
  provider.generate({ above: 0, below: 1, as: "fractional" });
  // @ts-expect-error `as` is required
  expect(() => provider.generate({ atLeast: 1, atMost: 6 }));
  // @ts-expect-error two lower bounds
  expect(() => provider.generate({ atLeast: 1, above: 1, atMost: 6, as: "whole" }));
  // @ts-expect-error no upper bound
  expect(() => provider.generate({ atLeast: 1, as: "whole" }));
});

test("pick returns the value type, weighted or not", () => {
  const provider = createSystem().create();
  expectTypeOf(provider.pick({ from: ["a", "b"] })).toEqualTypeOf<string>();
  expectTypeOf(provider.pick({ from: [{ value: 1, chances: 2 }] })).toEqualTypeOf<number>();
});

test("shuffle cannot reorder a readonly array, toShuffled can copy it", () => {
  const provider = createSystem().create();
  const readonlyItems: readonly number[] = [1, 2];
  expectTypeOf(provider.toShuffled({ from: readonlyItems })).toEqualTypeOf<number[]>();
  expectTypeOf(provider.shuffle({ from: [1, 2] })).toEqualTypeOf<void>();
  // @ts-expect-error shuffle on a readonly array
  expect(() => provider.shuffle({ from: readonlyItems }));
});

test("generateMany and pickMany return arrays of the value type", () => {
  const provider = createSystem().create();
  expectTypeOf(
    provider.generateMany({ count: 2, atLeast: 1, atMost: 6, as: "whole", distinct: true }),
  ).toEqualTypeOf<number[]>();
  expectTypeOf(provider.pickMany({ from: ["a", "b"], count: 2 })).toEqualTypeOf<string[]>();
  expectTypeOf(
    provider.pickMany({ from: [{ value: 1, chances: 2 }], count: 1, distinct: true }),
  ).toEqualTypeOf<number[]>();
  // @ts-expect-error count is required
  expect(() => provider.generateMany({ atLeast: 1, atMost: 6, as: "whole" }));
  // @ts-expect-error count is required
  expect(() => provider.pickMany({ from: ["a"] }));
});

test("happens takes chances and outOf, or probability, not both", () => {
  const provider = createSystem().create();
  // @ts-expect-error both forms
  expect(() => provider.happens({ chances: 1, outOf: 2, probability: 0.5 }));
});

test("builders return the provider type their configuration calls for", () => {
  expectTypeOf(createSystem().create()).toEqualTypeOf<IRandomProvider>();
  expectTypeOf(createRandomProvider().asSeeded().create()).toEqualTypeOf<ISeededRandomProvider>();
  expectTypeOf(
    createRandomProvider().asSeeded().withSeed(1).create(),
  ).toEqualTypeOf<ISeededRandomProvider>();
  // @ts-expect-error withAlgorithm exists only on the seeded builder
  expect(() => createRandomProvider().asFixed().withAlgorithm);
  // @ts-expect-error there is no range on builders
  expect(() => createSystem().withRange);
});

test("fixed and sequential providers have exactly the declared roles", () => {
  const fixed = createRandomProvider().asFixed();
  expectTypeOf(fixed.withGeneratedValue(1).create()).toEqualTypeOf<IRandomNumberGenerator>();
  expectTypeOf(fixed.withPickedIndex(0).create()).toEqualTypeOf<IRandomPicker>();
  expectTypeOf(fixed.withHappensBeing(true).create()).toEqualTypeOf<IRandomEventDecider>();
  expectTypeOf(fixed.withShuffleOrder([0]).create()).toEqualTypeOf<IRandomShuffler>();
  expectTypeOf(
    fixed.withManyGeneratedValues([1]).create(),
  ).toEqualTypeOf<IRandomManyNumberGenerator>();
  expectTypeOf(fixed.withManyPickedIndexes([0]).create()).toEqualTypeOf<IRandomManyPicker>();
  expectTypeOf(fixed.withGeneratedValue(1).withPickedIndex(0).create()).toEqualTypeOf<
    IRandomNumberGenerator & IRandomPicker
  >();
  const full = createRandomProvider()
    .asSequential()
    .withGeneratedValues([1])
    .withManyGeneratedValueLists([[1]])
    .withPickedIndexes([0])
    .withManyPickedIndexLists([[0]])
    .withHappensBeing([true])
    .withShuffleOrders([[0]])
    .create();
  expectTypeOf(full).toExtend<IRandomProvider>();

  const generatorOnly = fixed.withGeneratedValue(1).create();
  // @ts-expect-error pick was not declared
  expect(() => generatorOnly.pick);
  // @ts-expect-error nothing declared, nothing to create
  expect(() => fixed.create);
  // @ts-expect-error a fixed builder takes one value, not a list
  expect(() => fixed.withGeneratedValue([1]));
  // @ts-expect-error a sequential builder takes a list
  expect(() => createRandomProvider().asSequential().withGeneratedValues(1));
  // @ts-expect-error singular names belong to the fixed builder
  expect(() => createRandomProvider().asSequential().withGeneratedValue);
  // @ts-expect-error a fixed builder takes one list, not a list of lists
  expect(() => fixed.withManyGeneratedValues([[1]]));
  // @ts-expect-error lists of lists belong to the sequential builder
  expect(() => fixed.withManyGeneratedValueLists);
});
