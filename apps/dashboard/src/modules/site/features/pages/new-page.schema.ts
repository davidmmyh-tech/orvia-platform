/** The new page form. Mirrors the API's `CreateStorePageDto`: a campaign's page names its campaign. */
import { z } from "zod";
import { requiredText } from "@/lib/form/fields";
import type { NewStorePage } from "../../shared/pages.service";

export const NEW_PAGE_TITLE_MAX = 80;
export const newPageSchema = z
  .object({
    kind: z.enum(["extra", "campaign"]),
    campaignId: z.string(),
    title: requiredText(NEW_PAGE_TITLE_MAX),
  })
  .refine((values) => values.kind === "extra" || values.campaignId !== "", {
    path: ["campaignId"],
    error: "validation.pickOne",
  });
export type NewPageValues = z.infer<typeof newPageSchema>;

/** The title is written in the store's default language. */
export const toNewPage = (values: NewPageValues, language: "en" | "ar"): NewStorePage => ({
  kind: values.kind,
  ...(values.kind === "campaign" ? { campaignId: values.campaignId } : {}),
  title: { [language]: values.title },
});
