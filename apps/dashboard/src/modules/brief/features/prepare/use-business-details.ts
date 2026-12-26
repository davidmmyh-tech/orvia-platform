import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { COUNTRY } from "@orvistra/content";
import type { DayKey } from "@orvistra/ui/lib/week-hours";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { businessDetailsQuery } from "../../shared/brief-queries";
import { type BusinessDetails, saveBusinessDetails } from "../../shared/brief.service";
import { type DetailsValues, detailsSchema, detailsValues, toDetailsBody } from "./business-details.schema";

/** The business's details as the API has them (business-details.md). */
export function useBusinessDetails(workspaceId: string) {
  return useQuery(businessDetailsQuery(workspaceId));
}

/**
 * The details' form: opened on what is saved, its hours edited one day at a time, saved whole.
 * The answer goes in the cache; what else reads the details is asked again (what can be put on a
 * piece, the store's order number, the brief the team reads). No markup.
 */
export function useBusinessDetailsForm(workspaceId: string, saved: BusinessDetails, onSaved: () => void) {
  const queryClient = useQueryClient();
  const form = useAppForm<DetailsValues>({ resolver: zodResolver(detailsSchema(COUNTRY)) as never, defaultValues: detailsValues(saved) });
  /** The one day being edited, and its hours before the edit (Cancel puts them back). */
  const [editing, setEditing] = useState<{ day: DayKey; before: DetailsValues["hours"]["days"][DayKey] } | null>(null);

  const save = useMutation({
    mutationFn: (values: DetailsValues) => saveBusinessDetails(workspaceId, toDetailsBody(values)),
    onSuccess: (answer) => {
      queryClient.setQueryData(businessDetailsQuery(workspaceId).queryKey, answer);
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "team", "put-on"] });
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "catalog", "shipping"] });
      onSaved();
    },
    onError: (error) => form.setServerErrors(error, { fields: {} }),
  });

  const edit = (day: DayKey) => setEditing({ day, before: form.getValues(`hours.days.${day}`) });
  const cancelEdit = () => {
    if (editing) form.setValue(`hours.days.${editing.day}`, editing.before);
    form.clearErrors(editing ? `hours.days.${editing.day}` : undefined);
    setEditing(null);
  };
  const doneEdit = async () => {
    if (!editing || (await form.trigger(`hours.days.${editing.day}`))) setEditing(null);
  };

  return { form, country: COUNTRY, editing: editing?.day ?? null, edit, cancelEdit, doneEdit, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
