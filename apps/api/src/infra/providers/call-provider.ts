import { ProviderError, ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "./provider-error";
import { ProviderEvent } from "./providers.events";

/** The part of the logger adapters use. PinoLogger fits it; tests pass a fake. */
export interface ProviderLog {
  info(fields: object, message: string): void;
  warn(fields: object, message: string): void;
  error(fields: object, message: string): void;
}

/** Timeout per attempt and retries of ProviderUnavailable. Adapters override what they need. */
export interface RetryPolicy {
  attempts: number;
  timeoutMs: number;
  /** Wait before attempt 2, 3, …; the last value repeats. */
  delaysMs: number[];
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = { attempts: 3, timeoutMs: 10_000, delaysMs: [500, 2_000] };

export interface ProviderCall {
  provider: string;
  /** For example `email.send`. */
  operation: string;
  log: ProviderLog;
  policy?: Partial<RetryPolicy>;
  /** Tests pass a sleep that returns at once. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs one call to an outside service: a timeout per attempt, retries while the provider is
 * unavailable, every failure mapped to a ProviderError, and one log line per attempt outcome
 * (provider, operation, attempt, durationMs, errorCode; never bodies).
 * The attempt must be safe to repeat (idempotency key), since a timed-out call may have landed.
 */
export async function callProvider<T>(call: ProviderCall, attempt: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const policy = { ...DEFAULT_RETRY_POLICY, ...call.policy };
  const sleep = call.sleep ?? realSleep;
  const now = call.now ?? Date.now;
  const base = { provider: call.provider, operation: call.operation };

  for (let number = 1; ; number += 1) {
    const started = now();
    try {
      const result = await attempt(AbortSignal.timeout(policy.timeoutMs));
      call.log.info({ ...base, event: ProviderEvent.callSucceeded, attempt: number, durationMs: now() - started }, "Provider call succeeded");
      return result;
    } catch (raw) {
      const error = toProviderError(raw);
      error.provider ??= call.provider;
      error.operation ??= call.operation;
      const fields = { ...base, attempt: number, durationMs: now() - started, errorCode: error.errorCode };

      if (error instanceof ProviderUnavailable && error.retryable && number < policy.attempts) {
        call.log.warn({ ...fields, event: ProviderEvent.callRetrying }, "Provider unavailable, retrying");
        await sleep(policy.delaysMs[Math.min(number - 1, policy.delaysMs.length - 1)] ?? 0);
        continue;
      }
      if (error instanceof ProviderRejected) {
        call.log.warn({ ...fields, event: ProviderEvent.callRejected }, "Provider refused the call");
      } else {
        call.log.error({ ...fields, event: ProviderEvent.callFailed }, "Provider call failed");
      }
      throw error;
    }
  }
}

/** Timeouts and network failures are retryable; anything unknown is not, so a bug is not repeated. */
function toProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  const name = (error as Error | undefined)?.name;
  if (name === "TimeoutError" || name === "AbortError") return new ProviderUnavailable(ProviderErrorCode.timeout, { cause: error });
  // Node's fetch rejects with TypeError("fetch failed") when the connection fails; other TypeErrors are bugs.
  if (error instanceof TypeError && error.message === "fetch failed") return new ProviderUnavailable(ProviderErrorCode.unreachable, { cause: error });
  return new ProviderUnavailable(ProviderErrorCode.unknown, { cause: error, retryable: false });
}
