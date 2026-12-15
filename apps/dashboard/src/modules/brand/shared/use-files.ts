import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { filesChanged } from "./brand-queries";
import { keepFile, removeFile, uploadFile, type UploadFields } from "./brand.service";
import { fitsInSpace } from "@/lib/files/upload-rules";

/** Uploading and removing a workspace's files. No markup. */

/**
 * Sends files one after another. `leftBytes` is the storage the account has left (null: no
 * limit): files that do not fit are not sent, and `noSpace` says so. The API checks again.
 */
export function useUpload(workspaceId: string, leftBytes: number | null) {
  const [noSpace, setNoSpace] = useState(false);
  const upload = useMutation({
    mutationFn: async ({ files, fields }: { files: File[]; fields: UploadFields }) => {
      for (const file of files) await uploadFile(workspaceId, fields, file);
    },
    // Also after a failure: the files sent before it are stored.
    onSettled: () => filesChanged(workspaceId),
  });
  return {
    send: (files: File[], fields: UploadFields, onDone?: () => void) => {
      if (!files.length || upload.isPending) return;
      upload.reset();
      const fits = fitsInSpace(files, leftBytes);
      setNoSpace(!fits);
      if (fits) upload.mutate({ files, fields }, { onSuccess: onDone });
    },
    pending: upload.isPending,
    error: upload.error,
    noSpace,
  };
}

/** Saving a file the team made. The API decides whether it fits in storage. */
export function useKeepFile(workspaceId: string) {
  return useMutation({
    mutationFn: (fileId: string) => keepFile(workspaceId, fileId),
    onSettled: () => filesChanged(workspaceId),
  });
}

export function useRemoveFile(workspaceId: string) {
  const remove = useMutation({
    mutationFn: (fileId: string) => removeFile(workspaceId, fileId),
    onSettled: () => filesChanged(workspaceId),
  });
  return remove;
}
