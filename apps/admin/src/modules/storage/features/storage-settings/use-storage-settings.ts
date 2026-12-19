import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { saveStorageSettings, type StorageSettings, storageSettingsQuery } from "../../shared/storage.service";
import { storageSettingsSchema, type StorageSettingsValues, toRequest, toValues } from "./storage-settings.schema";

/** The storage settings as read. No markup. */
export function useStorageSettings() {
  return useQuery(storageSettingsQuery);
}

/** The form that changes them: starts from what was read, and names its revision when it saves. No markup. */
export function useStorageSettingsForm(settings: StorageSettings) {
  const form = useAppForm<StorageSettingsValues>({ resolver: zodResolver(storageSettingsSchema), defaultValues: toValues(settings) });
  const save = useMutation({
    mutationFn: (values: StorageSettingsValues) => saveStorageSettings(toRequest(values, settings.revision)),
    onSuccess: (saved) => queryClient.setQueryData(storageSettingsQuery.queryKey, saved),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    done: save.isSuccess,
    reset: () => {
      form.reset(toValues(settings));
      save.reset();
    },
  };
}
