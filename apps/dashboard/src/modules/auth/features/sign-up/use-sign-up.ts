import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { register } from "../../shared/auth.service";
import { signUpDefaults, signUpSchema, type SignUpValues, toRegisterBody } from "./sign-up.schema";

/**
 * Sign-up logic: the form and the call, with the plan chosen on the landing if any. On success the
 * page shows "check your email" for the address. No markup.
 */
export function useSignUp(chosen?: ChosenPlan) {
  const { locale } = useT();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useAppForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: signUpDefaults,
  });

  const signUp = useMutation({
    mutationFn: (values: SignUpValues) => register(toRegisterBody(values, locale, chosen)),
    onSuccess: (_data, values) => setSentTo(values.email),
    onError: (error) => form.setServerErrors(error),
  });

  return {
    form,
    submit: form.handleSubmit((values) => signUp.mutate(values)),
    pending: signUp.isPending,
    sentTo,
  };
}
