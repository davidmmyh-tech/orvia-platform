import { HttpStatus } from "@nestjs/common";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { AuthenticatedUser } from "./authenticated-user";

/** A destructive action needs the password typed in the last 10 minutes (auth_confirmPassword). */
export const REAUTH_WINDOW_MS = 10 * 60 * 1000;

/** Throws reauth_required when the password was not typed recently in this session. For parts B and C. */
export function assertRecentPassword(user: AuthenticatedUser, now: Date): void {
  if (now.getTime() - user.session.confirmedAt.getTime() > REAUTH_WINDOW_MS) {
    throw new AppException(ErrorCode.reauth_required, HttpStatus.FORBIDDEN, "Confirm your password to continue");
  }
}
