import { HttpException, HttpStatus } from "@nestjs/common";
import type { ErrorCode } from "./error-codes";
import type { ErrorDetail } from "./error-response";

/**
 * Throw this for expected errors. `message` is for developers (English, never shown
 * to users); the apps show text for `errorCode`.
 */
export class AppException extends HttpException {
  constructor(
    readonly errorCode: ErrorCode | (string & {}),
    status: HttpStatus,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message, status);
  }
}

/**
 * A 429 that says when to try again: the `Retry-After` header, and the same seconds in
 * `details` (`{ field: "retryAfter", rule: "<seconds>" }`) so the apps can show the time.
 */
export class RetryLaterException extends AppException {
  constructor(
    errorCode: ErrorCode | (string & {}),
    readonly retryAfterSeconds: number,
    message: string,
  ) {
    super(errorCode, HttpStatus.TOO_MANY_REQUESTS, message, [{ field: "retryAfter", rule: String(retryAfterSeconds) }]);
  }
}
