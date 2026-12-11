import { ApiError } from "@orvia/api-client";
import { errorKeyOf } from "@/lib/api-error";
import type { MessageKey } from "@/lib/i18n";

/** Where a failed request's message goes: under a field, or `root` (the line above the form's buttons). */
export type ErrorPlacement = { name: string; message: MessageKey };

export type ServerErrorOptions = {
  /** API error codes that belong to one field, for example `{ username_taken: "username" }`. */
  fields?: Partial<Record<string, string>>;
};

/**
 * Decides where an API error shows in a form. Pure: no React.
 * - An errorCode listed in `fields` goes under that field, with its translated text.
 * - `validation_failed` details go under the fields the form has. The form's own schema checks the same
 *   rules first, so these are rare; they get the generic "check this field" text.
 * - Anything no field shows goes to `root`.
 */
export function placeServerError(error: unknown, formFields: readonly string[], { fields = {} }: ServerErrorOptions = {}): ErrorPlacement[] {
  const rootKey = errorKeyOf(error);
  if (!(error instanceof ApiError)) return [{ name: "root", message: rootKey }];

  const field = fields[error.errorCode];
  if (field && formFields.includes(field)) return [{ name: field, message: rootKey }];

  const placed = new Map<string, ErrorPlacement>();
  for (const detail of error.details) {
    const name = detail.field.split(".")[0]!;
    if (formFields.includes(name) && !placed.has(name)) placed.set(name, { name, message: "validation.invalid" });
  }
  return placed.size > 0 ? [...placed.values()] : [{ name: "root", message: rootKey }];
}
