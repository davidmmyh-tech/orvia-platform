import { z } from "zod";
import { REJECTIONS } from "../../shared/customer-labels";
import type { RecoveryRejection } from "../../shared/users.service";

/** Pure rules, the same as the API's. */

export const approveSchema = z.object({
  note: z.string().trim().min(1, { error: "validation.required" }).max(1000, { error: "validation.tooLong" }),
});
export type ApproveValues = z.infer<typeof approveSchema>;
export const emptyApprove: ApproveValues = { note: "" };

export const rejectSchema = z.object({
  reason: z.enum(REJECTIONS as [RecoveryRejection, ...RecoveryRejection[]]),
  note: z.string().trim().max(1000, { error: "validation.tooLong" }),
});
export type RejectValues = z.infer<typeof rejectSchema>;
export const emptyReject: RejectValues = { reason: "not_convinced", note: "" };
export const toRejectRequest = (values: RejectValues) => ({ reason: values.reason, note: values.note || null });
