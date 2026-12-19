import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { refreshRecovery } from "../../shared/customers-queries";
import { approveRecoveryRequest, linkRecoveryRequest, rejectRecoveryRequest, unlinkRecoveryRequest } from "../../shared/users.service";
import { type ApproveValues, approveSchema, emptyApprove, emptyReject, type RejectValues, rejectSchema, toRejectRequest } from "./review-recovery.schema";

/**
 * The admin's actions on one recovery request. Each changes who owns an account or emails
 * someone, so each waits for the API (none is optimistic). No markup.
 */
export function useLinkRecovery(requestId: string) {
  const link = useMutation({ mutationFn: (accountId: string) => linkRecoveryRequest(requestId, accountId), onSuccess: () => refreshRecovery(requestId) });
  return { link: (accountId: string) => link.mutate(accountId), pending: link.isPending, done: link.isSuccess, error: link.error, reset: link.reset };
}

export function useUnlinkRecovery(requestId: string) {
  const unlink = useMutation({ mutationFn: () => unlinkRecoveryRequest(requestId), onSuccess: () => refreshRecovery(requestId) });
  return { unlink: () => unlink.mutate(), pending: unlink.isPending, error: unlink.error, reset: unlink.reset };
}

export function useApproveRecovery(requestId: string) {
  const form = useAppForm<ApproveValues>({ resolver: zodResolver(approveSchema), defaultValues: emptyApprove });
  const approve = useMutation({
    mutationFn: (values: ApproveValues) => approveRecoveryRequest(requestId, values.note),
    onSuccess: () => refreshRecovery(requestId),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => approve.mutate(values)),
    pending: approve.isPending,
    done: approve.isSuccess,
    reset: () => {
      form.reset(emptyApprove);
      approve.reset();
    },
  };
}

export function useRejectRecovery(requestId: string) {
  const form = useAppForm<RejectValues>({ resolver: zodResolver(rejectSchema), defaultValues: emptyReject });
  const reject = useMutation({
    mutationFn: (values: RejectValues) => rejectRecoveryRequest(requestId, toRejectRequest(values)),
    onSuccess: () => refreshRecovery(requestId),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => reject.mutate(values)),
    pending: reject.isPending,
    done: reject.isSuccess,
    reset: () => {
      form.reset(emptyReject);
      reject.reset();
    },
  };
}
