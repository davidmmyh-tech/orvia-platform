import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { forgetMe } from "@/lib/session";
import { signIn as signInRequest } from "../../shared/auth.service";
import { signInSchema, type SignInValues } from "./sign-in.schema";

/** A refusal the page explains with more than a line of text. */
export type SignInProblem =
  { kind: "delayed"; seconds: number } | { kind: "notVerified"; email: string } | null;

const retryAfter = (error: ApiError) =>
  Number(error.details.find((detail) => detail.field === "retryAfter")?.rule ?? 1);

/**
 * Sign-in logic: the form, the call and what follows. No markup.
 * A refused sign-in clears the password and keeps the email.
 */
export function useSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [problem, setProblem] = useState<SignInProblem>(null);
  const form = useAppForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const signIn = useMutation({
    mutationFn: (values: SignInValues) => signInRequest(values),
    onMutate: () => setProblem(null),
    onSuccess: () => {
      forgetMe();
      onSignedIn();
    },
    onError: (error, values) => {
      form.resetField("password");
      if (error instanceof ApiError && error.errorCode === "invalid_credentials") {
        form.setError("root", { type: "server", message: "auth.signIn.invalid" });
      } else if (error instanceof ApiError && error.errorCode === "sign_in_delayed") {
        setProblem({ kind: "delayed", seconds: retryAfter(error) });
      } else if (error instanceof ApiError && error.errorCode === "email_not_verified") {
        setProblem({ kind: "notVerified", email: values.email });
      } else {
        form.setServerErrors(error);
      }
    },
  });

  return {
    form,
    submit: form.handleSubmit((values) => signIn.mutate(values)),
    pending: signIn.isPending,
    problem,
  };
}
