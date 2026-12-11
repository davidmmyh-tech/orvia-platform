import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { api, queryClient, unwrap } from "@/lib/api";
import { useAppForm } from "@/lib/form/use-app-form";
import { sessionQuery } from "@/lib/session";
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
    mutationFn: async (values: SignInValues) =>
      unwrap(await api.POST("/v1/auth/staff/login", { body: values })),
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
