import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { suppressionQuery } from "../../shared/customers-queries";
import { removeSuppression } from "../../shared/users.service";

/** One address's suppression, and lifting it (waits for the API). No markup. */
export function useEmailSuppression(email: string) {
  const suppression = useQuery(suppressionQuery(email));
  const remove = useMutation({
    mutationFn: () => removeSuppression(email),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ["email-suppression", email] }), queryClient.invalidateQueries({ queryKey: ["customer-account"] })]),
  });
  return { suppression, lift: () => remove.mutate(), lifting: remove.isPending, lifted: remove.isSuccess, liftError: remove.error };
}
