import { errorKeyOf } from "@orvistra/api-client/form";
import { errorMessages } from "@orvistra/i18n";

/** The API error's text, in English: the admin is English only (no catalog of its own). */
export function errorText(error: unknown): string {
  return errorMessages.en[errorKeyOf(error)];
}
