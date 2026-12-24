import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryClient } from "@/lib/api";
import { slugCheckQuery, storeKey, storeQuery } from "../../shared/site-queries";
import { saveStore, type Store, type StoreLanguage } from "../../shared/site.service";
import {
  couldBeSlug,
  storeSchema,
  type StoreValues,
  storeValues,
  toStoreBody,
  withLanguage,
} from "./store.schema";

/** The website page's data and its one form. No markup. */

const SLUG_CHECK_DELAY_MS = 400;

export const useStore = (workspaceId: string) => useQuery(storeQuery(workspaceId));

/** A value that follows another once it has stopped changing. */
function useSettled<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** What the address field says while it is typed: nothing, asking, free, or why not. */
export type SlugAnswer =
  | { kind: "none" }
  | { kind: "checking" }
  | { kind: "free" }
  | { kind: "problem"; problem: "reserved" | "taken" };

/**
 * The store's address and languages: the set-up the first time, a change after.
 * `onSaved` runs with the saved store (the page closes the form).
 */
export function useStoreForm(
  workspaceId: string,
  store: Store,
  pageLanguage: StoreLanguage,
  onSaved: () => void,
) {
  const form = useAppForm<StoreValues>({
    resolver: zodResolver(storeSchema),
    defaultValues: storeValues(store, pageLanguage),
  });

  const typed = form.watch("slug").trim();
  const settled = useSettled(typed, SLUG_CHECK_DELAY_MS);
  // Its own address needs no asking.
  const ask = couldBeSlug(settled) && settled !== store.slug;
  const check = useQuery({ ...slugCheckQuery(workspaceId, settled), enabled: ask });

  let slugAnswer: SlugAnswer = { kind: "none" };
  if (couldBeSlug(typed) && typed !== store.slug) {
    if (typed !== settled || check.isPending)
      slugAnswer = check.isError ? { kind: "none" } : { kind: "checking" };
    else if (check.data?.available) slugAnswer = { kind: "free" };
    else if (check.data?.problem === "reserved" || check.data?.problem === "taken")
      slugAnswer = { kind: "problem", problem: check.data.problem };
  }

  const save = useMutation({
    mutationFn: (values: StoreValues) => saveStore(workspaceId, toStoreBody(values)),
    onSuccess: (saved) => {
      queryClient.setQueryData(storeKey(workspaceId), saved);
      void queryClient.invalidateQueries({ queryKey: [...storeKey(workspaceId), "slug-check"] });
      form.reset(storeValues(saved, pageLanguage));
      onSaved();
    },
    onError: (error) => form.setServerErrors(error, { fields: { slug_taken: "slug" } }),
  });

  const setLanguage = (language: StoreLanguage, chosen: boolean) => {
    const next = withLanguage(form.getValues(), language, chosen);
    form.setValue("languages", next.languages, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
    form.setValue("defaultLanguage", next.defaultLanguage, { shouldDirty: true });
  };

  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    slugAnswer,
    setLanguage,
  };
}
