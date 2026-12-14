# Files and storage

**Apps:** api (dashboard and admin screens come with part 2 and part 3)
**Status:** part 1 of 3 built 2026-12-14 (plan 08, section 7, step 4), behind `brand_assets`: the storage port, a workspace's files, the storage limit, and the upload, read and delete routes. Not built yet: the brand assets and files pages and the storage bar (part 2); the export as a job, the nightly check for blobs with no row, and staff's storage numbers (part 3).

## Purpose

A workspace keeps its logos and photos, and later the designs and 3D models your team makes. Files are private to the workspace, count against the account's storage, and are removed for good when deleted.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API
    participant P as Postgres
    participant S as storage
    participant W as worker
    D->>A: files_upload (one image, multipart)
    A->>A: read the type from the content, re-encode without metadata, make a thumbnail
    A->>P: one transaction: lock the account, check the limit, add the rows as uploading, take the space
    A->>S: write the file and its thumbnail
    A->>P: mark both ready
    A-->>D: the file
    D->>A: files_content (the access check, then the bytes)
    D->>A: files_delete
    A->>P: one transaction: delete the rows, give the space back
    P->>P: a trigger queues each deleted row's blob
    W->>S: every minute: remove the queued blobs
```

- **What is taken.** One image per upload, at most 10 MB. A photo is JPEG, PNG or WebP; a logo is PNG or WebP (no JPEG, no SVG). The type is read from the first bytes of the content, never from the name or from what the browser declared.
- **What is stored.** The image re-encoded: the camera's metadata (the location above all) is gone, the picture turned the way that metadata said. Only the first frame of an animation is kept. With it, a WebP thumbnail at most 480 pixels on its longest side. An image over about 50 megapixels, or one that cannot be decoded, is refused.
- **Names.** A blob is named by ids only (`workspaces/<workspace>/<file>.<ext>`). The name a file was uploaded with is kept in the database, cleaned, for people to recognise it and for downloads.
- **The limit.** A package (and the trial) sets storage in MB for the whole account, across its workspaces; staff can override it for one account. A file and its thumbnail both count. The space is taken in the same transaction that checks the limit, before a byte is written, so two uploads at once cannot pass it together. Storage is not sold as an add-on.
- **Reading.** Bytes are only sent through the API, after the workspace access check. Responses are `private`, cached by the browser for an hour, sent `nosniff` and with a sandboxing content security policy.
- **Deleting.** Rows go and the space is given back at once. A database trigger queues the storage key of every deleted file row, whatever deleted it: a person, the workspace, the account. The worker removes queued blobs every minute; one that cannot be removed stays queued and is tried again, up to 20 times, then stays for staff.
- **Failures.** If storage does not take the file, the rows are marked failed, the space is given back and the upload answers `storage_unavailable`. An upload still unfinished after an hour is treated the same by an hourly sweep. Failed rows are deleted after 7 days.

### Storage

Files are behind a port (`infra/providers/storage`), chosen by `STORAGE_PROVIDER`:

- `local`: a folder (`STORAGE_LOCAL_DIR`). A write goes to `tmp/` and is renamed into place, so a reader never sees half a file. With several copies of the API, every copy and the worker mount the same folder (the `storage-data` volume in `deploy/`). It is not in the nightly backup yet (`docs/later-decisions.md`).
- `simulated`: in memory, for tests. One process only, so the e2e suites (an API and a worker) use `local` on a folder of their own.

The port has `signedUrl` for a storage that can serve files itself; `local` has none, and the API serves every file.

## Routes

No pages yet (part 2).

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/files` | `files_list` | whoever can open the workspace |
| `POST /v1/workspaces/{workspaceId}/files` | `files_upload` | the account's owner and admins |
| `GET /v1/workspaces/{workspaceId}/files/{fileId}/content` | `files_content` | whoever can open the workspace |
| `DELETE /v1/workspaces/{workspaceId}/files/{fileId}` | `files_delete` | the account's owner and admins |

`usage_get` and `auth_me` carry the account's storage: bytes used, the limit in bytes, or unlimited.

## Actions

No screen yet (part 2). What the routes answer:

| Action | Calls | Result, errors |
| --- | --- | --- |
| Upload | `files_upload` | the file. `file_too_large`, `file_type_unsupported`, `file_unreadable`, `storage_full` (with the limit and what is used), `storage_unavailable`, `files_closed`, `plan_required`, `forbidden` |
| List | `files_list` | newest first, 50 a page, by kind; what the workspace takes; whether the caller may add and delete |
| Read | `files_content` | the image, its thumbnail (`variant=thumbnail`), or a download (`download=1`). `not_found`, `storage_unavailable` |
| Delete | `files_delete` | gone, with its thumbnail. `not_found`, `files_closed`, `plan_required`, `forbidden` |

## Data

- `WorkspaceFile`: a file or a variant of one (its thumbnail). Kind, storage key, the name it was uploaded with, type, size, SHA-256, pixel size, who uploaded it, status (`uploading`, `ready`, `failed`).
- `Workspace.storageBytes`: the running total of the workspace's files, changed in the same transaction as the rows.
- `StorageDeletion`: the queue of blobs still to remove: a storage key, tries and the last error code.
- Files are deleted with their workspace (rule `files.files`). A deleted person leaves their files without them. The queue is kept until each blob is removed (rule `files.storage_deletions`).
- The account's export does not carry files yet (part 3).

## Admin monitoring and controls

- **Flag `brand_assets`.** Off: no upload and no delete (`files_closed`); files already stored are still listed and served.
- **Limit:** storage in MB on every package and on the trial; an override for one account on its limits screen.
- **Counters** (daily, not on a screen yet): `uploads_done`, `uploads_failed`, `blob_deletes_failed`, `limit_refused_storage`.
- **Log:** `file.uploaded`, `file.upload_failed`, `file.deleted`, `file.blobs_removed`, `file.blob_remove_failed`, `file.swept`, with ids, kinds, sizes and error codes only. A file's name and bytes are never logged. Storage calls are logged as `storage.put`, `storage.get`, `storage.delete`, `storage.list`, without the key.
- No audit events: staff do nothing to a file. The storage numbers screen and the check for blobs with no row come with part 3.

## Release

Ship with `brand_assets` off. Before turning it on: back up the files volume (`docs/later-decisions.md`), and give every package and the trial a storage limit (a package saved before this has none, which reads as 0 and refuses every file). To stop it, turn the flag off: nothing needs cleaning up.
