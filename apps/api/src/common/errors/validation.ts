import { HttpStatus, ValidationPipe, type ValidationError } from "@nestjs/common";
import { AppException } from "./app-exception";
import { ErrorCode } from "./error-codes";
import type { ErrorDetail } from "./error-response";

function flatten(errors: ValidationError[], parent = ""): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.keys(error.constraints ?? {}).map((rule) => ({ field, rule }));
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

/** Rejects unknown fields and returns field errors as `details` (SETUP.md step 0.8). */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", flatten(errors)),
  });
}
