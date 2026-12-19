import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { useAppForm } from "@orvistra/api-client/form";
import { sessionQuery } from "@/lib/session";
import { signIn as signInRequest } from "../../shared/auth.service";
import { signInSchema, type SignInValues } from "./sign-in.schema";

/**
 * Sign-in logic: the form, the API call and what follows. No markup.
 * On a refused sign-in the password is cleared, and the username kept.
 */
export function useSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const form = useAppForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { username: "", password: "" },
  });

  const signIn = useMutation({
    mutationFn: (values: SignInValues) => signInRequest(values),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
      onSignedIn();
    },
    onError: (error) => {
      form.resetField("password");
      form.setServerErrors(error);
    },
  });

  return {
    form,
    submit: form.handleSubmit((values) => signIn.mutate(values)),
    pending: signIn.isPending,
  };
}
