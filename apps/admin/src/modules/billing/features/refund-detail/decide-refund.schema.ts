import { z } from "zod";

/** Pure rules, the same as the API's. Amounts are typed in the main unit ("150" or "49.90"). */
export const approveRefundSchema = (parse: (text: string) => number | null, refundable: number) =>
  z.object({
    amount: z
      .string()
      .refine((text) => parse(text) !== null && parse(text)! > 0, { error: "validation.invalid" })
      .refine((text) => (parse(text) ?? 0) <= refundable, { error: "validation.invalid" }),
  });

export type ApproveRefundValues = { amount: string };

export const refuseRefundSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { error: "validation.required" })
    .max(1000, { error: "validation.tooLong" }),
});

export type RefuseRefundValues = z.infer<typeof refuseRefundSchema>;
