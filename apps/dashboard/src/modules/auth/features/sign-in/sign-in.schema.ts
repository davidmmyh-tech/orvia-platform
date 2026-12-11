import { z } from "zod";
import { anyText } from "@/lib/form/fields";

/** Sign-in only checks something was typed: the API decides whether it matches. */
export const signInSchema = z.object({ email: z.string().trim().pipe(anyText), password: anyText });

export type SignInValues = z.infer<typeof signInSchema>;
