import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { changesSchema, type ChangesValues } from "./changes.schema";

/** The "ask for changes" form of a review card: `send` goes through the changes path of the draft's own module; a refusal is shown in the form, and the words are kept. No markup. */
export function useChangesForm(send: (note: string) => Promise<unknown>, onSent: () => void) {
  const form = useAppForm<ChangesValues>({ resolver: zodResolver(changesSchema), defaultValues: { note: "" } });
  const submit = form.handleSubmit(async ({ note }) => {
    try {
      await send(note);
      form.reset();
      onSent();
    } catch (error) {
      form.setServerErrors(error, { fields: { note: "note" } });
    }
  });
  return { form, submit, pending: form.formState.isSubmitting };
}
