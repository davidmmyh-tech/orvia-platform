/**
 * The form rules of asking the Product designer for a 3D model. Mirrors the API's
 * `productAskProblem` (product-rules.ts), which checks again: a model always starts from at least
 * one photo of the product, never from a description.
 */
import { z } from "zod";

export const productAskSchema = z.object({
  fileIds: z.array(z.string()).min(1, { error: "validation.required" }),
});

export type ProductAskValues = z.infer<typeof productAskSchema>;
