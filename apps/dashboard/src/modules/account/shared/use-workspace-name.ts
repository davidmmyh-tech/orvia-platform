import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { workspaceName } from "@/lib/form/fields";

const nameSchema = z.object({ name: workspaceName });
type NameValues = z.infer<typeof nameSchema>;

/** A workspace name form: waits for `save`, then calls `onSaved`. No markup. */
export function useWorkspaceName(
  initialName: string,
  save: (name: string) => Promise<unknown>,
  onSaved: () => void,
) {
  const form = useAppForm<NameValues>({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: initialName },
  });
  const mutation = useMutation({
    mutationFn: (values: NameValues) => save(values.name),
    onSuccess: onSaved,
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => mutation.mutate(values)),
    pending: mutation.isPending,
    reset: () => form.reset({ name: initialName }),
  };
}
