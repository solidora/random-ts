import { expect, expectTypeOf, test } from "vite-plus/test";
import {
  bestEffortRandomSource,
  createRandomProvider as createSystem,
  cryptoRandomSource,
  type IBestEffortRandomSource,
  type IMathRandomSource,
  type INativeRandomOptions,
  type INativeRandomSource,
  type ISecureRandom,
  type ISecureRandomProvider,
  mathRandomSource,
} from "../src/index.ts";
import {
  createRandomProvider,
  type IRandomEventDecider,
  type IRandomManyNumberGenerator,
  type IRandomManyPicker,
  type IRandomNumberGenerator,
  type IRandomPicker,
  type IRandomShuffler,
  type IRandomProvider,
  type IArrangedRandomOptions,
  type IDrivenRandomOptions,
  type ISeededRandomProvider,
  mulberry32PseudoRandomAlgorithm,
  sfc32PseudoRandomAlgorithm,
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
  const seeded = createRandomProvider().asDrivenBy((drive) => drive.withSeed(1));
  expectTypeOf(seeded.create()).toEqualTypeOf<ISeededRandomProvider>();
  const both = createRandomProvider().asDrivenBy((drive) =>
    drive.withAlgorithm(mulberry32PseudoRandomAlgorithm).withSeed("a"),
  );
  expectTypeOf(both.create()).toEqualTypeOf<ISeededRandomProvider>();
  const noSeed = (drive: IDrivenRandomOptions) => drive.withAlgorithm(sfc32PseudoRandomAlgorithm);
  // @ts-expect-error the seed is required
  expect(() => createRandomProvider().asDrivenBy(noSeed));
  // @ts-expect-error asDrivenBy takes a function
  expect(() => createRandomProvider().asDrivenBy());
  // @ts-expect-error asSeeded became asDrivenBy((drive) => drive.withSeed(seed))
  expect(() => createRandomProvider().asSeeded);
  // @ts-expect-error the seed and algorithm belong inside asDrivenBy
  expect(() => seeded.withSeed);
  // @ts-expect-error there is no range on builders
  expect(() => createSystem().withRange);
});

test("arranged providers have exactly the declared roles", () => {
  const arrange = <TRoles extends object>(
    declare: (arrange: IArrangedRandomOptions) => IArrangedRandomOptions<TRoles>,
  ) => createRandomProvider().asArranged(declare).create();
  expectTypeOf(
    arrange((a) => a.withFixedGeneratedValue(1)),
  ).toEqualTypeOf<IRandomNumberGenerator>();
  expectTypeOf(arrange((a) => a.withFixedPickedIndex(0))).toEqualTypeOf<IRandomPicker>();
  expectTypeOf(
    arrange((a) => a.withFixedHappensOutcome(true)),
  ).toEqualTypeOf<IRandomEventDecider>();
  expectTypeOf(arrange((a) => a.withFixedShuffleOrder([0]))).toEqualTypeOf<IRandomShuffler>();
  expectTypeOf(
    arrange((a) => a.withFixedManyGeneratedValues([1])),
  ).toEqualTypeOf<IRandomManyNumberGenerator>();
  expectTypeOf(
    arrange((a) => a.withFixedManyPickedIndexes([0])),
  ).toEqualTypeOf<IRandomManyPicker>();
  expectTypeOf(
    arrange((a) => a.withFixedGeneratedValue(1).withPickedIndexSequence([0])),
  ).toEqualTypeOf<IRandomNumberGenerator & IRandomPicker>();
  const full = arrange((a) =>
    a
      .withGeneratedValueSequence([1])
      .withManyGeneratedValuesSequence([[1]], { whenExhausted: "cycle" })
      .withPickedIndexSequence([0], { whenExhausted: "repeatLast" })
      .withManyPickedIndexesSequence([[0]])
      .withHappensOutcomeSequence([true], { whenExhausted: "throw" })
      .withShuffleOrderSequence([[0]]),
  );
  expectTypeOf(full).toExtend<IRandomProvider>();

  const generatorOnly = arrange((a) => a.withFixedGeneratedValue(1));
  // @ts-expect-error pick was not declared
  expect(() => generatorOnly.pick);
  const nothing = (a: IArrangedRandomOptions) => a;
  // @ts-expect-error nothing declared, nothing to create
  expect(() => createRandomProvider().asArranged(nothing));
  const a = {} as IArrangedRandomOptions;
  // @ts-expect-error a fixed role takes one value, not a list
  expect(() => a.withFixedGeneratedValue([1]));
  // @ts-expect-error a sequence takes a list
  expect(() => a.withGeneratedValueSequence(1));
  // @ts-expect-error a fixed role takes one list, not a list of lists
  expect(() => a.withFixedManyGeneratedValues([[1]]));
  // @ts-expect-error whenExhausted only knows throw, cycle and repeatLast
  expect(() => a.withGeneratedValueSequence([1], { whenExhausted: "loop" }));
  // @ts-expect-error fixed roles take no sequence options
  expect(() => a.withFixedGeneratedValue(1, { whenExhausted: "cycle" }));
  const picker = createRandomProvider().asArranged((b) => b.withFixedPickedIndex(0));
  // @ts-expect-error declarations live inside asArranged, not on its builder
  expect(() => picker.withFixedPickedIndex);
  // @ts-expect-error asFixed and asSequential became asArranged
  expect(() => createRandomProvider().asFixed);
});

test('only conformTo("secure") builds a provider typed as secure', () => {
  const secure = createSystem().asNative().conformTo("secure").create();
  expectTypeOf(secure).toEqualTypeOf<ISecureRandomProvider>();
  expectTypeOf(createSystem().asNative().create()).toEqualTypeOf<IRandomProvider>();
  const mathRandom = createSystem()
    .asNative((native) => native.withSource(mathRandomSource))
    .create();
  const bestEffort = createSystem()
    .asNative((native) => native.withSource(bestEffortRandomSource))
    .create();
  expectTypeOf(mathRandom).toEqualTypeOf<IRandomProvider>();
  expectTypeOf(bestEffort).toEqualTypeOf<IRandomProvider>();
  const needsSecure = (random: ISecureRandomProvider): ISecureRandomProvider => random;
  expect(needsSecure(secure)).toBe(secure);
  // @ts-expect-error the best effort default may fall back to Math.random: not secure
  expect(() => needsSecure(createSystem().asNative().create()));
  // @ts-expect-error the Math.random source is not secure
  expect(() => needsSecure(mathRandom));
  // @ts-expect-error the best effort source is not secure
  expect(() => needsSecure(bestEffort));
  const seeded = createRandomProvider()
    .asDrivenBy((drive) => drive.withSeed(1))
    .create();
  // @ts-expect-error a seeded provider is not secure without conformTo("secure")
  expect(() => needsSecure(seeded));
  const noSource = (native: INativeRandomOptions) => native;
  // @ts-expect-error a function must set a source
  expect(() => createSystem().asNative(noSource));
  const sourced = createSystem().asNative((native) => native.withSource(mathRandomSource));
  // @ts-expect-error conformTo("secure") draws from cryptoRandomSource only
  expect(() => sourced.conformTo("secure"));
  const bestEffortSourced = createSystem().asNative((native) =>
    native.withSource(bestEffortRandomSource),
  );
  // @ts-expect-error the best effort source may fall back: it can't conform to secure
  expect(() => bestEffortSourced.conformTo("secure"));
  const crypto = createSystem().asNative((native) => native.withSource(cryptoRandomSource));
  expectTypeOf(crypto.create()).toEqualTypeOf<IRandomProvider>();
  expectTypeOf(crypto.conformTo("secure").create()).toEqualTypeOf<ISecureRandomProvider>();
  // @ts-expect-error withSource(cryptoRandomSource) alone is not typed as secure
  expect(() => needsSecure(crypto.create()));
  // @ts-expect-error "secure" is the only contract
  expect(() => createSystem().asNative().conformTo("fast"));
  // @ts-expect-error conformTo comes once
  expect(() => createSystem().asNative().conformTo("secure").conformTo("secure"));
});

test("withSource takes the native sources only", () => {
  const bytes = { generateBytes: ({ length }: { length: number }) => new Uint8Array(length) };
  const configure = (native: INativeRandomOptions) =>
    // @ts-expect-error a byte source is not a native source
    native.withSource(bytes);
  expect(() => createSystem().asNative(configure)).toThrow(TypeError);
  const lookAlike = (native: INativeRandomOptions) =>
    // @ts-expect-error a look-alike lacks the native source mark
    native.withSource({ name: "mathRandom" });
  expect(() => createSystem().asNative(lookAlike)).toThrow(TypeError);
});

test("the last withSource() call sets the native state", () => {
  const mathLast = createSystem().asNative((native) =>
    native.withSource(cryptoRandomSource).withSource(mathRandomSource),
  );
  // @ts-expect-error mathRandomSource was set last: it can't conform to secure
  expect(() => mathLast.conformTo("secure"));
  const cryptoLast = createSystem().asNative((native) =>
    native.withSource(bestEffortRandomSource).withSource(cryptoRandomSource),
  );
  expectTypeOf(cryptoLast.conformTo("secure").create()).toEqualTypeOf<ISecureRandomProvider>();
  const anySource: INativeRandomSource = cryptoRandomSource;
  const widened = createSystem().asNative((native) => native.withSource(anySource));
  // @ts-expect-error a source typed as any native source may not be cryptoRandomSource
  expect(() => widened.conformTo("secure"));
  expectTypeOf(mathRandomSource).toEqualTypeOf<IMathRandomSource>();
  expectTypeOf(bestEffortRandomSource).toEqualTypeOf<IBestEffortRandomSource>();
});

test("deterministic providers conform to secure as test doubles", () => {
  const needsSecure = (random: ISecureRandomProvider): ISecureRandomProvider => random;
  const seeded = createRandomProvider()
    .asDrivenBy((drive) => drive.withSeed(1))
    .conformTo("secure")
    .create();
  expectTypeOf(seeded).toEqualTypeOf<ISeededRandomProvider & ISecureRandom>();
  expect(needsSecure(seeded)).toBe(seeded);
  const bytes = { generateBytes: ({ length }: { length: number }) => new Uint8Array(length) };
  const byteDriven = createRandomProvider().asDrivenBy((drive) => drive.withSource(bytes));
  expectTypeOf(byteDriven.create()).toEqualTypeOf<IRandomProvider>();
  expectTypeOf(byteDriven.conformTo("secure").create()).toEqualTypeOf<
    IRandomProvider & ISecureRandom
  >();
  const picker = createRandomProvider()
    .asArranged((arrange) => arrange.withFixedPickedIndex(0))
    .conformTo("secure")
    .create();
  expectTypeOf(picker).toEqualTypeOf<IRandomPicker & ISecureRandom>();
  const needsSecurePicker = (random: IRandomPicker & ISecureRandom) => random;
  expect(needsSecurePicker(picker)).toBe(picker);
  // @ts-expect-error an arranged picker lacks the other roles of a full secure provider
  expect(() => needsSecure(picker));
  const plainPicker = createRandomProvider()
    .asArranged((arrange) => arrange.withFixedPickedIndex(0))
    .create();
  // @ts-expect-error without conformTo("secure"), an arranged picker is not secure
  expect(() => needsSecurePicker(plainPicker));
});

test("asDrivenBy takes a seed or a source, never both", () => {
  const bytes = { generateBytes: ({ length }: { length: number }) => new Uint8Array(length) };
  const d = {} as IDrivenRandomOptions;
  // @ts-expect-error no seed after a source
  expect(() => d.withSource(bytes).withSeed(1));
  // @ts-expect-error no algorithm after a source
  expect(() => d.withSource(bytes).withAlgorithm(sfc32PseudoRandomAlgorithm));
  // @ts-expect-error no source after a seed
  expect(() => d.withSeed(1).withSource(bytes));
  // @ts-expect-error no source after an algorithm
  expect(() => d.withAlgorithm(sfc32PseudoRandomAlgorithm).withSource(bytes));
  // @ts-expect-error a source must draw bytes
  expect(() => d.withSource({}));
});

test("the native builder needs a mode before create()", () => {
  // @ts-expect-error pick asNative() first
  expect(() => createSystem().create());
});
