/** The refusals of packages and prices, each with its `errorCode`. */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { ErrorDetail } from "@/common/errors/error-response";
import { missingDetails } from "./package-rules";

export const packageNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Package not found");

export const keyTaken = () => new AppException(ErrorCode.package_key_taken, HttpStatus.CONFLICT, "Another package has this key");

/** Someone saved since the editor loaded the package. */
export const versionConflict = () => new AppException(ErrorCode.package_version_conflict, HttpStatus.CONFLICT, "The package changed since it was loaded");

/** `details` lists what is missing (`name.ar`, `prices.global`), each with rule `required`. */
export const notPublishable = (missing: string[]) =>
  new AppException(ErrorCode.package_not_publishable, HttpStatus.CONFLICT, "The package is missing what publishing needs", missingDetails(missing));

/** Not allowed in the package's status (edit an archived one, publish an active one, delete a published one). */
export const wrongStatus = (status: string) => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, `Package is ${status}`);

export const invalidFields = (details: ErrorDetail[]) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid package", details);

export const orderChanged = () => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The list of packages changed; reload it");
