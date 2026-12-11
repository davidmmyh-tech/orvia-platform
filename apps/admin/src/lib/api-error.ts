import { errorMessageKey } from "@orvia/i18n";
import { ApiError } from "./api";
import type { MessageKey } from "./i18n";

/** The message key for any failed call: the API's errorCode, or unknown when the API was not reached. */
export function errorKeyOf(error: unknown): MessageKey {
  return errorMessageKey(error instanceof ApiError ? error.errorCode : "unknown");
}
