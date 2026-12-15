import { age, expire, keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** Files and storage (docs/features/files-and-storage.md). */
export const filesRules = moduleRules("files", [
  withParent({
    id: "files.files",
    model: "WorkspaceFile",
    parent: "Workspace",
    personalData: true,
    description:
      "A workspace's files (uploads, what the team made, and their thumbnails) are deleted with the workspace, or when a person deletes them. A file can show people, and keeps the name it was uploaded with. Its blob is removed from storage within minutes of its row. When the person who uploaded it is deleted, the file stays without them.",
  }),
  expire({
    id: "files.made_unsaved",
    model: "WorkspaceFile",
    field: "expiresAt",
    personalData: true,
    description:
      "A file the team made is temporary until someone saves it: it is deleted when its date passes, 4 days after it was made unless staff set another number (admin, Storage). A saved file has no date and is kept like an upload.",
  }),
  keep({
    id: "files.storage_setting",
    model: "StorageSetting",
    personalData: false,
    description: "The storage settings: one current row.",
    reason: "A setting with a single current row. There is nothing to age out.",
    reviewBy: "2027-12-01",
  }),
  keep({
    id: "files.storage_deletions",
    model: "StorageDeletion",
    personalData: false,
    description: "The queue of deleted files' blobs still to remove from storage: a storage key each, nothing else.",
    reason: "A row lives until its blob is removed, usually within a minute. One that cannot be removed stays for staff to see, so no blob is forgotten.",
    reviewBy: "2027-12-01",
  }),
  age({
    id: "files.storage_checks",
    model: "StorageCheck",
    personalData: false,
    field: "startedAt",
    days: 90,
    description: "The record of each check of storage against the database (counts, and the ids of files with no blob) is deleted 90 days after the check.",
  }),
]);
