import { queryOptions } from "@tanstack/react-query";
import type { MessageKey } from "@/lib/i18n";
import { type FlagKey, listFlags } from "./flags.service";

export type { Flag, FlagKey } from "./flags.service";

export const flagListQuery = queryOptions({
  queryKey: ["flags", "list"],
  queryFn: ({ signal }) => listFlags(signal),
});

/** Name and description of each flag. A new flag in the API fails the typecheck here until it has text. */
export const FLAG_LABELS: Record<FlagKey, { name: MessageKey; description: MessageKey }> = {
  customer_signup: { name: "flags.flag.customer_signup.name", description: "flags.flag.customer_signup.description" },
};
