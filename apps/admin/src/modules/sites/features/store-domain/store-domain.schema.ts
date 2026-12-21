import { z } from "zod";

/** Pure rules, the same as the API's `StaffConnectDomainDto` and `StaffRemoveDomainDto`. Whether it is a domain is the API's to say. */
const reason = z.string().trim().min(3, { error: "Say why, in at least 3 characters." }).max(500, { error: "validation.tooLong" });

export const connectSchema = z.object({ hostname: z.string().trim().min(1, { error: "validation.required" }).max(300, { error: "validation.tooLong" }), reason });
export const removeSchema = z.object({ hostname: z.string(), reason });

export type DomainFormValues = z.infer<typeof connectSchema>;
export const emptyDomain: DomainFormValues = { hostname: "", reason: "" };
