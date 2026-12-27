/** Data and actions for giving an account a plan, and ending one given (given-plans.md). No markup. */
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { billingPeriods, keepAfter } from "@orvistra/content";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { accountBillingQuery, packagesOnSaleQuery } from "../../shared/billing-queries";
import { endGivenPlan, givePlan, type PlanChoice, type PublicPackage, quoteGivenPlan } from "../../shared/billing.service";
import { type ExtraFeature, type Extras, type GivePlanValues, givePlanSchema, NO_EXTRAS, toChoice, toGivePlanRequest, withinOffer } from "./give-plan.schema";

/** The packages on sale, and what the account has now: one with a live plan is given nothing. */
export const usePlansToGive = (accountId: string) => ({ packages: useQuery(packagesOnSaleQuery), billing: useQuery(accountBillingQuery(accountId)) });

/** A plan changes most of an account's page (limits, places, websites): all of it is read again. */
const refreshAccount = () => queryClient.invalidateQueries();

/** What is chosen, the API's answer about it, and giving it. One start key per choice: a retry after a lost answer gives nothing twice. */
export function useGivePlan(accountId: string, packages: PublicPackage[], onGiven: () => void) {
  const [packageId, setPackageId] = useState(packages[0]!.id);
  const [wantedPeriod, setWantedPeriod] = useState<PlanChoice["period"]>("month_1");
  const [wanted, setWanted] = useState<Extras>(NO_EXTRAS);
  const [keep, setKeep] = useState<string[] | null>(null);
  const [startKey, setStartKey] = useState(() => crypto.randomUUID());

  const pkg = packages.find((each) => each.id === packageId) ?? packages[0]!;
  const periods = billingPeriods.filter((each) => pkg.prices.some((price) => price.period === each));
  const period = periods.includes(wantedPeriod) ? wantedPeriod : periods[0]!;
  const extras = withinOffer(pkg, wanted);
  const choice = toChoice(pkg, period, extras, keep);
  const quote = useQuery({
    queryKey: ["billing", "accounts", accountId, "given-plan-quote", choice],
    queryFn: ({ signal }) => quoteGivenPlan(accountId, choice, signal),
    placeholderData: keepPreviousData,
  });

  const form = useAppForm<GivePlanValues>({ resolver: zodResolver(givePlanSchema), defaultValues: { reason: "", message: "" } });
  const give = useMutation({
    mutationFn: (values: GivePlanValues) => givePlan(accountId, toGivePlanRequest(choice, startKey, values)),
    onSuccess: async () => {
      await refreshAccount();
      onGiven();
    },
    onError: (error) => {
      // That attempt is over: trying again is a new one.
      if (error instanceof ApiError && error.errorCode === "payment_failed") setStartKey(crypto.randomUUID());
      form.setServerErrors(error);
    },
  });
  /** Another choice is another gift, with its own key. */
  const change = (apply: () => void) => {
    setStartKey(crypto.randomUUID());
    apply();
  };

  return {
    pkg,
    periods,
    period,
    extras,
    quote,
    /** The amounts on screen are this choice's own, just answered. */
    settled: quote.isSuccess && !quote.isPlaceholderData && !quote.isFetching,
    setPackage: (id: string) => change(() => setPackageId(id)),
    setPeriod: (next: PlanChoice["period"]) => change(() => setWantedPeriod(next)),
    setCount: (feature: ExtraFeature, value: number) => change(() => setWanted({ ...extras, [feature]: value })),
    setKeep: (workspaceId: string, stays: boolean) => {
      const { data } = quote;
      if (data) change(() => setKeep(keepAfter(data, workspaceId, stays)));
    },
    form,
    submit: form.handleSubmit((values) => give.mutate(values)),
    giving: give.isPending,
  };
}

const endSchema = givePlanSchema.pick({ reason: true });

/** Ending a given plan now, with a reason. */
export function useEndGivenPlan(accountId: string) {
  const form = useAppForm<{ reason: string }>({ resolver: zodResolver(endSchema), defaultValues: { reason: "" } });
  const end = useMutation({
    mutationFn: (values: { reason: string }) => endGivenPlan(accountId, values.reason.trim()),
    onSuccess: refreshAccount,
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => end.mutate(values)),
    pending: end.isPending,
    done: end.isSuccess,
    reset: () => {
      form.reset();
      end.reset();
    },
  };
}
