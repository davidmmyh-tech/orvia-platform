import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { api, queryClient, unwrap } from "@/lib/api";
import { useAppForm } from "@/lib/form/use-app-form";
import { sessionQuery } from "@/lib/session";
import { rememberSetupStatus, type SetupStatus, setupQuery } from "../../shared/setup-query";
import { emptySetup, setupSchema, type SetupValues, toSetupRequest } from "./setup.schema";

/**
 * First-time setup logic: the form, the API call, and what follows. No markup.
 * On success the owner is signed in, and this browser remembers that setup is done.
 */
export function useSetup({ status, onDone }: { status: SetupStatus; onDone: () => void }) {
  const form = useAppForm<SetupValues>({
    resolver: zodResolver(setupSchema(status)),
    defaultValues: emptySetup,
  });

  const setup = useMutation({
    mutationFn: async (values: SetupValues) =>
      unwrap(await api.POST("/v1/auth/setup", { body: toSetupRequest(values, status) })),
    onSuccess: (profile) => {
      queryClient.setQueryData(sessionQuery.queryKey, profile);
      queryClient.removeQueries({ queryKey: setupQuery.queryKey });
      rememberSetupStatus("done");
      onDone();
    },
    onError: (error) =>
      form.setServerErrors(error, { fields: { setup_token_invalid: "setupToken" } }),
  });

  return {
    form,
    submit: form.handleSubmit((values) => setup.mutate(values)),
    pending: setup.isPending,
  };
}
