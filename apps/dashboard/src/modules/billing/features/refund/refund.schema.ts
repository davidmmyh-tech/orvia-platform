import { z } from "zod";
import { requiredText } from "@/lib/form/fields";

/** Why the owner asks for a refund: staff read it. Same limit as the API. */
export const refundSchema = z.object({ reason: requiredText(1000) });

export type RefundValues = z.infer<typeof refundSchema>;
