import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { queryOptions, useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import { queryClient } from "@/lib/api";
import { productsQuery } from "../../shared/catalog-queries";
import { createDiscount, type Discount, endDiscount, listDiscounts, updateDiscount } from "../../shared/discounts.service";
import { discountSchema, discountValues, type DiscountValues, toDiscountInput } from "./discount.schema";

/** The discounts page's data and forms. No markup. */

export const discountsQuery = (workspaceId: string) => queryOptions({ queryKey: ["workspaces", workspaceId, "discounts"] as const, queryFn: ({ signal }) => listDiscounts(workspaceId, signal) });

/** The list, which discount's form is open, and ending one. */
export function useDiscounts(workspaceId: string) {
  const list = useQuery(discountsQuery(workspaceId));
  const [open, setOpen] = useState<{ discount?: Discount } | null>(null);
  const end = useMutation({
    mutationFn: (discountId: string) => endDiscount(workspaceId, discountId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: discountsQuery(workspaceId).queryKey }),
  });
  return { list, open, setOpen, end };
}

/** One discount's form: added, or a saved one changed. */
export function useDiscountForm(workspaceId: string, discount: Discount | undefined, minorUnits: number, locale: "en" | "ar", onSaved: () => void) {
  const form = useAppForm<DiscountValues>({ resolver: zodResolver(discountSchema(minorUnits)), defaultValues: discountValues(discount, minorUnits, locale) });
  const save = useMutation({
    mutationFn: (values: DiscountValues) => {
      const body = toDiscountInput(values, minorUnits);
      return discount ? updateDiscount(workspaceId, discount.id, body) : createDiscount(workspaceId, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: discountsQuery(workspaceId).queryKey });
      onSaved();
    },
    onError: (error) => form.setServerErrors(error, { fields: { discount_code_taken: "code" } }),
  });
  const watched = useWatch({ control: form.control });
  return { form, watched, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}

const SEARCH_DELAY_MS = 300;

/** Finding the store's products a discount is on. */
export function useProductSearch(workspaceId: string) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const products = useInfiniteQuery({ ...productsQuery(workspaceId, { q }), placeholderData: (previous) => previous });
  return { typed, setTyped, products, items: products.data?.pages.flatMap((page) => page.items) ?? [] };
}
