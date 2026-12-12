import { z } from "zod";

/** Pure rules, the same as the API's: a two-letter country code and a reason for the audit record. */
export const billingCountrySchema = z.object({
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, { error: "validation.invalid" }),
  reason: z.string().trim().min(1, { error: "validation.required" }).max(500, { error: "validation.tooLong" }),
});

export type BillingCountryValues = z.infer<typeof billingCountrySchema>;

/** The API takes the code in upper case (ISO 3166-1 alpha-2). */
export const toBillingCountryRequest = (values: BillingCountryValues) => ({ country: values.country.trim().toUpperCase(), reason: values.reason.trim() });
