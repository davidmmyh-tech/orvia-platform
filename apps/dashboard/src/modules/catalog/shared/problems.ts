import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import type { MessageKey } from "@/lib/i18n";

/**
 * Which text says why the API refused a catalog change. A refusal names a field and a rule
 * (commerce/catalog.md); the ones a person can act on have their own text, by the field's last
 * name and the rule. Anything else gets the error's general text. Pure.
 */
const KNOWN = [
  "options.in_stock",
  "options.would_collide",
  "options.too_many_variants",
  "options.too_many",
  "values.too_many",
  "values.empty",
  "valueIds.exists",
  "valueIds.too_many_variants",
  "variant.in_stock",
  "variant.last",
  "sku.taken",
  "slug.taken",
  "slug.invalid",
  "salePrice.under_price",
  "currency.fixed",
  "name.too_many",
  "pictures.not_a_picture",
  "pictureFileId.not_a_picture",
  "title.required",
  "document.too_long",
  "document.too_many_nodes",
  "document.too_many_pictures",
  "document.bad_link",
  "document.bad_table",
  "content.not_a_picture",
  "ways.no_currency",
  "zones.unknown",
  "zones.not_taken",
  "pickupAddress.required",
  "phone.invalid",
] as const;
type Known = (typeof KNOWN)[number];

export function problemKey(error: unknown): MessageKey {
  if (error instanceof ApiError && error.errorCode === "validation_failed") {
    for (const detail of error.details) {
      // "options.1.values" is about "values"; "pictures.0" is about "pictures".
      const last = detail.field.split(".").filter((part) => !/^\d+$/.test(part)).at(-1) ?? "";
      // A section's document is named by its language ("sections.0.content.ar").
      const name = last === "en" || last === "ar" ? "document" : last;
      const problem = `${name}.${detail.rule}`;
      if ((KNOWN as readonly string[]).includes(problem)) return `catalog.problem.${problem as Known}`;
    }
  }
  return errorKeyOf(error);
}
