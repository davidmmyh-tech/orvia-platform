import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { flagsQuery } from "@/lib/flags";
import { linesQuery, refreshBilling } from "../../shared/billing-queries";
import {
  type LineFeature,
  type Lines,
  setRenewalList,
  setWebsite,
  unlockWorkspace,
} from "../../shared/billing.service";
import { applyTick, freeSlotsBody, type Tick } from "./lines.rules";

/**
 * The account's slots, its next renewal and its locked workspaces, and the owner's changes to
 * them (billing/renewing-lines.md). A tick of the renewal list shows at once and goes back if the
 * API refuses; unlocking and the website switch wait for the API. No markup.
 */
export function useLines(accountId: string) {
  const query = linesQuery(accountId);
  const lines = useQuery(query);
  // Hidden until it is known to be on: the website line is not shown a moment and then taken away.
  const sites = useQuery(flagsQuery).data?.sites === true;
  const show = (next: Lines) => queryClient.setQueryData(query.queryKey, next);

  const tick = useMutation({
    mutationFn: ({ workspaceId, keep, keepWebsite }: Tick) =>
      setRenewalList(accountId, { workspaces: [{ workspaceId, keep, keepWebsite }] }),
    ...optimisticUpdate<Lines, Tick>({ queryKey: query.queryKey, apply: applyTick }),
  });
  const freeSlots = useMutation({
    mutationFn: ({ feature, renew }: { feature: LineFeature; renew: boolean }) =>
      setRenewalList(accountId, freeSlotsBody(lines.data!, feature, renew)),
    onSuccess: show,
  });
  const website = useMutation({
    mutationFn: ({ workspaceId, on }: { workspaceId: string; on: boolean }) =>
      setWebsite(accountId, workspaceId, on),
    onSuccess: show,
  });
  const unlock = useMutation({
    mutationFn: (workspaceId: string) => unlockWorkspace(accountId, workspaceId),
    onSuccess: async (next) => {
      show(next);
      // The workspace is in use again: the menu, the usage and the limits follow.
      await refreshBilling(accountId);
    },
  });
  return {
    lines,
    sites,
    tick,
    freeSlots,
    website,
    unlock,
    error: tick.error ?? freeSlots.error ?? website.error ?? unlock.error,
  };
}
