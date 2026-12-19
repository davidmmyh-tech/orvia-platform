import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshBilling } from "../../shared/billing-queries";
import { requestRefund } from "../../shared/billing.service";
import { refundSchema, type RefundValues } from "./refund.schema";

/**
 * Asks staff for a refund; nothing is refunded until they decide. The receipt refreshes when the
 * dialog closes (`done`): refreshing at once would hide the dialog before its confirmation shows. No markup.
 */
export function useRefund(accountId: string, paymentId: string) {
  const form = useAppForm<RefundValues>({
    resolver: zodResolver(refundSchema),
    defaultValues: { reason: "" },
  });
  const request = useMutation({
    mutationFn: (values: RefundValues) => requestRefund(accountId, paymentId, values.reason),
    onError: (error) => form.setServerErrors(error),
  });
  const reset = () => {
    request.reset();
    form.reset({ reason: "" });
  };
  const done = async () => {
    if (request.isSuccess) await refreshBilling(accountId);
  };
  return {
    form,
    submit: form.handleSubmit((values) => request.mutate(values)),
    pending: request.isPending,
    sent: request.isSuccess,
    reset,
    done,
  };
}
