import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { startAccount } from "../../shared/settings.service";
import {
  startAccountDefaults,
  startAccountSchema,
  type StartAccountValues,
} from "./start-account.schema";

/**
 * Starts the user's own account; waits for the API, refreshes `me` (the new account and its
 * workspace), then hands the workspace to the page. No markup.
 */
export function useStartAccount(onStarted: (workspaceId: string) => void) {
  const form = useAppForm<StartAccountValues>({
    resolver: zodResolver(startAccountSchema),
    defaultValues: startAccountDefaults,
  });
  const start = useMutation({
    mutationFn: (values: StartAccountValues) => startAccount(values),
    onSuccess: async ({ workspaceId }) => {
      await queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
      onStarted(workspaceId);
    },
    onError: (error) => form.setServerErrors(error),
  });
  const reset = () => {
    start.reset();
    form.reset(startAccountDefaults);
  };
  return {
    form,
    submit: form.handleSubmit((values) => start.mutate(values)),
    pending: start.isPending,
    reset,
  };
}
