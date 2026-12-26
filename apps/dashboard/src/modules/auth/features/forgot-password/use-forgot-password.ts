import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { email } from "@/lib/form/fields";
import { requestPasswordReset } from "../../shared/auth.service";

export const forgotSchema = z.object({ email });
type ForgotValues = z.infer<typeof forgotSchema>;

/** Asks for a reset link. The answer is the same whether or not the email has an account. A plan chosen before goes with the link. No markup. */
export function useForgotPassword(chosen?: ChosenPlan) {
  const form = useAppForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });
  const request = useMutation({
    mutationFn: (values: ForgotValues) => requestPasswordReset(values.email, chosen),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => request.mutate(values)),
    pending: request.isPending,
    sentTo: request.isSuccess ? request.variables.email : null,
  };
}
