/** Log event names for files (backend-logging skill). Ids, kinds and sizes only: never a file's name or its bytes. */
export const FilesEvent = {
  uploaded: "file.uploaded",
  uploadFailed: "file.upload_failed",
  deleted: "file.deleted",
  blobsRemoved: "file.blobs_removed",
  blobRemoveFailed: "file.blob_remove_failed",
  swept: "file.swept",
} as const;
