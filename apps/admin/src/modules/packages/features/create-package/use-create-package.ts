import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { packagesQuery } from "../../shared/packages-queries";
import { createPackage, type Package } from "../../shared/packages.service";
import {
  createPackageSchema,
  type CreatePackageValues,
  emptyCreatePackage,
} from "./create-package.schema";

/** Creating a draft: waits for the API, then opens it. No markup. */
export function useCreatePackage(onCreated: (pkg: Package) => void) {
  const form = useAppForm<CreatePackageValues>({
    resolver: zodResolver(createPackageSchema),
    defaultValues: emptyCreatePackage,
  });
  const create = useMutation({
    mutationFn: createPackage,
    onSuccess: (pkg) => {
      void queryClient.invalidateQueries({ queryKey: packagesQuery.queryKey });
      onCreated(pkg);
    },
    onError: (error) => form.setServerErrors(error, { fields: { package_key_taken: "key" } }),
  });
  return {
    form,
    submit: form.handleSubmit((values) => create.mutate(values)),
    pending: create.isPending,
    reset: () => {
      form.reset(emptyCreatePackage);
      create.reset();
    },
  };
}
