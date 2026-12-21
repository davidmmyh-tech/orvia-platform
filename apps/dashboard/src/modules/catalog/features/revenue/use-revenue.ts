import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { fromMinor, toMinor } from "../../shared/catalog-rules";
import { revenueKey, revenueQuery } from "../../shared/orders-queries";
import { type RevenueCampaign, setCampaignCost } from "../../shared/orders.service";
import { usePeriod } from "../../shared/use-period";
import { costSchema, type CostValues } from "./cost.schema";

/** The revenue report for the period picked, and which campaign's cost is being typed. No markup. */
export function useRevenue(workspaceId: string) {
  const state = usePeriod();
  const revenue = useQuery({ ...revenueQuery(workspaceId, state.query), enabled: state.ready });
  const [costing, setCosting] = useState<RevenueCampaign | null>(null);
  return { state, revenue, costing, setCosting };
}

/** What a campaign cost; left empty, it is taken away. */
export function useCostForm(workspaceId: string, campaign: { id: string; cost: number | null }, minorUnits: number, onSaved: () => void) {
  const form = useAppForm<CostValues>({ resolver: zodResolver(costSchema(minorUnits)), defaultValues: { cost: fromMinor(campaign.cost, minorUnits) } });
  const save = useMutation({
    mutationFn: ({ cost }: CostValues) => setCampaignCost(workspaceId, campaign.id, toMinor(cost, minorUnits) ?? null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revenueKey(workspaceId) });
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
