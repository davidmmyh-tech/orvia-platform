import { useQuery } from "@tanstack/react-query";
import { siteFillCostQuery } from "./site-queries";

/** What a run may take, before it is asked for. */
export function useFillCost(workspaceId: string, group: string | null, photos = 0, fresh = false) {
  const cost = useQuery(siteFillCostQuery(workspaceId, group, photos, fresh));
  return { cost: cost.data ?? null, loading: cost.isPending, failed: cost.isError, retry: () => void cost.refetch() };
}
export type FillCostState = ReturnType<typeof useFillCost>;
