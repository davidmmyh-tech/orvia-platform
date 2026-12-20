import { z } from "zod";

/** Pure rules, the same as the API's `FindShopperDto`: an email, up to 254 characters. */
export const findShopperSchema = z.object({
  email: z.string().trim().min(1, { error: "Write the email the shopper gave." }).max(254, { error: "validation.tooLong" }).pipe(z.email({ error: "That is not an email address." })),
});

export type FindShopperValues = z.infer<typeof findShopperSchema>;

export const emptyFind: FindShopperValues = { email: "" };

/** The file a shopper's data is handed over in. */
export const exportFileName = (slug: string, email: string): string => `${slug}-${email.replace(/[^a-z0-9]+/gi, "-")}.json`;
