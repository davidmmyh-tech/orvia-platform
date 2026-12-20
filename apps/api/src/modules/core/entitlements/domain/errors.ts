/**
 * The refusals of limits and credits, each with its `errorCode` and details: a limit reached, no plan,
 * storage full, credits used up.
 */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { CountedFeature } from "./limit-rules";

/**
 * The plan's limit for a feature is used up. `details`: the feature (`{ field: "users", rule: "limit" }`)
 * and its maximum (`{ field: "max", rule: "3" }`), so the dashboard can say what the limit is.
 */
export const limitReached = (feature: CountedFeature, max: number) =>
  new AppException(ErrorCode.limit_reached, HttpStatus.FORBIDDEN, `Plan limit reached for ${feature}`, [
    { field: feature, rule: "limit" },
    { field: "max", rule: String(max) },
  ]);

/**
 * The account's storage cannot take the file. `details`: the limit and what is used, in bytes
 * (`{ field: "limitBytes", rule: "1073741824" }`, `{ field: "usedBytes", rule: "…" }`).
 */
export const storageFull = (limitBytes: number, usedBytes: number) =>
  new AppException(ErrorCode.storage_full, HttpStatus.FORBIDDEN, "The account's storage is full", [
    { field: "limitBytes", rule: String(limitBytes) },
    { field: "usedBytes", rule: String(usedBytes) },
  ]);

/** No paying subscription and no running trial: adding is refused until the owner subscribes. */
export const planRequired = () => new AppException(ErrorCode.plan_required, HttpStatus.FORBIDDEN, "The account has no plan");

/** Every website the plan covers or a paid slot pays for is in use: one more needs a slot (billing/renewing-lines.md). */
export const websiteNotPaid = () => new AppException(ErrorCode.website_not_paid, HttpStatus.FORBIDDEN, "No website slot is free");

/** The plan does not include a feature: today only the marketing team (the AI team and social posting). `details`: the feature. Nothing already made is touched. */
export const featureNotInPlan = (feature: "marketing") => new AppException(ErrorCode.feature_not_in_plan, HttpStatus.FORBIDDEN, `The plan does not include ${feature}`, [{ field: "feature", rule: feature }]);

/** Both credit balances are at 0 (or too low for the action): new AI work waits for a reset or a pack. */
export const creditsExhausted = () => new AppException(ErrorCode.credits_exhausted, HttpStatus.FORBIDDEN, "No AI credits left");

/** The account never had a trial, so there is no end to move. */
export const noTrial = () => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The account has no trial");

export const invalidField = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field, rule }]);

export const giftNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Gift not found");

export const accountNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Account not found");
