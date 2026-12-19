import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshAccount } from "../../shared/customers-queries";
import { liftSuspension, suspendAccount } from "../../shared/users.service";
import { emptySuspendAccount, suspendAccountSchema, type SuspendAccountValues, toSuspendRequest } from "./suspend-account.schema";

/** Suspending: it stops the customer's work, so it waits for the API (not optimistic). No markup. */
export function useSuspendAccount(accountId: string) {
  const form = useAppForm<SuspendAccountValues>({ resolver: zodResolver(suspendAccountSchema), defaultValues: emptySuspendAccount });
  const suspend = useMutation({
    mutationFn: (values: SuspendAccountValues) => suspendAccount(accountId, toSuspendRequest(values)),
    onSuccess: () => refreshAccount(accountId),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => suspend.mutate(values)),
    pending: suspend.isPending,
    done: suspend.isSuccess,
    reset: () => {
      form.reset(emptySuspendAccount);
      suspend.reset();
    },
  };
}

/** Lifting: waits for the API too. */
export function useLiftSuspension(accountId: string) {
  const lift = useMutation({ mutationFn: () => liftSuspension(accountId), onSuccess: () => refreshAccount(accountId) });
  return { lift: () => lift.mutate(), pending: lift.isPending, done: lift.isSuccess, error: lift.error, reset: lift.reset };
}
