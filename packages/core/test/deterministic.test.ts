import { describe, expect, test } from "vite-plus/test";
import { createRandomProvider, type IArrangedRandomOptions } from "../src/deterministic.ts";

const d6 = { atLeast: 1, atMost: 6, as: "whole" } as const;
type Arranged = IArrangedRandomOptions;
const arrange = <TRoles extends object>(
  declare: (arrange: Arranged) => IArrangedRandomOptions<TRoles>,
) => createRandomProvider().asArranged(declare).create();

describe("Arranged provider, fixed roles", () => {
  describe("withFixedGeneratedValue", () => {
    const generator = () => arrange((a) => a.withFixedGeneratedValue(42));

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
      const provider = arrange((a) => a.withFixedGeneratedValue(2.5));
      expect(provider.generate({ atLeast: 0, atMost: 5, as: "fractional" })).toBe(2.5);
      expect(() => provider.generate({ atLeast: 0, atMost: 5, as: "whole" })).toThrow(RangeError);
    });

    test("still validates the range itself", () => {
      expect(() => generator().generate({ atLeast: 50, atMost: 1, as: "whole" })).toThrow(
        RangeError,
      );
    });
  });

  describe("withFixedManyGeneratedValues", () => {
    test("returns the list on every call whose count and range hold it", () => {
      const provider = arrange((a) => a.withFixedManyGeneratedValues([3, 1, 6]));
      const range = { count: 3, atLeast: 1, atMost: 6, as: "whole", distinct: true } as const;
      expect(provider.generateMany(range)).toEqual([3, 1, 6]);
      expect(provider.generateMany(range)).toEqual([3, 1, 6]);
    });

    test("returns a copy the caller can change", () => {
      const provider = arrange((a) => a.withFixedManyGeneratedValues([3]));
      provider.generateMany({ count: 1, ...d6 }).push(4);
      expect(provider.generateMany({ count: 1, ...d6 })).toEqual([3]);
    });

    test.each([
      [[3, 1], { count: 3, ...d6 }],
      [[3, 1, 7], { count: 3, ...d6 }],
      [[3, 1, 3], { count: 3, ...d6, distinct: true }],
      [[0, -0], { count: 2, atLeast: -1, atMost: 1, as: "fractional", distinct: true }],
    ] as const)("throws when %o cannot answer %o", (values, range) => {
      expect(() =>
        arrange((a) => a.withFixedManyGeneratedValues(values)).generateMany(range),
      ).toThrow(RangeError);
    });

    test("allows repeats without distinct", () => {
      expect(
        arrange((a) => a.withFixedManyGeneratedValues([3, 3])).generateMany({ count: 2, ...d6 }),
      ).toEqual([3, 3]);
    });

    test("still validates count and the range", () => {
      const provider = arrange((a) => a.withFixedManyGeneratedValues([3]));
      expect(() => provider.generateMany({ ...d6 } as never)).toThrow(TypeError);
      expect(() => provider.generateMany({ count: 1, atLeast: 6, atMost: 1, as: "whole" })).toThrow(
        RangeError,
      );
    });
  });

  describe("withFixedPickedIndex", () => {
    test("picks the value at the index", () => {
      const provider = arrange((a) => a.withFixedPickedIndex(1));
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
        arrange((a) => a.withFixedPickedIndex(3)).pick({ from: ["a", "b", "c"] }),
      ).toThrow(RangeError);
    });

    test("throws when the value at the index has no chances", () => {
      const from = [
        { value: "x", chances: 1 },
        { value: "y", chances: 0 },
      ];
      expect(() => arrange((a) => a.withFixedPickedIndex(1)).pick({ from })).toThrow(RangeError);
    });

    test("still validates from", () => {
      expect(() => arrange((a) => a.withFixedPickedIndex(0)).pick({ from: [] })).toThrow(
        RangeError,
      );
    });
  });

  describe("withFixedManyPickedIndexes", () => {
    test("picks the values at the indexes", () => {
      const provider = arrange((a) => a.withFixedManyPickedIndexes([2, 0]));
      expect(provider.pickMany({ from: ["a", "b", "c"], count: 2, distinct: true })).toEqual([
        "c",
        "a",
      ]);
    });

    test("returns nothing from an empty list for a count of 0", () => {
      expect(
        arrange((a) => a.withFixedManyPickedIndexes([])).pickMany({ from: [], count: 0 }),
      ).toEqual([]);
    });

    test.each([
      [[0, 1], { from: ["a", "b", "c"], count: 3 }],
      [[0, 3], { from: ["a", "b", "c"], count: 2 }],
      [[1, 1], { from: ["a", "b", "c"], count: 2, distinct: true }],
      [
        [1],
        {
          from: [
            { value: "x", chances: 1 },
            { value: "y", chances: 0 },
          ],
          count: 1,
        },
      ],
      [[0], { from: [], count: 1 }],
    ] as const)("throws when %o cannot answer %o", (indexes, options) => {
      expect(() =>
        arrange((a) => a.withFixedManyPickedIndexes(indexes)).pickMany(
          options as { from: readonly unknown[]; count: number },
        ),
      ).toThrow(RangeError);
    });

    test("allows repeats without distinct", () => {
      expect(
        arrange((a) => a.withFixedManyPickedIndexes([1, 1])).pickMany({
          from: ["a", "b"],
          count: 2,
        }),
      ).toEqual(["b", "b"]);
    });
  });

  describe("withFixedHappensOutcome", () => {
    test("returns the outcome when the likelihood allows it", () => {
      expect(
        arrange((a) => a.withFixedHappensOutcome(true)).happens({ chances: 1, outOf: 100 }),
      ).toBe(true);
      expect(arrange((a) => a.withFixedHappensOutcome(false)).happens({ probability: 0.99 })).toBe(
        false,
      );
    });

    test.each([
      [true, { chances: 0, outOf: 10 }],
      [true, { probability: 0 }],
      [false, { chances: 10, outOf: 10 }],
      [false, { probability: 1 }],
    ] as const)("throws when %s cannot come out of %o", (outcome, likelihood) => {
      expect(() => arrange((a) => a.withFixedHappensOutcome(outcome)).happens(likelihood)).toThrow(
        RangeError,
      );
    });

    test("still validates the likelihood", () => {
      expect(() =>
        arrange((a) => a.withFixedHappensOutcome(true)).happens({ probability: 2 }),
      ).toThrow(RangeError);
    });
  });

  describe("withFixedShuffleOrder", () => {
    const shuffler = () => arrange((a) => a.withFixedShuffleOrder([2, 0, 1]));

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

  test("has exactly the declared roles", () => {
    const provider = arrange((a) => a.withFixedGeneratedValue(1).withFixedHappensOutcome(true));
    expect(Object.keys(provider).sort()).toEqual(["generate", "happens"]);
  });

  test("with every role, works as a full IRandomProvider", () => {
    const provider = arrange((a) =>
      a
        .withFixedGeneratedValue(3)
        .withFixedPickedIndex(0)
        .withFixedHappensOutcome(false)
        .withFixedShuffleOrder([1, 0]),
    );
    expect(provider.generate(d6)).toBe(3);
    expect(provider.pick({ from: ["a"] })).toBe("a");
    expect(provider.happens({ chances: 1, outOf: 2 })).toBe(false);
    expect(provider.toShuffled({ from: [1, 2] })).toEqual([2, 1]);
  });

  test("the last call for a role wins", () => {
    expect(
      arrange((a) => a.withFixedGeneratedValue(1).withFixedGeneratedValue(2)).generate(d6),
    ).toBe(2);
  });

  describe("create rejects", () => {
    const create = (declare: (arrange: Arranged) => unknown) => () => arrange(declare as never);

    test("a function that declares no role, when arranging", () => {
      expect(() => createRandomProvider().asArranged((a) => a as never)).toThrow(
        new TypeError(
          "asArranged() needs at least one role, e.g. (arrange) => arrange.withFixedPickedIndex(0)",
        ),
      );
    });

    test.each([[undefined], [{}], ["0"]])("%o in place of a function", (declare) => {
      expect(() => createRandomProvider().asArranged(declare as never)).toThrow(
        new TypeError(
          "asArranged() takes a function, e.g. (arrange) => arrange.withFixedPickedIndex(0)",
        ),
      );
    });

    test.each([Number.NaN, Infinity, "1"])("the generated value %o", (value) => {
      expect(create((b) => b.withFixedGeneratedValue(value as number))).toThrow(RangeError);
    });

    test.each([-1, 1.5])("the picked index %o", (index) => {
      expect(create((b) => b.withFixedPickedIndex(index))).toThrow(RangeError);
    });

    test("an outcome that is not a boolean", () => {
      expect(create((b) => b.withFixedHappensOutcome("yes" as unknown as boolean))).toThrow(
        TypeError,
      );
    });

    test.each([[[0, 0]], [[1, 2]], [[0, 0.5]]])("the shuffle order %o", (order) => {
      expect(create((b) => b.withFixedShuffleOrder(order))).toThrow(RangeError);
    });

    test.each([[[1, Number.NaN]], [[Infinity]], [["1"]]])("the generated value list %o", (list) => {
      expect(create((b) => b.withFixedManyGeneratedValues(list as number[]))).toThrow(RangeError);
    });

    test.each([[[-1]], [[0, 1.5]]])("the picked index list %o", (list) => {
      expect(create((b) => b.withFixedManyPickedIndexes(list))).toThrow(RangeError);
    });

    test("a list that is not an array", () => {
      expect(create((b) => b.withFixedManyGeneratedValues("12" as unknown as number[]))).toThrow(
        TypeError,
      );
      expect(create((b) => b.withFixedManyPickedIndexes(1 as unknown as number[]))).toThrow(
        TypeError,
      );
    });

    test("a shuffle order that is not an array", () => {
      expect(create((b) => b.withFixedShuffleOrder("012" as unknown as number[]))).toThrow(
        TypeError,
      );
    });
  });
});

describe("Arranged provider, sequenced roles", () => {
  const repeatLast = { whenExhausted: "repeatLast" } as const;

  test("returns each role's values in order, then repeats the last one with repeatLast", () => {
    const provider = arrange((a) =>
      a
        .withGeneratedValueSequence([1, 6], repeatLast)
        .withPickedIndexSequence([2, 0], repeatLast)
        .withHappensOutcomeSequence([true, false], repeatLast)
        .withShuffleOrderSequence(
          [
            [1, 0],
            [0, 1],
          ],
          repeatLast,
        ),
    );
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
    const provider = arrange((a) =>
      a.withShuffleOrderSequence([
        [1, 0],
        [0, 1],
      ]),
    );
    const from = ["x", "y"];
    provider.shuffle({ from });
    expect(from).toEqual(["y", "x"]);
    expect(provider.toShuffled({ from })).toEqual(["y", "x"]);
  });

  test("checks each value as it is consumed", () => {
    const provider = arrange((a) => a.withGeneratedValueSequence([4, 9]));
    expect(provider.generate(d6)).toBe(4);
    expect(() => provider.generate(d6)).toThrow(RangeError);
  });

  test("keeps its own copy of the values", () => {
    const values = [1];
    const builder = createRandomProvider().asArranged((a) => a.withGeneratedValueSequence(values));
    values[0] = Number.NaN;
    expect(builder.create().generate(d6)).toBe(1);
  });

  test("an empty sequence that throws, throws on its first call", () => {
    const provider = arrange((a) =>
      a.withPickedIndexSequence([]).withManyGeneratedValuesSequence([], { whenExhausted: "throw" }),
    );
    expect(() => provider.pick({ from: ["a"] })).toThrow(
      new RangeError(
        'The picked index sequence has no value left after 0 calls; pass { whenExhausted: "cycle" } or { whenExhausted: "repeatLast" } to keep going',
      ),
    );
    expect(() => provider.generateMany({ count: 1, ...d6 })).toThrow(
      "The many generated values sequence has no value left after 0 calls",
    );
  });

  test("returns each list of the many roles in order, then repeats the last one", () => {
    const provider = arrange((a) =>
      a
        .withManyGeneratedValuesSequence([[1, 2], [6]], repeatLast)
        .withManyPickedIndexesSequence([[0], [1, 1]], repeatLast),
    );
    expect(provider.generateMany({ count: 2, ...d6 })).toEqual([1, 2]);
    expect(provider.generateMany({ count: 1, ...d6 })).toEqual([6]);
    expect(provider.generateMany({ count: 1, ...d6 })).toEqual([6]);
    expect(provider.pickMany({ from: ["a", "b"], count: 1 })).toEqual(["a"]);
    expect(provider.pickMany({ from: ["a", "b"], count: 2 })).toEqual(["b", "b"]);
    expect(Object.keys(provider).sort()).toEqual(["generateMany", "pickMany"]);
  });

  test("declarations made after asArranged() returns change nothing", () => {
    let kept: Arranged | undefined;
    const builder = createRandomProvider().asArranged((a) => {
      kept = a;
      return a.withFixedGeneratedValue(1);
    });
    kept!.withFixedGeneratedValue(2).withFixedPickedIndex(0);
    const provider = builder.create();
    expect(provider.generate(d6)).toBe(1);
    expect(Object.keys(provider)).toEqual(["generate"]);
  });

  test("keeps its own copy of the lists", () => {
    const list = [1];
    const builder = createRandomProvider().asArranged((a) =>
      a.withManyGeneratedValuesSequence([list]),
    );
    list[0] = 9;
    expect(builder.create().generateMany({ count: 1, ...d6 })).toEqual([1]);
  });

  test.each([
    ["fixed", (a: Arranged, order: number[]) => a.withFixedShuffleOrder(order)],
    ["sequenced", (a: Arranged, order: number[]) => a.withShuffleOrderSequence([order])],
  ])("keeps its own copy of a %s shuffle order", (_, declare) => {
    const order = [1, 0];
    const builder = createRandomProvider().asArranged((a) => declare(a, order));
    order[0] = 0;
    expect(builder.create().toShuffled({ from: ["a", "b"] })).toEqual(["b", "a"]);
  });

  test("asArranged refuses a function returning something else than its options", () => {
    expect(() =>
      createRandomProvider().asArranged((a) => {
        a.withFixedPickedIndex(0);
        return {} as ReturnType<Arranged["withFixedPickedIndex"]>;
      }),
    ).toThrow(
      new TypeError(
        "asArranged() needs its function to return what it was given, e.g. (arrange) => arrange.withFixedPickedIndex(0)",
      ),
    );
  });

  test("throws by default once a sequence has no value left", () => {
    const provider = arrange((a) => a.withGeneratedValueSequence([1, 6]));
    expect(provider.generate(d6)).toBe(1);
    expect(provider.generate(d6)).toBe(6);
    expect(() => provider.generate(d6)).toThrow(
      new RangeError(
        'The generated value sequence has no value left after 2 calls; pass { whenExhausted: "cycle" } or { whenExhausted: "repeatLast" } to keep going',
      ),
    );
  });

  test.each([
    [
      "many generated values",
      () => {
        const provider = arrange((a) => a.withManyGeneratedValuesSequence([[1]]));
        return () => provider.generateMany({ count: 1, ...d6 });
      },
    ],
    [
      "picked index",
      () => {
        const provider = arrange((a) => a.withPickedIndexSequence([0]));
        return () => provider.pick({ from: ["a"] });
      },
    ],
    [
      "many picked indexes",
      () => {
        const provider = arrange((a) => a.withManyPickedIndexesSequence([[0]]));
        return () => provider.pickMany({ from: ["a"], count: 1 });
      },
    ],
    [
      "happens outcome",
      () => {
        const provider = arrange((a) => a.withHappensOutcomeSequence([true]));
        return () => provider.happens({ probability: 0.5 });
      },
    ],
    [
      "shuffle order",
      () => {
        const provider = arrange((a) => a.withShuffleOrderSequence([[0]]));
        return () => provider.toShuffled({ from: ["a"] });
      },
    ],
  ] as const)("throws by default past the end of the %s sequence", (what, build) => {
    const call = build();
    call();
    expect(call).toThrow(`The ${what} sequence has no value left after 1 calls`);
  });

  test("starts again from the first value with cycle", () => {
    const provider = arrange((a) =>
      a
        .withGeneratedValueSequence([1, 2, 3], { whenExhausted: "cycle" })
        .withShuffleOrderSequence([[1, 0]], { whenExhausted: "cycle" }),
    );
    expect([1, 2, 3, 4, 5, 6, 7].map(() => provider.generate(d6))).toEqual([1, 2, 3, 1, 2, 3, 1]);
    expect(provider.toShuffled({ from: ["x", "y"] })).toEqual(["y", "x"]);
    expect(provider.toShuffled({ from: ["x", "y"] })).toEqual(["y", "x"]);
  });

  test("an explicit throw behaves as the default", () => {
    const provider = arrange((a) =>
      a.withHappensOutcomeSequence([true], { whenExhausted: "throw" }),
    );
    expect(provider.happens({ probability: 0.5 })).toBe(true);
    expect(() => provider.happens({ probability: 0.5 })).toThrow(RangeError);
  });

  test("rejects an unknown whenExhausted when declared", () => {
    expect(() =>
      createRandomProvider().asArranged((a) =>
        a.withGeneratedValueSequence([1], { whenExhausted: "loop" as never }),
      ),
    ).toThrow(
      new TypeError(
        'The generated value sequence option whenExhausted must be "throw", "cycle" or "repeatLast", not loop',
      ),
    );
  });

  test.each([
    [
      "generated value",
      "cycle",
      (b: Arranged) => b.withGeneratedValueSequence([], { whenExhausted: "cycle" }),
    ],
    [
      "many generated values",
      "repeatLast",
      (b: Arranged) => b.withManyGeneratedValuesSequence([], { whenExhausted: "repeatLast" }),
    ],
    [
      "picked index",
      "cycle",
      (b: Arranged) => b.withPickedIndexSequence([], { whenExhausted: "cycle" }),
    ],
    [
      "many picked indexes",
      "repeatLast",
      (b: Arranged) => b.withManyPickedIndexesSequence([], { whenExhausted: "repeatLast" }),
    ],
    [
      "happens outcome",
      "cycle",
      (b: Arranged) => b.withHappensOutcomeSequence([], { whenExhausted: "cycle" }),
    ],
    [
      "shuffle order",
      "repeatLast",
      (b: Arranged) => b.withShuffleOrderSequence([], { whenExhausted: "repeatLast" }),
    ],
  ] as const)("rejects an empty %s sequence with %s when declared", (what, end, declare) => {
    expect(() => createRandomProvider().asArranged(declare as never)).toThrow(
      new RangeError(`An empty ${what} sequence can't use whenExhausted "${end}"`),
    );
  });

  test("mixes fixed and sequenced roles on one provider", () => {
    const provider = arrange((a) =>
      a.withFixedGeneratedValue(4).withHappensOutcomeSequence([true, false]),
    );
    expect([1, 2, 3].map(() => provider.generate(d6))).toEqual([4, 4, 4]);
    expect(provider.happens({ probability: 0.5 })).toBe(true);
    expect(provider.happens({ probability: 0.5 })).toBe(false);
    expect(Object.keys(provider).sort()).toEqual(["generate", "happens"]);
  });

  test("a sequence replaces a fixed value for the same role, and the other way round", () => {
    const sequenced = arrange((a) => a.withFixedPickedIndex(0).withPickedIndexSequence([1]));
    expect(sequenced.pick({ from: ["a", "b"] })).toBe("b");
    expect(() => sequenced.pick({ from: ["a", "b"] })).toThrow(RangeError);
    const fixedAgain = arrange((a) => a.withPickedIndexSequence([1]).withFixedPickedIndex(0));
    expect([1, 2].map(() => fixedAgain.pick({ from: ["a", "b"] }))).toEqual(["a", "a"]);
  });
});
