import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { filesChanged, productsQuery } from "../../shared/brand-queries";
import { updateFile, type WorkspaceFile } from "../../shared/brand.service";
import { fileDetailsSchema, type FileDetailsValues, fileDetailsValues, isPhoto, toFileDetailsBody } from "./file-details.schema";

/** Editing one file on the Files page: the products a photo can be linked to, and the form. No markup. */

export type Product = { id: string; name: string };

/**
 * The brief's products, read only for a photo. The form waits for them: started without them, a
 * photo's product would read as none and saving would take its link away.
 */
export function useFileProducts(workspaceId: string, file: WorkspaceFile) {
  return useQuery({ ...productsQuery(workspaceId), enabled: isPhoto(file) });
}

export function useFileDetails(options: { workspaceId: string; file: WorkspaceFile; products: readonly Product[]; onSaved: () => void }) {
  const { workspaceId, file, onSaved } = options;
  const form = useAppForm<FileDetailsValues>({
    resolver: zodResolver(fileDetailsSchema),
    defaultValues: fileDetailsValues(file, options.products.map((product) => product.id)),
  });
  const save = useMutation({
    mutationFn: (values: FileDetailsValues) => updateFile(workspaceId, file.id, toFileDetailsBody(values, file)),
    onSuccess: async () => {
      await filesChanged(workspaceId);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
