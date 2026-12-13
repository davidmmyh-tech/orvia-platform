import { z } from "zod";

/** The API's limit for one purchase. */
export const MAX_QUANTITY = 100;

/** How many people, workspaces or packs to buy at once. Same rule as the API. */
export const buyAddOnSchema = z.object({
  quantity: z
    .number({ error: "validation.quantity" })
    .int({ error: "validation.quantity" })
    .min(1, { error: "validation.quantity" })
    .max(MAX_QUANTITY, { error: "validation.quantity" }),
});

export type BuyAddOnValues = z.infer<typeof buyAddOnSchema>;

/** The total for a quantity, or null while the field is not a valid number. */
export const totalFor = (unitPrice: number, quantity: unknown) =>
  buyAddOnSchema.safeParse({ quantity }).success ? unitPrice * (quantity as number) : null;
