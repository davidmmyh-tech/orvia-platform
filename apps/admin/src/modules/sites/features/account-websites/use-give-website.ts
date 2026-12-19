import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { accountWebsitesKey } from "../../shared/sites-queries";
import { giveWebsite } from "../../shared/sites.service";
import { emptyGiveWebsite, giveWebsiteSchema, type GiveWebsiteValues } from "./give-website.schema";

/**
 * Giving one workspace a website, or taking a given one back: it decides whether a store is
 * public, so it waits for the API (not optimistic). The list is replaced when the dialog closes,
 * so its confirmation stays on screen. No markup.
 */
export function useGiveWebsite(accountId: string, workspaceId: string, given: boolean) {
  const form = useAppForm<GiveWebsiteValues>({ resolver: zodResolver(giveWebsiteSchema), defaultValues: emptyGiveWebsite });
  const give = useMutation({
    mutationFn: (values: GiveWebsiteValues) => giveWebsite(accountId, workspaceId, { given, reason: values.reason }),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => give.mutate(values)),
    pending: give.isPending,
    done: give.isSuccess,
    /** On closing: what the API answered becomes the list, and the form is empty again. */
    close: () => {
      if (give.data) queryClient.setQueryData(accountWebsitesKey(accountId), give.data);
      form.reset(emptyGiveWebsite);
      give.reset();
    },
  };
}
