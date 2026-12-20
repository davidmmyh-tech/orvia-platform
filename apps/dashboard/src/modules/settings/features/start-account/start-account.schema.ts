import { z } from "zod";
import { workspaceName } from "@/lib/form/fields";

/** What sign-up asks about the business: its name. */
export const startAccountSchema = z.object({ businessName: workspaceName });

export type StartAccountValues = z.infer<typeof startAccountSchema>;

export const startAccountDefaults: StartAccountValues = { businessName: "" };

/** Only someone who owns no account may start one: a user owns at most one. */
export const ownsNoAccount = (me: { accounts: { role: string }[] }) =>
  !me.accounts.some((account) => account.role === "owner");
