import { RandomProvider } from "./random-provider.ts";
import { systemUint32, uint32Source } from "./sources.ts";
import type { IRandomProvider } from "./types.ts";

/** Builds a system random provider. */
export interface IRandomProviderBuilder {
  /** Builds the random provider. */
  create(): IRandomProvider;
}

class SystemRandomProviderBuilder implements IRandomProviderBuilder {
  create(): IRandomProvider {
    return new RandomProvider(uint32Source(systemUint32()));
  }
}

/**
 * Starts building a random provider drawing from the system: `crypto.getRandomValues` when the
 * runtime has it, else `Math.random`. Not meant for cryptographic use.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new SystemRandomProviderBuilder();
}
