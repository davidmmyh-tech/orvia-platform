import { COUNTRY } from "@orvistra/content";
import type { ValidationKey } from "@orvistra/i18n";
import { phoneOf } from "@orvistra/templates";
import { z } from "zod";

/**
 * Field rules shared by the dashboard's forms, the same as the API's (it checks them again).
 * Pure: no React. Each error message is a `validation.*` key that the form translates.
 */
const message = (key: ValidationKey) => ({ error: key });

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** Trimmed, required, at most `max` characters. */
export const requiredText = (max: number) =>
  z.string().trim().min(1, message("validation.required")).max(max, message("validation.tooLong"));

/** Trimmed; the API stores it lowercase. */
export const email = z
  .string()
  .trim()
  .min(1, message("validation.required"))
  .max(254, message("validation.tooLong"))
  .pipe(z.email(message("validation.email")));

/** Anything typed, for sign-in: the API decides whether it matches. */
export const anyText = z.string().min(1, message("validation.required"));

export const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, message("validation.passwordLength"))
  .max(MAX_PASSWORD_LENGTH, message("validation.passwordLength"));

export const personName = requiredText(80);

/** The person's own Egyptian mobile, or nothing. Read as the API does (`readPersonPhone`). */
export const personPhone = z
  .string()
  .trim()
  .refine((typed) => typed === "" || phoneOf(COUNTRY, typed) !== null, { error: "auth.field.phoneInvalid" });

/** A workspace name: 1 to 80 characters, trimmed. */
export const workspaceName = requiredText(80);

/** Ids picked from a list of checkboxes: at least one. */
export const pickedIds = z.array(z.string()).min(1, message("validation.pickOne"));

/** For `.refine(passwordsMatch, passwordMismatch)` on a schema with `password` and `confirm`: the error shows on `confirm`. */
export const passwordsMatch = (values: { password: string; confirm: string }) =>
  values.password === values.confirm;
export const passwordMismatch = { path: ["confirm"], ...message("validation.passwordMismatch") };
