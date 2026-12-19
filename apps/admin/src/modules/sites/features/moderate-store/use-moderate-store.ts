import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshStores } from "../../shared/sites-queries";
import { suspendStore, takeBackAddress } from "../../shared/sites.service";
import { emptyReason, reasonSchema, type ReasonValues } from "./moderate-store.schema";

export type Moderation = "suspend" | "restore" | "take-back";

/**
 * One of staff's three changes to a store. Each decides what the public sees, so it waits for
 * the API (not optimistic). The lists are read again when the dialog closes, so its confirmation
 * stays on screen. No markup.
 */
export function useModerateStore(storeId: string, action: Moderation) {
  const form = useAppForm<ReasonValues>({ resolver: zodResolver(reasonSchema), defaultValues: emptyReason });
  const change = useMutation({
    mutationFn: ({ reason }: ReasonValues) => (action === "take-back" ? takeBackAddress(storeId, reason) : suspendStore(storeId, action === "suspend", reason)),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => change.mutate(values)),
    pending: change.isPending,
    done: change.isSuccess,
    /** The store as the API answered: its new address after a take-back. */
    result: change.data,
    close: () => {
      if (change.isSuccess) void refreshStores();
      form.reset(emptyReason);
      change.reset();
    },
  };
}
