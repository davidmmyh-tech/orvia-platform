import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { WorkspaceFile } from "@/lib/files/files.service";
import { askProduct, getProductOptions } from "../../shared/product.service";
import type { TaskWork } from "../../shared/task.service";
import { productAskSchema, type ProductAskValues } from "./product-ask.schema";

export const productOptionsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "product", "options"],
    queryFn: ({ signal }) => getProductOptions(workspaceId, signal),
    // Staff may change the model in use: asked again each time the page opens.
    staleTime: 0,
  });

/**
 * Asking the Product designer for a 3D model (team-roles.md, The product studio): whether one can
 * be made now and how many photos the model in use takes, the photos chosen, and sending the ask.
 * The photos are kept in the order they were added, the main one first. Once asked, the form is
 * empty again. No markup.
 */
export function useProductAsk(workspaceId: string, onAsked: (asked: TaskWork) => void) {
  const queryClient = useQueryClient();
  const options = useQuery(productOptionsQuery(workspaceId));
  const form = useAppForm<ProductAskValues>({ resolver: zodResolver(productAskSchema), defaultValues: { fileIds: [] } });
  const [photos, setPhotos] = useState<WorkspaceFile[]>([]);
  const model = options.data?.model3d;
  const maxPhotos = model?.maxPhotos ?? 0;

  const keep = (next: WorkspaceFile[]) => {
    setPhotos(next);
    form.setValue("fileIds", next.map((photo) => photo.id), { shouldValidate: form.formState.isSubmitted });
  };
  const ask = useMutation({
    mutationFn: (values: ProductAskValues) => askProduct(workspaceId, { make: "model3d", fileIds: values.fileIds, note: "" }),
    onSuccess: (asked) => {
      void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "team"] });
      form.reset({ fileIds: [] });
      setPhotos([]);
      onAsked(asked);
    },
    onError: (error) => form.setServerErrors(error),
  });

  return {
    options,
    form,
    /** False while the model cannot be made now; an ask is still taken, and waits. */
    available: model?.available ?? true,
    photos,
    maxPhotos,
    recommendedPhotos: model?.recommendedPhotos ?? 0,
    addPhotos: (added: WorkspaceFile[]) => keep([...photos, ...added.filter((file) => !photos.some((photo) => photo.id === file.id))].slice(0, maxPhotos)),
    removePhoto: (fileId: string) => keep(photos.filter((photo) => photo.id !== fileId)),
    submit: form.handleSubmit((values) => ask.mutate(values)),
    asking: ask.isPending,
  };
}
