import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { alertsQuery } from "@/modules/alerts";
import { aiModelsQuery, aiSettingsQuery, checkAiBalance, refreshAiRates, updateAiSettings } from "../../shared/ai.service";
import {
  textModelOptions,
  aiSettingsSchema,
  type AiSettingsValues,
  EMPTY_VALUES,
  toRequest,
  toValues,
} from "./ai-settings.schema";

/** The AI settings page: the model and the limits from a locked summary, saved with the revision read. Waits for the API. No markup. */
export function useAiSettings() {
  const state = useQuery(aiSettingsQuery);
  const saved = state.data?.setting ?? null;
  const [editing, setEditing] = useState(false);
  const initial = saved ? toValues(saved) : EMPTY_VALUES;
  const form = useAppForm<AiSettingsValues>({
    resolver: zodResolver(aiSettingsSchema),
    values: initial,
  });
  const save = useMutation({
    mutationFn: (values: AiSettingsValues) =>
      updateAiSettings(toRequest(saved?.revision ?? 0, values)),
    onSuccess: (next) => {
      queryClient.setQueryData(aiSettingsQuery.queryKey, next);
      setEditing(false);
    },
    onError: (error) => form.setServerErrors(error),
  });
  // Waits for the provider: the reading is the answer. It may raise or settle an alert.
  const check = useMutation({
    mutationFn: checkAiBalance,
    onSuccess: (result) => queryClient.setQueryData(aiSettingsQuery.queryKey, result.state),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertsQuery.queryKey }),
  });
  // The models to choose from, asked for only once the form is open.
  const open = editing || (state.isSuccess && !saved);
  const models = useQuery({ ...aiModelsQuery, enabled: open });
  // Waits for the provider. A changed price raises an alert.
  const refresh = useMutation({
    mutationFn: refreshAiRates,
    onSuccess: (result) => queryClient.setQueryData(aiSettingsQuery.queryKey, result.state),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertsQuery.queryKey }),
  });
  return {
    models: {
      options: textModelOptions(models.data?.text ?? [], saved?.textModel ?? null),
      image: textModelOptions(models.data?.image ?? [], saved?.imageModel ?? null),
      model3d: textModelOptions(models.data?.model3d ?? [], saved?.model3dModel ?? null),
      video: textModelOptions(models.data?.video ?? [], saved?.videoModel ?? null),
      music: textModelOptions(models.data?.music ?? [], saved?.musicModel ?? null),
      speech: textModelOptions(models.data?.speech ?? [], saved?.speechModel ?? null),
      transcript: textModelOptions(models.data?.transcript ?? [], saved?.transcriptModel ?? null),
      loading: models.isPending && open,
      error: models.error,
    },
    ratesRefresh: {
      run: () => refresh.mutate(),
      running: refresh.isPending,
      failedWith: refresh.data?.status === "failed" ? refresh.data.errorCode : null,
      error: refresh.error,
    },
    balanceCheck: {
      run: () => check.mutate(),
      running: check.isPending,
      failedWith: check.data?.status === "failed" ? check.data.errorCode : null,
      error: check.error,
    },
    state,
    saved,
    editing: editing || !saved,
    edit: () => setEditing(true),
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    cancel: () => {
      form.reset(initial);
      save.reset();
      setEditing(false);
    },
  };
}
