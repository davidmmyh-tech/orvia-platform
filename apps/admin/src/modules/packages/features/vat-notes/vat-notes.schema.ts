/**
 * The VAT notes form's rules: a note per region in both languages, or none; never a rate
 * (packages-and-prices.md). Pure.
 */
import { type PriceRegion, priceRegions } from "@orvistra/content/billing";
import { z } from "zod";
import type { VatNotes } from "../../shared/packages.service";

/** A region's note: both languages, or neither (no note). Never a rate. */
const note = z
  .object({
    en: z.string().trim().max(200, "validation.tooLong"),
    ar: z.string().trim().max(200, "validation.tooLong"),
  })
  .superRefine((value, ctx) => {
    if (!value.en && !value.ar) return;
    if (!value.en)
      ctx.addIssue({
        code: "custom",
        path: ["en"],
        message: "Write it in both languages, or leave both empty.",
      });
    if (!value.ar)
      ctx.addIssue({
        code: "custom",
        path: ["ar"],
        message: "Write it in both languages, or leave both empty.",
      });
  });

export const vatNotesSchema = z.object({ egypt: note, global: note });
export type VatNotesValues = z.infer<typeof vatNotesSchema>;

export const toVatNotesValues = (notes: VatNotes | undefined): VatNotesValues =>
  Object.fromEntries(
    priceRegions.map((region) => [
      region,
      { en: notes?.[region]?.en ?? "", ar: notes?.[region]?.ar ?? "" },
    ]),
  ) as VatNotesValues;

export const toVatNotesRequest = (values: VatNotesValues): VatNotes =>
  Object.fromEntries(
    priceRegions.map((region: PriceRegion) => [region, values[region].en ? values[region] : null]),
  ) as VatNotes;
