import { useQuery } from "@tanstack/react-query";
import { salesQuery } from "../../shared/orders-queries";
import { usePeriod } from "../../shared/use-period";

/** The sales page's data for the period picked. No markup. */
export function useSales(workspaceId: string) {
  const state = usePeriod();
  const sales = useQuery({ ...salesQuery(workspaceId, state.query), enabled: state.ready });
  return { state, sales };
}
