# AI media: images and 3D models

**Apps:** api, admin
**Status:** built 2026-12-14 (plan 08, section 5, step 5), behind `ai_media`: the media port and its adapters; the hold and the charge, the price list, the files in storage, the models staff choose and the numbers in the admin. It has no screen or endpoint of its own for a person: the features that make a file call `MediaRunner`, each with its own screens and doc: the Designer's pictures, product shots and the Product designer's 3D models (team-roles.md, plan-and-tasks.md), a logo redrawn (brand-assets.md), and the pictures of a store's site and pages (sites/fill.md, sites/custom-pages.md). Reading a photo with a text model (plan 08's part 3) is the text port's, built too (ai-and-chat.md, Pictures).

## Purpose

The team makes designs for social posts and 3D models of products. This is the part that asks a model for one, waits for it and brings the file back with what it cost.

## Main flow

```mermaid
flowchart TD
    ask[A caller asks for one picture or one 3D model] --> send[The task is sent once, with an id of its own, to run by itself]
    send -- taken --> look[Looked up by its id until it ends]
    send -- "not taken: overloaded, rate limited, down" --> again[Sent again with the same id, 3 tries in all]
    again --> look
    send -- no answer came --> look
    look -- done --> fetch[The file is fetched at once from the provider's own address]
    look -- failed or refused --> fail[Error, not charged by the provider]
    look -- "the id is unknown after 4 looks, and no answer came to sending it" --> lost[Error: the task never arrived]
    look -- the time allowed has passed --> late[Error: it may still finish and be billed there]
    fetch --> back[The file, the task id and the cost in micro-dollars]
```

## Making and charging

```mermaid
flowchart TD
    start[A feature asks for one picture or one 3D model] --> flag{ai_media on?}
    flag -- no --> closed[Refused: ai_media_closed]
    flag -- yes --> ready{Provider set, prices known, a credit's value set, gate open?}
    ready -- no --> unavailable[Refused: ai_unavailable]
    ready -- yes --> fits{Can the model make this request?}
    fits -- no --> invalid[Refused: validation_failed, by field]
    fits -- yes --> locked{Workspace locked?}
    locked -- yes --> lockedNo[Refused: workspace_locked]
    locked -- no --> hold[The most it may cost is held in credits]
    hold -- not enough --> none[Refused: credits_exhausted]
    hold --> make[The model is asked, as above]
    make -- nothing made --> back[The hold is given back; nothing is charged]
    make -- made --> keep[The file is stored in the workspace's files, temporary until someone saves it]
    keep -- kept --> charge[Charged the provider's own cost; the rest is given back]
    keep -- could not be kept --> lost[The person is charged nothing; the cost is counted; staff are alerted]
```

- **A picture's quality matches what it is for** (decided 2026-12-27): every picture asked for says its `use`, and one table (`PICTURE_QUALITY` in `media-cost-rules.ts`) says what each use is worth: `medium` for a post, a product shot, the product alone that others are made from, a store's page and a logo; `low` for a video's still, which is one frame of a clip of a lower resolution. The quality is always sent, so the price is known before the picture is made and the hold is that price, not the model's dearest. A model that names no such quality decides itself, and the hold is its dearest.
- **The hold is the most one file may cost at the model's published prices:** the dearest price the request can reach (by quality, by size, with or without pictures sent), plus every extra the model lists, each megapixel at the dearest megapixel price, and each picture sent that is charged for. No quality asked: the dearest is assumed. No price fits: the dearest of all. A model billed by the time it takes: the dearest measured run up to the first measured size that covers the request, scaled up by the pixels when the request is larger than any.
- **The charge is the provider's own cost for the call**, in credits rounded up, as for text (ai-and-chat.md, Cost). No cost given: the price that was held. A cost above the hold is charged down to a balance of zero and alerts staff.
- **Nothing made, nothing charged.** A refusal, a failure or a wait that ran out gives the whole hold back.
- **A file that was made and could not be kept is Orvistra's cost**, not the person's: counted against the daily cap, recorded, and staff are alerted (`ai_call_refused` with `media_not_stored`).
- **Room is not checked** (decided 2026-12-15, it replaced a check before the model ran): a made file is temporary and counts against the storage limit only once someone saves it, so making one is never refused for space.
- **Not enough credits is `credits_exhausted`**, with a plan or with none; no plan is needed to make a file (ai-and-chat.md, Cost).
- **The file is an ordinary workspace file** (files-and-storage.md): kind `generated_design` or `generated_model`, listed and served with the rest, deleted and exported with the workspace. It is temporary until someone saves it (files-and-storage.md, Base storage and made files, decided 2026-12-15): deleted after the days staff set (4 unless changed) unless saved, and counted against the storage limit only once saved. A picture is kept as it came, with a thumbnail made for it, unless the caller finishes it first (`finish`: the business's logo put on a campaign's picture, team-roles.md). A caller may mark a file as a step on the way (`working`): never listed, never saved.
- **One model per kind**, chosen by staff from the provider's live list, else the provider's default. A model is read before it is saved: one that is not live, is of the other kind, or has prices a hold cannot cover is refused. Models per use case come with the Designer (later-decisions.md).
- **Prices are read at the first use, every day at 03:30 UTC, and on request.** A changed price alerts staff (`ai_media_price_changed`); a reading that fails keeps the prices last read and alerts once a day (`ai_rates_unreadable`). A model never read while the provider cannot be asked: refused, and asked again a minute later.
- **Every call is one `AiCall` row** with its kind, and counts against the daily cap and the daily bill check like a text call.

## Rules

- **One call makes one file.** Several options are several calls, so each has its own id, cost and outcome.
- **A task id is never sent as a new task twice.** The provider bills every task that runs. The same id is sent again only when the provider said it did not take it; when no answer came, the task is looked up, never resent.
- **Tasks run by themselves at the provider** and are looked up by id, rather than holding one connection open. The provider keeps no record of a task that was held on a connection that dropped, and a 3D model takes minutes. This differs from plan 08, section 5, which had the connection held for 120 seconds first.
- **The wait has an end:** 5 minutes for a picture, 20 for a 3D model. After it the call fails with `media_generation_timed_out`. The task may still finish at the provider and be billed there; the daily bill check (ai-and-chat.md) is what shows it.
- **The file is fetched at once** and only from the provider's own addresses over HTTPS, at most 40 MB for a picture and 150 MB for a 3D model, and checked by its first bytes to be what was asked. The provider's address is not kept; it is asked to close it after 10 minutes.
- **Pictures are PNG, JPEG or WebP; 3D models are GLB.**
- **A 3D model is asked for as a preview or in full** (`detail`, decided 2026-12-16): the adapter turns each into the least or the most the model's own settings offer, so a caller never names a model's setting. A seed is passed on when the model has one. `MediaRunner.limits(kind)` answers how many pictures the model in use takes and whether it reads words.
- **Prices are read, not typed.** `facts(model)` gives a model's published prices with what narrows each one (a request with or without pictures, the quality, the size), its extras, and what it accepts (qualities, sizes, how many pictures, words, materials). A part of a price's label that is not understood narrows nothing, so that price counts for every request and a hold built on it is never short. A model billed by the time it takes gives what its measured runs cost.
- **A model a hold cannot cover is refused** (`media_model_missing`): priced by the token or with a floor, priced by the provider per job, in a unit other than per file, per picture sent or per megapixel, not live, or not a generation model.
- **Prompts, pictures and the key are never logged.** One log line per call: provider, operation, time taken, error code.
- **A video's sound is two more kinds, `music` and `speech`** (videos.md, Sound, added 2026-12-25), under `ai_video` and never made on their own: `generateMusic` (words and a length; always instrumental), `generateSpeech` (a text, a language, a voice) and `mixVideo` (the provider's own tool puts them on the joined video). Each has a default model like the other kinds (since 2026-12-30), until staff choose another; while a model's prices cannot be read that part is not made. A music model's hold is its price by the piece, by the second or the dearest measured run (`musicHoldOf`); a speech model's is its text's characters, or its bytes, at the dearest rate (`speechHoldOf`, prices in the units `character` and `byte`); the mix holds a fixed 2 cents (`VIDEO_MIX_HOLD_MICRO_USD`). They are part of the video's one hold and recorded as the video's calls (`kind = video`, `step` `music`, `voice`), or held on their own when a video's sound alone is made again (`startSound`). A speech model's facts keep its voices with the languages each speaks (`voices`) and the longest text it takes (`text_max`).
- **A spoken message is a kind too, `transcript`** ([ai-and-chat.md](ai-and-chat.md), Speaking, added 2026-12-26): `transcribe` takes a recording and answers its words. It is the one kind that makes no file, and it runs under `ai_chat`, not `ai_media`.
- **A join may put two pictures of ours on the video** (videos.md, What goes on a video, added 2026-12-25): `JoinRequest.overlay`, a see-through PNG of the video's size laid over every clip, and `ending`, a picture shown as a still after the last clip for whole seconds (1 to 10). One clip alone is joined only to have one of them put on. Both adapters pass the same contract tests for it.
- **A video is the third kind** (videos.md, added 2026-12-25), under its own flag `ai_video`. It is the one action that takes several calls: a clip per picture (`generateVideo`: the picture is the first frame, the clip is silent, 20 minutes' wait, at most 200 MB) and, with more than one clip, a join (`joinVideos`: the provider's own tool, 10 minutes' wait). One hold covers them all: each clip at the dearest price a second its resolution can reach (prices in the unit `second`), and a fixed 2 cents for the join (`VIDEO_JOIN_HOLD_MICRO_USD`). Clips are made three at a time. A call that fails ends the video with that call's code; the calls already made are charged. Each call has its own `ai_calls` row; `step = clip` marks those that did not end the video, so counting files counts the rows with no step. A video model is one that takes a first frame, makes an MP4 and says how long a clip may be; its `qualities` are its resolutions, cheapest first, and the resolution asked is the smallest not below the video's short side (`videoResolutionFor`).

## What goes on

Decided 2026-12-25 (plan 17, stage 5): everything written on a picture or a video comes from the business's identity and its own data, is chosen before anything is made, and is put on by plain image and video work after the model has finished. No model draws a logo, a price, an offer, a name, an address or a number.

**The items** (one closed list, `ON_ITEMS` in `core/team/domain/put-on-rules.ts`), each with one source, read again every time a piece is made (`PutOn`):

| Item | Where it is read from | When it is missing |
| --- | --- | --- |
| `logo` | the brand kit's logo (`Files.logos`, the one for dark grounds where the picture is dark) | `no_logo` |
| `productName` | the store's product named by `productId`, in the language drawn, else in the other | `product_gone` |
| `price` | the price that product's page shows now (`listPrice`: the lowest variant's, "From" when they differ, the old price crossed out for a sale price or a discount the pages show by themselves), written by `formatMoney` | `product_gone`, `no_price` |
| `offer` | the store's discount named by `discountId`, worded by one function from its own facts (`offerLine`: what it takes off, its smallest order, its code), running or still to start | `discount_gone`, `discount_over` |
| `text` | the one free line, at most 60 characters (`ON_TEXT_MAX`), drawn as written: the only words with no source | dropped when empty |
| `storeAddress` | the store's address while it is public (`Stores`, from `StoreAddresses`), else the brief's "where to send people" when it is a web address; drawn without `https://`, `www.` and a last slash, 48 characters at most | `no_address` |
| `whatsapp` | the number the store takes orders on (`StoreOrderNumbers`: the store's own, else the business's WhatsApp) | `no_number` |
| `phone` | the business's phone ([business-details.md](business-details.md)) | `no_phone` |
| `address` | where the business is, in one short line: its area and governorate, in the language drawn, never the street; only while the business shows its address | `no_place` |

`phone` and `address` came with the business details (2026-12-26); before that no phone but the order number was kept anywhere.

- **A missing value is left off and said, never made up.** The draft keeps what was chosen and is not on it, each with why (`task_drafts.left_off`, answered as `TaskDraftDto.leftOff`), and the review shows it. `not_drawn`: the drawing itself failed, and the piece is kept without it.
- **Who decides.** The Team chat or the plan, in the brief (`on`), shown on the card and the plan's line before confirming and editable there; a person asking directly chooses in the form. A role decides none of it. `putOn_options` answers what this workspace has for each item now, so a form offers only that; the Team chat reads the same through its `putOn` reader, with the ids to name a product or a discount by.
- **The language** is the choice's (`language`), else the language of the workspace's content (Arabic unless it is English only). The platform's own words ("From", "WhatsApp", "Call") are written in it; a value is drawn as its source has it.
- **The store and its catalog build on the team**, so they register what they give with `PutOn` at start (`SiteOnFacts`, `CatalogOnFacts`); a cost, a stock number and a SKU never leave the catalog.

### Words on a picture

**No model draws words** (decided 2026-12-26; before, the Designer could ask the image model for up to six words of a slogan). One text, `PICTURE_WORDS_RULE`, is sent by `MediaRunner` after every picture asked of an image model (a campaign's pictures, product shots, a scene's still, a store's and a page's pictures, the product drawn alone): no words, letters or numbers, except what is really printed on the product in its reference photo, which is kept. The one picture it is not sent with is a logo drawn again (`lettering`), whose own text keeps its letters. The roles that write what is drawn are told the same (`WRITES_NO_WORDS`). It is said to the model, not checked on the finished picture.

Words a person asks for go in the free line of `on` (`text`, 60 characters), as they wrote them; the Team chat is told so, and to say plainly that a longer text is not possible (`ON_SHAPE`). A product shot carries no `on`, so words on a product's picture are asked for as a campaign's picture. Words asked for when changes are asked on a draft are not drawn: the Designer's note says so.

### On a picture

A Designer's decided picture may carry `on`: `{ items, place, productId, discountId, text, language }`. The logo is not an item there: every campaign picture carries it already at its own place (`logoSpot`). It is drawn after the logo (`withMarks`, `core/files/domain/picture-marks.ts`), and the Designer is told to keep that part of the picture calm (`onPlacedNote`). A picture with no `on` has no words at all.

Layout, the same for every shape (sizes are shares of the picture's shorter side, the margin is the logo's 6%):

- **`headline`** (the default): see The headline, below.
- **`band`**: a band across the bottom in the brand's main colour, as high as what it holds plus a margin above and below. At the start of the line (left in English, right in Arabic): the product's name (5%, the heading font, bold), the free line (3.6%), the web address and the WhatsApp number on a line, then the phone and where the business is on another (3%, a number after the word "WhatsApp" or "Call"). At the end: the offer on a chip in the accent colour (3.4%) and the price (5.5%, bold) with the old price struck through beside it (3.2%). The two columns share the width 56 to 40.
- **`corner`**: the same lines stacked on a rounded card at the bottom corner at the end of the line (right in English, left in Arabic), half the picture's width at most.
- **Colours** are the brand kit's through the store's own readable-colour rule (`resolveTheme` in `@orvistra/templates`): text on the main colour is the brand's text colour or, where that is hard to read, black or white, at least 4.4 to 1; the chip is the accent where it stands out from the band (3 to 1), else the text colour.
- **Fonts** are the brand kit's heading and body fonts; one named by hand or with no file is drawn in Noto Sans Arabic. A line too wide for its place is drawn smaller until it fits.

### The headline

A post's words written straight on its picture, with no panel (`withHeadline`, `picture-headline.ts`), asked for by the owner for cleaner posts.

- **What is said, largest first.** The headline is the free line, else the offer, else the product's name. Under it, small: the name, the price, the offer on its chip, those that were chosen and are not the headline. The ways to reach the business are one small line along the bottom. The Team chat is told to write 2 to 6 words and choose at most two more items (`ON_SHAPE`).
- **How it is laid** is the campaign's look's (`layoutOf`, plan-and-tasks.md, The look): the top or the bottom, the start of the line or the middle, the size (7% to 12% of the shorter side), bold or not, Latin capitals or not. Every picture of a campaign is laid one way. Work with no look has the `natural` one's.
- **One margin and one edge.** Everything stays 6% of the shorter side from the edges (`postSpace`), and the logo keeps the headline's edge: the middle, or the start of the line (left in English, right in Arabic; `logoSideOf`). On a tall picture the top 14% and the bottom 20% are left free, where a story's or a reel's own buttons are.
- **Lines.** One line where it fits, else two or three broken as evenly as the words allow (`balanced`), smaller only when three are not enough. On a wide picture, words that start at an edge keep to 55% of the width.
- **Never over the subject.** The image model is asked to leave that third plain (`roomFor`), and what it drew is then checked (`isCalm`: little detail, and no thing's edge crossing). When that end is not calm the other is tried; when neither is, the words go in the band. The small contact line under a headline at the top is not checked, only made readable.
- **Readable.** White or near black by what is behind it, with a soft shade of the picture's own colour only as strong as a contrast of 4.5 to 1 with nine tenths of the ground needs, up to a limit (`READABLE`, `SHADES`); a plain ground gets none.
- Proven on sample photos in both languages and four shapes, looked at by eye; not on pictures a real model drew with that room asked for, so how often the band is needed is not known.

### Text on a picture (research A, 2026-12-25)

- **How.** The image library (sharp, whose libvips carries pango, harfbuzz and fribidi) draws text from markup; it shapes Arabic (joined letters) and orders mixed lines right to left by itself. No canvas package, no browser, no system font.
- **The fonts** are the `@fontsource` packages the stores already serve, added to the API (the 14 families of `FONT_CHOICES`, weights 400 and 700, an Arabic and a Latin file each). The library reads TrueType, not WOFF: each file is unpacked in Node (a WOFF 1 file is the same font with each table deflated) into the temporary folder once, and handed to the renderer once per process (`picture-fonts.ts`). When not even the default can be drawn in, nothing is drawn and the draft says `not_drawn`, since the server has no other font.
- **Proven on the development machine (Windows) by tests** (`picture-marks.spec.ts`): every family has its four files; Arabic letters join (the same word with joiners removed is at least 15% wider); an Arabic line starts at the right and a Latin code inside it sits at the left; two families draw differently; a long line shrinks to fit; the band and the card sit where the layout says in English and in Arabic; the end card at each video shape. Sample pictures were looked at in both languages and every shape.
- **Proven in the image the API ships on** (`node:24-alpine`, musl, run by hand 2026-12-25 with sharp 0.35.6 and the two packages at 5.3.1): the same unpacking and registering code draws Arabic joined and right to left in Cairo and in Noto Sans Arabic, as user `node`, with nothing installed. Without the `fontconfig` package the library logs once that it found no settings file, so the runtime image now installs it (`apps/api/Dockerfile`); no font package is needed. The temporary folder must be writable.
- **Stay on version 5 of the font packages**: version 6 ships WOFF 2 only, which this code does not unpack. The spec that checks every family's files fails on such an upgrade.
- Not proven: the whole flow inside the built image (only the font code and the library were run there), and the look of all 14 families on Linux (two were looked at). Almarai's bold drew the same width as its regular in one probe on Windows; not looked into.

## Errors

| Code | Meaning | Charged by the provider |
| --- | --- | --- |
| `media_content_rejected` | the prompt, a picture or the result broke the provider's content rules | no |
| `media_input_rejected` | the provider could not use a picture that was sent | no |
| `media_generation_failed` | the task was taken and could not finish | no |
| `media_generation_timed_out` | not done in the time allowed | maybe |
| `media_bad_file` | the file is not what was asked for, too large, or at an address that is not the provider's | yes |
| `media_model_missing` | the model cannot be used | no |
| `ai_provider_balance_empty`, `provider_auth_failed` | the provider's balance or the key | no |
| `provider_invalid_request` | a request the model does not take: our bug | no |

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/ai`: the card "Designs and 3D models" and the two model selects under "Model and limits" | staff, `admin` | `editor`: `/cms` |

No page of the dashboard is this feature's: a person asks for a file on the screens of the features that call `MediaRunner` (Status, above).

**API** (the AI settings' own routes, ai-and-chat.md; what each carries for media)

| Endpoint | operationId | Who may call it | For media |
| --- | --- | --- | --- |
| `GET /v1/admin/ai-settings` | `aiSettings_get` | staff, `admin` | `media`: per kind, the model, its prices as last read, and the last 30 days (made, failed, made and not kept, credits, cost) |
| `PUT /v1/admin/ai-settings` | `aiSettings_update` | staff, `admin` | `imageModel`, `model3dModel`: choose a model (null: the default; left out: unchanged). Audited as `ai_settings.updated` |
| `GET /v1/admin/ai-settings/models` | `aiSettings_models` | staff, `admin` | `image`, `model3d`: the provider's live models |
| `POST /v1/admin/ai-settings/rates-refresh` | `aiSettings_refreshRates` | staff, `admin` | also reads the media models' prices now |
| `GET /v1/flags` | see feature-flags-and-audit.md | anyone | `ai_media` |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Choose the picture model or the 3D model | admin `/ai`, **Change** under "Model and limits"; `admin` | `aiSettings_models` (the lists), `aiSettings_update` | waits | saved, audited. A model that is not live, is of the other kind, or has prices a hold cannot cover shows under its field (`validation_failed`, rule `unknown_model`) |
| Read the prices now | admin `/ai`, **Read prices now**; `admin` | `aiSettings_refreshRates` | waits | the card shows the prices and when they were read; a reading that fails keeps the prices last read |

## Admin

- **Kill switch:** the flag `ai_media`, off by default. Off: nothing new starts (`ai_media_closed`); one already running finishes and is charged; files made stay. Videos have their own, `ai_video` (`ai_video_closed`): each flag stops only its own kinds.
- **Limits:** the daily cap, the provider balance and what one credit covers are shared with text (ai-and-chat.md, The gate).
- **Alerts:** `ai_media_price_changed`, `ai_rates_unreadable`, `ai_cost_above_hold`, `ai_call_refused` (staff-alerts.md).
- **Logs:** `ai.media_made`, `ai.media_failed`, `ai.media_not_stored`: ids, the model, the cost, credits and size. Never the prompt or the pictures.

## The provider

The port is `MEDIA_MODEL` (`apps/api/src/infra/providers/media/`), and `AI_MEDIA_PROVIDER` chooses the adapter: the real provider (docs/providers), `simulated` or `disabled`. Unset: the real provider when `AI_PROVIDER_API_KEY` is set, else `simulated` while simulations are on, else `disabled`. It shares the key and the simulator switch (`AI_PROVIDER_SIMULATION_ENABLED`, with `SIMULATIONS_ENABLED`) with text.

The simulator makes a flat-colour picture in the size and format asked, and an empty GLB. Markers in the prompt make it fail (`+unavailable`, `+nofunds`, `+refused`, `+failed`) or change the cost (`+nocost`, `+costly`).

## Where to look

- Code: `apps/api/src/infra/providers/media/` (`media.port.ts`, `adapters/`, `contract/media.contract.ts`); `apps/api/src/modules/core/ai/domain/` (`media-runner.ts`, `media-cost-rules.ts`, `ai-media-models.ts`); `Files.storeMade` in `modules/core/files`; `apps/admin/src/modules/ai/features/ai-settings/media-models.tsx`
- Tests: `adapters/runware-media.adapter.spec.ts`, `adapters/simulated-media.adapter.spec.ts`, `media-cost-rules.spec.ts`, `apps/api/test/integration/ai-media.int-spec.ts`, `ai-settings.page.test.tsx`
- Provider notes and the live checks owed: `docs/providers/runware/README.md`

## Code map

<!-- code-map
start: apps/api/src/modules/core/ai/domain/media-runner.ts
files:
  apps/api/src/infra/providers/media/**
  apps/api/src/modules/core/ai/domain/media-*
  apps/api/src/modules/core/ai/domain/ai-media-models.ts
  apps/admin/src/modules/ai/features/ai-settings/media-models.tsx
  apps/api/test/integration/ai-media.int-spec.ts
uses:
  core/accounts: no AI action starts in a locked workspace
  core/entitlements: credits are held before a file is made and settled after it
  core/files: a made file is kept with the workspace's files
  core/flags: `ai_media` turns making pictures and 3D models on, `ai_video` making videos
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/ai/domain/media-runner.ts`. Makes pictures, 3D models and videos (docs/features/ai-media.md, videos.md): checks the switch, that a provider is set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it; then charges what it really cost and gives the rest back.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-settings/media-models.tsx` | Pictures, 3D models and videos (ai-media.md, videos.md): the model of each kind, its published prices as read from the provider, and the last 30 days. The kill switches are the flags ai_media and, for videos, ai_video. |

**`apps/api/src/infra/providers/media/`**

| File | What it is for |
| --- | --- |
| `media.port.ts` | The media capability (docs/features/ai-media.md, videos.md): images, 3D models, videos and a video's sound (music, a voice). One port, adapters chosen by config (`AI_MEDIA_PROVIDER`), so switching provider is a setting. |
| `media.registry.ts` | Builds the media model `AI_MEDIA_PROVIDER` names. To add a provider: an adapter that passes the media contract tests, its name in MEDIA_ADAPTER_NAMES, a case here and its settings in the env schema. |

**`apps/api/src/infra/providers/media/adapters/`**

| File | What it is for |
| --- | --- |
| `runware-media.adapter.ts` | Runware media (docs/providers/runware/README.md; reference/models-api.md): one task for one file, sent to run on its own (`deliveryMethod: async`) and looked up by its id until it is done, then the file is fetched at once. |
| `simulated-media.adapter.ts` | Makes files without a model, for tests (needs SIMULATIONS_ENABLED). |

**`apps/api/src/infra/providers/media/contract/`**

| File | What it is for |
| --- | --- |
| `media.contract.ts` | One suite every media adapter passes (plans/04, "Every adapter passes the same contract tests"). |

**`apps/api/src/modules/core/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `ai-media-models.ts` | What the media models in use cost and accept (docs/features/ai-media.md, Cost): read from the provider, kept in one row per model, read again every day. A changed price alerts staff. | `AiMediaModel` |
| `media-cost-rules.ts` | What a picture, a 3D model, a video's clip or its sound may cost (docs/features/ai-media.md, Cost; videos.md): pure, so each rule is tested alone. Money is in millionths of a US dollar, always whole numbers. |  |
| `media-runner.ts` | Makes pictures, 3D models and videos (docs/features/ai-media.md, videos.md): checks the switch, that a provider is set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it; then charges what it really cost and gives the rest back. | `AiCall` |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | no AI action starts in a locked workspace | `assertWorkspaceInUse` |
| `core/entitlements` | credits are held before a file is made and settled after it | `CreditHold`, `Credits` |
| `core/files` | a made file is kept with the workspace's files | `Files`, `WorkspaceFileDto` |
| `core/flags` | `ai_media` turns making pictures and 3D models on, `ai_video` making videos | `FeatureFlags`, `FlagKey` |

**Tests**

- `apps/api/src/infra/providers/media/adapters/runware-media.adapter.spec.ts`
- `apps/api/src/infra/providers/media/adapters/simulated-media.adapter.spec.ts`
- `apps/api/src/modules/core/ai/domain/media-cost-rules.spec.ts`
- `apps/api/test/integration/ai-media.int-spec.ts`
<!-- /code-map -->
