/** The profile form's rules: a name, a mobile if they want, and a language. Mirrors the API's profile body. */
import { z } from "zod";
import { personName, personPhone } from "@/lib/form/fields";

export const profileSchema = z.object({ name: personName, phone: personPhone, locale: z.enum(["en", "ar"]) });

export type ProfileValues = z.infer<typeof profileSchema>;
