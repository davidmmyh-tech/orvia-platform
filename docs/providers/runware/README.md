# Runware: how we use it

**Capability:** text, and media (images for social designs and 3D models for products).
**Status:** text built 2026-12-14 (plan 08, step 2), with the balance and the daily bill check; Ollama is removed. The media adapter is built 2026-12-14 (plan 08, step 5, part 1; `docs/features/ai-media.md`); nothing calls it yet. Text was checked live by the owner (2026-12-14); media has not run against the live service. The adapters are tested against the shapes in the reference.

The generic API documentation is in this folder:

- `reference/models-api.md`: Runware's Models API documentation (task envelope, errors, rate limits,
  polling, webhooks, pricing).
- `refresh.mjs`: refreshes it from Runware.

The per-model OpenAPI documents (one for each of the 411 models, with the catalog) are in
`plans/providers/runware/openapi/` (git-ignored, with the plans), refreshed by the same script.
Each model's prices are in its `info["x-pricing"]`.

## What we use it for

- **Social media designs:** images (`imageInference`) from the brief, the colours and the photos (plan 08, section 7).
- **Product 3D models:** `3dInference`, from a product photo or a description.

- **Text:** chat, the brief, the plan and copy, on Runware's text models (token-priced, cost returned per call). Accounting: plan 08, section 18.

Not used, for now: video, audio.

## Where it sits

- Text: `apps/api/src/infra/providers/ai/adapters/runware-text.adapter.ts` (`textInference`, streamed; pictures in `inputs.images` as data URIs; prices, and whether a model reads pictures, from the public catalog and each model's schema).
- Account: `apps/api/src/infra/providers/ai-account/adapters/runware-account.adapter.ts` (`getDetails` for the balance, `getUsageActivity` for a day's bill by model).

- Media: `apps/api/src/infra/providers/media/adapters/runware-media.adapter.ts` (`imageInference` and `3dInference`, one file a task; prices and what a model accepts from the public catalog and its schema). Config: `AI_MEDIA_PROVIDER` and the same `AI_PROVIDER_API_KEY`.

## How a media call works

1. The hold (part 2, not built): the highest price the request can reach, from the model's price list.
2. The adapter sends `POST https://api.runware.ai/v1` with one task for one file: `includeCost: true`, `numberResults: 1`, `outputType: URL`, `ttl: 600` and `deliveryMethod: async`.
3. It polls `getResponse` with the same `taskUUID` (after 1, 2, 3, then every 5 seconds) until `success` or an error, for at most 5 minutes (a picture) or 20 (a 3D model).
4. The file is downloaded at once, from an `https` address under `runware.ai` only. We do not keep Runware's URLs.
5. The returned `cost` is what is charged (part 2).

Why `async` and not `sync`: Runware keeps no record of a `sync` task whose connection dropped, so it can neither be read back with `getResponse` nor sent again without a second bill. An `async` task is found by its `taskUUID`, and sending the same UUID again is refused with `conflictTaskUUID` for images.

A `taskUUID` is created by us once per call. It is sent again only when Runware answered that it did not take the task (429, 5xx). When no answer came, the task is polled, and taken as lost if Runware does not know the id after 4 polls.

## Live checks owed (by hand, with a key)

Write each result here.

- A chat reply end to end: the cost charged equals Runware's `cost`, and is within the hold.
- The cache: the second call within the hour reports `cachedTokens` for the system turn.
- A stopped stream: what Runware bills for it (`getTaskDetails`), against our estimate.
- The daily bill: `getUsageActivity` for a day against the admin's numbers, and how late Runware's numbers settle.
- `Retry-After`: the adapters wait fixed delays (1 and 4 seconds), not the header's value.
- A picture read by the text model: the `promptTokens` Runware reports for a 1,024 px and a 1,568 px copy, against our estimate of one token per 750 pixels (the hold must not be short), on the default model and the alternative.
- Media, one picture and one 3D model end to end: the `async` acknowledgment, the `getResponse` rows, and that `cost` on the result row is the whole task's cost.
- Media: what `getResponse` answers for an id Runware does not know (the adapter looks for `notFound` in the code).
- Media: that a 3D task sent twice with the same `taskUUID` is refused like an image task is (the reference names images and video only).
- Media: a task that ends after our wait is over is billed; check it shows in the daily bill check.
- 3D, preview and full on the model in use: that the settings `detailsOf` picks from the model's schema are accepted, what each costs against the hold, and how close a full model with the preview's seed is to its preview.

## Models

The default and the alternative for each use case are in plan 08, section 17, until the feature doc
replaces it. Check each model's schema in `openapi/` before enabling it. Your own test results go here.

## Prices and the hold

- Rates are read from Runware's published pricing for each model and refreshed daily; staff set only
  the credit value (plan 08, sections 3 and 18).
- Failed or refused generations are charged nothing, and their hold is given back.

## Errors we handle

Codes are from `reference/models-api.md`.

| Code | Handling |
| --- | --- |
| `inferenceRateLimitExceeded` (429), `serviceOverloaded` (503) | retry after `Retry-After` or `retryAfter`, within the retry limit |
| `unavailableProvider`, `failedGeneration` (502), `timedOutTask` (504) | retry within the limit, then fail the action and give the hold back |
| `rejectedContent`, `rejectedRequest` (400) | fail the action with a clear message; not charged |
| other 400 request errors | our bug: log as failed and alert staff |
| `invalidApiKey` (401), balance too low (402) | stop media at once and alert staff |

## Controls

- Flag `ai_media`, off by default. Off: no new designs or 3D models; running ones finish.
- The gate, built 2026-12-13 (`docs/features/ai-and-chat.md`, The gate): the global daily AI cap with an alert
  to staff, and the Runware balance read every hour (`accountManagement`, `getDetails`) with an alert when it is
  low, empty or unreadable. It needs `AI_PROVIDER_API_KEY` on the server and the cap set in the admin before any
  paid model is switched on.
- Admin: media actions per day, cost by model, failed and refused generations, the price table.
- Logs: `media.generated` and `media.failed` with account, action, model, cost and credits. Prompts are never logged.

## Open

- The default models, until your own tests confirm them (plan 08, section 17).
- Zero Data Retention: decided 2026-12-13, not used at launch (`docs/later-decisions.md`). Every request sets a
  short `ttl`.

## Data terms, read 2026-12-13

From runware.ai (`/docs/models-api/zero-data-retention`, `/terms`, `/privacy`, `/trust`).

- **Training:** "Runware never uses data sent through the API to train or improve models, with or without ZDR."
- **Without ZDR:** output URLs last 7 days and need no key to open (`ttl` changes it). How long prompts and
  input images are kept is not stated.
- **ZDR** is for enterprise accounts, turned on per organization by Runware's sales team; there is no request
  parameter. Prompts and input media are then not kept, and outputs are deleted at their `ttl` (60 seconds
  by default).
- **ZDR does not cover every model.** Text: only a fixed list (DeepSeek, Gemma, GLM, Kimi and two safety
  models); a request for any other text model is rejected, so the Claude and Gemini text models cannot be
  used with it. Media: Runware-hosted models and providers with an agreement (Black Forest Labs, Google,
  Ideogram, Recraft except the four V4 Styles models, and others). Tencent, Alibaba, Meshy and OpenAI are
  not listed.
- **Providers keep their own copy** under their own terms when they run the model (for example, Ideogram
  keeps request data for 30 minutes).
- **Where:** hosted in the United States, Germany and Romania. No Data Processing Agreement is mentioned on
  the pages read.
- Webhooks instead of polling. Polling is used for now.
