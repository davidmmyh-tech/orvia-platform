import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { FormMessage } from "@orvistra/ui/app/form-field";
import { useState } from "react";
import type { FieldValues, Resolver } from "react-hook-form";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { briefQuery } from "../../shared/brief-queries";
import {
  addProduct,
  type BriefDraft,
  draftBrief,
  removeProduct,
  type SavedSection,
  saveSection,
  type SectionBodies,
  updateProduct,
} from "../../shared/brief.service";
import {
  channelSchema,
  type ChannelValues,
  productSchema,
  type ProductValues,
  shortcutSchema,
  type ShortcutValues,
  toProductBody,
} from "./brief.schema";

/** The brief's data and forms. No markup. */

export const useBrief = (workspaceId: string) => useQuery(briefQuery(workspaceId));

/** What is open on the page: one section, or one product, at a time. */
export type OpenPart = SavedSection | "product:new" | `product:${string}` | null;

/**
 * The page's own state: the part being edited, and the shortcut's draft while it waits to be
 * checked. The draft lives here only: leaving the page drops it, and nothing of it is saved
 * until its section is.
 */
export function usePrepare() {
  const [open, setOpen] = useState<OpenPart>(null);
  const [draft, setDraft] = useState<BriefDraft | null>(null);
  return {
    open,
    setOpen,
    draft,
    setDraft,
    /** A section of the draft was saved, so it is no longer a draft. */
    checked: (section: "business" | "audience" | "voice" | "goals" | "rules") =>
      setDraft((current) => (current ? { ...current, [section]: null } : current)),
    /** A drafted product was added or dismissed. */
    dropDraftProduct: (index: number) =>
      setDraft((current) =>
        current ? { ...current, products: current.products.filter((_, i) => i !== index) } : current,
      ),
  };
}

/** One section's form: saves the section, puts the answer (the whole brief) in the cache. */
export function useSectionForm<S extends SavedSection, V extends FieldValues>(options: {
  workspaceId: string;
  section: S;
  resolver: Resolver<V>;
  values: V;
  toBody: (values: V) => SectionBodies[S];
  onSaved: () => void;
}) {
  const { workspaceId, section, toBody, onSaved } = options;
  const form = useAppForm<V>({ resolver: options.resolver, defaultValues: options.values as never });
  const save = useMutation({
    mutationFn: (values: V) => saveSection(workspaceId, section, toBody(values)),
    onSuccess: (brief) => {
      queryClient.setQueryData(briefQuery(workspaceId).queryKey, brief);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}

/**
 * The channels list inside its section's form: rows, with one open at a time. Done checks the open
 * row and puts it in the list; Cancel leaves the list as it was. The section's Save sends the list.
 */
export function useChannelItems(items: ChannelValues[], onChange: (items: ChannelValues[]) => void) {
  const blank: ChannelValues = { channel: "", handle: "" };
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [item, setItem] = useState<ChannelValues>(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof ChannelValues, FormMessage>>>({});
  const close = () => {
    setEditing(null);
    setErrors({});
  };
  return {
    editing,
    item,
    errors,
    setItem: (change: Partial<ChannelValues>) => setItem((current) => ({ ...current, ...change })),
    open: (index: number | "new") => {
      setItem(index === "new" ? blank : items[index]!);
      setErrors({});
      setEditing(index);
    },
    cancel: close,
    done: () => {
      const parsed = channelSchema.safeParse(item);
      if (!parsed.success) {
        setErrors(
          Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], { message: issue.message }])),
        );
        return;
      }
      onChange(
        editing === "new"
          ? [...items, parsed.data]
          : items.map((other, index) => (index === editing ? parsed.data : other)),
      );
      close();
    },
    remove: (index: number) => {
      onChange(items.filter((_, i) => i !== index));
      close();
    },
  };
}

/** A product's form: adds it (`productId` null) or changes it. */
export function useProductForm(options: {
  workspaceId: string;
  productId: string | null;
  values: ProductValues;
  onSaved: () => void;
}) {
  const { workspaceId, productId, onSaved } = options;
  const form = useAppForm<ProductValues>({
    resolver: zodResolver(productSchema),
    defaultValues: options.values,
  });
  const save = useMutation({
    mutationFn: (values: ProductValues) =>
      productId
        ? updateProduct(workspaceId, productId, toProductBody(values))
        : addProduct(workspaceId, toProductBody(values)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: briefQuery(workspaceId).queryKey });
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}

export function useRemoveProduct(workspaceId: string) {
  const remove = useMutation({
    mutationFn: (productId: string) => removeProduct(workspaceId, productId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: briefQuery(workspaceId).queryKey }),
  });
  return {
    remove: (productId: string) => remove.mutate(productId),
    removing: remove.isPending ? remove.variables : null,
    failed: remove.isError,
  };
}

/** The shortcut: drafts the sections from a description. The draft goes to the page; nothing is saved. */
export function useShortcut(workspaceId: string, onDraft: (draft: BriefDraft) => void) {
  const form = useAppForm<ShortcutValues>({
    resolver: zodResolver(shortcutSchema),
    defaultValues: { text: "" },
  });
  const draft = useMutation({
    mutationFn: (values: ShortcutValues) => draftBrief(workspaceId, values.text),
    onSuccess: (result) => {
      form.reset({ text: "" });
      onDraft(result);
    },
    onError: (error) => form.setServerErrors(error),
    // Credits are used whether or not something usable came back.
    onSettled: (_result, error) => {
      if (!error || (error instanceof ApiError && error.errorCode === "brief_draft_failed")) {
        void queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
      }
    },
  });
  return {
    form,
    submit: form.handleSubmit((values) => draft.mutate(values)),
    pending: draft.isPending,
    reset: () => {
      draft.reset();
      form.clearErrors();
    },
  };
}
