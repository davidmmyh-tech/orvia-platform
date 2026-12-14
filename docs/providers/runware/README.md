# Runware: how we use it

**Capability:** text, and media (images for social designs and 3D models for products).
**Status:** text built 2026-12-14 (plan 08, step 2), with the balance and the daily bill check; Ollama is removed. Media decided 2026-12-13, not built. Nothing has run against the live service yet: there was no key. The adapters are tested against the shapes in the reference.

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

- Text: `apps/api/src/infra/providers/ai/adapters/runware-text.adapter.ts` (`textInference`, streamed; prices from the public catalog and each model's `x-pricing`).
- Account: `apps/api/src/infra/providers/ai-account/adapters/runware-account.adapter.ts` (`getDetails` for the balance, `getUsageActivity` for a day's bill by model).

Media, planned:

- `apps/api/src/infra/providers/media/media.port.ts`: `generateImage(request)` and `generate3d(request)`.
  Each returns the files and the real cost in micro-dollars.
- Adapters: `runware`, and `simulated` (tests; needs `SIMULATIONS_ENABLED`).
- Config: `MEDIA_PROVIDER` (`runware`, `simulated`, `disabled`) and `AI_PROVIDER_API_KEY` (a secret; never logged or sent to the dashboard).

## How a call works

1. `AiRunner` holds the most the action may cost: the price per output from the price table, times the number of results.
2. The adapter sends `POST https://api.runware.ai/v1` with one task, `includeCost: true` and `deliveryMethod: sync`.
3. If the answer is not back within 120 seconds, the adapter polls `getResponse` with the same `taskUUID` until `success` or `error`.
4. The result files are downloaded into our storage at once (plan 08, section 7). We do not keep Runware's URLs.
5. `AiRunner` charges the returned `cost` and gives back the rest of the hold.

A task's `taskUUID` is created by us, once per attempt. Runware bills a task even if the connection drops, and resending a sync task with the same UUID bills it again. So we poll the UUID and never resend it.

## Live checks owed (by hand, with a key)

Write each result here.

- A chat reply end to end: the cost charged equals Runware's `cost`, and is within the hold.
- The cache: the second call within the hour reports `cachedTokens` for the system turn.
- A stopped stream: what Runware bills for it (`getTaskDetails`), against our estimate.
- The daily bill: `getUsageActivity` for a day against the admin's numbers, and how late Runware's numbers settle.
- `Retry-After`: the adapter waits fixed delays (1 and 4 seconds), not the header's value.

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
