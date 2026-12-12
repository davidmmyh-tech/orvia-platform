import { queryOptions } from "@tanstack/react-query";
import { type FlagKey, listFlags } from "./flags.service";

export type { Flag, FlagKey } from "./flags.service";

export const flagListQuery = queryOptions({
  queryKey: ["flags", "list"],
  queryFn: ({ signal }) => listFlags(signal),
});

/** Name and description of each flag. A new flag in the API fails the typecheck here until it has text. */
export const FLAG_LABELS: Record<FlagKey, { name: string; description: string }> = {
  customer_signup: { name: "Customer sign-up", description: "New customers can create an account. Off: sign-up is closed; people already signed up keep signing in." },
  customer_invites: { name: "Customer invites", description: "Account admins can invite people by email. Off: no new invites; invites already sent still work." },
  account_purge_paused: { name: "Pause account purge", description: "On: accounts past their 14 days are not deleted, and wait. Customers can still ask for and cancel deletions. Turn off to resume; waiting accounts are deleted on the next daily run." },
  account_recovery: { name: "Owner recovery", description: "Owners who lost their email can ask to recover their account. Off: new requests are refused; requests already sent can still be linked, approved or rejected." },
  plan_limits: { name: "Plan limits", description: "Adding people and workspaces is checked against the account's plan or trial. Off: nothing is refused for limits or for having no plan; usage still shows." },
  customer_subscriptions: { name: "New subscriptions", description: "Account owners can subscribe to a package and pay. Off: new subscriptions are refused; existing ones keep renewing, and owners can still cancel, resume and ask for refunds." },
};
