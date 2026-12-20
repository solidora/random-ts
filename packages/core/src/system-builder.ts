import { RandomProvider } from "./random-provider.ts";
import type { ISecureRandomByteGenerator } from "./sources.ts";
import { mathRandomUint32, secureUint32, uint32Source } from "./sources.ts";
import type { IRandomProvider, ISecureRandomProvider } from "./types.ts";

/** Builds a system random provider. */
export interface IRandomProviderBuilder {
  /**
   * Draws every value from `bytes`, a cryptographically secure source such as the
   * `secureRandomness` of a `@solidora/cryptography` provider. The provider is only as secure as
   * `bytes`: this package can't check it.
   * @throws {TypeError} If `bytes` has no `generateBytes` method.
   */
  asSecure(bytes: ISecureRandomByteGenerator): ISecureRandomProviderBuilder;
  /** Builds a random provider drawing from `Math.random`. Not meant for cryptographic use. */
  create(): IRandomProvider;
}

/** Builds a random provider drawing from a cryptographically secure source. */
export interface ISecureRandomProviderBuilder {
  /** Builds the random provider. */
  create(): ISecureRandomProvider;
}

class SecureRandomProviderBuilder implements ISecureRandomProviderBuilder {
  readonly #bytes: ISecureRandomByteGenerator;

  constructor(bytes: ISecureRandomByteGenerator) {
    this.#bytes = bytes;
  }

  create(): ISecureRandomProvider {
    return new RandomProvider(
      uint32Source(secureUint32(this.#bytes)),
    ) as unknown as ISecureRandomProvider;
  }
}

class SystemRandomProviderBuilder implements IRandomProviderBuilder {
  asSecure(bytes: ISecureRandomByteGenerator): ISecureRandomProviderBuilder {
    if (typeof bytes?.generateBytes !== "function") {
      throw new TypeError("asSecure() needs a source with a generateBytes({ length }) method");
    }
    return new SecureRandomProviderBuilder(bytes);
  }

  create(): IRandomProvider {
    return new RandomProvider(uint32Source(mathRandomUint32));
  }
}

/**
 * Starts building a random provider: drawing from `Math.random` by default, or from a
 * cryptographically secure source with `asSecure()`.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new SystemRandomProviderBuilder();
}
