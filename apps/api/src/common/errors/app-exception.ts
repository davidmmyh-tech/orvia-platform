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
