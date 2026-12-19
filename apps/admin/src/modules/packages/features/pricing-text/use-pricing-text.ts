import { zodResolver } from "@hookform/resolvers/zod";
import type { PricingText } from "@orvistra/content/billing";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { pricingTextQuery } from "../../shared/packages-queries";
import { updatePricingText } from "../../shared/packages.service";
import {
  pricingTextSchema,
  type PricingTextValues,
  toPricingTextValues,
} from "./pricing-text.schema";

/**
 * The pricing section's text: one form, one section open at a time. Save sends the whole text;
 * it is live at once, so it waits for the API. No markup.
 */
export function usePricingText() {
  const query = useQuery(pricingTextQuery);
  const text = (query.data?.text ?? null) as PricingText | null;
  const [open, setOpen] = useState<string | null>(null);
  const form = useAppForm<PricingTextValues>({
    resolver: zodResolver(pricingTextSchema),
    values: text ? toPricingTextValues(text) : undefined,
  });
  const save = useMutation({
    mutationFn: (values: PricingTextValues) => updatePricingText(values.text),
    onSuccess: (saved) => {
      queryClient.setQueryData(pricingTextQuery.queryKey, saved);
      setOpen(null);
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    query,
    text,
    open,
    form,
    edit: (id: string) => setOpen((current) => current ?? id),
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    cancel: () => {
      if (text) form.reset(toPricingTextValues(text));
      save.reset();
      setOpen(null);
    },
  };
}
