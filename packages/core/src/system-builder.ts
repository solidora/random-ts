import { RandomProvider } from "./random-provider.ts";
import { isSecureRandomSource, type ISecureRandomSource } from "@solidora/core";
import { mathRandomUint32, secureUint32, uint32Source } from "./sources.ts";
import type { IRandomProvider, ISecureRandomProvider } from "./types.ts";

declare const secure: unique symbol;

/** Configures `asNative()`. `TSecure` turns `true` once a secure source is set. */
export interface INativeRandomOptions<TSecure extends boolean = false> {
  /** Type-only mark: never set at runtime. */
  readonly [secure]?: TSecure;
  /**
   * Draws every value from this native cryptographically secure byte source, such as the
   * `secureRandomness` of a native `@solidora/cryptography` provider, never from `Math.random`.
   * A deterministic source is refused.
   * @throws {TypeError} If `source` is not a native secure source.
   */
  withSecureSource(source: ISecureRandomSource): INativeRandomOptions<true>;
}

/** Starts building a native random provider: pick the mode first. */
export interface IRandomProviderBuilder {
  /** Draws every value from `Math.random`. Not meant for cryptographic use. */
  asNative(): INativeRandomProviderBuilder;
  /**
   * Draws every value from the secure source `configure` sets, e.g.
   * `(native) => native.withSecureSource(cryptography.secureRandomness)`.
   * @throws {TypeError} If `configure` is not a function, or sets no secure source.
   */
  asNative(
    configure: (native: INativeRandomOptions) => INativeRandomOptions<true>,
  ): ISecureRandomProviderBuilder;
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

class NativeRandomOptions {
  source: ISecureRandomSource | undefined;

  withSecureSource(source: ISecureRandomSource): this {
    if (!isSecureRandomSource(source)) {
      throw new TypeError(
        "withSecureSource() needs a native secure source, such as the secureRandomness of a native @solidora/cryptography provider; a deterministic source is refused",
      );
    }
    this.source = source;
    return this;
  }
}

class RandomProviderBuilder {
  asNative(
    configure?: (native: NativeRandomOptions) => unknown,
  ): INativeRandomProviderBuilder | ISecureRandomProviderBuilder {
    if (configure === undefined) return new NativeRandomProviderBuilder();
    if (typeof configure !== "function") {
      throw new TypeError(
        "asNative() takes nothing, or a function, e.g. (native) => native.withSecureSource(source)",
      );
    }
    const options = new NativeRandomOptions();
    configure(options);
    if (options.source === undefined) {
      throw new TypeError(
        "asNative() needs a secure source, e.g. (native) => native.withSecureSource(source)",
      );
    }
    return new SecureRandomProviderBuilder(options.source);
  }
}

/**
 * Starts building a native random provider: `asNative()` draws from `Math.random`,
 * `asNative((native) => native.withSecureSource(source))` from a native cryptographically secure
 * source only.
 */
export function createRandomProvider(): IRandomProviderBuilder {
  return new RandomProviderBuilder() as IRandomProviderBuilder;
}
