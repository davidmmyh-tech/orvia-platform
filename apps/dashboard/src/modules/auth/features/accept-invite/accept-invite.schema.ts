/**
 * The accept-invite form's rules: for a new person, a name and a new password typed twice. Mirrors the
 * API's rules. Pure.
 */
import { z } from "zod";
import {
  anyText,
  newPassword,
  passwordMismatch,
  passwordsMatch,
  personName,
} from "@/lib/form/fields";

/** A new person: their name and a new password, typed twice. */
export const newPersonSchema = z
  .object({ name: personName, password: newPassword, confirm: z.string() })
  .refine(passwordsMatch, passwordMismatch);
export type NewPersonValues = z.infer<typeof newPersonSchema>;

/** Someone with an Orvistra sign-in already: its password. */
export const existingUserSchema = z.object({ password: anyText });
export type ExistingUserValues = z.infer<typeof existingUserSchema>;
