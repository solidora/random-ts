import { RandomProvider } from "./random-provider.ts";
import { isSecureRandomSource, type ISecureRandomSource } from "@solidora/core";
import { mathRandomUint32, secureUint32, uint32Source } from "./sources.ts";
import type { IRandomProvider, ISecureRandomProvider } from "./types.ts";

/** Options of the native mode that draws from a secure source. */
export interface INativeSecureOptions {
  /**
   * A native cryptographically secure byte source, such as the `secureRandomness` of a native
   * `@solidora/cryptography` provider. A deterministic source is refused.
   */
  readonly secureSource: ISecureRandomSource;
}

/** Starts building a native random provider: pick the mode first. */
export interface IRandomProviderBuilder {
  /** Draws every value from `Math.random`. Not meant for cryptographic use. */
  asNative(): INativeRandomProviderBuilder;
  /**
   * Draws every value from `secureSource`, a native cryptographically secure source.
   * @throws {TypeError} If `secureSource` is not a native secure source.
   */
  asNative(options: INativeSecureOptions): ISecureRandomProviderBuilder;
}

/** Builds a random provider drawing from `Math.random`. */
export interface INativeRandomProviderBuilder {
  /** Builds the random provider. */
  create(): IRandomProvider;
}

/** Builds a random provider drawing from a native cryptographically secure source. */
export interface ISecureRandomProviderBuilder {
  /** Builds the random provider. */
  create(): ISecureRandomProvider;
}

class NativeRandomProviderBuilder implements INativeRandomProviderBuilder {
  create(): IRandomProvider {
    return new RandomProvider(uint32Source(mathRandomUint32));
  }
}

class SecureRandomProviderBuilder implements ISecureRandomProviderBuilder {
  readonly #source: ISecureRandomSource;

  constructor(source: ISecureRandomSource) {
    this.#source = source;
  }

  create(): ISecureRandomProvider {
    return new RandomProvider(
      uint32Source(secureUint32(this.#source)),
    ) as unknown as ISecureRandomProvider;
  }
}

class RandomProviderBuilder implements IRandomProviderBuilder {
  asNative(): INativeRandomProviderBuilder;
  asNative(options: INativeSecureOptions): ISecureRandomProviderBuilder;
  asNative(
    options?: INativeSecureOptions,
  ): INativeRandomProviderBuilder | ISecureRandomProviderBuilder {
    if (options === undefined) return new NativeRandomProviderBuilder();
    if (!isSecureRandomSource(options?.secureSource)) {
      throw new TypeError(
        "asNative() needs a native secure source, such as the secureRandomness of a native @solidora/cryptography provider; a deterministic source is refused",
      );
    }
    return new SecureRandomProviderBuilder(options.secureSource);
  }
}

/**
 * Starts building a native random provider: `asNative()` draws from `Math.random`,
 * `asNative({ secureSource })` from a native cryptographically secure source.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new RandomProviderBuilder();
}
