import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

/** The refusals of custom design requests, each with its `errorCode` (docs/features/sites/custom-designs.md). */
export const designsClosed = () => new AppException(ErrorCode.designs_closed, HttpStatus.FORBIDDEN, "Custom designs take no new requests (flag custom_designs)");
export const requestOpen = () => new AppException(ErrorCode.design_request_open, HttpStatus.CONFLICT, "The store already has a request that has not ended");
export const requestNotFound = () => new AppException(ErrorCode.design_request_not_found, HttpStatus.NOT_FOUND, "No such design request");
export const requestMoved = () => new AppException(ErrorCode.design_request_moved, HttpStatus.CONFLICT, "The request is not in a status that allows this");
export const changesUsed = () => new AppException(ErrorCode.design_changes_used, HttpStatus.CONFLICT, "The one round of changes was already asked for");
export const pictureNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such picture in this request");
export const pictureUnsupported = () => new AppException(ErrorCode.file_type_unsupported, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "The picture is not a JPEG, PNG or WebP we can read");
/** A field of a request refused by a rule the DTO cannot check: each by its path. */
export const fieldRefused = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);
export const revisionStale = () => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The settings changed since they were read");
