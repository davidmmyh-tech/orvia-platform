/**
 * Approving or rejecting a refund request (subscriptions-and-payments.md, Refunds). Approving moves
 * money, so it waits for the API.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { amountText, parseAmount } from "@/modules/packages";
import { refreshBilling } from "../../shared/billing-queries";
import { approveRefund, refuseRefund } from "../../shared/billing.service";
import { approveRefundSchema, type ApproveRefundValues, refuseRefundSchema, type RefuseRefundValues } from "./decide-refund.schema";

/** Approving moves money, so it waits for the API. Starts at everything left to refund. No markup. */
export function useApproveRefund(requestId: string, refundable: number, onDone: () => void) {
  const empty = { amount: amountText(refundable) };
  const form = useAppForm<ApproveRefundValues>({ resolver: zodResolver(approveRefundSchema(parseAmount, refundable)), defaultValues: empty });
  const approve = useMutation({
    mutationFn: (values: ApproveRefundValues) => approveRefund(requestId, parseAmount(values.amount)!),
    onSuccess: async () => {
      await refreshBilling();
      onDone();
    },
    onError: (error) => form.setServerErrors(error, { fields: { refund_too_large: "amount" } }),
  });
  return {
    form,
    submit: form.handleSubmit((values) => approve.mutate(values)),
    pending: approve.isPending,
    reset: () => {
      form.reset(empty);
      approve.reset();
    },
  };
}

/** Refusing: the reason stays with staff; the owner is told only that it was refused. No markup. */
export function useRefuseRefund(requestId: string, onDone: () => void) {
  const form = useAppForm<RefuseRefundValues>({ resolver: zodResolver(refuseRefundSchema), defaultValues: { reason: "" } });
  const refuse = useMutation({
    mutationFn: (values: RefuseRefundValues) => refuseRefund(requestId, values.reason),
    onSuccess: async () => {
      await refreshBilling();
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => refuse.mutate(values)),
    pending: refuse.isPending,
    reset: () => {
      form.reset({ reason: "" });
      refuse.reset();
    },
  };
}
