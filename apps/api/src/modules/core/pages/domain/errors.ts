import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { PageMissing } from "./page-rules";

/** The refusals of a store's custom pages, each with its `errorCode` (docs/features/sites/custom-pages.md). */
export const pagesClosed = () => new AppException(ErrorCode.site_pages_closed, HttpStatus.FORBIDDEN, "Custom pages are off (flag site_pages)");
export const pageNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Page not found");
export const refused = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);
/** One run of the Web designer at a time per page. */
export const pageRunGoing = () => new AppException(ErrorCode.page_run_going, HttpStatus.CONFLICT, "The Web designer is already writing this page");
/** Someone else saved the page since this editor read it. */
export const pageChanged = () => new AppException(ErrorCode.page_changed, HttpStatus.CONFLICT, "The page was saved by someone else since it was read");
export const pageNotReady = (missing: readonly PageMissing[]) =>
  new AppException(ErrorCode.page_not_ready, HttpStatus.CONFLICT, "The page needs its title and its content in the store's default language", missing.map((field) => ({ field, rule: "required" })));
