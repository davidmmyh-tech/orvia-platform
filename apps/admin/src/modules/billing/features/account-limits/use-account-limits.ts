/**
 * Data and actions for one account's limits: its plan and usage, overrides, the trial's end, gifts and
 * the credit ledger (trial-and-limits.md). No markup.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { accountLimitsQuery, creditLedgerQuery } from "../../shared/billing-queries";
import {
  type AccountLimits,
  clearLimitOverride,
  giveGift,
  revokeGift,
  type LimitFeature,
  setLimitOverride,
  setTrialEnd,
} from "../../shared/billing.service";
import {
  type ClearValues,
  clearSchema,
  type GiftValues,
  giftSchema,
  toGiftRequest,
  type OverrideValues,
  overrideSchema,
  toOverrideRequest,
  toTrialEndRequest,
  type TrialEndValues,
  trialEndSchema,
} from "./account-limits.schema";

export const useAccountLimits = (accountId: string) => useQuery(accountLimitsQuery(accountId));

/** The credit ledger, loaded when staff open it, 100 entries at a time. No markup. */
export function useCreditLedger(accountId: string, enabled: boolean) {
  const ledger = useInfiniteQuery({ ...creditLedgerQuery(accountId), enabled });
  return { ...ledger, entries: ledger.data?.pages.flatMap((p) => p.items) ?? [] };
}

const store = (accountId: string) => (data: AccountLimits) =>
  queryClient.setQueryData(accountLimitsQuery(accountId).queryKey, data);

/** One dialog's form: audited with a reason, waits for the API; `done` shows its confirmation. No markup. */
function useDialogForm<T extends Record<string, unknown>>(
  accountId: string,
  schema: Parameters<typeof zodResolver>[0],
  empty: T,
  send: (values: T) => Promise<AccountLimits>,
) {
  const form = useAppForm<T>({
    resolver: zodResolver(schema) as never,
    defaultValues: empty as never,
  });
  const save = useMutation({
    mutationFn: send,
    onSuccess: store(accountId),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    done: save.isSuccess,
    reset: () => {
      form.reset(empty as never);
      save.reset();
    },
  };
}

export function useTrialEnd(accountId: string, currentEndsAt: string) {
  return useDialogForm<TrialEndValues>(
    accountId,
    trialEndSchema,
    { day: currentEndsAt.slice(0, 10), reason: "" },
    (v) => setTrialEnd(accountId, toTrialEndRequest(v, currentEndsAt)),
  );
}

export function useSetOverride(accountId: string, feature: LimitFeature) {
  return useDialogForm<OverrideValues>(
    accountId,
    overrideSchema,
    { unlimited: false, max: "", reason: "" },
    (v) => setLimitOverride(accountId, feature, toOverrideRequest(v)),
  );
}

export function useGiveGift(accountId: string, first: GiftValues["feature"]) {
  return useDialogForm<GiftValues>(accountId, giftSchema, { feature: first, quantity: "", message: "", reason: "" }, (v) => giveGift(accountId, toGiftRequest(v)));
}

export function useRevokeGift(accountId: string, giftId: string) {
  return useDialogForm<ClearValues>(accountId, clearSchema, { reason: "" }, (v) => revokeGift(accountId, giftId, v.reason.trim()));
}

export function useClearOverride(accountId: string, feature: LimitFeature) {
  return useDialogForm<ClearValues>(accountId, clearSchema, { reason: "" }, (v) =>
    clearLimitOverride(accountId, feature, v.reason.trim()),
  );
}
