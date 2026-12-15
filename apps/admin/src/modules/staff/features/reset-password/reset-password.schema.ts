/**
 * The staff password reset form's rules (staff-login.md). An empty password is left out, so the API
 * generates one. Pure.
 */
import { z } from "zod";
import { optionalNewPassword } from "@/lib/form/fields";

export const resetPasswordSchema = z.object({
  /** Empty: the API generates one, shown once. */
  password: optionalNewPassword,
});

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const emptyResetPassword: ResetPasswordValues = { password: "" };

/** The API body: an empty password is left out, so the API generates one. */
export const toResetPasswordRequest = ({ password }: ResetPasswordValues) => ({
  password: password || undefined,
});
