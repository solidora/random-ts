// The native providers, from the package's main entry.
import { createRandomProvider } from "@solidora/random";
import { exerciseProvider } from "./scenario.ts";

exerciseProvider("native", createRandomProvider().asNative().create());

// Marked as a native @solidora/cryptography provider marks its secureRandomness.
const secureSource = {
  generateBytes: ({ length }: { length: number }) =>
    globalThis.crypto.getRandomValues(new Uint8Array(length)),
  "solidora.secureSource": true,
} as const;
exerciseProvider(
  "secure",
  createRandomProvider()
    .asNative((native) => native.withSecureSource(secureSource))
    .create(),
);
