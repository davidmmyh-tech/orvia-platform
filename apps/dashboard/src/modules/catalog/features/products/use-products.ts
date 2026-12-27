import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryClient } from "@/lib/api";
import { saveBlob } from "@/lib/model/model-export";
import { catalogQuery, categoriesQuery, productKey, productsKey, productsQuery } from "../../shared/catalog-queries";
import { createProduct, deleteProduct, exportProducts, type ProductFilter } from "../../shared/catalog.service";
import { NEW_PRODUCT, newProductSchema, type NewProductValues } from "./new-product.schema";

/** The product list's data: the store's settings, its categories, the list under the chosen filter. No markup. */

const SEARCH_DELAY_MS = 300;

export function useProducts(workspaceId: string) {
  const [filter, setFilter] = useState<ProductFilter | "all">("all");
  const [categoryId, setCategoryId] = useState<string>("all");
  const [low, setLow] = useState(false);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const catalog = useQuery(catalogQuery(workspaceId));
  const categories = useQuery({ ...categoriesQuery(workspaceId), enabled: catalog.isSuccess });
  const products = useInfiniteQuery({
    ...productsQuery(workspaceId, { filter: filter === "all" ? undefined : filter, categoryId: categoryId === "all" ? undefined : categoryId, low, q }),
    enabled: catalog.isSuccess,
    // The rows of the last filter stay while the next ones load, so the table keeps its height.
    placeholderData: (previous) => previous,
  });
  const narrowed = filter !== "all" || categoryId !== "all" || low || q !== "";

  return {
    catalog,
    categories: categories.data ?? [],
    products,
    items: products.data?.pages.flatMap((page) => page.items) ?? [],
    filter,
    setFilter,
    categoryId,
    setCategoryId,
    low,
    setLow,
    typed,
    setTyped,
    narrowed,
    clear: () => {
      setFilter("all");
      setCategoryId("all");
      setLow(false);
      setTyped("");
      setQ("");
    },
  };
}

/** The store's products as a file: made by the API when asked, then saved by the browser. */
export function useExportProducts(workspaceId: string) {
  return useMutation({
    mutationFn: () => exportProducts(workspaceId),
    onSuccess: (file) => saveBlob(file, `products-${new Date().toISOString().slice(0, 10)}.csv`),
  });
}

/** Deleting a product from its row: which one is asked about, then the deletion. It leaves the list once the API has deleted it. */
export function useDeleteProduct(workspaceId: string) {
  const [asked, setAsked] = useState<{ id: string; title: string } | null>(null);
  const remove = useMutation({
    mutationFn: (productId: string) => deleteProduct(workspaceId, productId),
    onSuccess: async (_, productId) => {
      queryClient.removeQueries({ queryKey: productKey(workspaceId, productId) });
      await Promise.all([queryClient.invalidateQueries({ queryKey: productsKey(workspaceId) }), queryClient.invalidateQueries({ queryKey: catalogQuery(workspaceId).queryKey })]);
      setAsked(null);
    },
  });
  return {
    asked,
    ask: (product: { id: string; title: string }) => {
      remove.reset();
      setAsked(product);
    },
    /** Not while it is being deleted. */
    cancel: () => {
      if (!remove.isPending) setAsked(null);
    },
    confirm: () => {
      if (asked) remove.mutate(asked.id);
    },
    pending: remove.isPending,
    error: remove.error,
  };
}

/** The new product form: a title, then the product's own page. */
export function useNewProduct(workspaceId: string, onCreated: (productId: string) => void) {
  const form = useAppForm<NewProductValues>({ resolver: zodResolver(newProductSchema), defaultValues: NEW_PRODUCT });
  const create = useMutation({
    mutationFn: (values: NewProductValues) => createProduct(workspaceId, values),
    onSuccess: (product) => {
      queryClient.setQueryData(productKey(workspaceId, product.id), product);
      void queryClient.invalidateQueries({ queryKey: productsKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: catalogQuery(workspaceId).queryKey });
      onCreated(product.id);
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => create.mutate(values)), pending: create.isPending };
}
