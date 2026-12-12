import { z } from "zod";
import { SUSPENSION_REASONS } from "../../shared/customer-labels";
import type { SuspensionReason } from "../../shared/users.service";

/** Pure rules, the same as the API's. An empty message is sent as none. */
export const suspendAccountSchema = z.object({
  reason: z.enum(SUSPENSION_REASONS as [SuspensionReason, ...SuspensionReason[]]),
  message: z.string().trim().max(500, { error: "validation.tooLong" }),
});

export type SuspendAccountValues = z.infer<typeof suspendAccountSchema>;

export const emptySuspendAccount: SuspendAccountValues = { reason: "payment_issue", message: "" };

export const toSuspendRequest = (values: SuspendAccountValues) => ({ reason: values.reason, message: values.message || null });
