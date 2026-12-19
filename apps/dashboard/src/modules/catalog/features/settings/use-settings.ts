import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { catalogKey, catalogQuery, categoriesKey, categoriesQuery, specsKey, specsQuery } from "../../shared/catalog-queries";
import { moved } from "../../shared/catalog-rules";
import { type Catalog, type Category, createCategory, createSpec, deleteCategory, deleteSpec, orderCategories, orderSpecs, saveCatalog, type Spec, updateCategory, updateSpec } from "../../shared/catalog.service";
import { catalogSchema, type CatalogValues, catalogValues, categorySchema, type CategoryValues, categoryValues, specSchema, type SpecValues, specValues, toCatalogBody, toSpecBody } from "./settings.schema";

/** The catalog settings page's data and forms. No markup. */

export function useSettings(workspaceId: string) {
  const catalog = useQuery(catalogQuery(workspaceId));
  const categories = useQuery({ ...categoriesQuery(workspaceId), enabled: catalog.isSuccess });
  const specs = useQuery({ ...specsQuery(workspaceId), enabled: catalog.isSuccess });
  return { catalog, categories, specs };
}

export function useCatalogForm(workspaceId: string, catalog: Catalog, onSaved: () => void) {
  const form = useAppForm<CatalogValues>({ resolver: zodResolver(catalogSchema), defaultValues: catalogValues(catalog) });
  const save = useMutation({
    mutationFn: (values: CatalogValues) => saveCatalog(workspaceId, toCatalogBody(values, catalog)),
    onSuccess: (saved) => {
      // A new currency or stock rule changes what every product says of itself.
      void queryClient.invalidateQueries({ queryKey: catalogKey(workspaceId) });
      queryClient.setQueryData(catalogQuery(workspaceId).queryKey, saved);
      form.reset(catalogValues(saved));
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending, error: save.error };
}

/**
 * A list of the store's own (categories, specs): one item open at a time in its form, a new one
 * when `open` is "new"; removing and moving are saved at once.
 */
function useList<Item extends { id: string }, Values>(key: readonly unknown[], workspaceId: string, items: readonly Item[], calls: { create: (values: Values) => Promise<Item>; update: (id: string, values: Values) => Promise<Item>; remove: (id: string) => Promise<void>; order: (ids: string[]) => Promise<Item[]> }) {
  const [open, setOpen] = useState<string | null>(null);
  // A product's page shows categories and specs too, and counts change with them.
  const changed = () => queryClient.invalidateQueries({ queryKey: catalogKey(workspaceId) });
  const save = useMutation({
    mutationFn: (values: Values) => (open === null || open === "new" ? calls.create(values) : calls.update(open, values)),
    onSuccess: async () => {
      await changed();
      setOpen(null);
    },
  });
  const remove = useMutation({ mutationFn: calls.remove, onSuccess: changed });
  const order = useMutation({
    mutationFn: ({ at, by }: { at: number; by: -1 | 1 }) => calls.order(moved(items, at, by).map((item) => item.id)),
    onSuccess: (ordered) => queryClient.setQueryData(key, ordered),
  });
  return { open, setOpen, save, remove, order, busy: save.isPending || remove.isPending || order.isPending };
}

export function useCategories(workspaceId: string, categories: readonly Category[]) {
  return useList<Category, CategoryValues>(categoriesKey(workspaceId), workspaceId, categories, {
    create: (values) => createCategory(workspaceId, values.name),
    update: (id, values) => updateCategory(workspaceId, id, values.name),
    remove: (id) => deleteCategory(workspaceId, id),
    order: (ids) => orderCategories(workspaceId, ids),
  });
}

export function useCategoryForm(category: Category | undefined) {
  return useAppForm<CategoryValues>({ resolver: zodResolver(categorySchema), defaultValues: categoryValues(category) });
}

export function useSpecs(workspaceId: string, specs: readonly Spec[]) {
  return useList<Spec, SpecValues>(specsKey(workspaceId), workspaceId, specs, {
    create: (values) => createSpec(workspaceId, toSpecBody(values, false)),
    update: (id, values) => updateSpec(workspaceId, id, toSpecBody(values, true)),
    remove: (id) => deleteSpec(workspaceId, id),
    order: (ids) => orderSpecs(workspaceId, ids),
  });
}

export function useSpecForm(spec: Spec | undefined) {
  return useAppForm<SpecValues>({ resolver: zodResolver(specSchema), defaultValues: specValues(spec) });
}
