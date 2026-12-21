import { describe, expect, test, vi } from "vite-plus/test";
import {
  createRandomProvider,
  type IDrivenRandomOptions,
  type ISecureRandomByteGenerator,
  type IPseudoRandomAlgorithm,
  type ISourceDrivenRandomOptions,
  mulberry32PseudoRandomAlgorithm,
} from "../src/deterministic.ts";
import { describeRandomProviderContract } from "./contract.ts";

/** A deterministic byte source returning `0, 1, 2, …` modulo 256, like an arranged one. */
const countingBytes = () => {
  let next = 0;
  return {
    generateBytes: vi.fn(({ length }: { length: number }) =>
      Uint8Array.from({ length }, () => next++ % 256),
    ),
  };
};

const fromBytes = (source: ISecureRandomByteGenerator = countingBytes()) =>
  createRandomProvider()
    .asDrivenBy((drive) => drive.withSource(source))
    .create();

describeRandomProviderContract("Byte-driven provider", () => {
  let state = 1;
  return fromBytes({
    generateBytes: ({ length }) =>
      Uint8Array.from({ length }, () => {
        state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
        return state >>> 24;
      }),
  });
});

describe("Byte-driven provider", () => {
  test("reads exactly 4 bytes per word, little-endian", () => {
    const source = countingBytes();
    const words = fromBytes(source).generateMany({
      atLeast: 0,
      atMost: 2 ** 32 - 1,
      as: "whole",
      count: 2,
    });
    expect(words).toEqual([0x03_02_01_00, 0x07_06_05_04]);
    expect(source.generateBytes).toHaveBeenCalledTimes(2);
    expect(source.generateBytes).toHaveBeenCalledWith({ length: 4 });
  });

  test("draws nothing until a value is asked for", () => {
    const source = countingBytes();
    fromBytes(source);
    expect(source.generateBytes).not.toHaveBeenCalled();
  });

  test.each([
    ["too few bytes", () => new Uint8Array(3)],
    ["nothing", () => undefined as unknown as Uint8Array],
    ["an array of numbers", () => [0, 0, 0, 0] as unknown as Uint8Array],
  ])("throws when the source returns %s", (_, generateBytes) => {
    const provider = fromBytes({ generateBytes });
    expect(() => provider.generate({ atLeast: 0, below: 4, as: "whole" })).toThrow(
      new TypeError("The byte source must return a Uint8Array of the 4 bytes asked for"),
    );
  });
});

/** Calls what the types forbid, to check the runtime refuses it too. */
const loose = (options: object) => options as IDrivenRandomOptions;

describe("Driven options", () => {
  const bytes = countingBytes();
  const mixError = new TypeError("asDrivenBy() takes a seed or a source, not both");

  test.each([
    [
      "withSeed after withSource",
      (d: IDrivenRandomOptions) => loose(d.withSource(bytes)).withSeed(1),
    ],
    [
      "withAlgorithm after withSource",
      (d: IDrivenRandomOptions) =>
        loose(d.withSource(bytes)).withAlgorithm(mulberry32PseudoRandomAlgorithm),
    ],
    [
      "withSource after withSeed",
      (d: IDrivenRandomOptions) => loose(d.withSeed(1)).withSource(bytes),
    ],
    [
      "withSource after withAlgorithm",
      (d: IDrivenRandomOptions) =>
        loose(d.withAlgorithm(mulberry32PseudoRandomAlgorithm)).withSource(bytes),
    ],
  ])("refuses %s", (_, drive) => {
    expect(() => createRandomProvider().asDrivenBy(drive as never)).toThrow(mixError);
  });

  test("the last source wins", () => {
    const first = countingBytes();
    const provider = createRandomProvider()
      .asDrivenBy((drive) => drive.withSource(first).withSource(bytes))
      .create();
    provider.generate({ atLeast: 0, below: 4, as: "whole" });
    expect(first.generateBytes).not.toHaveBeenCalled();
  });

  test.each([
    ["no source", undefined],
    ["null", null],
    ["an object without generateBytes", {}],
  ])("withSource refuses %s", (_, source) => {
    expect(() =>
      createRandomProvider().asDrivenBy((drive) => drive.withSource(source as never)),
    ).toThrow(new TypeError("withSource() takes a byte source: an object with generateBytes()"));
  });

  test("withSource refuses a native secure source", () => {
    const native = { ...bytes, "solidora.secureSource": true } as const;
    expect(() =>
      createRandomProvider().asDrivenBy((drive) => drive.withSource(native as never)),
    ).toThrow(
      new TypeError(
        "withSource() refuses a native secure source: its values would not be deterministic; use the secureRandomness of a deterministic @solidora/cryptography provider",
      ),
    );
  });

  test.each([
    ["undefined", undefined],
    ["an object without create", { name: "fake" }],
  ])("withAlgorithm refuses %s", (_, algorithm) => {
    expect(() =>
      createRandomProvider().asDrivenBy((drive) =>
        drive.withSeed(1).withAlgorithm(algorithm as never),
      ),
    ).toThrow(
      new TypeError(
        "withAlgorithm() takes a pseudorandom algorithm, e.g. sfc32PseudoRandomAlgorithm",
      ),
    );
  });

  test("create() refuses an algorithm that doesn't start a generator", () => {
    const broken = { name: "broken", create: () => 42 } as unknown as IPseudoRandomAlgorithm;
    const builder = createRandomProvider().asDrivenBy((drive) =>
      drive.withSeed(1).withAlgorithm(broken),
    );
    expect(() => builder.create()).toThrow(
      new TypeError("The broken algorithm must return a function from create()"),
    );
  });

  test("asDrivenBy refuses a function returning something else than its options", () => {
    expect(() =>
      createRandomProvider().asDrivenBy((drive) => {
        drive.withSource(bytes);
        return {} as ISourceDrivenRandomOptions;
      }),
    ).toThrow(
      new TypeError(
        "asDrivenBy() needs its function to return what it was given, e.g. (drive) => drive.withSeed(42)",
      ),
    );
  });
});

describe("conformTo", () => {
  test("keeps a seeded provider's values and seed", () => {
    const plain = createRandomProvider()
      .asDrivenBy((drive) => drive.withSeed(7))
      .create();
    const secure = createRandomProvider()
      .asDrivenBy((drive) => drive.withSeed(7))
      .conformTo("secure")
      .create();
    expect(secure.seed).toBe(7);
    expect(secure.generate({ atLeast: 0, below: 1000, as: "whole" })).toBe(
      plain.generate({ atLeast: 0, below: 1000, as: "whole" }),
    );
  });

  test("keeps a byte-driven provider's values", () => {
    const secure = createRandomProvider()
      .asDrivenBy((drive) => drive.withSource(countingBytes()))
      .conformTo("secure")
      .create();
    expect(secure.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(0x03_02_01_00);
  });

  test("keeps an arranged provider's declared roles only", () => {
    const secure = createRandomProvider()
      .asArranged((arrange) => arrange.withFixedPickedIndex(1))
      .conformTo("secure")
      .create();
    expect(secure.pick({ from: ["a", "b"] })).toBe("b");
    expect("generate" in secure).toBe(false);
  });

  test.each([["fast"], [undefined]])("refuses %o", (contract) => {
    expect(() =>
      createRandomProvider()
        .asArranged((arrange) => arrange.withFixedPickedIndex(1))
        .conformTo(contract as "secure"),
    ).toThrow(TypeError);
    expect(() =>
      createRandomProvider()
        .asDrivenBy((drive) => drive.withSeed(1))
        .conformTo(contract as "secure"),
    ).toThrow(TypeError);
  });
});
