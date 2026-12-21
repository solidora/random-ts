import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { createRandomProvider, type INativeRandomOptions } from "../src/index.ts";
import { describeRandomProviderContract } from "./contract.ts";
import { expectUniform } from "./statistics.ts";

describeRandomProviderContract("System provider", () => createRandomProvider().asNative().create());

describe("System provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("draws from Math.random, never from crypto", () => {
    const getRandomValues = vi.fn();
    vi.stubGlobal("crypto", { getRandomValues });
    vi.spyOn(Math, "random").mockReturnValue(0.75);
    const provider = createRandomProvider().asNative().create();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(0.75 * 2 ** 32);
    expect(Math.random).toHaveBeenCalledOnce();
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  test("turns the largest Math.random value into the largest word", () => {
    vi.spyOn(Math, "random").mockReturnValue(1 - Number.EPSILON / 2);
    const provider = createRandomProvider().asNative().create();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 32 - 1);
  });

  describe("draws evenly", () => {
    const provider = createRandomProvider().asNative().create();

    test("whole numbers", () => {
      expectUniform(() => provider.generate({ atLeast: 0, atMost: 9, as: "whole" }), 10);
    });

    test("fractional numbers", () => {
      expectUniform(
        () => Math.floor(provider.generate({ atLeast: 0, below: 1, as: "fractional" }) * 10),
        10,
      );
    });

    test("picks", () => {
      expectUniform(() => provider.pick({ from: [0, 1, 2, 3, 4] }), 5);
    });

    test("weighted picks, by their chances", () => {
      const from = [
        { value: 0, chances: 1 },
        { value: 1, chances: 3 },
      ];
      let ones = 0;
      for (let i = 0; i < 40_000; i++) ones += provider.pick({ from });
      expect(ones / 40_000).toBeCloseTo(0.75, 1);
    });

    test("every permutation of a small shuffle", () => {
      const permutations = ["abc", "acb", "bac", "bca", "cab", "cba"];
      expectUniform(
        () => permutations.indexOf(provider.toShuffled({ from: ["a", "b", "c"] }).join("")),
        6,
      );
    });

    test("every ordered pair of distinct numbers", () => {
      const pairs = ["0,1", "0,2", "1,0", "1,2", "2,0", "2,1"];
      expectUniform(
        () =>
          pairs.indexOf(
            provider
              .generateMany({ count: 2, atLeast: 0, atMost: 2, as: "whole", distinct: true })
              .join(),
          ),
        6,
      );
    });

    test("every float of a narrow range", () => {
      const floats = [1, 1 + Number.EPSILON, 1 + 2 * Number.EPSILON, 1 + 3 * Number.EPSILON];
      expectUniform(
        () =>
          floats.indexOf(
            provider.generateMany({
              count: 1,
              atLeast: 1,
              atMost: 1 + 3 * Number.EPSILON,
              as: "fractional",
              distinct: true,
            })[0],
          ),
        4,
      );
    });

    test("distinct weighted picks, by their chances", () => {
      const from = [
        { value: "a", chances: 1 },
        { value: "b", chances: 3 },
      ];
      let bFirst = 0;
      for (let i = 0; i < 40_000; i++) {
        bFirst += provider.pickMany({ from, count: 2, distinct: true })[0] === "b" ? 1 : 0;
      }
      expect(bFirst / 40_000).toBeCloseTo(0.75, 1);
    });

    test("events, by their chances", () => {
      let hits = 0;
      for (let i = 0; i < 40_000; i++) hits += provider.happens({ chances: 3, outOf: 10 }) ? 1 : 0;
      expect(hits / 40_000).toBeCloseTo(0.3, 1);
    });
  });
});

type GenerateBytes = (options: { length: number }) => Uint8Array;

/** A native secure source, as `@solidora/cryptography` marks its native `secureRandomness`. */
const secure = (generateBytes: GenerateBytes) =>
  ({ generateBytes, "solidora.secureSource": true }) as const;

const webCryptoBytes = secure(({ length }) =>
  globalThis.crypto.getRandomValues(new Uint8Array(length)),
);

describeRandomProviderContract("Secure provider", () =>
  createRandomProvider()
    .asNative((native) => native.withSecureSource(webCryptoBytes))
    .create(),
);

describe("Secure provider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("draws from the given source, never from Math.random", () => {
    const generateBytes = vi.fn(({ length }: { length: number }) => new Uint8Array(length));
    vi.spyOn(Math, "random");
    const provider = createRandomProvider()
      .asNative((native) => native.withSecureSource(secure(generateBytes)))
      .create();
    expect(provider.generate({ atLeast: 0, below: 4, as: "whole" })).toBe(0);
    expect(generateBytes).toHaveBeenCalledOnce();
    expect(Math.random).not.toHaveBeenCalled();
  });

  test("reads 256 words per generateBytes call of 1024 bytes, in order", () => {
    let filled = 0;
    const generateBytes = vi.fn(({ length }: { length: number }) => {
      const words = new Uint32Array(length / 4);
      for (let i = 0; i < words.length; i++) words[i] = filled++;
      return new Uint8Array(words.buffer);
    });
    const words = createRandomProvider()
      .asNative((native) => native.withSecureSource(secure(generateBytes)))
      .create()
      .generateMany({ atLeast: 0, atMost: 2 ** 32 - 1, as: "whole", count: 257 });
    expect(words).toEqual(Array.from({ length: 257 }, (_, i) => i));
    expect(generateBytes).toHaveBeenCalledTimes(2);
    expect(generateBytes).toHaveBeenCalledWith({ length: 1024 });
  });

  test("reads bytes that don't start on a word boundary", () => {
    const backing = new Uint8Array(1025);
    backing.fill(0xff, 1);
    const provider = createRandomProvider()
      .asNative((native) => native.withSecureSource(secure(() => backing.subarray(1))))
      .create();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 32 - 1);
  });

  test.each([
    ["too few bytes", ({ length }: { length: number }) => new Uint8Array(length - 1)],
    ["nothing", () => undefined as unknown as Uint8Array],
  ])("throws when the source returns %s", (_, generateBytes) => {
    const provider = createRandomProvider()
      .asNative((native) => native.withSecureSource(secure(generateBytes)))
      .create();
    expect(() => provider.generate({ atLeast: 0, below: 4, as: "whole" })).toThrow(
      new TypeError("The secure source must return a Uint8Array of the 1024 bytes asked for"),
    );
  });

  const deterministicLike = {
    generateBytes: ({ length }: { length: number }) => new Uint8Array(length),
  };
  const refusedSource = new TypeError(
    "withSecureSource() needs a native secure source, such as the secureRandomness of a native @solidora/cryptography provider; a deterministic source is refused",
  );
  test.each([
    ["a source without the mark, like deterministic bytes", deterministicLike],
    ["a mark other than true", { ...deterministicLike, "solidora.secureSource": "yes" }],
    ["a marked object that can't draw bytes", { "solidora.secureSource": true }],
    ["no source", undefined],
    ["null", null],
  ])("withSecureSource refuses %s", (_, source) => {
    expect(() =>
      createRandomProvider().asNative((native) =>
        native.withSecureSource(source as unknown as typeof webCryptoBytes),
      ),
    ).toThrow(refusedSource);
  });

  test("asNative refuses a function that sets no source", () => {
    expect(() =>
      createRandomProvider().asNative((native) => native as unknown as INativeRandomOptions<true>),
    ).toThrow(
      new TypeError(
        "asNative() needs a secure source, e.g. (native) => native.withSecureSource(source)",
      ),
    );
  });

  test.each([[{}], [null], ["source"]])("asNative refuses %o for a function", (configure) => {
    expect(() =>
      createRandomProvider().asNative(configure as unknown as () => INativeRandomOptions<true>),
    ).toThrow(
      new TypeError(
        "asNative() takes nothing, or a function, e.g. (native) => native.withSecureSource(source)",
      ),
    );
  });

  test("the configuration is read once: later calls on it change nothing", () => {
    let kept: INativeRandomOptions | undefined;
    const builder = createRandomProvider().asNative((native) => {
      kept = native;
      return native.withSecureSource(webCryptoBytes);
    });
    expect(() => kept!.withSecureSource(deterministicLike as never)).toThrow(TypeError);
    expect(builder.create().generate({ atLeast: 0, below: 2, as: "whole" })).toBeLessThan(2);
  });

  test("builds a new pool for each provider", () => {
    let calls = 0;
    const builder = createRandomProvider().asNative((native) =>
      native.withSecureSource(secure(({ length }) => new Uint8Array(length).fill(calls++))),
    );
    builder.create().generate({ atLeast: 0, below: 4, as: "whole" });
    expect(builder.create().generate({ atLeast: 0, below: 256, as: "whole" })).toBe(1);
  });

  test("draws evenly", () => {
    const provider = createRandomProvider()
      .asNative((native) => native.withSecureSource(webCryptoBytes))
      .create();
    expectUniform(() => provider.generate({ atLeast: 0, atMost: 9, as: "whole" }), 10);
  });
});
