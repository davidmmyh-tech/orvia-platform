import { z } from "zod";

/** Pure rules, the same as the API's `GiveWebsiteDto`: a reason of 3 to 500 characters. */
export const giveWebsiteSchema = z.object({
  reason: z.string().trim().min(3, { error: "Say why, in at least 3 characters." }).max(500, { error: "validation.tooLong" }),
});

export type GiveWebsiteValues = z.infer<typeof giveWebsiteSchema>;

export const emptyGiveWebsite: GiveWebsiteValues = { reason: "" };
