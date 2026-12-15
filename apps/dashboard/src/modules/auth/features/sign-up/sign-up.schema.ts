/**
 * The sign-up form's rules. Mirrors the API's register body; the page's language is sent with it, for
 * the emails. Pure.
 */
import { z } from "zod";
import {
  email,
  newPassword,
  passwordMismatch,
  passwordsMatch,
  personName,
  requiredText,
} from "@/lib/form/fields";
import type { Locale, RegisterBody } from "../../shared/auth.service";

export const signUpSchema = z
  .object({
    name: personName,
    email,
    password: newPassword,
    confirm: z.string(),
    businessName: requiredText(80),
    country: z.string().length(2, { error: "validation.required" }),
  })
  .refine(passwordsMatch, passwordMismatch);

export type SignUpValues = z.infer<typeof signUpSchema>;

export const signUpDefaults: SignUpValues = {
  name: "",
  email: "",
  password: "",
  confirm: "",
  businessName: "",
  country: "",
};

/** The API body: the page's language goes with it, for the emails. */
export function toRegisterBody(values: SignUpValues, locale: Locale): RegisterBody {
  return {
    name: values.name,
    email: values.email,
    password: values.password,
    businessName: values.businessName,
    country: values.country,
    locale,
  };
}
