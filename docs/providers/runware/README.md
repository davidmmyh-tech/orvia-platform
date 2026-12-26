# Runware: how we use it

**Capability:** text, and media (images for social designs, 3D models for products, and videos with their sound).
**Status:** text built 2026-12-14 (plan 08, step 2), with the balance and the daily bill check; Ollama is removed. The media adapter is built 2026-12-14 (plan 08, step 5; `docs/features/ai-media.md`), with its hold and charge; the team's pictures, product shots and 3D models, a logo redrawn and a store's pictures call it. Text was checked live by the owner (2026-12-14); media has not run against the live service. The adapters are tested against the shapes in the reference.

The generic API documentation is in this folder:

- `reference/models-api.md`: Runware's Models API documentation (task envelope, errors, rate limits,
  polling, webhooks, pricing).
- `refresh.mjs`: refreshes it from Runware.

The per-model OpenAPI documents (one for each of the 411 models, with the catalog) are in
`plans/providers/runware/openapi/` (git-ignored, with the plans), refreshed by the same script.
Each model's prices are in its `info["x-pricing"]`.

## What we use it for

- **Pictures:** images (`imageInference`) for social designs, product shots, a store's site and pages and a redrawn logo, from the brief, the colours and the photos (plan 08, section 7).
- **Product 3D models:** `3dInference`, always from a photo of the product the person sent, never from a description alone (decided 2026-12-23, `docs/features/team-roles.md`).

- **Text:** chat, the brief, the plan and copy, on Runware's text models (token-priced, cost returned per call). Accounting: plan 08, section 18.

- **Videos** (added 2026-12-25, `docs/features/videos.md`): a clip per scene (`videoInference`, from a first frame), joined by Runware's FFmpeg tool (`taskType: "tools"`), read from the addresses Runware gave the clips.
- **A video's sound** (added 2026-12-25, videos.md, Sound): music and a voiceover, each an `audioInference` task, mixed onto the joined video by the same FFmpeg tool. When the sound of a video is made again later, the video is first sent up (`mediaStorage`, upload) and deleted there after the mix.

None of the video or sound calls has run against the real provider.

## Where it sits

- Text: `apps/api/src/infra/providers/ai/adapters/runware-text.adapter.ts` (`textInference`, streamed; pictures in `inputs.images` as data URIs; prices, and whether a model reads pictures, from the public catalog and each model's schema).
- Account: `apps/api/src/infra/providers/ai-account/adapters/runware-account.adapter.ts` (`getDetails` for the balance, `getUsageActivity` for a day's bill by model).

- Media: `apps/api/src/infra/providers/media/adapters/runware-media.adapter.ts` (`imageInference`, `3dInference`, `videoInference`, `audioInference`, the FFmpeg tool and `mediaStorage`, one file a task; prices and what a model accepts from the public catalog and its schema). Config: `AI_MEDIA_PROVIDER` and the same `AI_PROVIDER_API_KEY`.

## How a media call works

1. The hold (`docs/features/ai-media.md`, Making and charging): the highest price the request can reach, from the model's price list.
2. The adapter sends `POST https://api.runware.ai/v1` with one task for one file: `includeCost: true`, `numberResults: 1`, `outputType: URL`, `ttl: 600` and `deliveryMethod: async`.
3. It polls `getResponse` with the same `taskUUID` (after 1, 2, 3, then every 5 seconds) until `success` or an error, for at most 5 minutes (a picture) or 20 (a 3D model, a clip), 10 for a join or a mix.
4. The file is downloaded at once, from an `https` address under `runware.ai` only. We do not keep Runware's URLs.
5. The returned `cost` is what is charged; when none is returned, the price that was held.

Why `async` and not `sync`: Runware keeps no record of a `sync` task whose connection dropped, so it can neither be read back with `getResponse` nor sent again without a second bill. An `async` task is found by its `taskUUID`, and sending the same UUID again is refused with `conflictTaskUUID` for images.

A `taskUUID` is created by us once per call. It is sent again only when Runware answered that it did not take the task (429, 5xx). When no answer came, the task is polled, and taken as lost if Runware does not know the id after 4 polls.

## Spoken messages

- **Writing a recording down** (`transcribe`): the recording is handed over with `mediaStorage`, then a `caption` task names it in `inputs.audio` with `settings.transcriptStyle: "clean"`, and it is deleted from the storage afterwards, also when the task fails. The language is left for the model to tell.
- **Models:** those the catalog lists as `audio-to-text` that are not chat models too. The one the reference shows to fit is in `RUNWARE_SOUND_MODELS.transcript` (Arabic and English, $0.00002975 a second on 2026-12-26). It is not a default: staff choose one in `/ai`.

## A video's sound

- **Music** (`generateMusic`): `audioInference` with the words (a mood and the fixed rules, `MUSIC_RULES`) and a length, the video's, brought inside what the model takes. It is always asked without voices: `settings.instrumental: true` where the model has that switch, else `settings.vocalLanguage: "unknown"`; no lyrics are ever sent. A model with neither is refused when staff choose it (`not_instrumental`).
- **Speech** (`generateSpeech`): `audioInference` with `speech.text`, `speech.voice` and the language in the model's own code (Egyptian Arabic as `ar-EG` where the model lists it, else `ar`), under `speech.language` or `settings.languageBoost`, whichever the model's schema has. A model's voices are read from its schema (an enum, or a list with descriptions) with the languages each is for; a voice named by language (`Arabic_…`, `English_…`) is offered for that one only.
- **The mix** (`mixVideo`, `mixFilter`): one FFmpeg task. Inputs: the video, the music (asked to repeat, `-stream_loop -1`, so a shorter piece covers the video) and the voice. The filter graph cuts the music to the video's length, brings it to a quarter of its level, presses it down while the voice speaks (`sidechaincompress`, the voice as its key), fades it out over the last 1.5 seconds, pads the voice to the video's length and adds the two (`amix`, neither turned down again). The picture is copied (`-c:v copy`), the sound is AAC at 192k, and the file starts fast (`+faststart`). The numbers are one constant, `MIX`.
- **Prices:** music by the piece or as measured per run, speech by the character (by the byte or the token for some models), the tool by GB-second. Read from each model's `x-pricing` like every media price.
- The adapter names the two models the reference shows to fit (`RUNWARE_SOUND_MODELS`: a music model that takes a length and can leave voices out, a speech model that lists Egyptian Arabic) as the ones to try first. They are not defaults: nothing uses one until staff choose it in `/ai`.

What the reference does not say (`plans/providers/runware/openapi/ffmpeg.json`, the audio models' files, `reference/models-api.md`): which filters the FFmpeg build has, the size an uploaded file may be and what storing it costs, whether music made may be used commercially, and how any voice sounds in Egyptian Arabic.

## What is put on a video

Added 2026-12-25 (docs/features/videos.md, What goes on a video), and run against the simulator only. The join's task may carry two more inputs, both pictures of ours handed to `mediaStorage` as a PNG data address for the length of the call and deleted after, also when the join fails:

- the logo's overlay, a see-through PNG of the video's size: `[j][n:v]overlay=0:0` over the joined clips;
- the end card, a still: an input with the options `-loop 1 -t <seconds>`, scaled like a clip and joined after them with `concat`.

`joinFilter` writes the graph; it uses only `scale`, `setsar`, `fps`, `concat` and `overlay`. One clip alone is sent to the tool only when something is put on it. The tool takes ten inputs: when the clips and the two pictures are more, the clips are joined first and the pictures put on that video in a second call, and both are charged. The reference names "overlays" among what the tool does and lists no filter and no rule for image inputs: everything in this section is to be tried live (the list is in videos.md, Before going live).

## Live checks owed (by hand, with a key)

Write each result here.

- A video with a logo and an end card: that `overlay` and `concat` are in the tool's FFmpeg, that a PNG from `mediaStorage` is read as an image input with its transparency, that `-loop 1 -t 3` on it gives 3 seconds, and what the call costs against the 2 cents held.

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
- A video end to end: a clip from a first frame, two clips joined, and the cost of each against its hold.
- A video's sound: one piece of instrumental music (that it has no voice), one voiceover in Egyptian Arabic and one in English, and the mix with each and with both: that every filter of `mixFilter` is in Runware's FFmpeg, how the levels sound on a phone, what the tool charges against the 2 cents held, and that a looped piece of music is not heard to restart.
- A video sent up for a change of sound (`mediaStorage`): the size taken, the cost, and that deleting it afterwards works.
- A spoken message: that a WAV from the browser is taken (a WebM with Opus was refused on 2026-12-26, `invalidMedia` or alike), how Egyptian Arabic is written, the cost against the hold, and that the recording is gone after its deletion.
- The music model's terms for commercial use, from Runware in writing.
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
| 429 and any 5xx answered to sending a task (`inferenceRateLimitExceeded`, `serviceOverloaded`, `unavailableProvider`, and `failedGeneration` or `timedOutTask` when they come as the answer to sending) | not taken: sent again after fixed waits of 1 and 4 seconds (the header's value is not read), 3 tries in all; text with a new task id each time, media with the same one |
| a task taken that then fails (an error in the text stream, or in a media task's `getResponse`), and a call that ran past our own wait | never sent again, since it may be billed: the action fails and the hold is given back |
| a content or input refusal (`rejectedContent` and the like) | the action fails with `ai_content_rejected`, `media_content_rejected` or `media_input_rejected`; not charged |
| other 400 request errors | our bug (`provider_invalid_request`): the action fails, not charged, and staff are alerted (`ai_call_refused`) |
| `invalidApiKey` (401, 403), balance too low (402) | the action fails and the balance is read at once: an empty balance closes the gate, a refused key alerts staff |

## Controls

- Flag `ai_media`, off by default. Off: no new designs or 3D models; running ones finish.
- Flag `ai_video`, off by default. Off: no new videos and no sound. The music model and the speech model are chosen by staff, none by default: "None" stops that part of a video's sound.
- The gate, built 2026-12-13 (`docs/features/ai-and-chat.md`, The gate): the global daily AI cap with an alert
  to staff, and the Runware balance read every hour (`accountManagement`, `getDetails`) with an alert when it is
  low, empty or unreadable. It needs `AI_PROVIDER_API_KEY` on the server and the cap set in the admin before any
  paid model is switched on.
- Admin (`/ai`): per kind, the model in use and its prices as last read, and the last 30 days: made, failed, made and not kept, credits and cost.
- Logs: `ai.media_made`, `ai.media_failed` and `ai.media_not_stored` with account, action, model, cost and credits. Prompts are never logged.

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
