/**
 * The only errors a provider port throws, whatever the vendor (plans/04, "Adapters map errors").
 * `errorCode` is our stable code for logs, never the vendor's message.
 */
export interface ProviderErrorOptions {
  /** Set by callProvider when the adapter leaves it out. */
  provider?: string;
  operation?: string;
  /** The vendor's own error name, for debug only. Never shown to users. */
  vendorCode?: string;
  cause?: unknown;
}

export abstract class ProviderError extends Error {
  provider?: string;
  operation?: string;
  readonly vendorCode?: string;

  constructor(
    readonly errorCode: string,
    options: ProviderErrorOptions = {},
  ) {
    super(`Provider call failed: ${errorCode}`, { cause: options.cause });
    this.name = new.target.name;
    this.provider = options.provider;
    this.operation = options.operation;
    this.vendorCode = options.vendorCode;
  }
}

/** Down, slow, rate limited or answered with a server error: the same call may work later. */
export class ProviderUnavailable extends ProviderError {
  /** False when retrying the same call at once would not help (for example an unreadable answer). */
  readonly retryable: boolean;

  constructor(errorCode: string, options: ProviderErrorOptions & { retryable?: boolean } = {}) {
    super(errorCode, options);
    this.retryable = options.retryable ?? true;
  }
}

/** The provider refused this call (bad recipient, bad key, invalid input): retrying will not help. */
export class ProviderRejected extends ProviderError {}

/** Error codes shared by every adapter. Each capability adds its own. */
export const ProviderErrorCode = {
  timeout: "provider_timeout",
  unreachable: "provider_unreachable",
  rateLimited: "provider_rate_limited",
  authFailed: "provider_auth_failed",
  badResponse: "provider_bad_response",
  invalidRequest: "provider_invalid_request",
  unknown: "provider_error",
  /** Followed by the HTTP status, for example provider_status_503. */
  statusPrefix: "provider_status_",
} as const;
