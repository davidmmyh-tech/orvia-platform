/**
 * The change-password form's rules: the current password and a new one, typed twice. Mirrors the API's
 * password rule.
 */
import { z } from "zod";
import { anyText, newPassword, passwordMismatch, passwordsMatch } from "@/lib/form/fields";

export const changePasswordSchema = z
  .object({ currentPassword: anyText, password: newPassword, confirm: z.string() })
  .refine(passwordsMatch, passwordMismatch);

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const changePasswordDefaults: ChangePasswordValues = {
  currentPassword: "",
  password: "",
  confirm: "",
};
