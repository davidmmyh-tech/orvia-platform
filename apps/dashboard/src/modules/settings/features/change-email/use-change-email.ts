import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { anyText, email } from "@/lib/form/fields";
import { requestEmailChange } from "../../shared/settings.service";

export const changeEmailSchema = z.object({ newEmail: email, password: anyText });
export type ChangeEmailValues = z.infer<typeof changeEmailSchema>;
const defaults: ChangeEmailValues = { newEmail: "", password: "" };

/** Sends a link to the new address; a wrong password shows under its field. No markup. */
export function useChangeEmail() {
  const form = useAppForm<ChangeEmailValues>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: defaults,
  });
  const change = useMutation({
    mutationFn: (values: ChangeEmailValues) => requestEmailChange(values),
    onError: (error) => {
      form.resetField("password");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials")
        form.setError("password", { type: "server", message: "settings.wrongPassword" });
      else form.setServerErrors(error);
    },
  });
  const reset = () => {
    change.reset();
    form.reset(defaults);
  };
  return {
    form,
    submit: form.handleSubmit((values) => change.mutate(values)),
    pending: change.isPending,
    sentTo: change.isSuccess ? change.variables.newEmail : null,
    reset,
  };
}
