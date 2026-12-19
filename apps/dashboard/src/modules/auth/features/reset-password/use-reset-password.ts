import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/lib/api";
import { resetPassword } from "../../shared/auth.service";
import { takeLinkToken } from "../../shared/link-token";
import { resetPasswordSchema, type ResetPasswordValues } from "./reset-password.schema";

/** Sets the new password with the link's token. Every session ends, so cached data goes too. No markup. */
export function useResetPassword({ onDone }: { onDone: () => void }) {
  const [token] = useState(takeLinkToken);
  const [linkRefused, setLinkRefused] = useState(false);
  const form = useAppForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirm: "" },
  });

  const reset = useMutation({
    mutationFn: (values: ResetPasswordValues) =>
      resetPassword({ token: token!, password: values.password }),
    onSuccess: () => {
      queryClient.clear();
      onDone();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "token_invalid") setLinkRefused(true);
      else form.setServerErrors(error);
    },
  });

  return {
    form,
    submit: form.handleSubmit((values) => reset.mutate(values)),
    pending: reset.isPending,
    missingToken: !token,
    linkRefused,
  };
}
