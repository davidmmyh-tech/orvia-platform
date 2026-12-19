# AI media: images and 3D models

**Apps:** api, admin
**Status:** parts 1 and 2 of 3 built 2026-12-14 (plan 08, section 5, step 5), behind `ai_media`: the media port and its adapters; the hold and the charge, the price list, the files in storage, the models staff choose and the numbers in the admin. No screen or endpoint starts one yet: the person's own screens come with campaigns (step 6) and the Designer (step 7), which call `MediaRunner`. Not built yet: part 3 (reading a product photo on the text port).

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
    fits -- yes --> hold[The most it may cost is held in credits]
    hold -- not enough --> none[Refused: credits_exhausted]
    hold --> make[The model is asked, as above]
    make -- nothing made --> back[The hold is given back; nothing is charged]
    make -- made --> keep[The file is stored in the workspace's files, temporary until someone saves it]
    keep -- kept --> charge[Charged the provider's own cost; the rest is given back]
    keep -- could not be kept --> lost[The person is charged nothing; the cost is counted; staff are alerted]
```

- **The hold is the most one file may cost at the model's published prices:** the dearest price the request can reach (by quality, by size, with or without pictures sent), plus every extra the model lists, each megapixel at the dearest megapixel price, and each picture sent that is charged for. No quality asked: the dearest is assumed. No price fits: the dearest of all. A model billed by the time it takes: the dearest measured run up to the first measured size that covers the request, scaled up by the pixels when the request is larger than any.
- **The charge is the provider's own cost for the call**, in credits rounded up, as for text (ai-and-chat.md, Cost). No cost given: the price that was held. A cost above the hold is charged down to a balance of zero and alerts staff.
- **Nothing made, nothing charged.** A refusal, a failure or a wait that ran out gives the whole hold back.
- **A file that was made and could not be kept is Orvistra's cost**, not the person's: counted against the daily cap, recorded, and staff are alerted (`ai_call_refused` with `media_not_stored`).
- **Room is checked before the model runs**, with the size expected (two bytes a pixel for a picture, 30 MB for a 3D model), so a full account is refused before anything is paid. The file's real size is what is counted, and a file already made is never refused for space: an account can end slightly above its limit.
- **The file is an ordinary workspace file** (files-and-storage.md): kind `generated_design` or `generated_model`, listed and served with the rest, deleted and exported with the workspace. It is temporary until someone saves it (files-and-storage.md, Base storage and made files, decided 2026-12-15): deleted after 4 days unless saved, and counted against the storage limit only once saved, so making one is never refused for space. A picture is kept as it came, with a thumbnail made for it.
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

## Routes and actions

| Who | Route | Does |
| --- | --- | --- |
| Staff admin | `GET /v1/admin/ai-settings` | `media`: per kind, the model, its prices as last read, and the last 30 days (made, failed, made and not kept, credits, cost) |
| Staff admin | `PUT /v1/admin/ai-settings` | `imageModel`, `model3dModel`: choose a model (null: the default; left out: unchanged). Audited as `ai_settings.updated` |
| Staff admin | `GET /v1/admin/ai-settings/models` | `image`, `model3d`: the provider's live models |
| Staff admin | `POST /v1/admin/ai-settings/rates-refresh` | also reads the media models' prices now |
| Anyone | `GET /v1/flags` | `ai_media` |

Admin page: AI (`/ai`), the card "Designs and 3D models" and the two model selects under "Model and limits".

## Admin

- **Kill switch:** the flag `ai_media`, off by default. Off: nothing new starts; one already running finishes and is charged; files made stay.
- **Limits:** the daily cap, the provider balance and what one credit covers are shared with text (ai-and-chat.md, The gate).
- **Alerts:** `ai_media_price_changed`, `ai_rates_unreadable`, `ai_cost_above_hold`, `ai_call_refused` (staff-alerts.md).
- **Logs:** `ai.media_made`, `ai.media_failed`, `ai.media_not_stored`: ids, the model, the cost, credits and size. Never the prompt or the pictures.

## The provider

The port is `MEDIA_MODEL` (`apps/api/src/infra/providers/media/`), and `AI_MEDIA_PROVIDER` chooses the adapter: the real provider (docs/providers), `simulated` or `disabled`. Unset: the real provider when `AI_PROVIDER_API_KEY` is set, else `simulated` while simulations are on, else `disabled`. It shares the key and the simulator switch (`AI_PROVIDER_SIMULATION_ENABLED`) with text.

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
  core/flags: `ai_media` turns making pictures and 3D models on
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/ai/domain/media-runner.ts`. Makes pictures and 3D models (docs/features/ai-media.md): checks the switch, that a provider is set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it; then charges what it really cost and gives the rest back.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-settings/media-models.tsx` | Pictures and 3D models (ai-media.md): the model of each kind, its published prices as read from the provider, and the last 30 days. The kill switch is the flag ai_media. |

**`apps/api/src/infra/providers/media/`**

| File | What it is for |
| --- | --- |
| `media.port.ts` | The media capability (docs/features/ai-media.md): images and 3D models. One port, adapters chosen by config (`AI_MEDIA_PROVIDER`), so switching provider is a setting. |
| `media.registry.ts` | Builds the media model `AI_MEDIA_PROVIDER` names. To add a provider: an adapter that passes the media contract tests, its name in MEDIA_ADAPTER_NAMES, a case here and its settings in the env schema. |

**`apps/api/src/infra/providers/media/adapters/`**

| File | What it is for |
| --- | --- |
| `runware-media.adapter.ts` | Runware media (docs/providers/runware/README.md; reference/models-api.md): one task for one file, sent to run on its own (`deliveryMethod: async`) and looked up by its id until it is done, then the file is fetched at once. |
| `simulated-media.adapter.ts` | Makes files without a model, for tests (needs SIMULATIONS_ENABLED). A picture is one flat colour, taken from the prompt, in the size and format asked; a 3D model is an empty GLB. |

**`apps/api/src/infra/providers/media/contract/`**

| File | What it is for |
| --- | --- |
| `media.contract.ts` | One suite every media adapter passes (plans/04, "Every adapter passes the same contract tests"). |

**`apps/api/src/modules/core/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `ai-media-models.ts` | What the media models in use cost and accept (docs/features/ai-media.md, Cost): read from the provider, kept in one row per model, read again every day. A changed price alerts staff. | `AiMediaModel` |
| `media-cost-rules.ts` | What a picture or a 3D model may cost (docs/features/ai-media.md, Cost): pure, so each rule is tested alone. Money is in millionths of a US dollar, always whole numbers. |  |
| `media-runner.ts` | Makes pictures and 3D models (docs/features/ai-media.md): checks the switch, that a provider is set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it; then charges what it really cost and gives the rest back. | `AiCall` |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | no AI action starts in a locked workspace | `assertWorkspaceInUse` |
| `core/entitlements` | credits are held before a file is made and settled after it | `Credits` |
| `core/files` | a made file is kept with the workspace's files | `Files`, `WorkspaceFileDto` |
| `core/flags` | `ai_media` turns making pictures and 3D models on | `FeatureFlags` |

**Tests**

- `apps/api/src/infra/providers/media/adapters/runware-media.adapter.spec.ts`
- `apps/api/src/infra/providers/media/adapters/simulated-media.adapter.spec.ts`
- `apps/api/src/modules/core/ai/domain/media-cost-rules.spec.ts`
- `apps/api/test/integration/ai-media.int-spec.ts`
<!-- /code-map -->
