import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation } from "@tanstack/react-query";
import { deleteShopper, exportShopper, findShopper } from "../../shared/sites.service";
import { emptyFind, exportFileName, type FindShopperValues, findShopperSchema } from "./shopper-request.schema";

/** Hands a file to the browser to save. */
function save(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * A shopper's request about their data, answered by staff (shopper-accounts.md): find the account
 * by email in this store, then hand over what is kept or delete it. Each waits for the API. No markup.
 */
export function useShopperRequest(storeId: string, slug: string) {
  const form = useAppForm<FindShopperValues>({ resolver: zodResolver(findShopperSchema), defaultValues: emptyFind });
  const find = useMutation({
    mutationFn: ({ email }: FindShopperValues) => findShopper(storeId, email),
    onError: (error) => {
      // No account is an answer, not a failure: said in its own place.
      if (!(error instanceof ApiError && error.status === 404)) form.setServerErrors(error);
    },
  });
  const shopper = find.data ?? null;
  const download = useMutation({
    mutationFn: async () => {
      if (!shopper) return;
      save(exportFileName(slug, shopper.email), await exportShopper(storeId, shopper.id));
    },
  });
  const remove = useMutation({ mutationFn: () => (shopper ? deleteShopper(storeId, shopper.id) : Promise.resolve()) });
  return {
    form,
    submit: form.handleSubmit((values) => {
      download.reset();
      remove.reset();
      find.mutate(values);
    }),
    finding: find.isPending,
    shopper,
    notFound: find.error instanceof ApiError && find.error.status === 404,
    download,
    remove,
    close: () => {
      form.reset(emptyFind);
      find.reset();
      download.reset();
      remove.reset();
    },
  };
}
