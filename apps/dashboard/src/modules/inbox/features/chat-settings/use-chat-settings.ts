import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { chatSettingsQuery } from "../../shared/inbox-queries";
import { saveChatSettings } from "../../shared/inbox.service";
import type { DayKey } from "@orvistra/ui/lib/week-hours";
import { type ChatSettingsValues, chatSettingsSchema } from "./chat-settings.schema";

/** The store's chat switch and hours: read, edited one day at a time, saved as one. No markup. */
export function useChatSettings(workspaceId: string, open: boolean) {
  const queryClient = useQueryClient();
  const settings = useQuery({ ...chatSettingsQuery(workspaceId), enabled: open });
  const form = useAppForm<ChatSettingsValues>({ resolver: zodResolver(chatSettingsSchema) as never, defaultValues: { enabled: false, hours: { days: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } } } });
  const { reset } = form;
  /** The one day being edited, and its hours before the edit (Cancel puts them back). */
  const [editing, setEditing] = useState<{ day: DayKey; before: ChatSettingsValues["hours"]["days"][DayKey] } | null>(null);

  // What the API has, each time the dialog opens on it.
  useEffect(() => {
    if (open && settings.data) reset({ enabled: settings.data.enabled, hours: settings.data.hours as ChatSettingsValues["hours"] });
  }, [open, settings.data, reset]);

  const save = useMutation({
    mutationFn: (values: ChatSettingsValues) => saveChatSettings(workspaceId, values),
    onSuccess: (saved) => queryClient.setQueryData(chatSettingsQuery(workspaceId).queryKey, saved),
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

  return {
    settings,
    form,
    editing: editing?.day ?? null,
    edit,
    cancelEdit,
    doneEdit,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    saved: save.isSuccess,
    resetSave: save.reset,
  };
}
