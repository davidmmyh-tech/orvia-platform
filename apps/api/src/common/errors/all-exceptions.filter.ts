import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { PinoLogger } from "nestjs-pino";
import { AppException, RetryLaterException } from "./app-exception";
import { unavailableDependency } from "./dependency-unavailable";
import { ErrorCode } from "./error-codes";
import type { ErrorResponse } from "./error-response";
import { ErrorEvents } from "./errors.events";
import { nameSpanForRoute, recordSpanError } from "@/infra/telemetry/trace-context";
import { routeOf } from "@/infra/telemetry/trace-route.interceptor";
import { requestIdOf, REQUEST_ID_HEADER } from "@/common/responses/request-id.middleware";

const codeForStatus: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.bad_request,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.unauthorized,
  [HttpStatus.FORBIDDEN]: ErrorCode.forbidden,
  [HttpStatus.NOT_FOUND]: ErrorCode.not_found,
  [HttpStatus.CONFLICT]: ErrorCode.conflict,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.payload_too_large,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.rate_limited,
};

/**
 * Turns every error into an ErrorResponse. 5xx are logged with their stack; their details never reach the client.
 * The database or Redis being unreachable is a 503 (service_unavailable), not a 500: the request may work in a moment.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: string }>();
    const res = http.getResponse<Response>();
    // Never empty: errors thrown before the request-id middleware ran still get one.
    const requestId = requestIdOf(req);
    if (!res.headersSent) res.setHeader(REQUEST_ID_HEADER, requestId);
    // A request refused by a guard never reached the interceptor that names its span.
    nameSpanForRoute(req.method, routeOf(req));

    const dependency = unavailableDependency(exception);
    if (dependency) {
      recordSpanError(exception);
      this.logger.error(
        { event: ErrorEvents.dependencyUnavailable, dependency, err: exception, path: req.path },
        "Dependency unavailable",
      );
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json(serverError(HttpStatus.SERVICE_UNAVAILABLE, requestId));
      return;
    }

    const body = this.toBody(exception, requestId);
    if (exception instanceof RetryLaterException && !res.headersSent) res.setHeader("Retry-After", String(exception.retryAfterSeconds));
    // Thrown on purpose (such as a 503 from readiness) is not a bug; anything else is.
    if (body.statusCode >= 500 && !(exception instanceof HttpException)) {
      recordSpanError(exception);
      this.logger.error({ event: ErrorEvents.unhandledError, err: exception, path: req.path }, "Unhandled error");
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
      return serverError(status, requestId);
    }
    return serverError(HttpStatus.INTERNAL_SERVER_ERROR, requestId);
  }
}

/** A generic 5xx body: 503 means "try again shortly"; any other status is internal_error. */
function serverError(status: number, requestId: string): ErrorResponse {
  return status === HttpStatus.SERVICE_UNAVAILABLE
    ? { statusCode: status, errorCode: ErrorCode.service_unavailable, message: "Service unavailable", requestId }
    : { statusCode: status, errorCode: ErrorCode.internal_error, message: "Internal server error", requestId };
}
