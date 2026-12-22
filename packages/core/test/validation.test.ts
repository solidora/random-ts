import { expect, test } from "vite-plus/test";
import { readChoices, readLikelihood } from "../src/validation.ts";

test("readChoices takes null as a plain value", () => {
  expect(readChoices([null, 1])).toEqual({ values: [null, 1], chances: undefined });
});

test("a probability is the share of draws strictly below it", () => {
  const { decide } = readLikelihood({ probability: 0.5 });
  const source = (draw: number) => ({ generateWhole: () => 0, generateFractional: () => draw });
  expect(decide(source(0.5 - Number.EPSILON))).toBe(true);
  expect(decide(source(0.5))).toBe(false);
});
