import { useMemo } from "react";
import { useFlag } from "../flags";
import type { NavContext } from "./workspace-pages";

/** What decides the workspace's pages for this person: the one place it is read, for the side menu, the search and the Dashboard alike. */
export function useNavContext(role: NavContext["role"]): NavContext {
  const team = useFlag("agents");
  const publishing = useFlag("social_publishing");
  const brief = useFlag("workspace_brief");
  const brand = useFlag("brand_assets");
  const sites = useFlag("sites");
  const messages = useFlag("store_messages");
  const storePayments = useFlag("store_payments");
  return useMemo(() => ({ role, flags: { team, publishing, brief, brand, sites, messages, storePayments } }), [role, team, publishing, brief, brand, sites, messages, storePayments]);
}
