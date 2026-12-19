import { type ErrorKey, errorMessageKey, type ValidationKey } from "@orvistra/i18n";
import { ApiError } from "../index";

/** A message key every app has: API error text (`error.*`) or form validation text (`validation.*`). */
export type FormMessageKey = ErrorKey | ValidationKey;

/** The message key for any failed call: the API's errorCode, or unknown when the API was not reached. */
export function errorKeyOf(error: unknown): ErrorKey {
  return errorMessageKey(error instanceof ApiError ? error.errorCode : "unknown");
}
