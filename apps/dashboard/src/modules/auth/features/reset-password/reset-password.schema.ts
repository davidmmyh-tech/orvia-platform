import { z } from "zod";
import { newPassword, passwordMismatch, passwordsMatch } from "@/lib/form/fields";

export const resetPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine(passwordsMatch, passwordMismatch);

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
