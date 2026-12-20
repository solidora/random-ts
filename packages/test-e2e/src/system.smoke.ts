// The system providers, from the package's main entry.
import { createRandomProvider } from "@solidora/random";
import { exerciseProvider } from "./scenario.ts";

exerciseProvider("system", createRandomProvider().create());

const webCryptoBytes = {
  generateBytes: ({ length }: { length: number }) =>
    globalThis.crypto.getRandomValues(new Uint8Array(length)),
};
exerciseProvider("secure", createRandomProvider().asSecure(webCryptoBytes).create());
