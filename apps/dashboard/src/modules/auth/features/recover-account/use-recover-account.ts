import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { requestRecovery } from "../../shared/auth.service";
import {
  type RecoverAccountValues,
  recoverAccountDefaults,
  recoverAccountSchema,
  SECTIONS,
  type SectionId,
  sectionPaths,
  toRecoveryBody,
} from "./recover-account.schema";

/**
 * The recovery form (admin-views-bounces-and-recovery.md): sections open one at a time from
 * locked summaries, with Done and Cancel; sending is one action. No draft: answers about an
 * account stay off the device. No markup.
 */
export function useRecoverAccount() {
  const { locale } = useT();
  const form = useAppForm<RecoverAccountValues>({
    resolver: zodResolver(recoverAccountSchema),
    defaultValues: recoverAccountDefaults,
    shouldUnregister: false,
  });
  const [open, setOpen] = useState<SectionId | null>(SECTIONS[0].id);
  const [snapshot, setSnapshot] = useState<RecoverAccountValues | null>(null);

  const send = useMutation({
    mutationFn: (values: RecoverAccountValues) => requestRecovery(toRecoveryBody(values, locale)),
    onError: (error) => form.setServerErrors(error, { fields: { validation_failed: "name" } }),
  });

  /** Opens a section, keeping its values for Cancel. Another open section must be Done first. */
  const edit = (id: SectionId) => {
    if (open) return;
    setSnapshot(structuredClone(form.getValues()));
    setOpen(id);
  };

  /** Checks the open section; closes it when its answers pass. */
  const done = async () => {
    if (!open) return;
    if (await form.trigger(sectionPaths(open) as Parameters<typeof form.trigger>[0])) {
      setOpen(null);
      setSnapshot(null);
    }
  };

  /** Puts the open section back as it was. */
  const cancel = () => {
    if (snapshot) form.reset(snapshot, { keepDefaultValues: true });
    setOpen(null);
    setSnapshot(null);
  };

  const submit = form.handleSubmit(
    (values) => {
      setOpen(null);
      send.mutate(values);
    },
    (errors) => {
      // A section with an error opens by itself.
      const first = SECTIONS.find((section) =>
        sectionPaths(section.id).some((path) =>
          path
            .split(".")
            .reduce<unknown>(
              (node, key) => (node as Record<string, unknown> | undefined)?.[key],
              errors,
            ),
        ),
      );
      if (first) {
        setSnapshot(null);
        setOpen(first.id);
      }
    },
  );

  return {
    form,
    open,
    edit,
    done,
    cancel,
    submit,
    pending: send.isPending,
    sentTo: send.isSuccess ? send.variables.newEmail : null,
  };
}
