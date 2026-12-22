import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import {
  bestEffortRandomSource,
  createRandomProvider,
  cryptoRandomSource,
  type IMathRandomSourcedNativeRandomOptions,
  type INativeRandomOptions,
  mathRandomSource,
} from "../src/index.ts";
import { describeRandomProviderContract } from "./contract.ts";
import { expectUniform } from "./statistics.ts";

describeRandomProviderContract("Native provider, best effort", () =>
  createRandomProvider().asNative().create(),
);
describeRandomProviderContract("Native provider, Math.random source", () =>
  createRandomProvider()
    .asNative((native) => native.withSource(mathRandomSource))
    .create(),
);

test("the native sources have a name", () => {
  const sources = [cryptoRandomSource, mathRandomSource, bestEffortRandomSource];
  expect(sources.map(({ name }) => name)).toEqual(["crypto", "mathRandom", "bestEffort"]);
});

describe("System provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const mathRandom = () =>
    createRandomProvider()
      .asNative((native) => native.withSource(mathRandomSource))
      .create();

  test("the Math.random source draws from Math.random, never from crypto", () => {
    const getRandomValues = vi.fn();
    vi.stubGlobal("crypto", { getRandomValues });
    vi.spyOn(Math, "random").mockReturnValue(0.75);
    const provider = mathRandom();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(0.75 * 2 ** 32);
    expect(Math.random).toHaveBeenCalledOnce();
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  test("turns the largest Math.random value into the largest word", () => {
    vi.spyOn(Math, "random").mockReturnValue(1 - Number.EPSILON / 2);
    expect(mathRandom().generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 32 - 1);
  });

  test.each([
    ["asNative()", () => createRandomProvider().asNative().create()],
    [
      "withSource(bestEffortRandomSource)",
      () =>
        createRandomProvider()
          .asNative((native) => native.withSource(bestEffortRandomSource))
          .create(),
    ],
  ])("%s draws from crypto.getRandomValues, 1024 bytes at a time", (_, create) => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes.fill(0xff));
    vi.stubGlobal("crypto", { getRandomValues });
    vi.spyOn(Math, "random");
    const provider = create();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 32 - 1);
    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(getRandomValues.mock.calls[0][0]).toHaveLength(1024);
    expect(Math.random).not.toHaveBeenCalled();
  });

  test.each([[undefined], [{}], [{ getRandomValues: "no" }]])(
    "the best effort source falls back to Math.random when crypto is %o",
    (crypto) => {
      vi.stubGlobal("crypto", crypto);
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      const provider = createRandomProvider().asNative().create();
      expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 31);
      expect(Math.random).toHaveBeenCalledOnce();
    },
  );

  test("the best effort source picks crypto or Math.random when each provider is created", () => {
    const builder = createRandomProvider().asNative();
    vi.stubGlobal("crypto", undefined);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    builder.create().generate({ atLeast: 0, below: 2, as: "whole" });
    expect(Math.random).toHaveBeenCalledOnce();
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

const secureProvider = () => createRandomProvider().asNative().conformTo("secure").create();

describeRandomProviderContract("Secure provider", secureProvider);

describe("Secure provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("draws from crypto.getRandomValues, never from Math.random", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes);
    vi.stubGlobal("crypto", { getRandomValues });
    vi.spyOn(Math, "random");
    expect(secureProvider().generate({ atLeast: 0, below: 4, as: "whole" })).toBe(0);
    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(Math.random).not.toHaveBeenCalled();
  });

  test("reads 256 words per getRandomValues call of 1024 bytes, in order", () => {
    let filled = 0;
    const getRandomValues = vi.fn((bytes: Uint8Array) => {
      const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
      for (let i = 0; i < words.length; i++) words[i] = filled++;
      return bytes;
    });
    vi.stubGlobal("crypto", { getRandomValues });
    const words = secureProvider().generateMany({
      atLeast: 0,
      atMost: 2 ** 32 - 1,
      as: "whole",
      count: 257,
    });
    expect(words).toEqual(Array.from({ length: 257 }, (_, i) => i));
    expect(getRandomValues).toHaveBeenCalledTimes(2);
    expect(getRandomValues.mock.calls[0][0]).toHaveLength(1024);
  });

  test.each([[undefined], [{}], [{ getRandomValues: "no" }]])(
    "create() throws when crypto is %o: no Math.random fallback",
    (crypto) => {
      const builder = createRandomProvider().asNative().conformTo("secure");
      vi.stubGlobal("crypto", crypto);
      vi.spyOn(Math, "random");
      expect(() => builder.create()).toThrow(
        new TypeError("cryptoRandomSource needs crypto.getRandomValues, which this runtime lacks"),
      );
      expect(Math.random).not.toHaveBeenCalled();
    },
  );

  test("throws when getRandomValues returns something else than the bytes asked for", () => {
    vi.stubGlobal("crypto", { getRandomValues: () => undefined });
    expect(() => secureProvider().generate({ atLeast: 0, below: 4, as: "whole" })).toThrow(
      new TypeError("The secure source must return a Uint8Array of the 1024 bytes asked for"),
    );
  });

  test.each([["fast"], [undefined], [1]])("conformTo refuses %o", (contract) => {
    expect(() =>
      createRandomProvider()
        .asNative()
        .conformTo(contract as "secure"),
    ).toThrow(
      new TypeError(
        `conformTo() takes "secure", not ${typeof contract === "string" ? `"${contract}"` : String(contract)}`,
      ),
    );
  });

  test.each([
    ["mathRandomSource", mathRandomSource, "mathRandom"],
    ["bestEffortRandomSource", bestEffortRandomSource, "bestEffort"],
  ])("conformTo refuses a provider whose source withSource(%s) set", (_, source, name) => {
    const builder = createRandomProvider().asNative((native) => native.withSource(source));
    expect(() =>
      (builder as unknown as { conformTo(contract: "secure"): unknown }).conformTo("secure"),
    ).toThrow(
      new TypeError(
        `conformTo("secure") draws from cryptoRandomSource only, not ${name}; use withSource(cryptoRandomSource), or no withSource()`,
      ),
    );
  });

  test('withSource(cryptoRandomSource).conformTo("secure") is the same as the shortcut', () => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.map((_, i) => i) });
    const explicit = createRandomProvider()
      .asNative((native) => native.withSource(cryptoRandomSource))
      .conformTo("secure")
      .create();
    const range = { atLeast: 0, atMost: 2 ** 32 - 1, as: "whole", count: 3 } as const;
    expect(explicit.generateMany(range)).toEqual(secureProvider().generateMany(range));
  });

  test("builds a new pool for each provider", () => {
    let calls = 0;
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(calls++) });
    const builder = createRandomProvider().asNative().conformTo("secure");
    builder.create().generate({ atLeast: 0, below: 4, as: "whole" });
    expect(builder.create().generate({ atLeast: 0, below: 256, as: "whole" })).toBe(1);
  });

  test("draws evenly", () => {
    const provider = secureProvider();
    expectUniform(() => provider.generate({ atLeast: 0, atMost: 9, as: "whole" }), 10);
  });
});

describe("Crypto source", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const crypto = () =>
    createRandomProvider()
      .asNative((native) => native.withSource(cryptoRandomSource))
      .create();

  test("draws from crypto.getRandomValues only, never from Math.random", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes.fill(0xff));
    vi.stubGlobal("crypto", { getRandomValues });
    vi.spyOn(Math, "random");
    expect(crypto().generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(2 ** 32 - 1);
    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(Math.random).not.toHaveBeenCalled();
  });

  test("create() throws where the runtime lacks crypto.getRandomValues", () => {
    vi.stubGlobal("crypto", undefined);
    expect(() => crypto()).toThrow(
      new TypeError("cryptoRandomSource needs crypto.getRandomValues, which this runtime lacks"),
    );
  });
});

describe("Native options", () => {
  const refusedSource = new TypeError(
    "withSource() takes cryptoRandomSource, mathRandomSource or bestEffortRandomSource",
  );
  test.each([
    ["no source", undefined],
    ["null", null],
    ["a copy of a source", { ...mathRandomSource }],
    ["a look-alike source", { name: "mathRandom" }],
    [
      "a byte source",
      { generateBytes: ({ length }: { length: number }) => new Uint8Array(length) },
    ],
  ])("withSource refuses %s", (_, source) => {
    expect(() =>
      createRandomProvider().asNative((native) =>
        native.withSource(source as unknown as typeof mathRandomSource),
      ),
    ).toThrow(refusedSource);
  });

  test("asNative refuses a function that sets no source", () => {
    expect(() =>
      createRandomProvider().asNative(
        (native) => native as unknown as IMathRandomSourcedNativeRandomOptions,
      ),
    ).toThrow(
      new TypeError(
        "asNative() needs a source, e.g. (native) => native.withSource(mathRandomSource)",
      ),
    );
  });

  test("asNative refuses a function returning something else than its options", () => {
    expect(() =>
      createRandomProvider().asNative((native) => {
        native.withSource(mathRandomSource);
        return {} as IMathRandomSourcedNativeRandomOptions;
      }),
    ).toThrow(
      new TypeError(
        "asNative() needs its function to return what it was given, e.g. (native) => native.withSource(mathRandomSource)",
      ),
    );
  });

  test.each([[{}], [null], ["source"]])("asNative refuses %o for a function", (configure) => {
    expect(() =>
      createRandomProvider().asNative(
        configure as unknown as () => IMathRandomSourcedNativeRandomOptions,
      ),
    ).toThrow(
      new TypeError(
        "asNative() takes nothing, or a function, e.g. (native) => native.withSource(mathRandomSource)",
      ),
    );
  });

  test("the configuration is read once: later calls on it change nothing", () => {
    let kept: INativeRandomOptions | undefined;
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes);
    vi.stubGlobal("crypto", { getRandomValues });
    const builder = createRandomProvider().asNative((native) => {
      kept = native;
      return native.withSource(mathRandomSource);
    });
    kept!.withSource(bestEffortRandomSource);
    builder.create().generate({ atLeast: 0, below: 2, as: "whole" });
    expect(getRandomValues).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
