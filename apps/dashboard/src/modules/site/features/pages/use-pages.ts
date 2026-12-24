import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFlag } from "@/lib/flags";
import { campaignsQuery } from "@/modules/campaigns";
import { pagesQuery } from "../../shared/pages-queries";
import { createPage, deletePage, type StorePage } from "../../shared/pages.service";
import { storeQuery } from "../../shared/site-queries";
import { newPageSchema, type NewPageValues, toNewPage } from "./new-page.schema";

/** The list of a store's custom pages, adding one and deleting one. No markup. */
export const usePages = (workspaceId: string) => ({
  list: useQuery(pagesQuery(workspaceId)),
  store: useQuery(storeQuery(workspaceId)),
});

/** A workspace's campaigns to choose from. While the team is closed there is none to pick. */
export function usePageCampaigns(workspaceId: string) {
  const open = useFlag("agents");
  const campaigns = useQuery({ ...campaignsQuery(workspaceId), enabled: open });
  return {
    failed: open && campaigns.isError,
    retry: () => void campaigns.refetch(),
    items: campaigns.data?.campaigns ?? [],
  };
}

export function useNewPage(
  workspaceId: string,
  language: "en" | "ar",
  onCreated: (page: StorePage) => void,
) {
  const queryClient = useQueryClient();
  const form = useAppForm<NewPageValues>({
    resolver: zodResolver(newPageSchema),
    defaultValues: { kind: "extra", campaignId: "", title: "" },
  });
  const create = useMutation({
    mutationFn: (values: NewPageValues) => createPage(workspaceId, toNewPage(values, language)),
    onSuccess: (page) => {
      void queryClient.invalidateQueries({ queryKey: pagesQuery(workspaceId).queryKey });
      onCreated(page);
    },
    onError: (error) => {
      // The campaign was deleted since the list was read.
      const unknown =
        error instanceof ApiError &&
        error.details?.some(({ field, rule }) => field === "campaignId" && rule === "unknown");
      if (unknown)
        form.setError("campaignId", { type: "server", message: "pages.new.campaign.gone" });
      else form.setServerErrors(error);
    },
  });
  return {
    form,
    submit: form.handleSubmit((values) => create.mutate(values)),
    pending: create.isPending,
  };
}

export function useDeletePage(workspaceId: string, onDeleted: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pageId: string) => deletePage(workspaceId, pageId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: pagesQuery(workspaceId).queryKey });
      onDeleted();
    },
  });
}
