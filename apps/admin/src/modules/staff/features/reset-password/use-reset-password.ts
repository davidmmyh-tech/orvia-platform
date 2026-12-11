import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";
import { useAppForm } from "@/lib/form/use-app-form";
import type { StaffAccount } from "../../shared/staff-query";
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
    mutationFn: async (values: ResetPasswordValues) =>
      unwrap(
        await api.POST("/v1/staff/{staffId}/password", {
          params: { path: { staffId: account.id } },
          body: toResetPasswordRequest(values),
        }),
      ),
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
