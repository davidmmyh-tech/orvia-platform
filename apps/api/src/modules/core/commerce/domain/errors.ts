import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { ProductMissing } from "./product-rules";

/** The catalog's refusals, each with its `errorCode` (docs/features/commerce/catalog.md). */
export const productNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Product not found");
export const variantNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Variant not found");
export const specNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Spec not found");
export const categoryNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Category not found");
/** One or more fields refused, each with its rule. */
export const refused = (problems: ReadonlyArray<{ field: string; rule: string }>) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [...problems]);
/** Publishing a product that is not ready: `details` name what is missing. */
export const productNotReady = (missing: readonly ProductMissing[]) =>
  new AppException(ErrorCode.product_not_ready, HttpStatus.CONFLICT, "The product is missing something it needs before it can be published", missing.map((field) => ({ field, rule: "required" })));
/** A change that would leave a product on the store with something missing. */
export const neededWhilePublished = (fields: readonly string[]) =>
  new AppException(ErrorCode.product_published, HttpStatus.CONFLICT, "A product on the store keeps what it needs: take it off the store first", fields.map((field) => ({ field, rule: "required_while_published" })));
export const draftNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Draft not found");
/** A product has one draft at a time: the one running or waiting for its answer is decided first. */
export const draftOpen = () => new AppException(ErrorCode.product_draft_open, HttpStatus.CONFLICT, "The product has a draft running or waiting to be decided");
/** An archived product is changed only by restoring it. */
export const productArchived = () => new AppException(ErrorCode.product_archived, HttpStatus.CONFLICT, "The product is archived");
