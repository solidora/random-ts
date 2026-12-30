import { describe, test } from "vite-plus/test";
import { createRandomProvider } from "../dist/index.mjs";

// Apart from native.bench.ts, which is measured in real time: creating a provider makes no system
// call, so CPU simulation measures it without noise.
describe("native provider", () => {
  test("create", async ({ bench }) => {
    // A local reference skips the getter that Vitest's module runner puts on every import.
    const create = createRandomProvider;
    await bench("create a provider", () => create().asNative().create()).run();
  });
});
