import { type ContentKey, contentSchemas } from "@orvistra/content/schemas";
import { useMutation } from "@tanstack/react-query";
import { useMemo } from "react";
import { queryClient } from "@/lib/api";
import { useAppForm } from "@orvistra/api-client/form";
import { afterPublish, entriesQuery, entryQuery } from "../../shared/cms-queries";
import { type ContentEntry, publishEntry, saveDraft } from "../../shared/cms.service";
import {
  type ContentValues,
  contentResolver,
  describeSchema,
  emptyFieldErrors,
  type FieldError,
  placeContentError,
} from "./edit-entry.schema";

/**
 * The entry editor: the form, save draft and publish. No markup.
 * Mount it once per draft version (key the component on it): a save, or a rollback,
 * starts a fresh form from the draft the API returned.
 */
export function useEditEntry(entryKey: ContentKey, entry: ContentEntry) {
  const node = useMemo(() => describeSchema(contentSchemas[entryKey]), [entryKey]);
  const form = useAppForm<ContentValues>({
    resolver: contentResolver(entryKey),
    defaultValues: entry.draft,
  });

  const showErrors = (fields: FieldError[], root: string | null) => {
    for (const { path, message } of fields) form.setError(path, { type: "server", message });
    if (root) form.setError("root", { type: "server", message: root });
  };
  const onError = (error: unknown) => {
    const placed = placeContentError(error);
    showErrors(placed.fields, placed.root);
  };

  const save = useMutation({
    mutationFn: (values: ContentValues) => saveDraft(entryKey, entry.draftVersion, values),
    onSuccess: async (saved) => {
      queryClient.setQueryData(entryQuery(entryKey).queryKey, saved);
      await queryClient.invalidateQueries({ queryKey: entriesQuery.queryKey });
    },
    onError,
  });

  const publish = useMutation({
    mutationFn: () => publishEntry(entryKey, entry.draftVersion),
    onSuccess: (result) => afterPublish(entryKey, result),
    onError,
  });

  const { isDirty } = form.formState;
  return {
    form,
    node,
    submit: form.handleSubmit((values) => save.mutate(values)),
    /** Publishes the saved draft. Empty fields are shown first, without calling the API. */
    publish: () => {
      form.clearErrors();
      const empty = emptyFieldErrors(form.getValues());
      if (empty.length > 0) return showErrors(empty, "Fill in every field, in English and Arabic, before you publish.");
      publish.mutate();
    },
    saving: save.isPending,
    publishing: publish.isPending,
    dirty: isDirty,
    canPublish: !isDirty && entry.hasUnpublishedChanges && !save.isPending,
  };
}
