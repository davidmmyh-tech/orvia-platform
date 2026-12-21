import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { refreshStores, storeDomainQuery } from "../../shared/sites-queries";
import { checkStoreDomain, connectStoreDomain, type OwnDomain, removeStoreDomain } from "../../shared/sites.service";
import { connectSchema, type DomainFormValues, emptyDomain, removeSchema } from "./store-domain.schema";

/**
 * A store's own domain, for staff: read while the dialog is open. Connecting and removing change
 * where the public finds the store, so they wait for the API (not optimistic). No markup.
 */
export function useStoreDomain(storeId: string, open: boolean) {
  const own = useQuery({ ...storeDomainQuery(storeId), enabled: open });
  const connected = own.data?.domain ?? null;
  const keep = (answer: OwnDomain) => queryClient.setQueryData(storeDomainQuery(storeId).queryKey, answer);

  const form = useAppForm<DomainFormValues>({ resolver: zodResolver(connected ? removeSchema : connectSchema), defaultValues: emptyDomain });
  const change = useMutation({
    mutationFn: ({ hostname, reason }: DomainFormValues) => (connected ? removeStoreDomain(storeId, reason) : connectStoreDomain(storeId, { hostname, reason })),
    onSuccess: (answer) => {
      form.reset(emptyDomain);
      keep(answer);
    },
    onError: (error) => form.setServerErrors(error, { fields: { own_domain_taken: "hostname" } }),
  });
  const check = useMutation({ mutationFn: () => checkStoreDomain(storeId), onSuccess: keep });
  return {
    own,
    connected,
    form,
    submit: form.handleSubmit((values) => change.mutate(values)),
    pending: change.isPending,
    check,
    close: () => {
      if (change.isSuccess || check.isSuccess) void refreshStores();
      form.reset(emptyDomain);
      change.reset();
      check.reset();
    },
  };
}
