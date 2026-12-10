import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";
import { AppException } from "./app-exception";
import { ErrorCode } from "./error-codes";
import type { ErrorResponse } from "./error-response";

const codeForStatus: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.bad_request,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.unauthorized,
  [HttpStatus.FORBIDDEN]: ErrorCode.forbidden,
  [HttpStatus.NOT_FOUND]: ErrorCode.not_found,
  [HttpStatus.CONFLICT]: ErrorCode.conflict,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.payload_too_large,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.rate_limited,
};

/** Turns every error into an ErrorResponse. 5xx are logged with their stack; their details never reach the client. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(@InjectPinoLogger(AllExceptionsFilter.name) private readonly logger: PinoLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: string }>();
    const res = http.getResponse<Response>();
    const body = this.toBody(exception, String(req.id ?? ""));

    // Thrown on purpose (such as a 503 from readiness) is not a bug; anything else is.
    if (body.statusCode >= 500 && !(exception instanceof HttpException)) {
      this.logger.error({ event: "http.unhandled_error", err: exception, path: req.path }, "Unhandled error");
    }
    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, requestId: string): ErrorResponse {
    if (exception instanceof AppException) {
      return {
        statusCode: exception.getStatus(),
        errorCode: exception.errorCode,
        message: exception.message,
        requestId,
        ...(exception.details ? { details: exception.details } : {}),
      };
    }
    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, errorCode: ErrorCode.rate_limited, message: "Too many requests", requestId };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status < 500) {
        return {
          statusCode: status,
          errorCode: codeForStatus[status] ?? ErrorCode.bad_request,
          message: exception.message,
          requestId,
        };
      }
      // Keep the status (a 503 tells the host and uptime check to wait), but never the details.
      return {
        statusCode: status,
        errorCode: status === HttpStatus.SERVICE_UNAVAILABLE ? ErrorCode.service_unavailable : ErrorCode.internal_error,
        message: status === HttpStatus.SERVICE_UNAVAILABLE ? "Service unavailable" : "Internal server error",
        requestId,
      };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      errorCode: ErrorCode.internal_error,
      message: "Internal server error",
      requestId,
    };
  }
}
