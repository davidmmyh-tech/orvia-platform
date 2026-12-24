import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import type { Language } from "@orvistra/templates";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { pagesQuery } from "../../shared/pages-queries";
import { savePage, type StorePage } from "../../shared/pages.service";
import {
  API_RULES,
  pageSettingsSchema,
  type PageSettingsValues,
  pageSettingsValues,
  toPageChanges,
} from "./page-settings.schema";

/** A page's title, description, address and where it is listed. No markup. */
export function usePageSettings(
  workspaceId: string,
  page: StorePage,
  defaultLanguage: Language,
  onSaved: (page: StorePage) => void,
) {
  const queryClient = useQueryClient();
  const form = useAppForm<PageSettingsValues>({
    resolver: zodResolver(pageSettingsSchema(defaultLanguage)),
    defaultValues: pageSettingsValues(page),
  });
  const save = useMutation({
    mutationFn: (values: PageSettingsValues) =>
      savePage(workspaceId, page.id, toPageChanges(values, page.slugOpen)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: pagesQuery(workspaceId).queryKey });
      onSaved(saved);
    },
    onError: (error) => {
      const details =
        error instanceof ApiError && error.errorCode === "validation_failed"
          ? (error.details ?? [])
          : [];
      const known = details.flatMap(({ field, rule }) =>
        ["slug", "inMenu", "title"].includes(field) && API_RULES[rule]
          ? [
              {
                field:
                  field === "title"
                    ? (`title.${defaultLanguage}` as const)
                    : (field as "slug" | "inMenu"),
                message: API_RULES[rule],
              },
            ]
          : [],
      );
      if (known.length === 0) return form.setServerErrors(error);
      for (const { field, message } of known) form.setError(field, { type: "server", message });
    },
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
  };
}
