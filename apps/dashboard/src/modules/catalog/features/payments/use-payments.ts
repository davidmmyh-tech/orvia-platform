import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { paymentsKey, paymentsQuery } from "../../shared/catalog-queries";
import { connectGateway, disconnectGateway, type OfferedGateway } from "../../shared/catalog.service";
import { type KeyValues, keysSchema, keyValues, toKeysBody } from "./payments.schema";

/** The payments page's data and actions (commerce/online-payment.md). No markup. */

export function usePayments(workspaceId: string) {
  const payments = useQuery(paymentsQuery(workspaceId));
  const disconnect = useMutation({
    mutationFn: () => disconnectGateway(workspaceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: paymentsKey(workspaceId) }),
  });
  return { payments, disconnect };
}

/** Connecting a gateway, or changing its keys: tested with the gateway before anything is kept. */
export function useConnectForm(workspaceId: string, gateway: OfferedGateway, onDone: () => void) {
  const form = useAppForm<KeyValues>({ resolver: zodResolver(keysSchema(gateway)), defaultValues: keyValues(gateway) });
  const connect = useMutation({
    mutationFn: (values: KeyValues) => connectGateway(workspaceId, gateway.name, toKeysBody(gateway, values)),
    onSuccess: (saved) => {
      queryClient.setQueryData(paymentsKey(workspaceId), saved);
      // The keys are never kept in the form once they are sent.
      form.reset(keyValues(gateway));
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => connect.mutate(values)), pending: connect.isPending };
}
