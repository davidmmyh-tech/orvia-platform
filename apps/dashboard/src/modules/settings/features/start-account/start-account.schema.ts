import { z } from "zod";
import { workspaceName } from "@/lib/form/fields";

/** The same two facts sign-up asks about the business: its name and where it is billed. */
export const startAccountSchema = z.object({
  businessName: workspaceName,
  country: z.string().length(2, { error: "validation.required" }),
});

export type StartAccountValues = z.infer<typeof startAccountSchema>;

export const startAccountDefaults: StartAccountValues = { businessName: "", country: "" };

/** Only someone who owns no account may start one: a user owns at most one. */
export const ownsNoAccount = (me: { accounts: { role: string }[] }) =>
  !me.accounts.some((account) => account.role === "owner");
