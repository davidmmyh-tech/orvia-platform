/** The refusals of account recovery, each with its `errorCode`. */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

export const recoveryClosed = () => new AppException(ErrorCode.recovery_closed, HttpStatus.FORBIDDEN, "Recovery requests are off (flag account_recovery)");

export const requestNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Recovery request not found");

/** The request is not in a state that allows this (already linked, decided, or not linked yet). */
export const wrongStatus = (status: string) => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, `Recovery request is ${status}`);

export const recoveryUnconfirmed = () => new AppException(ErrorCode.recovery_unconfirmed, HttpStatus.CONFLICT, "New address not confirmed yet");

export const recoveryLimit = () => new AppException(ErrorCode.recovery_limit, HttpStatus.CONFLICT, "Three requests linked to this account this week");

/** Approval waits 24 hours after linking; `details` says when it opens. */
export const recoveryCooldown = (approvableAt: Date) =>
  new AppException(ErrorCode.recovery_cooldown, HttpStatus.CONFLICT, "Approval opens 24 hours after linking", [{ field: "approvableAt", rule: approvableAt.toISOString() }]);

export const recoveryStale = () => new AppException(ErrorCode.recovery_stale, HttpStatus.CONFLICT, "The linked user is no longer the account's owner");

export const emailTaken = () => new AppException(ErrorCode.email_taken, HttpStatus.CONFLICT, "The new email belongs to another user");
