/**
 * The refusals of sign-up and sign-in, each with its `errorCode`. A bad link and bad credentials each
 * have one answer, so nothing is revealed.
 */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

/** A link that was used, expired, replaced or never existed. One answer for all, so it reveals nothing. */
export const tokenInvalid = () => new AppException(ErrorCode.token_invalid, HttpStatus.BAD_REQUEST, "Link used, expired or unknown");

/** Wrong email or password, the same answer for both. */
export const invalidCredentials = () => new AppException(ErrorCode.invalid_credentials, HttpStatus.UNAUTHORIZED, "Invalid email or password");
