// Native mode, for production: the runtime's own randomness. The values change on every run.
import { createRandomProvider } from "@solidora/random";
import { dropLoot } from "./loot.ts";

const random = createRandomProvider().asNative().create();

console.log("loot        ", dropLoot(random));
console.log("generate    ", random.generate({ atLeast: 1, atMost: 6, as: "whole" }));
console.log("generate    ", random.generate({ atLeast: 0, below: 1, as: "fractional" }));
console.log(
  "generateMany",
  random.generateMany({ count: 6, atLeast: 1, atMost: 49, as: "whole", distinct: true }),
);
console.log("pick        ", random.pick({ from: ["red", "green", "blue"] }));
console.log(
  "pickMany    ",
  random.pickMany({ from: ["Ann", "Bob", "Cid"], count: 2, distinct: true }),
);
console.log("toShuffled  ", random.toShuffled({ from: ["a", "b", "c", "d"] }));
console.log("happens     ", random.happens({ chances: 1, outOf: 2 }));
