import { describe, expect, test } from "vite-plus/test";
import { createRandomProvider } from "../src/deterministic.ts";

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
const fixed = () => createRandomProvider().asFixed();
const sequential = () => createRandomProvider().asSequential();

describe("Fixed provider", () => {
  describe("withGeneratedValue", () => {
    const generator = () => fixed().withGeneratedValue(42).create();

    test("returns the value on every call whose range holds it", () => {
      const provider = generator();
      expect(provider.generate({ atLeast: 1, atMost: 42, as: "whole" })).toBe(42);
      expect(provider.generate({ above: 0, below: 100, as: "fractional" })).toBe(42);
    });

    test.each([
      { atLeast: 1, atMost: 41, as: "whole" },
      { atLeast: 1, below: 42, as: "whole" },
      { above: 42, atMost: 50, as: "fractional" },
    ] as const)("throws when %o cannot hold the value", (range) => {
      expect(() => generator().generate(range)).toThrow(RangeError);
    });

    test("throws when a whole draw meets a fractional value", () => {
      const provider = fixed().withGeneratedValue(2.5).create();
      expect(provider.generate({ atLeast: 0, atMost: 5, as: "fractional" })).toBe(2.5);
      expect(() => provider.generate({ atLeast: 0, atMost: 5, as: "whole" })).toThrow(RangeError);
    });

    test("still validates the range itself", () => {
      expect(() => generator().generate({ atLeast: 50, atMost: 1, as: "whole" })).toThrow(
        RangeError,
      );
    });
  });

  describe("withPickedIndex", () => {
    test("picks the value at the index", () => {
      const provider = fixed().withPickedIndex(1).create();
      expect(provider.pick({ from: ["a", "b", "c"] })).toBe("b");
      expect(
        provider.pick({
          from: [
            { value: "x", chances: 1 },
            { value: "y", chances: 3 },
          ],
        }),
      ).toBe("y");
    });

    test("throws when the index is past the values", () => {
      expect(() =>
        fixed()
          .withPickedIndex(3)
          .create()
          .pick({ from: ["a", "b", "c"] }),
      ).toThrow(RangeError);
    });

    test("throws when the value at the index has no chances", () => {
      const from = [
        { value: "x", chances: 1 },
        { value: "y", chances: 0 },
      ];
      expect(() => fixed().withPickedIndex(1).create().pick({ from })).toThrow(RangeError);
    });

    test("still validates from", () => {
      expect(() => fixed().withPickedIndex(0).create().pick({ from: [] })).toThrow(RangeError);
    });
  });

  describe("withHappensBeing", () => {
    test("returns the outcome when the likelihood allows it", () => {
      expect(fixed().withHappensBeing(true).create().happens({ chances: 1, outOf: 100 })).toBe(
        true,
      );
      expect(fixed().withHappensBeing(false).create().happens({ probability: 0.99 })).toBe(false);
    });

    test.each([
      [true, { chances: 0, outOf: 10 }],
      [true, { probability: 0 }],
      [false, { chances: 10, outOf: 10 }],
      [false, { probability: 1 }],
    ] as const)("throws when %s cannot come out of %o", (outcome, likelihood) => {
      expect(() => fixed().withHappensBeing(outcome).create().happens(likelihood)).toThrow(
        RangeError,
      );
    });

    test("still validates the likelihood", () => {
      expect(() => fixed().withHappensBeing(true).create().happens({ probability: 2 })).toThrow(
        RangeError,
      );
    });
  });

  describe("withShuffleOrder", () => {
    const shuffler = () => fixed().withShuffleOrder([2, 0, 1]).create();

    test("toShuffled returns a copy in the order of the source indexes", () => {
      const from = ["a", "b", "c"];
      expect(shuffler().toShuffled({ from })).toEqual(["c", "a", "b"]);
      expect(from).toEqual(["a", "b", "c"]);
    });

    test("shuffle reorders the array itself", () => {
      const from = ["a", "b", "c"];
      shuffler().shuffle({ from });
      expect(from).toEqual(["c", "a", "b"]);
    });

    test("throws when the array length differs from the order", () => {
      expect(() => shuffler().shuffle({ from: ["a", "b"] })).toThrow(RangeError);
      expect(() => shuffler().toShuffled({ from: ["a", "b"] })).toThrow(RangeError);
    });

    test("still validates from", () => {
      expect(() => shuffler().toShuffled({ from: "abc" as unknown as string[] })).toThrow(
        TypeError,
      );
    });
  });

  test("has exactly the scripted roles", () => {
    const provider = fixed().withGeneratedValue(1).withHappensBeing(true).create();
    expect(Object.keys(provider).sort()).toEqual(["generate", "happens"]);
  });

  test("with every role, works as a full IRandomProvider", () => {
    const provider = fixed()
      .withGeneratedValue(3)
      .withPickedIndex(0)
      .withHappensBeing(false)
      .withShuffleOrder([1, 0])
      .create();
    expect(provider.generate(d6)).toBe(3);
    expect(provider.pick({ from: ["a"] })).toBe("a");
    expect(provider.happens({ chances: 1, outOf: 2 })).toBe(false);
    expect(provider.toShuffled({ from: [1, 2] })).toEqual([2, 1]);
  });

  test("the last call for a role wins", () => {
    expect(fixed().withGeneratedValue(1).withGeneratedValue(2).create().generate(d6)).toBe(2);
  });

  describe("create rejects", () => {
    const create = (script: (builder: ReturnType<typeof fixed>) => { create(): unknown }) => () =>
      script(fixed()).create();

    test("a builder with no role", () => {
      expect(() => (fixed() as unknown as { create(): unknown }).create()).toThrow(TypeError);
    });

    test.each([Number.NaN, Infinity, "1"])("the generated value %o", (value) => {
      expect(create((b) => b.withGeneratedValue(value as number))).toThrow(RangeError);
    });

    test.each([-1, 1.5])("the picked index %o", (index) => {
      expect(create((b) => b.withPickedIndex(index))).toThrow(RangeError);
    });

    test("an outcome that is not a boolean", () => {
      expect(create((b) => b.withHappensBeing("yes" as unknown as boolean))).toThrow(TypeError);
    });

    test.each([[[0, 0]], [[1, 2]], [[0, 0.5]]])("the shuffle order %o", (order) => {
      expect(create((b) => b.withShuffleOrder(order))).toThrow(RangeError);
    });

    test("a shuffle order that is not an array", () => {
      expect(create((b) => b.withShuffleOrder("012" as unknown as number[]))).toThrow(TypeError);
    });
  });
});

describe("Sequential provider", () => {
  test("returns each role's values in order, then repeats the last one", () => {
    const provider = sequential()
      .withGeneratedValues([1, 6])
      .withPickedIndexes([2, 0])
      .withHappensBeing([true, false])
      .withShuffleOrders([
        [1, 0],
        [0, 1],
      ])
      .create();
    expect([1, 2, 3].map(() => provider.generate(d6))).toEqual([1, 6, 6]);
    expect([1, 2, 3].map(() => provider.pick({ from: ["a", "b", "c"] }))).toEqual(["c", "a", "a"]);
    expect([1, 2, 3].map(() => provider.happens({ probability: 0.5 }))).toEqual([
      true,
      false,
      false,
    ]);
    expect([1, 2, 3].map(() => provider.toShuffled({ from: ["x", "y"] }))).toEqual([
      ["y", "x"],
      ["x", "y"],
      ["x", "y"],
    ]);
  });

  test("shuffle and toShuffled consume the same orders", () => {
    const provider = sequential()
      .withShuffleOrders([
        [1, 0],
        [0, 1],
      ])
      .create();
    const from = ["x", "y"];
    provider.shuffle({ from });
    expect(from).toEqual(["y", "x"]);
    expect(provider.toShuffled({ from })).toEqual(["y", "x"]);
  });

  test("checks each value as it is consumed", () => {
    const provider = sequential().withGeneratedValues([4, 9]).create();
    expect(provider.generate(d6)).toBe(4);
    expect(() => provider.generate(d6)).toThrow(RangeError);
  });

  test("keeps its own copy of the values", () => {
    const values = [1];
    const builder = sequential().withGeneratedValues(values);
    values[0] = Number.NaN;
    expect(builder.create().generate(d6)).toBe(1);
  });

  test("rejects an empty list", () => {
    expect(() => sequential().withPickedIndexes([]).create()).toThrow(RangeError);
  });
});
