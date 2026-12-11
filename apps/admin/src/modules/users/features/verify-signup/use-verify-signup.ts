import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { type PendingSignup, verifyPendingSignup } from "../../shared/users.service";

/** Verifies one sign-up. It creates an account, so it waits for the API (not optimistic). No markup. */
export function useVerifySignup(signup: PendingSignup) {
  const verify = useMutation({
    mutationFn: () => verifyPendingSignup(signup.id),
    // Every sign-up for that email is gone now.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pending-signups", signup.email] }),
  });
  return { verify: () => verify.mutate(), pending: verify.isPending, done: verify.isSuccess, error: verify.error, reset: verify.reset };
}
