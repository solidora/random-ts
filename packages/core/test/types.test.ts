import { expect, expectTypeOf, test } from "vite-plus/test";
import { createRandomProvider as createSystem, type ISecureRandomProvider } from "../src/index.ts";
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
  const provider = createSystem().asNative().create();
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
  const provider = createSystem().asNative().create();
  expectTypeOf(provider.pick({ from: ["a", "b"] })).toEqualTypeOf<string>();
  expectTypeOf(provider.pick({ from: [{ value: 1, chances: 2 }] })).toEqualTypeOf<number>();
});

test("shuffle cannot reorder a readonly array, toShuffled can copy it", () => {
  const provider = createSystem().asNative().create();
  const readonlyItems: readonly number[] = [1, 2];
  expectTypeOf(provider.toShuffled({ from: readonlyItems })).toEqualTypeOf<number[]>();
  expectTypeOf(provider.shuffle({ from: [1, 2] })).toEqualTypeOf<void>();
  // @ts-expect-error shuffle on a readonly array
  expect(() => provider.shuffle({ from: readonlyItems }));
});

test("generateMany and pickMany return arrays of the value type", () => {
  const provider = createSystem().asNative().create();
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
  const provider = createSystem().asNative().create();
  // @ts-expect-error both forms
  expect(() => provider.happens({ chances: 1, outOf: 2, probability: 0.5 }));
});

test("builders return the provider type their configuration calls for", () => {
  expectTypeOf(createSystem().asNative().create()).toEqualTypeOf<IRandomProvider>();
  expectTypeOf(createRandomProvider().asSeeded().create()).toEqualTypeOf<ISeededRandomProvider>();
  expectTypeOf(
    createRandomProvider().asSeeded().withSeed(1).create(),
  ).toEqualTypeOf<ISeededRandomProvider>();
  // @ts-expect-error withAlgorithm exists only on the seeded builder
  expect(() => createRandomProvider().asArranged().withAlgorithm);
  // @ts-expect-error there is no range on builders
  expect(() => createSystem().withRange);
});

test("arranged providers have exactly the declared roles", () => {
  const arranged = createRandomProvider().asArranged();
  expectTypeOf(
    arranged.withFixedGeneratedValue(1).create(),
  ).toEqualTypeOf<IRandomNumberGenerator>();
  expectTypeOf(arranged.withFixedPickedIndex(0).create()).toEqualTypeOf<IRandomPicker>();
  expectTypeOf(
    arranged.withFixedHappensOutcome(true).create(),
  ).toEqualTypeOf<IRandomEventDecider>();
  expectTypeOf(arranged.withFixedShuffleOrder([0]).create()).toEqualTypeOf<IRandomShuffler>();
  expectTypeOf(
    arranged.withFixedManyGeneratedValues([1]).create(),
  ).toEqualTypeOf<IRandomManyNumberGenerator>();
  expectTypeOf(
    arranged.withFixedManyPickedIndexes([0]).create(),
  ).toEqualTypeOf<IRandomManyPicker>();
  expectTypeOf(
    arranged.withFixedGeneratedValue(1).withPickedIndexSequence([0]).create(),
  ).toEqualTypeOf<IRandomNumberGenerator & IRandomPicker>();
  const full = createRandomProvider()
    .asArranged()
    .withGeneratedValueSequence([1])
    .withManyGeneratedValuesSequence([[1]], { whenExhausted: "cycle" })
    .withPickedIndexSequence([0], { whenExhausted: "repeatLast" })
    .withManyPickedIndexesSequence([[0]])
    .withHappensOutcomeSequence([true], { whenExhausted: "throw" })
    .withShuffleOrderSequence([[0]])
    .create();
  expectTypeOf(full).toExtend<IRandomProvider>();

  const generatorOnly = arranged.withFixedGeneratedValue(1).create();
  // @ts-expect-error pick was not declared
  expect(() => generatorOnly.pick);
  // @ts-expect-error nothing declared, nothing to create
  expect(() => arranged.create);
  // @ts-expect-error a fixed role takes one value, not a list
  expect(() => arranged.withFixedGeneratedValue([1]));
  // @ts-expect-error a sequence takes a list
  expect(() => arranged.withGeneratedValueSequence(1));
  // @ts-expect-error a fixed role takes one list, not a list of lists
  expect(() => arranged.withFixedManyGeneratedValues([[1]]));
  // @ts-expect-error whenExhausted only knows throw, cycle and repeatLast
  expect(() => arranged.withGeneratedValueSequence([1], { whenExhausted: "loop" }));
  // @ts-expect-error fixed roles take no sequence options
  expect(() => arranged.withFixedGeneratedValue(1, { whenExhausted: "cycle" }));
  // @ts-expect-error asFixed and asSequential became asArranged
  expect(() => createRandomProvider().asFixed);
});

test("only asNative({ secureSource }) builds an ISecureRandomProvider", () => {
  const generateBytes = ({ length }: { length: number }) => new Uint8Array(length);
  const secureSource = { generateBytes, "solidora.secureSource": true } as const;
  const secure = createSystem().asNative({ secureSource }).create();
  expectTypeOf(secure).toExtend<IRandomProvider>();
  expectTypeOf(createSystem().asNative().create()).toEqualTypeOf<IRandomProvider>();
  const needsSecure = (random: ISecureRandomProvider): ISecureRandomProvider => random;
  expect(needsSecure(secure)).toBe(secure);
  // @ts-expect-error a Math.random provider is not secure
  expect(needsSecure(createSystem().asNative().create()));
  // @ts-expect-error a seeded provider is not secure
  expect(needsSecure(createRandomProvider().asSeeded().create()));
});

test("asNative refuses an unmarked source, such as deterministic bytes", () => {
  const deterministicBytes = {
    generateBytes: ({ length }: { length: number }) => new Uint8Array(length),
  };
  // @ts-expect-error the source lacks the native secure source mark
  expect(() => createSystem().asNative({ secureSource: deterministicBytes })).toThrow(TypeError);
});

test("the native builder needs a mode before create()", () => {
  // @ts-expect-error pick asNative() first
  expect(() => createSystem().create());
});
