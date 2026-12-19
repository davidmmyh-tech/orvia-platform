import { z } from "zod";

/** Pure rules, the same as the API's `SuspendStoreDto` and `TakeBackAddressDto`: a reason of 3 to 500 characters. */
export const reasonSchema = z.object({
  reason: z.string().trim().min(3, { error: "Say why, in at least 3 characters." }).max(500, { error: "validation.tooLong" }),
});

export type ReasonValues = z.infer<typeof reasonSchema>;

export const emptyReason: ReasonValues = { reason: "" };
