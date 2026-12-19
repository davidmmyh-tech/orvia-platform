import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { changePassword } from "../../shared/settings.service";
import {
  changePasswordDefaults,
  changePasswordSchema,
  type ChangePasswordValues,
} from "./change-password.schema";

/** Needs the current password; a wrong one shows under its field. No markup. */
export function useChangePassword() {
  const form = useAppForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: changePasswordDefaults,
  });
  const change = useMutation({
    mutationFn: (values: ChangePasswordValues) =>
      changePassword({ currentPassword: values.currentPassword, newPassword: values.password }),
    onSuccess: () => form.reset(changePasswordDefaults),
    onError: (error) => {
      form.resetField("currentPassword");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials")
        form.setError("currentPassword", { type: "server", message: "settings.wrongPassword" });
      else form.setServerErrors(error);
    },
  });
  const reset = () => {
    change.reset();
    form.reset(changePasswordDefaults);
  };
  return {
    form,
    submit: form.handleSubmit((values) => change.mutate(values)),
    pending: change.isPending,
    done: change.isSuccess,
    reset,
  };
}
