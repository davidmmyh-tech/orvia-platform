import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { TaskWork } from "../../shared/task.service";
import type { WorkspaceFile } from "@/lib/files/files.service";
import { askProduct, getProductOptions } from "../../shared/product.service";
import { productAskSchema, type ProductAskValues } from "./product-ask.schema";

export const productOptionsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "product", "options"],
    queryFn: ({ signal }) => getProductOptions(workspaceId, signal),
    // Staff may change the model in use: asked again each time the window opens.
    staleTime: 0,
  });

/**
 * Asking the Product designer (team-roles.md, The Product designer): what can be asked for now,
 * the form (what to make, the photos, the note) and sending it. The photos are kept in the order
 * they were added, the main one first, and cut to what the model in use takes when the choice
 * of what to make changes. Once asked, the form is empty again. No markup.
 */
export function useProductAsk(workspaceId: string, onAsked: (asked: TaskWork) => void) {
  const queryClient = useQueryClient();
  const options = useQuery(productOptionsQuery(workspaceId));
  const form = useAppForm<ProductAskValues>({ resolver: zodResolver(productAskSchema), defaultValues: { make: "shots", fileIds: [], note: "" } });
  const [photos, setPhotos] = useState<WorkspaceFile[]>([]);
  const make = form.watch("make");
  const maxPhotos = options.data?.[make].maxPhotos ?? 0;

  const keep = (next: WorkspaceFile[]) => {
    setPhotos(next);
    form.setValue("fileIds", next.map((photo) => photo.id), { shouldValidate: form.formState.isSubmitted });
  };
  const ask = useMutation({
    mutationFn: (values: ProductAskValues) => askProduct(workspaceId, values),
    onSuccess: (asked) => {
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "team"] });
      // Ready for the next ask: the same kind, nothing chosen.
      form.reset({ make: form.getValues("make"), fileIds: [], note: "" });
      setPhotos([]);
      onAsked(asked);
    },
    onError: (error) => form.setServerErrors(error),
  });

  return {
    options,
    form,
    make,
    setMake: (next: ProductAskValues["make"]) => {
      form.setValue("make", next, { shouldValidate: form.formState.isSubmitted });
      const most = options.data?.[next].maxPhotos ?? 0;
      if (photos.length > most) keep(photos.slice(0, most));
    },
    photos,
    maxPhotos,
    recommendedPhotos: options.data?.[make].recommendedPhotos ?? 0,
    addPhotos: (added: WorkspaceFile[]) => keep([...photos, ...added.filter((file) => !photos.some((photo) => photo.id === file.id))].slice(0, maxPhotos)),
    removePhoto: (fileId: string) => keep(photos.filter((photo) => photo.id !== fileId)),
    submit: form.handleSubmit((values) => ask.mutate(values)),
    asking: ask.isPending,
  };
}
