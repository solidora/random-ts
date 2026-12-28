// The native providers, from the package's main entry.
import { createRandomProvider, cryptoRandomSource, mathRandomSource } from "@solidora/random";
import { exerciseProvider } from "./scenario.ts";

exerciseProvider("native, best effort", createRandomProvider().asNative().create());
exerciseProvider(
  "native, Math.random source",
  createRandomProvider()
    .asNative((native) => native.withSource(mathRandomSource))
    .create(),
);
exerciseProvider("secure", createRandomProvider().asNative().conformTo("secure").create());
exerciseProvider(
  "secure, explicit crypto source",
  createRandomProvider()
    .asNative((native) => native.withSource(cryptoRandomSource))
    .conformTo("secure")
    .create(),
);
