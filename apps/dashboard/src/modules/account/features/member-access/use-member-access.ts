import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { pickedIds } from "@/lib/form/fields";
import { refreshAccount } from "../../shared/account-queries";
import { type Member, setMemberAccess } from "../../shared/account.service";

const accessSchema = z.object({ workspaceIds: pickedIds });
type AccessValues = z.infer<typeof accessSchema>;

/** Replaces a member's workspaces; waits for the API. No markup. */
export function useMemberAccess(accountId: string, member: Member, onSaved: () => void) {
  const current = () => ({ workspaceIds: member.workspaces.map((w) => w.id) });
  const form = useAppForm<AccessValues>({
    resolver: zodResolver(accessSchema),
    defaultValues: current(),
  });
  const save = useMutation({
    mutationFn: (values: AccessValues) =>
      setMemberAccess(accountId, member.id, values.workspaceIds),
    onSuccess: async () => {
      await refreshAccount(accountId);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => save.mutate(values)),
    pending: save.isPending,
    reset: () => form.reset(current()),
  };
}
