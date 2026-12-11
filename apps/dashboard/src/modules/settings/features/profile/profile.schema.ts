import { z } from "zod";
import { personName } from "@/lib/form/fields";

export const profileSchema = z.object({ name: personName, locale: z.enum(["en", "ar"]) });

export type ProfileValues = z.infer<typeof profileSchema>;
