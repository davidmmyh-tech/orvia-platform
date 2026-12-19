import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useFieldArray } from "react-hook-form";
import { packageQuery, storePackage } from "../../shared/packages-queries";
import { type Package, setPackageCard, updatePackage } from "../../shared/packages.service";
import {
  type CardValues,
  cardSchema,
  type DetailsValues,
  detailsSchema,
  type LimitsValues,
  limitsSchema,
  toCardRequest,
  toCardValues,
  toDetailsValues,
  toLimitsRequest,
  toLimitsValues,
} from "./package-detail.schema";

export type SectionId = "details" | "limits" | "card";

/** One section's form: opened from its locked summary, saved on its own. Waits for the API. */
function useSectionForm<T extends DetailsValues | LimitsValues | CardValues>(
  pkg: Package | undefined,
  schema: (complete: boolean) => Parameters<typeof zodResolver>[0],
  toValues: (pkg: Package) => T,
  send: (pkg: Package, values: T) => Promise<Package>,
  close: () => void,
) {
  const complete = pkg?.status === "active";
  const form = useAppForm<T>({
    resolver: zodResolver(schema(complete)) as never,
    values: pkg ? toValues(pkg) : undefined,
  });
  const save = useMutation({
    mutationFn: (values: T) => send(pkg!, values),
    onSuccess: (saved) => {
      storePackage(saved);
      close();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    cancel: () => {
      if (pkg) form.reset(toValues(pkg));
      save.reset();
      close();
    },
  };
}

/**
 * The card's feature list: summary rows, one line edited at a time. Done checks that line;
 * the section's Save sends the whole card.
 */
function useFeatureList(card: ReturnType<typeof useSectionForm<CardValues>>) {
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
    move: (index: number, by: -1 | 1) => list.move(index, index + by),
    stop: () => setEditing(null),
  };
}

/** The package page: its data, and one section open at a time. No markup. */
export function usePackageDetail(packageId: string) {
  const pkg = useQuery(packageQuery(packageId));
  const [open, setOpen] = useState<SectionId | null>(null);
  const close = () => setOpen(null);
  const data = pkg.data;

  const details = useSectionForm<DetailsValues>(
    data,
    detailsSchema,
    toDetailsValues,
    (pkg, values) => updatePackage(pkg.id, { revision: pkg.revision, ...values }),
    close,
  );
  const limits = useSectionForm<LimitsValues>(
    data,
    limitsSchema,
    toLimitsValues,
    (pkg, values) => updatePackage(pkg.id, { revision: pkg.revision, ...toLimitsRequest(values) }),
    close,
  );
  // The card has its own endpoint: display copy, saved in place, never a new version.
  const card = useSectionForm<CardValues>(
    data,
    cardSchema,
    toCardValues,
    (pkg, values) =>
      setPackageCard(pkg.id, { revision: pkg.revision, card: toCardRequest(values) }),
    close,
  );
  const features = useFeatureList(card);

  return {
    pkg,
    open,
    /** Opens a section; another one open stays until its Save or Cancel. */
    edit: (id: SectionId) => {
      if (open !== null) return;
      features.stop();
      setOpen(id);
    },
    details,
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
