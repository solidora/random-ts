import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { createRandomProvider } from "../src/index.ts";
import { describeRandomProviderContract } from "./contract.ts";
import { expectUniform } from "./statistics.ts";

describeRandomProviderContract("System provider", () => createRandomProvider().create());

describe("System provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("draws from crypto.getRandomValues when the runtime has it", () => {
    const getRandomValues = vi.fn((buffer: Uint32Array) => buffer.fill(2 ** 31));
    vi.stubGlobal("crypto", { getRandomValues });
    const provider = createRandomProvider().create();
    expect(provider.generate({ atLeast: 0, below: 4, as: "whole" })).toBe(0);
    expect(getRandomValues).toHaveBeenCalledOnce();
  });

  test("fills a pool of 256 words per crypto.getRandomValues call, in order", () => {
    let filled = 0;
    const getRandomValues = vi.fn((buffer: Uint32Array) => {
      for (let i = 0; i < buffer.length; i++) buffer[i] = filled++;
      return buffer;
    });
    vi.stubGlobal("crypto", { getRandomValues });
    const words = createRandomProvider()
      .create()
      .generateMany({ atLeast: 0, atMost: 2 ** 32 - 1, as: "whole", count: 257 });
    expect(words).toEqual(Array.from({ length: 257 }, (_, i) => i));
    expect(getRandomValues).toHaveBeenCalledTimes(2);
    expect(getRandomValues.mock.calls[0][0]).toHaveLength(256);
  });

  test("falls back to Math.random without crypto", () => {
    vi.stubGlobal("crypto", undefined);
    vi.spyOn(Math, "random").mockReturnValue(0.75);
    const provider = createRandomProvider().create();
    expect(provider.generate({ atLeast: 0, below: 2 ** 32, as: "whole" })).toBe(0.75 * 2 ** 32);
    expect(Math.random).toHaveBeenCalledOnce();
  });

  describe("draws evenly", () => {
    const provider = createRandomProvider().create();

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
