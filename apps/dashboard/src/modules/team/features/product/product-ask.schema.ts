/**
 * The form rules of asking the Product designer. Mirrors the API's `productAskProblem` and
 * AskProductDto (PRODUCT_NOTE_MAX and PRODUCT_PHOTOS_MAX in product-rules.ts), which check again:
 * shots need photos and the setting; a 3D model needs photos, or the product described.
 */
import { z } from "zod";

export const PRODUCT_NOTE_MAX = 300;
export const PRODUCT_MAKES = ["shots", "model3d"] as const;

export const productAskSchema = z
  .object({
    make: z.enum(PRODUCT_MAKES),
    fileIds: z.array(z.string()),
    note: z.string().trim().max(PRODUCT_NOTE_MAX, { error: "validation.tooLong" }),
  })
  .superRefine((ask, context) => {
    if (ask.make === "shots" && ask.fileIds.length === 0) context.addIssue({ code: "custom", path: ["fileIds"], message: "validation.required" });
    if (ask.note === "" && (ask.make === "shots" || ask.fileIds.length === 0)) context.addIssue({ code: "custom", path: ["note"], message: "validation.required" });
  });

export type ProductAskValues = z.infer<typeof productAskSchema>;
