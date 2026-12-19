import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { addOnPricesQuery } from "../../shared/packages-queries";
import { updateAddOnPrices } from "../../shared/packages.service";
import {
  addOnPricesSchema,
  type AddOnPricesValues,
  EMPTY_VALUES,
  toRequest,
  toValues,
} from "./add-on-prices.schema";

/** The add-on prices page: prices and pack size from a locked summary, saved with the revision read. Waits for the API. No markup. */
export function useAddOnPrices() {
  const state = useQuery(addOnPricesQuery);
  const saved = state.data?.setting ?? null;
  const [editing, setEditing] = useState(false);
  const initial = saved ? toValues(saved) : EMPTY_VALUES;
  const form = useAppForm<AddOnPricesValues>({
    resolver: zodResolver(addOnPricesSchema),
    values: initial,
  });
  const save = useMutation({
    mutationFn: (values: AddOnPricesValues) =>
      updateAddOnPrices(toRequest(saved?.revision ?? 0, values)),
    onSuccess: (next) => {
      queryClient.setQueryData(addOnPricesQuery.queryKey, next);
      setEditing(false);
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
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
