import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useAppForm } from "@orvistra/api-client/form";
import { resetStaffPassword, type StaffAccount } from "../../shared/staff.service";
import {
  emptyResetPassword,
  resetPasswordSchema,
  type ResetPasswordValues,
  toResetPasswordRequest,
} from "./reset-password.schema";

/** Replacing a staff member's password: the form and the API call. No markup. */
export function useResetPassword(account: StaffAccount) {
  const form = useAppForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: emptyResetPassword,
  });

  const reset = useMutation({
    mutationFn: (values: ResetPasswordValues) => resetStaffPassword(account.id, toResetPasswordRequest(values)),
    onError: (error) => form.setServerErrors(error),
  });

  return {
    form,
    submit: form.handleSubmit((values) => reset.mutate(values)),
    pending: reset.isPending,
    /** Set after success; holds the generated password (shown once) if one was made. */
    result: reset.data,
    /** Back to an empty form, for the next time the dialog opens. */
    clear: () => {
      form.reset(emptyResetPassword);
      reset.reset();
    },
  };
}
