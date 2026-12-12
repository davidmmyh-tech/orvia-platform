import { z } from "zod";

/** Pure rules, the same as the API's: a key that never changes, and a name in both languages. */
export const createPackageSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,40}$/, "Use 1 to 40 characters: a-z, 0-9 or dash."),
  name: z.object({
    en: z.string().trim().min(1, "validation.required").max(40, "validation.tooLong"),
    ar: z.string().trim().min(1, "validation.required").max(40, "validation.tooLong"),
  }),
});

export type CreatePackageValues = z.infer<typeof createPackageSchema>;

export const emptyCreatePackage: CreatePackageValues = { key: "", name: { en: "", ar: "" } };
