# Files and storage

**Apps:** api, dashboard, admin
**Status:** built 2026-12-14 (plan 08, section 7, step 4, parts 1 to 3), behind `brand_assets`: the storage port, a workspace's files, the storage limit, the file routes, the Files page, the storage bar, the nightly check and staff's storage page. What a logo or photo means to the brand is in [brand-assets.md](brand-assets.md); the account's export, which carries the files, is in [deleting-accounts-and-users.md](customer-accounts/deleting-accounts-and-users.md).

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
- **Reading.** Bytes are only sent through the API, after the workspace access check. Responses are `private`, cached by the browser for an hour, sent `nosniff` and with a sandboxing content security policy. They may be embedded by the same site only (`Cross-Origin-Resource-Policy: same-site`): the dashboard shows them in `<img>` from another origin of the site.
- **Deleting.** Rows go and the space is given back at once. A database trigger queues the storage key of every deleted file row, whatever deleted it: a person, the workspace, the account. The worker removes queued blobs every minute; one that cannot be removed stays queued and is tried again, up to 20 times, then stays for staff.
- **Failures.** If storage does not take the file, the rows are marked failed, the space is given back and the upload answers `storage_unavailable`. An upload still unfinished after an hour is treated the same by an hourly sweep. Failed rows are deleted after 7 days.

### Base storage and made files

Decided 2026-12-15:

- **Every account has a base storage**, 100 MB unless staff set another number, with or without a plan. It adds to what the plan, an override and gifts give: a plan with 1,000 MB allows 1,100. With no plan it is all the account has, plus gifts; a file that does not fit then answers `plan_required`.
- **A file the team makes is temporary.** It is stored with a date (`expiresAt`), 4 days after it was made unless staff set another number, and is deleted when the date passes (rule `files.made_unsaved`, with its thumbnail and blob). Until it is saved it does not count in the account's storage, so making a file is never refused for space.
- **Saving it** (`files_keep`) clears the date and counts it from then. A file that does not fit is refused (`storage_full`, or `plan_required` with no plan) and stays until its date. Saving a kept file changes nothing.
- **Both numbers are staff settings** (`/storage`, one row `StorageSetting`). The base storage changes for every account at once. The days apply to files made after the change; a file already waiting keeps its date.
- Deleting an unsaved file frees no space, because it took none.

### Storage

Files are behind a port (`infra/providers/storage`), chosen by `STORAGE_PROVIDER`:

- `local`: a folder (`STORAGE_LOCAL_DIR`). A write goes to `tmp/` and is renamed into place, so a reader never sees half a file. With several copies of the API, every copy and the worker mount the same folder (the `storage-data` volume in `deploy/`). It is not in the nightly backup yet (`docs/later-decisions.md`).
- `simulated`: in memory, for tests. One process only, so the e2e suites (an API and a worker) use `local` on a folder of their own.

The port has `signedUrl` for a storage that can serve files itself; `local` has none, and the API serves every file. `putStream` writes a blob from a stream, for one too large to hold in memory (an export's ZIP).

### The nightly check

Every night at 02:40 UTC, and when staff ask, the worker compares storage with the database:

- **Blobs with no row are removed.** It looks under `workspaces/` and `exports/` only. A row is always written before its blob, and a deleted row's key waits in `storage_deletions` until its blob is gone, so a blob with neither belongs to nothing.
- **It holds when there are too many:** more than 20 blobs with no row that are also more than half of all blobs. That is what the wrong database, or one restored from an old backup, looks like, and removing them cannot be undone. Nothing is removed, the check is marked `held`, and staff decide (Remove them anyway).
- **Files with no blob are reported, not removed:** ready rows older than 10 minutes whose blob is not in storage. The count, and the first 100 ids, are kept on the check.
- **Writes that never finished** (`tmp/`, older than a day) are cleared.

Each check is a `StorageCheck` row, kept 90 days.

## Routes

The Files page (`/w/{workspaceId}/files`) and the storage bar in the top bar are described in brand-assets.md, with the route that changes a photo (`files_update`).

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/files` | `files_list` | whoever can open the workspace |
| `POST /v1/workspaces/{workspaceId}/files` | `files_upload` | the account's owner and admins |
| `GET /v1/workspaces/{workspaceId}/files/{fileId}/content` | `files_content` | whoever can open the workspace |
| `POST /v1/workspaces/{workspaceId}/files/{fileId}/keep` | `files_keep` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/files/{fileId}` | `files_delete` | the account's owner and admins |

`usage_get` and `auth_me` carry the account's storage: bytes used, the limit in bytes (the base storage included, and said on its own as `baseBytes`), or unlimited.

| Admin page | Path | Who can open it |
| --- | --- | --- |
| File storage | `/storage` | staff admins; an editor is sent to `/cms` |

| Admin endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/storage` | `storage_get` | staff admins |
| `GET /v1/admin/storage/workspaces` | `storage_workspaces` | staff admins |
| `GET /v1/admin/storage/settings` | `storage_getSettings` | staff admins |
| `PUT /v1/admin/storage/settings` | `storage_saveSettings` | staff admins |
| `POST /v1/admin/storage/checks` | `storage_runCheck` | staff admins |
| `POST /v1/admin/storage/deletions/retry` | `storage_retryDeletions` | staff admins |

## Actions

The screens are in brand-assets.md. What the routes answer:

| Action | Calls | Result, errors |
| --- | --- | --- |
| Upload | `files_upload` | the file. `file_too_large`, `file_type_unsupported`, `file_unreadable`, `storage_full` (with the limit and what is used), `storage_unavailable`, `files_closed`, `plan_required`, `forbidden` |
| List | `files_list` | newest first, 50 a page, by kind; what the workspace takes; whether the caller may add and delete |
| Read | `files_content` | the image, its thumbnail (`variant=thumbnail`), or a download (`download=1`). `not_found`, `storage_unavailable` |
| Save a made file | `files_keep`; on the Files page, **Save** on a file that shows "Deleted on {date} unless saved" | kept, and counted in storage. `storage_full`, `plan_required`, `not_found`, `files_closed`, `forbidden` |
| Delete | `files_delete` | gone, with its thumbnail. `not_found`, `files_closed`, `forbidden` |
| Change the storage settings | admin `/storage`, **Change settings** → dialog with both numbers; `storage_saveSettings` | saved; `validation_failed`, `conflict` (saved by someone else since it was read) |

## Data

- `WorkspaceFile`: a file or a variant of one (its thumbnail). Kind, storage key, the name it was uploaded with, type, size, SHA-256, pixel size, who uploaded it, status (`uploading`, `ready`, `failed`).
- `WorkspaceFile.expiresAt`: set on a made file nobody saved yet (and on its thumbnail); null once kept.
- `Workspace.storageBytes`: the running total of the workspace's kept files, changed in the same transaction as the rows. Unsaved made files are not in it.
- `StorageSetting`: one row with the base storage in MB and the days a made file waits (rule `files.storage_setting`). No row: 100 MB and 4 days.
- `StorageDeletion`: the queue of blobs still to remove: a storage key, tries and the last error code.
- Files are deleted with their workspace (rule `files.files`). A deleted person leaves their files without them. The queue is kept until each blob is removed (rule `files.storage_deletions`).
- `StorageCheck`: one run of the nightly check: counts, whether it held, and the ids of files with no blob (rule `files.storage_checks`, 90 days).
- The account's export carries every file (not thumbnails), by workspace.

## Admin monitoring and controls

- **Flag `brand_assets`.** Off: no upload and no delete (`files_closed`); files already stored are still listed and served.
- **Limit:** storage in MB on every package and on the trial; an override for one account on its limits screen.
- **Page `/storage`** (staff admins): bytes in use, files, workspaces with files and uploads being written; 30 days of uploads stored, uploads failed, uploads refused because storage was full and blob removals that failed; blobs waiting to be removed and stuck, failed uploads, exports being prepared and failed; the last check; and the workspaces that take the most, 25 a page, each with a link to its account. Counts, sizes, ids and workspace names only.
- **Try stuck removals again** (`storage_retryDeletions`): blobs that could not be removed after 20 tries go back in line. Audit event `storage.deletions_retried`, with the count.
- **Settings for every account** on the same page: the base storage and the days an unsaved made file is kept, changed in one dialog. Audit event `storage.settings_updated` with both values before and after. The page also counts the made files not saved yet and the bytes they take.
- **Run the check now** (`storage_runCheck`), and **Remove them anyway** after a check that held (`force`). Audit event `storage.check_requested`.
- **Counters** (daily): `uploads_done`, `uploads_failed`, `blob_deletes_failed`, `limit_refused_storage`.
- **Log:** `file.uploaded`, `file.upload_failed`, `file.deleted`, `file.blobs_removed`, `file.blob_remove_failed`, `file.swept`, `file.storage_checked`, `file.storage_check_failed`, `file.storage_check_requested`, `file.deletions_retried`, with ids, kinds, sizes and error codes only. A file's name and bytes are never logged. Storage calls are logged as `storage.put`, `storage.get`, `storage.delete`, `storage.list`, without the key.
- Staff do nothing to one file: the two actions above are their only changes, and both are audited.

## Release

Ship with `brand_assets` off. Before turning it on: back up the files volume (`docs/later-decisions.md`), and give every package and the trial a storage limit (a package saved before this has none, which reads as 0 and refuses every file). To stop it, turn the flag off: nothing needs cleaning up.
