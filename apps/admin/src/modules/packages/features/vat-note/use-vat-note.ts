import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { vatNoteQuery } from "../../shared/packages-queries";
import { updateVatNote } from "../../shared/packages.service";
import { toVatNoteRequest, toVatNoteValues, vatNoteSchema, type VatNoteValues } from "./vat-note.schema";

/** The VAT note: waits for the API (the landing and receipts show it). No markup. */
export function useVatNote(onSaved: () => void) {
  const saved = useQuery(vatNoteQuery);
  const form = useAppForm<VatNoteValues>({
    resolver: zodResolver(vatNoteSchema),
    defaultValues: toVatNoteValues(undefined),
    values: saved.data ? toVatNoteValues(saved.data) : undefined,
  });
  const save = useMutation({
    mutationFn: (values: VatNoteValues) => updateVatNote(toVatNoteRequest(values)),
    onSuccess: (next) => {
      queryClient.setQueryData(vatNoteQuery.queryKey, next);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    loading: saved.isPending,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    reset: () => {
      form.reset(toVatNoteValues(saved.data));
      save.reset();
    },
  };
}
