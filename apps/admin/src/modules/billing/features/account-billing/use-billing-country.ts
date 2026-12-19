import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshBilling } from "../../shared/billing-queries";
import { setBillingCountry } from "../../shared/billing.service";
import { billingCountrySchema, type BillingCountryValues, toBillingCountryRequest } from "./billing-country.schema";

/** Changing the billing country: audited, and prices follow at the next renewal. Waits for the API. No markup. */
export function useBillingCountry(accountId: string, current: string) {
  const empty = { country: current, reason: "" };
  const form = useAppForm<BillingCountryValues>({ resolver: zodResolver(billingCountrySchema), defaultValues: empty });
  const save = useMutation({
    mutationFn: (values: BillingCountryValues) => setBillingCountry(accountId, toBillingCountryRequest(values)),
    onSuccess: refreshBilling,
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    done: save.isSuccess,
    reset: () => {
      form.reset(empty);
      save.reset();
    },
  };
}
