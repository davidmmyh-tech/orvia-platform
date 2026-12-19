import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { vatNotesQuery } from "../../shared/packages-queries";
import { updateVatNotes } from "../../shared/packages.service";
import {
  toVatNotesRequest,
  toVatNotesValues,
  vatNotesSchema,
  type VatNotesValues,
} from "./vat-notes.schema";

/** The VAT notes: waits for the API (the landing shows them). No markup. */
export function useVatNotes(onSaved: () => void) {
  const notes = useQuery(vatNotesQuery);
  const form = useAppForm<VatNotesValues>({
    resolver: zodResolver(vatNotesSchema),
    defaultValues: toVatNotesValues(undefined),
    values: notes.data ? toVatNotesValues(notes.data) : undefined,
  });
  const save = useMutation({
    mutationFn: (values: VatNotesValues) => updateVatNotes(toVatNotesRequest(values)),
    onSuccess: (saved) => {
      queryClient.setQueryData(vatNotesQuery.queryKey, saved);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    loading: notes.isPending,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    reset: () => {
      form.reset(toVatNotesValues(notes.data));
      save.reset();
    },
  };
}
