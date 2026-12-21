import { defineMessages, type KeysOf } from "../messages";

/**
 * Form validation text (`validation.*`). Zod schemas in the apps use these keys as their
 * error messages, and the form shows the text. Arabic copy needs native review before launch.
 */
export const validationMessages = defineMessages("validation", {
  en: {
    required: "Fill this in.",
    tooLong: "This is too long.",
    username: "Use 3 to 32 characters: a-z, 0-9, dot, dash or underscore.",
    passwordLength: "Use 12 to 128 characters.",
    passwordMismatch: "The passwords don't match.",
    invalid: "Check this field.",
    email: "Enter an email address, like name@example.com.",
    pickOne: "Choose at least one.",
    quantity: "Choose a whole number from 1 to 100.",
  },
  ar: {
    required: "لازم تملا الخانة دي.",
    tooLong: "ده أطول من المسموح.",
    username: "استخدم من 3 لـ 32 حرف: a-z و0-9 والنقطة والشرطة والشرطة السفلية.",
    passwordLength: "استخدم من 12 لـ 128 حرف.",
    passwordMismatch: "كلمتين المرور مش زي بعض.",
    invalid: "راجع الخانة دي.",
    email: "اكتب بريد إلكتروني، زي name@example.com.",
    pickOne: "اختار واحد على الأقل.",
    quantity: "اختار رقم صحيح من 1 لـ 100.",
  },
});

export type ValidationKey = KeysOf<typeof validationMessages>;
