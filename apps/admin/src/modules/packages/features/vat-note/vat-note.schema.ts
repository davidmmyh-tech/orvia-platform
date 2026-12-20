/**
 * The VAT note form's rules: the note in both languages, or none; never a rate
 * (packages-and-prices.md). Pure.
 */
import { z } from "zod";
import type { VatNote } from "../../shared/packages.service";

const BOTH = "Write it in both languages, or leave both empty.";

/** The note: both languages, or neither (no note). Never a rate. */
export const vatNoteSchema = z
  .object({
    en: z.string().trim().max(200, "validation.tooLong"),
    ar: z.string().trim().max(200, "validation.tooLong"),
  })
  .superRefine((value, ctx) => {
    if (!value.en && !value.ar) return;
    if (!value.en) ctx.addIssue({ code: "custom", path: ["en"], message: BOTH });
    if (!value.ar) ctx.addIssue({ code: "custom", path: ["ar"], message: BOTH });
  });
export type VatNoteValues = z.infer<typeof vatNoteSchema>;

export const toVatNoteValues = (saved: VatNote | undefined): VatNoteValues => ({ en: saved?.note?.en ?? "", ar: saved?.note?.ar ?? "" });

export const toVatNoteRequest = (values: VatNoteValues): VatNote => ({ note: values.en ? values : null });
