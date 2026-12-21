import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import { queryClient } from "@/lib/api";
import { useFlag } from "@/lib/flags";
import { campaignsQuery } from "@/modules/campaigns";
import { catalogQuery, productQuery, productsQuery, shippingQuery } from "../../shared/catalog-queries";
import { addLine, toTypeBody, typeOrderDefaults, typeOrderSchema, type TypeOrderValues } from "../../shared/order-form.schema";
import { ordersKey } from "../../shared/orders-queries";
import { typeOrder } from "../../shared/orders.service";

/** Typing an order in: the store's ways and languages, the products to pick from, the form. No markup. */

const SEARCH_DELAY_MS = 300;

export function useTypeOrderData(workspaceId: string) {
  const shipping = useQuery(shippingQuery(workspaceId));
  const catalog = useQuery(catalogQuery(workspaceId));
  return { shipping, catalog };
}

export function useTypeOrderForm(workspaceId: string, country: string, language: "en" | "ar", onTyped: (orderId: string) => void) {
  const form = useAppForm<TypeOrderValues>({ resolver: zodResolver(typeOrderSchema(country)), defaultValues: typeOrderDefaults(language) });
  const save = useMutation({
    mutationFn: (values: TypeOrderValues) => typeOrder(workspaceId, toTypeBody(values)),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: ordersKey(workspaceId) });
      onTyped(order.id);
    },
    onError: (error) => form.setServerErrors(error),
  });
  const lines = useWatch({ control: form.control, name: "lines" });
  return {
    form,
    lines,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    add: (line: TypeOrderValues["lines"][number]) => form.setValue("lines", addLine(form.getValues("lines"), line), { shouldValidate: form.formState.isSubmitted }),
    setQuantity: (at: number, quantity: number) => form.setValue(`lines.${at}.quantity`, quantity),
    remove: (at: number) => form.setValue("lines", form.getValues("lines").filter((_, index) => index !== at)),
  };
}

/** The campaigns an order can be said to have come from. Not asked while the team is closed: there is none to pick. */
export function useOrderCampaigns(workspaceId: string) {
  const open = useFlag("agents");
  const campaigns = useQuery({ ...campaignsQuery(workspaceId), enabled: open });
  return { failed: open && campaigns.isError, retry: () => void campaigns.refetch(), items: campaigns.data?.campaigns ?? [] };
}

/** Finding a published product, then its variant. */
export function useProductPicker(workspaceId: string) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const products = useInfiniteQuery({ ...productsQuery(workspaceId, { filter: "published", q }), placeholderData: (previous) => previous });
  const product = useQuery({ ...productQuery(workspaceId, productId ?? ""), enabled: productId !== null });
  return { typed, setTyped, products, items: products.data?.pages.flatMap((page) => page.items) ?? [], productId, setProductId, product };
}
