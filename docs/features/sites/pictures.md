# A public store's pictures

**Status:** built 2026-12-19 (plan 10, stage 10). The owner chose to keep files on the server's own disk: no object storage, no direct uploads, no signed links and no move of files. A shown product's pictures have copies too since 2026-12-19 ([the catalog on a store's pages](../commerce/storefront-catalog.md)).

Part of [Websites and stores](README.md). Depends on [templates.md](templates.md), [publishing.md](publishing.md) and [files and storage](../files-and-storage.md).

## What it is

A workspace's files are private and stay so. What a public store's pages show is copied, in set sizes, into a public folder of the same storage, and the sites app serves those copies itself, kept for a year by browsers and the network in front. No picture of a public store is sent through the API once its copies are made.

The copies are made by a worker job that resizes the file. No model is asked, no role of the team does it and no credit is taken.

## Flow

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant A as API
  participant W as Worker
  participant F as Storage (public folder)
  participant S as Sites app
  participant V as Visitor
  D->>A: publish, or save a picture on a public store
  A->>W: sync this store's pictures (one job per store), through the outbox (../outbox.md)
  W->>A: what does the store show now?
  W->>F: write each missing copy
  W->>A: record them, queue the ones nothing shows for removal, clear the store's pages
  V->>S: GET a page
  S->>A: the store's site (kept under the store's tag): each picture with its copies
  S-->>V: the page, each picture with its widths (srcset), icons and share picture
  V->>S: GET /media/<file id>/<version>/640.webp
  S->>F: read the file
  S-->>V: the copy, kept for a year
```

## Rules

**Which pictures.** Every picture a public store's pages may show (the same list the site's answer already carries: the logos and the files its settings name). A draft has none, a suspended store has none, and unpublishing removes them: nothing of a store that is not public sits in the public folder.

**Which copies.**

- **Widths:** 320, 640, 1024 and 1600 px, as WebP. A picture is never enlarged: one narrower than a set width gets its own width instead (a 1200 px picture: 320, 640, 1024, 1200).
- **The main logo** also gets, on the store's background colour:
  - icons of 32 px (a browser's tab; this one keeps the logo's own transparency), 180 px (a phone's home screen), 192 and 512 px, each a square PNG with the whole logo centred;
  - the picture shown with a shared link, 1200 × 630 px, JPEG.
- A page offers every width (`srcset`) and the browser asks for the smallest that is enough. The tab, a phone and a shared link each get the shape made for them; what describes the store to a search engine names the 512 px icon.

**Addresses.** `/media/<file id>/<version>/<name>` on the store's own host. The version is the recipe the copies were made by, and for the main logo also the background colour. A file's bytes never change, so an address never shows anything else: that is what makes a year's cache safe. A new background colour makes the logo's copies again at new addresses.

**Staying in line.** One job per store brings its copies in line with what it shows: it makes what is missing and queues for removal what nothing shows any more. It is asked after publishing, unpublishing, a suspension or its lifting, an address taken back, and every save of a public store's site. Whenever the site is read for a page and its copies are not what it shows (a logo changed in the brand kit, a job that was lost), it is asked again. Running it twice changes nothing. A copy's key is recorded before its blob is written, as for every file, and the copy is offered to pages only once it exists.

**Until the copies exist** (the seconds after publishing, or a server with no public folder) a page asks for the picture by its id, through the API, as before. A page never names a copy the API did not list, and never one of an older version.

**In a preview** every picture goes through the API and nothing is kept: a draft has no copies, and a preview shows edits as they are typed.

**What is public.** Everything under `public/` in the storage, and nothing else. The sites container is given that folder alone, read-only; the folder with customers' files is not mounted in it. Each part of a copy's address is checked against the only shapes the worker writes, and the store is the host's: one store's host reaches no other store's copies.

**Storage limit.** The copies are not the account's files: they are not counted against its storage, not listed, and not in its export.

**The nightly check** ([files and storage](../files-and-storage.md)) knows a copy by its store's record. A copy with no record (its store was deleted) is removed by it like any blob that belongs to nothing.

**Videos** (owner, 2026-12-25; [videos.md](../videos.md), "On the store"). A video a public store's pages show (a template's video setting, a custom page's video block) is copied by the same job, into the same record and folder as a picture, with no model, no role and no credits:

- **The video itself, as it is:** `video.mp4`, the file's own bytes written as a stream. It is never encoded again (there is one size of it).
- **Its poster** (the thumbnail the file keeps, 480 px on its longest side): WebP at the pictures' widths that are below its own, and its own, named like a picture's copies. A page offers them as the video's `poster` and, where it draws the poster as a picture, with `srcset`.
- **Addresses:** `/media/<file id>/<version>/video.mp4` for the copy. Until it exists, in a draft and in a preview: `/media/<file id>/video` (the video through the API) and `/media/<file id>` (its poster, asked for like a picture by the video's own id).
- **In parts.** A player asks for a part of a video (`Range`) to start before it has it all and to seek. Both ways answer it: the sites app reads that part of the copy from the folder (`206` with `Content-Range`; `416` for a part that is not in the file), and passes the header on to the API for a video with no copy, sending the API's answer back as a stream. A header that is not understood, or asks for several parts, is answered with the whole video. The video is never held whole in memory by either app.
- **Which videos the API serves:** only a ready video of the store's workspace that the store's settings (in any template it has used, so a template looked at before a change plays) or one of its pages (a draft too, so its preview plays) name. Anything else, another store's and a picture's id answer 404.
- **On the page** it is muted, inline, shows its poster first and reads nothing of the video until it is near the screen ([templates.md](templates.md), "A video").
- **Pictures other modules show on a store's pages** (a product's, a custom page's) are named by their own module through `StorePictureSources`: they get copies and can be asked for like the site's own, and the site's answer does not list them. A page that finds a copy missing asks the worker; taking a picture off a page is followed by the change that did it.

## Routes

### Pages

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| sites | `<slug>.<STORES_DOMAIN>/media/<file id>/<version>/<name>` (one public copy, from the folder) | anyone | 404: no such copy, or the store is not public |
| sites | `<slug>.<STORES_DOMAIN>/media/<file id>` (the picture through the API, while it has no copies) | anyone | as in [templates.md](templates.md) |
| sites | `<slug>.<STORES_DOMAIN>/media/<file id>/<version>/video.mp4` (a video's public copy, whole or the part asked for) | anyone | 404: no such copy, or the store is not public; 416: a part that is not in it |
| sites | `<slug>.<STORES_DOMAIN>/media/<file id>/video` (the video through the API, while it has no copy), and `preview.<STORES_DOMAIN>/<token>/media/<file id>/video` | anyone; whoever holds the preview's link | 404: the store does not show it; 416; 503: the API did not answer |

### API

No new endpoint. `GET /v1/storefront/store/site` answers each picture's `copies` (`version`, `names`) when they are made.

| Method | Path | operationId | Who can call it |
| --- | --- | --- | --- |
| GET | `/v1/storefront/store/videos/{fileId}` | `storefront_storeVideo` | the sites app, for one store (internal key): the video as a stream, or the part a `Range` header asks for |

`GET /v1/storefront/store/site` also answers `videos` (each one's size, length, poster size and `copies`), and `GET /v1/storefront/store/pictures/{fileId}` answers a video's poster by the video's id.

## Settings

| App | Setting | What |
| --- | --- | --- |
| sites | `PUBLIC_FILES_DIR` | the storage's `public` folder as the sites app sees it. Empty: no copy is named and every picture goes through the API |

Locally it is `../api/.storage/public`. On the server the compose files mount that folder of the `storage-data` volume at `/data/public`, read-only, after a one-shot service has made it.

## Data

- `StorePublicPicture`: one row per store and file: (a picture or a video) the version, the copies' names and their keys in storage (rule `sites.public_pictures`: removed with the picture's use, and with the store).

## Later

- Entries in [later-decisions.md](../../later-decisions.md): object storage with direct uploads and signed links; a CDN host; a merchant's own fonts; backing up customers' files. A 3D model a template's settings name is shown on a store's page now ([templates.md](templates.md)): it is served through the API by its id like a picture with no copies, and has no public copy.
- A picture that cannot be read gets no copies and is asked for through the API on each page drawn; the job is then asked again each time the page is redrawn. Cheap today; a mark on the record would stop it.

## Tests

- API unit: `public-picture-rules.spec.ts` (widths never enlarged, names and keys, the logo's version, what a store wants, what a sync makes and removes).
- API integration: `store-pictures.int-spec.ts` (none for a draft; widths, icons and share picture for a public store, with real sizes read back; a new background, a picture taken off; unpublished and suspended; a deleted file; the nightly check keeps copies with a record and removes a deleted store's), `store.int-spec.ts` (a publish asks for the job), `store-videos.int-spec.ts` (a video's copy is the file itself with its poster's widths, made for a public store only and removed when it is taken off; the video route whole, in parts and refused).
- Sites unit: `picture-addresses.test.ts` (with and without copies, the logo's shapes, addresses that would leave the folder refused), `public-files.test.ts` (a real file served with a year's cache; another store's, a missing one and a path out of the folder answer 404), `site.test.ts` (metadata and `srcset` from the copies; none named in a preview), `settings-rules.test.ts`, `pictures.test.ts` (a video through the API: the `Range` header passed on, 206 and 416 passed back).

## Code map

<!-- code-map
start: apps/api/src/modules/core/sites/domain/store-pictures.ts
files:
  apps/api/src/modules/core/sites/domain/store-pictures.ts
  apps/api/src/modules/core/sites/domain/store-picture-requests.ts
  apps/api/src/modules/core/sites/domain/store-picture-sources.ts
  apps/api/src/modules/core/sites/domain/public-picture-rules.ts
  apps/api/src/modules/core/sites/domain/public-picture-rules.spec.ts
  apps/api/src/modules/core/sites/jobs/sync-pictures.processor.ts
  apps/api/test/integration/store-pictures.int-spec.ts
  apps/api/test/integration/store-videos.int-spec.ts
  apps/sites/lib/picture-addresses.ts
  apps/sites/lib/picture-addresses.test.ts
  apps/sites/lib/public-files.ts
  apps/sites/lib/public-files.test.ts
  apps/sites/lib/public-file-rules.ts
  apps/sites/lib/pictures.test.ts
  apps/sites/app/[store]/media/[fileId]/[version]/**
uses:
  core/files: a picture's bytes and size, and the resizing that makes its copies
  providers/storage: where the copies are written, under the public folder
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/sites/domain/store-pictures.ts`. The worker's part of a store's public pictures (docs/features/sites/pictures.md).

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `public-picture-rules.ts` | The public copies of a store's pictures (docs/features/sites/pictures.md): which pictures get them, in which sizes, and where they are kept. |  |
| `store-picture-requests.ts` | Asks the worker to bring a store's public picture copies in line with what the store shows now (docs/features/sites/pictures.md). |  |
| `store-picture-sources.ts` | The sources registered when the app starts. |  |
| `store-pictures.ts` | The worker's part of a store's public pictures (docs/features/sites/pictures.md). | `StorageDeletion`, `StorePublicPicture` |

**`apps/api/src/modules/core/sites/jobs/`**

| File | What it is for |
| --- | --- |
| `sync-pictures.processor.ts` | Brings one store's public picture copies in line with what it shows (docs/features/sites/pictures.md). Tried again on a failure: a sync only adds what is missing and removes what is not wanted. |

**`apps/sites/app/[store]/media/[fileId]/[version]/[name]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A public copy of a picture or a video on a store's page (docs/features/sites/pictures.md), from the storage's public folder. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `picture-addresses.ts` | A picture as a page shows it: every width it exists in, for the browser to choose from, and the largest for one that does not choose. |
| `public-file-rules.ts` | What may be asked of the storage's public folder (docs/features/sites/pictures.md). |
| `public-files.ts` | One public copy of a store's picture or video, from the storage's public folder (docs/features/sites/pictures.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/files` | a picture's bytes and size, and the resizing that makes its copies | `Files`, `UnreadableImage`, `logoIcon`, `sharePicture`, `webpAtWidths` |
| `providers/storage` | where the copies are written, under the public folder | `FILE_STORAGE`, `FileStorage` |

**Tests**

- `apps/api/src/modules/core/sites/domain/public-picture-rules.spec.ts`
- `apps/api/test/integration/store-pictures.int-spec.ts`
- `apps/api/test/integration/store-videos.int-spec.ts`
- `apps/sites/lib/picture-addresses.test.ts`
- `apps/sites/lib/pictures.test.ts`
- `apps/sites/lib/public-files.test.ts`
<!-- /code-map -->
