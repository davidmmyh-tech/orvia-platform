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
  personPhone,
  requiredText,
} from "@/lib/form/fields";
import type { ChosenPlan } from "@/lib/chosen-plan";
import type { Locale, RegisterBody } from "../../shared/auth.service";

export const signUpSchema = z
  .object({
    name: personName,
    email,
    password: newPassword,
    confirm: z.string(),
    businessName: requiredText(80),
    phone: personPhone,
  })
  .refine(passwordsMatch, passwordMismatch);

export type SignUpValues = z.infer<typeof signUpSchema>;

export const signUpDefaults: SignUpValues = {
  name: "",
  email: "",
  password: "",
  confirm: "",
  businessName: "",
  phone: "",
};

/** The API body: the page's language goes with it, for the emails. */
export function toRegisterBody(
  values: SignUpValues,
  locale: Locale,
  chosen?: ChosenPlan,
): RegisterBody {
  return {
    name: values.name,
    email: values.email,
    password: values.password,
    businessName: values.businessName,
    ...(values.phone ? { phone: values.phone } : {}),
    locale,
    ...(chosen ? { plan: chosen } : {}),
  };
}
