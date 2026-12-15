/** Log event names for files (backend-logging skill). Ids, kinds and sizes only: never a file's name or its bytes. */
export const FilesEvent = {
  uploaded: "file.uploaded",
  uploadFailed: "file.upload_failed",
  /** A file the team made was stored. */
  made: "file.made",
  /** A made file was saved: it now counts in storage and is kept. */
  kept: "file.kept",
  deleted: "file.deleted",
  blobsRemoved: "file.blobs_removed",
  blobRemoveFailed: "file.blob_remove_failed",
  swept: "file.swept",
  storageChecked: "file.storage_checked",
  storageCheckFailed: "file.storage_check_failed",
  storageCheckRequested: "file.storage_check_requested",
  deletionsRetried: "file.deletions_retried",
  settingsSaved: "file.storage_settings_saved",
} as const;
