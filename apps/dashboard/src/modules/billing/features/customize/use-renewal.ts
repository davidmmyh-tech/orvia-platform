import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { linesQuery } from "../../shared/billing-queries";
import { type Lines, setRenewalList, setWebsite, type SlotFeature } from "../../shared/billing.service";
import { applyTick, freeSlotsBody, type Tick } from "./renewal.rules";

/**
 * The owner's choice of what renews, by name (billing/renewing-lines.md, What renews). Each is
 * saved at once and costs nothing now. A tick shows at once and goes back if the API refuses;
 * the rest wait for it. The amounts are asked again after each. No markup.
 */
export function useRenewal(accountId: string, lines: Lines) {
  const { queryKey } = linesQuery(accountId);
  const show = (next: Lines) => {
    queryClient.setQueryData(queryKey, next);
    return queryClient.invalidateQueries({ queryKey: [...queryKey, "change-quote"] });
  };
  const tick = useMutation({
    mutationFn: ({ workspaceId, keep, keepWebsite }: Tick) => setRenewalList(accountId, { workspaces: [{ workspaceId, keep, keepWebsite }] }),
    // Its refresh reads everything under the lines again, the amounts included.
    ...optimisticUpdate<Lines, Tick>({ queryKey, apply: applyTick }),
  });
  const freeSlots = useMutation({
    mutationFn: ({ feature, renew }: { feature: SlotFeature; renew: boolean }) => setRenewalList(accountId, freeSlotsBody(lines, feature, renew)),
    onSuccess: show,
  });
  const website = useMutation({
    mutationFn: ({ workspaceId, on }: { workspaceId: string; on: boolean }) => setWebsite(accountId, workspaceId, on),
    onSuccess: show,
  });
  return { tick, freeSlots, website, error: tick.error ?? freeSlots.error ?? website.error };
}
