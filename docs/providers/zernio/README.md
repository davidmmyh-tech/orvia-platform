# Zernio: how we use it

**Capability:** social (connecting a workspace's social accounts, publishing its posts to them, and reading how they do).
**Status:** adapter built 2026-12-15 (`apps/api/src/infra/providers/social/adapters/zernio.adapter.ts`), tested against a fake of the API; not yet run against the live service. First vendor of the `social` port; Outstand is planned to follow, so nothing outside the adapter may depend on how Zernio works (`docs/features/social-publishing.md`).

Its API, copied 2026-12-15, is in `plans/providers/zernio/` (git-ignored, with the plans; 8 MB and 16 MB):

- `openapi-v2.yaml`, from `https://zernio.com/openapi-v2.yaml`: API v2 (`https://api.zernio.com/v2`). **The one we build on.**
- `openapi.yaml`, from `https://zernio.com/openapi.yaml`: API v1 (`https://zernio.com/api/v1`). Kept for reference: Zernio's docs say v1 gets no new features and is supported until 2027-03-07.

The guides are at `https://docs.zernio.com` (per platform: `/platforms/facebook`, `/platforms/instagram`, `/platforms/tiktok`, `/platforms/linkedin`, each with `/media`).

## What we use

| For | Zernio | Notes |
| --- | --- | --- |
| A workspace's accounts kept together | a profile (`POST /profiles`), one per workspace, found again by `GET /profiles?externalId=` | named by the workspace's id, never by a person's or a brand's name |
| Connecting an account | `POST /connections` with our `redirectUrl`, then `GET /connections/{connectionId}`; `awaiting_selection` (a Facebook Page, a LinkedIn organization) is answered with `POST /connections/{connectionId}/complete` | the person sees only the platform's own sign-in; the choice is made on our page |
| Disconnecting | `DELETE /accounts/{accountId}` | |
| A post's picture | `POST /media/uploads`, the bytes sent by us in the one call up to 4 MB; a larger one is started there, put at the address Zernio answers (our key not sent), then confirmed with `POST /media/uploads/{id}/complete` | Zernio then serves it from its own storage to the platform. Our files stay private: no link to our storage is ever given out |
| A post's video (built 2026-12-25) | always the signed upload, whatever its size: `POST /media/uploads` with `filename`, `contentType: video/mp4` and `size`, the bytes put at `uploadUrl` as a stream with `Content-Type` and `Content-Length` (our key not sent), then `POST /media/uploads/{id}/complete`; `mediaItems: [{ type: "video", url }]` | never held in memory; each try opens the file again. A single video is a Reel on Instagram, a feed video on Facebook (no `contentType`), a video post on TikTok and LinkedIn: the media decides |
| A video's cover | the post's picture, uploaded as a picture: Instagram `platformOptions.thumbnailUrl`; Facebook and LinkedIn the media item's `thumbnail` (best effort there: the video still goes out without it) | none for TikTok: its `thumbnailUrl` is put into the video as its first frame on most accounts; TikTok keeps its default frame (`videoCoverTimestampMs`, 1 second) |
| A picture our team made | Instagram and Facebook `isAiGenerated: true` (built 2026-12-26); nothing for a file the person uploaded | TikTok: not said, on purpose. Its `videoMadeWithAi` covers photo posts too, but on Business app accounts a direct photo post with it is rejected, so a made picture goes to TikTok unlabelled. LinkedIn has no such field |
| What a video needs per platform | Instagram and Facebook `isAiGenerated: true`, TikTok `videoMadeWithAi: true`, for a video our team made; TikTok also `allowDuet: false`, `allowStitch: false` (a toggle left out is sent as allowed) with the choices a photo post carries | LinkedIn has no such field |
| What TikTok allows an account for a video | `GET /accounts/{accountId}/publishing-limits?mediaType=video` before each video post: `postingLimits.maxVideoDurationSec` and `privacyLevels` | a video longer than that, or an audience the account does not offer for a video (a Business app account offers only `PUBLIC_TO_EVERYONE`), is refused by us before anything is uploaded (`social_video_refused`) |
| A video Zernio refuses | `400 media_empty_or_corrupt`, `payload_too_large` (also 413) on the upload, its confirmation or the post | read as `social_video_refused`: the post fails with `video_not_taken`, not as a refused text |
| Publishing | `POST /posts`, published at once, with an `Idempotency-Key` | **Never its scheduler** (decided 2026-12-15): our worker holds a post until its time |
| What became of a post | webhooks (`post.published`, `post.failed`, `post.partial`, `account.disconnected`), and `GET /posts/{postId}` when one does not arrive | signed with HMAC-SHA256 over the raw body; delivered at least once; hearing one twice changes nothing, since only a post still going out takes an answer |
| A channel's past posts (`docs/features/social-analytics.md`) | `POST /accounts/{accountId}/external-posts/syncs`, then `GET /jobs/{jobId}` | a LinkedIn personal profile has no list: Zernio asks for one post's address, which we read as "not given" |
| Posts and their numbers | `GET /metrics/posts` by `accountId` and days with `include=post`, or by `postId` for the ones we published | what Zernio stored; an ad is left out. Engagement and its rate are worked out by us, not read |
| A channel's days | `GET /metrics/accounts`, `granularity=day`, `attribution=received` | at most 92 days a call |
| A channel's audience | `GET /metrics/insights`, `groupBy=demographic`, `breakdown=age,gender,country,city` | read live from the channel; counts and percentages become shares |
| A post's comments | `GET /comments`, `view=summary` | read live; 1,800 calls an hour for all of Orvistra; no writers' pictures |
| A past post's picture | the address `GET /metrics/posts` gives (`thumbnailUrl`), fetched once by the adapter | the channel's own server, not Zernio: HTTPS only, never a private address, no redirect, our key not sent, 10 MB at most |
| Numbers read again | the webhook `analytics.synced` | registered with the others |
| What TikTok allows an account | `GET /accounts/{accountId}/publishing-limits` | read when the account is connected, for the person's choice of who sees its posts |

Not used: its scheduler and queues, approvals, answering or hiding comments, messages, ads, its own engagement and authenticity scores, and every platform but the four.

## To confirm with a real key, before building on it

- The v1 end date (docs: 2027-03-07) and that v2 covers everything in the table.
- What a connected account costs, and whether a workspace of ours needs a card on Zernio's side before a login opens (`402 payment_required` in the spec).
- That a v2 webhook is registered (`POST /webhooks`) at `{API}/v1/webhooks/social` for `post.published`, `post.failed`, `post.partial` and `account.disconnected`, with its secret in `SOCIAL_PROVIDER_WEBHOOK_SECRET`: v2 signs as Standard Webhooks, which is what the adapter checks. On a developer's machine the API needs a public tunnel for it; without one the worker asks instead.
- The error codes for an account that lost its sign-in (the adapter reads the ones v1 documents).
- Whether a TikTok photo post takes its text from `content` alone.
- For a picture our team made (2026-12-26, not tried): that Instagram shows its label with `isAiGenerated`. On Facebook the saved API says a photo post publishes with a warning and no label, while the live docs say the label is added by an edit right after publishing: the flag is sent either way, and which is true is to be seen on a real post. That a warning on a published post is not read as a failure. For TikTok, whether our accounts are Business app accounts: only there is `videoMadeWithAi` refused on a photo post, and the documented way is a draft disclosed in the app.
- For a video (read from the docs and the saved API 2026-12-25, not tried): that the signed address takes a body sent as a stream with its `Content-Length` (the guide shows the whole file in one PUT and does not say); the error code of a video a platform refuses after Zernio took the post (read as any failed post: `channel_refused`); whether `content` alone is a TikTok video's caption; how long a video post stays `processing` (the worker asks every minute after 3); that `isAiGenerated` and `videoMadeWithAi` are wanted for our videos (the owner's choice: one line each in the adapter); that Instagram takes a cover of another shape than the video; whether TikTok's privacy levels for a video differ from a photo's on our kind of account.
- For analytics: that it is in our plan, what it costs and its compute budget; which numbers each of the four channels gives (`GET /metrics/catalog`); the unit of `averageWatchTime` (read as seconds) and of `completionRate` (read as a percentage); the names in `mediaType`; that one call takes the four audience breakdowns for every channel, and what a channel with too few followers answers; the error code for a list of past posts a channel does not give; that `GET /comments` takes the channel's post id for a post made elsewhere, and which TikTok accounts give comments; that `analytics.synced` is among the webhook's events.
