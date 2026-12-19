import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { refreshBilling } from "../../shared/billing-queries";
import { buyAddOn, type AddOnFeature } from "../../shared/billing.service";
import { buyAddOnSchema, type BuyAddOnValues } from "./buy-add-on.schema";

/**
 * Buys an add-on and pays at once. Waits for the API. One purchase key per opened dialog: a retry
 * after a lost answer never charges twice. No markup.
 */
export function useBuyAddOn(accountId: string, feature: AddOnFeature, onDone: () => void) {
  const [purchaseKey, setPurchaseKey] = useState(() => crypto.randomUUID());
  const form = useAppForm<BuyAddOnValues>({
    resolver: zodResolver(buyAddOnSchema),
    defaultValues: { quantity: 1 },
  });
  const mutation = useMutation({
    mutationFn: (values: BuyAddOnValues) =>
      buyAddOn(accountId, { feature, quantity: values.quantity, purchaseKey }),
    onSuccess: async (purchase) => {
      // A provider with a payment page sends the owner there; it comes back to billing.
      if (purchase.checkoutUrl) {
        window.location.assign(purchase.checkoutUrl);
        return;
      }
      await refreshBilling(accountId);
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  const reset = () => {
    mutation.reset();
    form.reset({ quantity: 1 });
    setPurchaseKey(crypto.randomUUID());
  };
  return {
    form,
    submit: form.handleSubmit((values) => mutation.mutate(values)),
    pending: mutation.isPending,
    reset,
  };
}
