import type { ValidationKey } from "@orvistra/i18n";
import { z } from "zod";

/**
 * Field rules shared by the admin's forms, the same as the API's (it checks them again).
 * Pure: no React. Each error message is a `validation.*` key that the form translates.
 */
const message = (key: ValidationKey) => ({ error: key });

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

/** Trimmed, required, at most `max` characters. */
export const requiredText = (max: number) =>
  z.string().trim().min(1, message("validation.required")).max(max, message("validation.tooLong"));

/** Stored lowercase, so sign-in ignores case. */
export const username = z.string().trim().toLowerCase().regex(USERNAME_PATTERN, message("validation.username"));

/** Anything typed, for sign-in: the API decides whether it matches. */
export const anyText = z.string().min(1, message("validation.required"));

export const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, message("validation.passwordLength"))
  .max(MAX_PASSWORD_LENGTH, message("validation.passwordLength"));

/** Empty means "generate one for me". */
export const optionalNewPassword = z.union([z.literal(""), newPassword]);

export const displayName = requiredText(80);

/** For `.refine(passwordsMatch, passwordMismatch)` on a schema with `password` and `confirm`: the error shows on `confirm`. */
export const passwordsMatch = (values: { password: string; confirm: string }) => values.password === values.confirm;
export const passwordMismatch = { path: ["confirm"], ...message("validation.passwordMismatch") };
