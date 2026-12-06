import { describe, expect, test } from "vite-plus/test";
import type { IRandomProvider, Likelihood, RandomRange } from "../src/deterministic.ts";

/** Behavior every IRandomProvider shares, whatever it draws from. */
export function describeRandomProviderContract(name: string, create: () => IRandomProvider): void {
  describe(`${name} honors the IRandomProvider contract`, () => {
    describe("generate", () => {
      test.each<[RandomRange, (value: number) => boolean]>([
        [{ atLeast: 1, atMost: 6, as: "whole" }, (v) => Number.isInteger(v) && v >= 1 && v <= 6],
        [{ above: 1, below: 6, as: "whole" }, (v) => Number.isInteger(v) && v > 1 && v < 6],
        [{ atLeast: 0.5, atMost: 3.2, as: "whole" }, (v) => [1, 2, 3].includes(v)],
        [{ atLeast: -5, atMost: -5, as: "whole" }, (v) => v === -5],
        [{ atLeast: 0, atMost: 2 ** 40, as: "whole" }, (v) => Number.isInteger(v) && v <= 2 ** 40],
        [{ atLeast: 0, below: 1, as: "fractional" }, (v) => v >= 0 && v < 1],
        [{ above: 0, below: 1, as: "fractional" }, (v) => v > 0 && v < 1],
        [{ above: 3, atMost: 7, as: "fractional" }, (v) => v > 3 && v <= 7],
        [{ atLeast: 2, atMost: 2, as: "fractional" }, (v) => v === 2],
        [
          { atLeast: -Number.MAX_VALUE, atMost: Number.MAX_VALUE, as: "fractional" },
          (v) => Number.isFinite(v),
        ],
      ])("draws inside %o", (range, isInside) => {
        const provider = create();
        for (let i = 0; i < 50; i++) expect(isInside(provider.generate(range))).toBe(true);
      });

      test.each<[unknown, ErrorConstructor]>([
        [null, TypeError],
        [{ atMost: 1, as: "whole" }, TypeError],
        [{ atLeast: 0, above: 0, atMost: 1, as: "whole" }, TypeError],
        [{ atLeast: 0, as: "whole" }, TypeError],
        [{ atLeast: 0, atMost: 1, below: 1, as: "whole" }, TypeError],
        [{ atLeast: 0, atMost: 1 }, TypeError],
        [{ atLeast: 0, atMost: 1, as: "integer" }, TypeError],
        [{ atLeast: "0", atMost: 1, as: "whole" }, TypeError],
        [{ atLeast: Number.NaN, atMost: 1, as: "whole" }, RangeError],
        [{ atLeast: 0, atMost: Infinity, as: "fractional" }, RangeError],
        [{ atLeast: 1, atMost: -1, as: "whole" }, RangeError],
        [{ atLeast: 1, atMost: -1, as: "fractional" }, RangeError],
        [{ atLeast: 0.2, atMost: 0.8, as: "whole" }, RangeError],
        [{ atLeast: 5, below: 5, as: "whole" }, RangeError],
        [{ above: 5, below: 5, as: "fractional" }, RangeError],
        [{ above: 5, atMost: 5, as: "fractional" }, RangeError],
        [{ above: 0, below: Number.MIN_VALUE, as: "fractional" }, RangeError],
        [{ atLeast: 0, atMost: 2 ** 53, as: "whole" }, RangeError],
        [{ atLeast: -(2 ** 52), atMost: 2 ** 52, as: "whole" }, RangeError],
      ])("rejects %o", (range, error) => {
        expect(() => create().generate(range as RandomRange)).toThrow(error);
      });
    });

    describe("pick", () => {
      test("picks one of the values", () => {
        const provider = create();
        const from = ["red", "green", "blue"] as const;
        for (let i = 0; i < 50; i++) expect(from).toContain(provider.pick({ from }));
      });

      test("never picks a value without chances", () => {
        const provider = create();
        const from = [
          { value: "never", chances: 0 },
          { value: "common", chances: 70 },
          { value: "rare", chances: 25 },
        ];
        for (let i = 0; i < 50; i++) {
          expect(["common", "rare"]).toContain(provider.pick({ from }));
        }
      });

      test("picks the only value with chances", () => {
        const from = [
          { value: "no", chances: 0 },
          { value: "yes", chances: 3 },
          { value: "no", chances: 0 },
        ];
        expect(create().pick({ from })).toBe("yes");
      });

      test.each<[unknown, ErrorConstructor]>([
        [[], RangeError],
        ["abc", TypeError],
        [[{ value: 1, chances: 1 }, 2], TypeError],
        [[{ value: 1, chances: -1 }], RangeError],
        [[{ value: 1, chances: 0.5 }], RangeError],
        [[{ value: 1, chances: 0 }], RangeError],
        [
          [
            { value: 1, chances: 2 ** 53 },
            { value: 2, chances: 2 ** 53 },
          ],
          RangeError,
        ],
      ])("rejects from: %o", (from, error) => {
        expect(() => create().pick({ from: from as unknown[] })).toThrow(error);
      });
    });

    describe("shuffle and toShuffled", () => {
      test("shuffle reorders the array itself and returns nothing", () => {
        const from = [1, 2, 3, 4, 5];
        expect(create().shuffle({ from })).toBeUndefined();
        expect([...from].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
      });

      test("toShuffled returns a shuffled copy", () => {
        const from = [1, 2, 3, 4, 5];
        const shuffled = create().toShuffled({ from });
        expect(shuffled).not.toBe(from);
        expect(from).toEqual([1, 2, 3, 4, 5]);
        expect([...shuffled].sort((a, b) => a - b)).toEqual(from);
      });

      test("accept empty and single-item arrays", () => {
        expect(create().toShuffled({ from: [] })).toEqual([]);
        expect(create().toShuffled({ from: ["only"] })).toEqual(["only"]);
      });

      test("reject a non-array", () => {
        const from = "abc" as unknown as string[];
        expect(() => create().shuffle({ from })).toThrow(TypeError);
        expect(() => create().toShuffled({ from })).toThrow(TypeError);
      });
    });

    describe("happens", () => {
      test.each<[Likelihood, boolean]>([
        [{ chances: 0, outOf: 10 }, false],
        [{ chances: 10, outOf: 10 }, true],
        [{ probability: 0 }, false],
        [{ probability: 1 }, true],
      ])("%o always gives %s", (likelihood, expected) => {
        const provider = create();
        for (let i = 0; i < 20; i++) expect(provider.happens(likelihood)).toBe(expected);
      });

      test.each<[unknown, ErrorConstructor]>([
        [{}, TypeError],
        [{ chances: 1 }, TypeError],
        [{ chances: 1, outOf: 2, probability: 0.5 }, TypeError],
        [{ probability: "0.5" }, TypeError],
        [{ chances: 1, outOf: 0 }, RangeError],
        [{ chances: -1, outOf: 2 }, RangeError],
        [{ chances: 1.5, outOf: 2 }, RangeError],
        [{ chances: 3, outOf: 2 }, RangeError],
        [{ probability: 1.5 }, RangeError],
        [{ probability: Number.NaN }, RangeError],
      ])("rejects %o", (likelihood, error) => {
        expect(() => create().happens(likelihood as Likelihood)).toThrow(error);
      });
    });
  });
}
