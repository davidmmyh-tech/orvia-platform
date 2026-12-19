import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshAccount } from "../../shared/account-queries";
import { createInvite } from "../../shared/account.service";
import { inviteSchema, type InviteValues } from "./invite.schema";

/** Sends an invite; an email already in the account shows under its field. No markup. */
export function useInvite(accountId: string) {
  const form = useAppForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", workspaceIds: [] },
  });
  const invite = useMutation({
    mutationFn: (values: InviteValues) => createInvite(accountId, values),
    onSuccess: () => refreshAccount(accountId),
    onError: (error) => form.setServerErrors(error, { fields: { already_member: "email" } }),
  });
  const reset = () => {
    invite.reset();
    form.reset({ email: "", workspaceIds: [] });
  };
  return {
    form,
    submit: form.handleSubmit((values) => invite.mutate(values)),
    pending: invite.isPending,
    sentTo: invite.isSuccess ? invite.data.email : null,
    reset,
  };
}
