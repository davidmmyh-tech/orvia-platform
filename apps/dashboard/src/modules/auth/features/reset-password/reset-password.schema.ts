/** The reset-password form's rules: a new password, typed twice. Mirrors the API's password rule. */
import { z } from "zod";
import { newPassword, passwordMismatch, passwordsMatch } from "@/lib/form/fields";

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine(passwordsMatch, passwordMismatch);

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
