import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { type FieldValues, useFieldArray } from "react-hook-form";
import { queryClient } from "@/lib/api";
import { trialSettingsQuery } from "../../shared/packages-queries";
import {
  type SetTrialSettingBody,
  type TrialSetting,
  updateTrialSettings,
} from "../../shared/packages.service";
import {
  type CardValues,
  cardSchema,
  EMPTY_SETUP,
  type LimitsValues,
  limitsSchema,
  type SetupValues,
  setupSchema,
  toCardValues,
  toLimitsValues,
  toRequest,
  toTrialValues,
  type TrialValues,
  trialSchema,
} from "./trial-settings.schema";

export type SectionId = "trial" | "limits" | "card";

/** One form, saved as the whole setting with the revision read. Waits for the API. */
function useSettingForm<T extends FieldValues>(
  schema: Parameters<typeof zodResolver>[0],
  values: T | undefined,
  toBody: (values: T) => SetTrialSettingBody,
  done: () => void,
) {
  const form = useAppForm<T>({ resolver: zodResolver(schema) as never, values });
  const save = useMutation({
    mutationFn: (v: T) => updateTrialSettings(toBody(v)),
    onSuccess: (state) => {
      queryClient.setQueryData(trialSettingsQuery.queryKey, state);
      done();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((v) => save.mutate(v)),
    pending: save.isPending,
    cancel: () => {
      if (values) form.reset(values);
      save.reset();
      done();
    },
  };
}

/** The card's feature list: summary rows, one line edited at a time; the section's Save sends it. */
function useFeatureList(card: ReturnType<typeof useSettingForm<CardValues>>) {
  const list = useFieldArray({ control: card.form.control, name: "features" });
  const [editing, setEditing] = useState<number | null>(null);
  return {
    rows: list.fields,
    editing,
    edit: (index: number) => setEditing((current) => current ?? index),
    add: () => {
      if (editing !== null) return;
      list.append({ en: "", ar: "" });
      setEditing(list.fields.length);
    },
    done: async () => {
      if (
        editing !== null &&
        (await card.form.trigger(`features.${String(editing)}` as `features.${number}`))
      )
        setEditing(null);
    },
    remove: (index: number) => {
      list.remove(index);
      setEditing(null);
    },
    stop: () => setEditing(null),
  };
}

/** The trial page: its setting, the numbers, one section open at a time, or the first setup. No markup. */
export function useTrialSettings() {
  const state = useQuery(trialSettingsQuery);
  const [open, setOpen] = useState<SectionId | null>(null);
  const close = () => setOpen(null);
  const saved: TrialSetting | null = state.data?.setting ?? null;
  const values = <T>(to: (s: TrialSetting) => T) => (saved ? to(saved) : undefined);

  const setup = useSettingForm<SetupValues>(
    setupSchema,
    EMPTY_SETUP,
    (v) => toRequest(null, { trial: { enabled: v.enabled, includesMarketing: v.includesMarketing, days: v.days }, limits: v.limits }),
    close,
  );
  const trial = useSettingForm<TrialValues>(
    trialSchema,
    values(toTrialValues),
    (v) => toRequest(saved, { trial: v }),
    close,
  );
  const limits = useSettingForm<LimitsValues>(
    limitsSchema,
    values(toLimitsValues),
    (v) => toRequest(saved, { limits: v }),
    close,
  );
  const card = useSettingForm<CardValues>(
    cardSchema,
    values(toCardValues),
    (v) => toRequest(saved, { card: v }),
    close,
  );
  const features = useFeatureList(card);

  return {
    state,
    saved,
    open,
    /** Opens a section; another one open stays until its Save or Cancel. */
    edit: (id: SectionId) => {
      if (open !== null) return;
      features.stop();
      setOpen(id);
    },
    setup,
    trial,
    limits,
    card: {
      ...card,
      cancel: () => {
        features.stop();
        card.cancel();
      },
    },
    features,
  };
}
