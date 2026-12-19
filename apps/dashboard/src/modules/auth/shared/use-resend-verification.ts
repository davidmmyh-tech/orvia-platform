import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { email } from "@/lib/form/fields";
import { resendVerification } from "./auth.service";

const resendSchema = z.object({ email });
type ResendValues = z.infer<typeof resendSchema>;

/** "Send the link again". The answer is the same whether or not a sign-up is waiting. No markup. */
export function useResendVerification(knownEmail?: string) {
  const form = useAppForm<ResendValues>({
    resolver: zodResolver(resendSchema),
    defaultValues: { email: knownEmail ?? "" },
  });
  const resend = useMutation({
    mutationFn: (values: ResendValues) => resendVerification(values.email),
    onError: (error) => form.setServerErrors(error),
  });
  return {
    form,
    submit: form.handleSubmit((values) => resend.mutate(values)),
    pending: resend.isPending,
    sent: resend.isSuccess,
  };
}
