# Social publishing

**Apps:** api, dashboard, admin
**Status:** built 2026-12-15, behind the flag `social_publishing` (off by default), and tested with the simulated provider only. Not yet run against the real provider (Notes).

## Purpose

A workspace connects its Facebook, Instagram, TikTok and LinkedIn accounts, and each post on the calendar goes out to its channel at its time. The person sees whether it went out, and why not when it did not.

## Decided

- **Behind a port** (`apps/api/src/infra/providers/social/`): Zernio first (`docs/providers/zernio/README.md`), Outstand planned after it, a simulator for local and tests. Decided 2026-12-15.
- **Our worker holds every post until its time** and hands it to the vendor to publish at once; the vendor's scheduler is never used. Decided 2026-12-15, after reading both vendors: Outstand refuses a time more than 30 days ahead, a moved or edited post would have to be sent again, and a change of vendor would leave posts queued at the old one.
- **Going live on social needs a paying plan that includes marketing** (decided 2026-12-20, plan 12; since 2026-12-21 it is the only thing marketing gates, [free-account.md](billing/free-account.md)). Connecting a channel is refused `feature_not_in_plan`, or `plan_required` with no plan (the free account, or a plan that ended). Posts are made and kept as drafts on the calendar with no plan, and the AI team works on every account. A post due while the account has no such plan is not sent: it fails with the reason `plan_required`, and a scheduled post shows `plan_required` first as what stands in its way; the calendar counts such posts above the month and gives the owner the way to the plans, and anyone else the words for who chooses (posts-and-calendar.md, 2026-12-25). Accounts and posts already there stay and can be read.
- **The four channels only**, as `POST_CHANNELS` already has them.
- **Staff numbers for posts come with this feature** (decided 2026-12-15), with the audit trail of who sent one again (`post.sent_again`, `post.retried`). Changing or removing a post is logged, not audited (posts-and-calendar.md, Admin monitoring and controls).

## Main flow

```mermaid
flowchart TD
    connect[The person connects a channel's account] --> ready[Posts for that channel are ready to go out]
    ready --> due{A post's time comes}
    due -- nothing stands in its way --> send[The worker sends its text and its picture or video]
    due -- something does --> held[Not sent, with the reason]
    send --> out{The channel answers}
    out -- published --> done[Published, with its link]
    out -- refused --> held
    held --> again[The person fixes it, then sends it again or moves it]
    again --> due
```

- **Connecting** opens the platform's own sign-in and comes back to Orvistra. Where one sign-in reaches several places (Facebook Pages, a LinkedIn profile and its company pages), the person picks one on our page.
- **One account per channel per workspace** (decided 2026-12-15): a post's channel says where it goes. Connecting a channel that has an account replaces it.
- **The connection being made is remembered by us**, by workspace and channel, for an hour (Redis): its id never travels through the browser, so nobody can finish a connection that another workspace started.
- **A post goes out with no further step** (decided 2026-12-15: no confirm step): the person approved it with its campaign, and moves or removes what they disagree with (posts-and-calendar.md). A post with no channel, or whose channel has no account, does not go out and says so on the calendar beforehand.
- **What stands in a post's way is shown before its time**, from one set of rules the publisher also uses (the table below).
- **The text sent** is the caption, then the call to action, then the hashtags with their # (`postText`). On Facebook and LinkedIn, while the workspace's store is public, it carries the store's tracked link ([tracked links](commerce/tracked-links.md)): an address of the store the text already has is made a tracked one; with none, the link is added before the hashtags. The publisher asks `PostLinks` for it, which commerce registers with at start (social never imports commerce).
- **Late posts:** the worker sends a post up to one hour late. Later than that it is `missed` and waits for the person. So when the flag is first turned on, every post whose time passed more than an hour before becomes `missed`.
- **The answer** comes by the vendor's signed webhook; a post still `publishing` after 3 minutes is asked about by the worker, every minute, until it has one.
- **Sending again** (`failed` or `missed`) sends at once, from the API, and answers the post as it stands after. It is a new send with a new key. Moving such a post to a time still to come schedules it again instead.

## What each channel accepts

From the platforms' rules as Zernio documents them (read 2026-12-15). These become one rules file; the app shows the problem on the post, the worker checks again.

| | Facebook | Instagram | TikTok | LinkedIn |
| --- | --- | --- | --- | --- |
| Account | a Page the person is admin or editor of; never a personal profile | Business or Creator; never a personal account | any; what it may do is read before each post | a personal profile, or a company page the person administers |
| Text, at most | 63,206 | 2,200 | description 4,000 (a title of 90 is the channel's own: we send one text and cut none; to confirm with a real key) | 3,000 |
| A picture | optional | required | required (a photo post) | optional |
| Picture file | JPEG, PNG; 4 MB | JPEG, PNG; 8 MB | JPEG, PNG, WebP; 20 MB | JPEG, PNG; 8 MB |
| Picture shape | any | between 4:5 and 1.91:1 | 9:16 advised | at least 552 × 276 |
| Posts a day | 250 | 100 | 15 photo posts | 50 |
| Its own rules | | | who may see it, and whether comments are allowed, must be chosen by the person, never defaulted; the person must agree to TikTok's terms for the post | the same text twice is refused, however old the first |

- **A post with a video is a video post** (built 2026-12-25, [videos.md](videos.md), In a post): the video goes out, and the post's picture, when it has one, is only the video's cover on the channels that show one (Instagram, Facebook, LinkedIn; none is sent to TikTok, where a cover is put into the video itself as its first frame for most accounts). So the video stands in a picture's place where a channel takes no post without one, and the picture's own shape stands in nothing's way; a cover that cannot be made to fit is left out.

| A video | Facebook | Instagram | TikTok | LinkedIn |
| --- | --- | --- | --- | --- |
| Goes out as | a feed video | a Reel (a single video always is one) | a video post | a video post |
| Length | 1 second to 240 minutes | 3 seconds to 15 minutes | 3 seconds to 10 minutes, and the account's own longest, asked when it is sent | 3 seconds to 10 minutes (a company page takes 30; the shorter is kept for both) |
| File, at most | 4 GB | 300 MB | 4 GB | 5 GB |
| Shape | any | 0.01:1 to 10:1, at most 1920 pixels across (Meta's own rule for a Reel; 9:16 advised) | any (9:16 advised) | 1:2.4 to 2.4:1, 256 × 144 to 4096 × 2304 |

Read 2026-12-25 from the provider's page for each platform (`docs.zernio.com/platforms/<platform>/media`) and, for a Reel's shape, Meta's reference (`developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media`). Our own videos are MP4 (H.264), 5 to 30 seconds, at most 200 MB, in three shapes (9:16, 1:1, 16:9): every channel takes each of them.

- A video outside its channel's rule is held before its time with `video_too_long` (also one too short), `video_too_large` or `video_shape`; a channel with no video rule would say `video_not_taken` (none of the four today). The person takes the video off in the post's window and the picture goes out (posts-and-calendar.md).
- A video the provider or the channel refuses when it is sent (it cannot read it; on TikTok it is longer than the account may post, or the audience the person chose is not one the account offers for a video) fails the post with `video_not_taken`: never sent to more people than were chosen.
- **A video whose file is gone falls back to the picture**: the post is sent as the picture post it would be without one (so `picture_needed` on Instagram and TikTok with no picture), and `social.post_video_gone` is logged. A deleted file takes the video off its posts at once (the database's own rule).
- The video is never held in memory: it goes from our storage to the provider's as a stream, with its length said first (`SocialVideo.open`), opened again for each try.
- **What the team made is said to be made by a model** to the channels the provider can tell, never in the post's own words (`madeByModel`, from the file's kind; a file the person uploaded is never said to be). A video: Instagram, Facebook, TikTok. A picture (since 2026-12-26): Instagram and Facebook; on Facebook the provider may only warn and show no label. Not TikTok, which rejects a photo post that says so on Business app accounts, so a made picture goes there unlabelled; LinkedIn has no field. A picture that is a video's cover changes nothing: the video's own counts. Why: Instagram is reported to require its label on realistic pictures made with AI since 2 December 2026, a real product on a made background included, and to stop recommending unlabelled ones (secondary sources; Meta's own page could not be read).
- On TikTok duets and stitches of a video are off, as nobody was asked.
- Our pictures are PNG. One over a channel's size, or of a type the channel does not take, is sent as JPEG at the best of three qualities that fits; when none fits the post is held with `picture_shape`.
- The Designer's `tall` shape (9:16) is outside Instagram's feed range: such a post is held with the reason until its picture is changed. The Designer is told so with every task (`PICTURE_NOTE`).
- TikTok's choices are made once, after its account is connected, on the channels page, and kept with it; they are sent with every post, so a TikTok post goes out on its own like the others (decided 2026-12-15). Nothing is chosen for the person: the form starts empty, the audiences offered are the ones TikTok says the account allows, and the person must tick their agreement. Until then TikTok posts are held with `choices_needed`.
- The posts-a-day limits are the channels' own: we do not count them. A channel that refuses for it answers `channel_limit`.
- What we check (`CHANNEL_RULES`, `blockerFor`), in this order: the channel, the account and its state, TikTok's choices, a blank left in brackets (`hasBlank`), the text's length in characters, then, for a post with a video, the video's length, size and shape (`videoBlocker`) and nothing of its picture; otherwise a picture where one is required, Instagram's range of shapes and LinkedIn's smallest size. The plan is checked before all of them (`plan_required`).

## States

```mermaid
stateDiagram-v2
    [*] --> scheduled
    scheduled --> publishing: its time comes
    publishing --> published
    publishing --> failed
    scheduled --> missed: its time passed
    failed --> scheduled: sent again, or moved
    missed --> scheduled: sent again, or moved
    published --> [*]
```

A failed or missed post carries one reason: `no_channel`, `no_account`, `choices_needed`, `reconnect_needed`, `text_too_long`, `fill_in_needed` (its words still hold a blank in brackets, such as "[link]": a post goes out as written, so it waits until a person fills it in or removes it; `hasBlank`), `picture_needed`, `picture_shape`, `video_too_long`, `video_too_large`, `video_shape`, `video_not_taken`, `duplicate`, `channel_refused`, `channel_limit`, `service_down`, `missed`, `plan_required` (the account has no paying plan that includes marketing; checked before each send). The app turns each into its text. A scheduled post is answered with what stands in its way now, under the same keys. A post that went out, or is going out, can no longer be changed or moved (`post_published`); it can still be removed from the calendar, which removes nothing on the channel.

## Data

- `SocialAccount`: workspace, channel, the vendor and its id for the account, the account's handle and name, state (`connected`, `reconnect_needed`), TikTok's choices, who connected it. One per workspace and channel. An account connected through another vendor than the one in use reads as `reconnect_needed`.
- `Post` gains: publish state, reason, when it went out, its link on the channel, the vendor's id for it, the send's number (`publishRound`: with the post's id, the key that keeps one send from posting twice), the tries of that send, when the try started, and when the next may start.
- Handles and names are personal data: never logged, never in an audit event. Retention: accounts go with their workspace (rule `social.accounts`); disconnecting removes the vendor's copy first, then the row.
- The vendor is given: the workspace's id, the post's text, and its picture or video. Never a person's name or email.

## Routes

**Pages**

| App | Path | Who can open it |
| --- | --- | --- |
| dashboard | `/w/{workspaceId}/channels` (`?connecting={channel}` on the way back from a sign-in) | members see; owner and admins connect and disconnect. In the side bar while the flags `agents` and `social_publishing` are both on; reachable while they are off, so an account can still be disconnected. A workspace the person cannot open sends them home |
| dashboard | `/w/{workspaceId}/social-messages` | anyone in the workspace, while `agents` is on (else a line says so). Marked "Soon": says what is coming, reads and sends nothing ([command-search.md](command-search.md), "Soon") |
| dashboard | `/w/{workspaceId}/calendar` | as before, with each post's state (posts-and-calendar.md) |
| dashboard | on both pages, one notice while the account may not go live on social (`usage.includesMarketing` false; `MarketingBanner`). The calendar shows it only while no post of the month waits for a plan: with some, their own count says it, with the same way to a plan (`BlockedPosts`, since 2026-12-26) | everyone; the owner is offered to choose or change the plan, anyone else to ask the owner (no plan) or told the owner chooses |
| admin | `/ai`, the section "Publishing to social channels" | staff admins |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/social/accounts` | `socialAccounts_list` | members; answered while the flag is off too, with `open: false` |
| `POST …/social/accounts/{channel}/connect` (answers the sign-in address) | `socialAccounts_connect` | owner, admin; the one call that asks `Entitlements.requireMarketing` (through `requireMarketingFor`) |
| `GET …/social/accounts/{channel}/connection` (where the connection stands; keeps the account once connected) | `socialAccounts_connection` | owner, admin |
| `POST …/social/accounts/{channel}/connection/choose` (the Page, profile or company page) | `socialAccounts_choose` | owner, admin |
| `DELETE …/social/accounts/{channel}` | `socialAccounts_disconnect` | owner, admin; works while the flag is off, and in a locked workspace |
| `GET …/social/accounts/tiktok/options`, `PUT …/social/accounts/tiktok/choices` | `socialAccounts_tiktokOptions`, `socialAccounts_setTiktokChoices` | owner, admin |
| `POST …/posts/{postId}/publish` (send a failed or missed post again, now) | `posts_publish` | members; refused `team_closed` while `agents` is off |
| `POST /v1/webhooks/social` | `webhooks_social` | the vendor, by signature; heard while the flag is off too |
| `GET /v1/admin/social`, `POST /v1/admin/social/posts/{postId}/retry` | `socialNumbers_get`, `socialNumbers_retry` | staff admins |

Refusals: `social_closed` (the flag is off, or no vendor is configured), `plan_required` and `feature_not_in_plan` (connecting with no plan, or with a plan that leaves marketing out), `social_unavailable` (the vendor did not answer; nothing changed), `social_no_connection` (no connection is waiting on the channel), `post_published`, `post_not_sendable`. The webhook answers `not_found` with no vendor configured and `unauthorized` to a wrong or old signature.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the channels | side bar, **Channels**; members | `socialAccounts_list` | the page's loader | each channel with its account, or what kind of account it needs. Failed: what happened and **Try again**. Flag off: a notice, and no way to connect |
| Connect a channel | **Connect**; owner, admins | `socialAccounts_connect`, then the channel's own sign-in, then `socialAccounts_connection` | the button is busy until the page leaves; back on the page, "Checking your sign-in" | "{channel} is connected" and the account in its row. Not finished: **Check again**. Failed or timed out: what happened and **Start again**. Refused (`plan_required`, `feature_not_in_plan`, `social_closed`, `social_unavailable`): the error's text above the list |
| Choose a Page or profile | the window that opens when a sign-in reaches several places | `socialAccounts_choose` | the chosen button is busy | the account in its row. A refusal shows in the window |
| Make TikTok's choices | TikTok's row, **Choose** (later **Change choices**) | `socialAccounts_tiktokOptions`, `socialAccounts_setTiktokChoices` | the window's loader, then **Save** is busy | the choices under the account. Nothing chosen, or not agreed: the error under its field |
| Connect again | a row marked **Connect again** | as connecting | as connecting | the account is connected again |
| Disconnect | **Disconnect**, then confirm; owner, admins | `socialAccounts_disconnect` | the button is busy | the row is empty again. A refusal shows in the window |
| See how a post went | the calendar: a mark on the post; its window says more | `posts_list` | as the calendar | published with its link; going out; not sent, with why; or what stands in its way before its time, with **Open channels** when it is settled there |
| Send a post again | the window of a failed or missed post, **Send it now**; members | `posts_publish` | the button is busy | the window shows what became of it. A refusal shows in the window |
| Staff: see the numbers | admin, **AI**; staff admins | `socialNumbers_get` | the section's loader | posts by state, reasons, accounts by channel, the posts that need someone. Failed: **Try again** |
| Staff: send a post again | **Send again** on a failed or missed post | `socialNumbers_retry` | the button is busy | the view as it stands after. A refusal shows above the table |

## Admin monitoring and controls

- **Flag** `social_publishing`, off by default, for the whole product (flags here have no per-account switch). Off: nothing is sent, connecting is closed, posts stay `scheduled` and the calendar names no problem. A post already handed to the vendor still gets its answer, and disconnecting still works. It is the kill switch.
- **Numbers:** posts by state, failed and missed posts by reason, posts `publishing` for more than 15 minutes, connected accounts by channel and how many need a reconnect, and whether a vendor is configured at all. Never a post's text or an account's handle.
- **Recovery:** staff send a failed or missed post again.
- **Audit:** `social_account.connected`, `social_account.disconnected`, `social_account.choices_set`, `post.sent_again` (a person), `post.retried` (staff). Ids, channels, states and reasons only.
- **Log:** `social.*` events (`social.events.ts`): connections, each post's outcome with its reason, a post whose video was gone (`social.post_video_gone`), the sweep's counts, webhooks received and refused.

## Failure handling

- One key per send, made of the post's id and the send's number, the same for every try of that send: a try whose answer was lost, or a job run twice, never posts twice. Sending again, or moving the post, is a new send with a new key.
- When the vendor cannot be reached the send is tried three times, 2 then 5 minutes apart; then `failed` with `service_down`. Our own key or plan refused by the vendor is `service_down` too: ours to fix, not the person's.
- A send whose answer never came (the worker stopped mid-call) is tried again after 10 minutes, with the same key.
- A webhook is checked by its signature on the raw body. Hearing one twice changes nothing: only a post still `publishing` takes an answer.
- A process holds no state: what is due is found from Postgres by the worker's minute sweep (queue `social.publish-posts`), and a post is taken by one sender only (its state goes from `scheduled` to `publishing` in one update).
- A locked workspace ([renewing-lines.md](billing/renewing-lines.md)): its posts are not sent and its channels are not read, by the sweep, a person or staff. A post whose time passes meanwhile becomes `missed` and is sent again by a person once the workspace is unlocked.

## Config

`SOCIAL_PROVIDER` (`zernio`, `simulated` or `disabled`; unset: the real vendor when `SOCIAL_PROVIDER_API_KEY` is set, else the simulator where simulations are on, else `disabled`), `SOCIAL_PROVIDER_API_KEY`, `SOCIAL_PROVIDER_WEBHOOK_SECRET` (required in production with a real vendor), `SOCIAL_PROVIDER_SIMULATION_ENABLED` (with `SIMULATIONS_ENABLED`). Tests are forced to the simulator in `setup-env.ts`.

The webhook is received at `{API}/v1/webhooks/social`. With the real vendor it is registered there for `post.published`, `post.failed`, `post.partial` and `account.disconnected` (and `analytics.synced`, for social-analytics.md), and its signing secret goes in `SOCIAL_PROVIDER_WEBHOOK_SECRET`. Publishing works without it, a few minutes slower: the worker asks.

## Release

Ships with `social_publishing` off. The worker must be running: it is what sends. Before the flag goes on for real workspaces: run the adapter against the real vendor (Notes), register the webhook, and decide the limit per workspace (Notes). To stop it, turn the flag off; nothing needs clean-up, and posts not yet sent stay scheduled.

## Notes

- **The simulator keeps no state**: every id it gives says what it stands for, so the API and the worker, two programs, agree. Its sign-in sends the person straight back. A post's text can carry a marker (`SIMULATED_SOCIAL_MARKERS`: `{sim:refuse}`, `{sim:slow}`, `{sim:down}`, `{sim:duplicate}`, `{sim:reconnect}`, and `{sim:no-video}` for a video the channel does not take) to see each outcome. A post's video is read to its end, as an upload would; its TikTok account may post a video of up to 600 seconds.
- **A workspace's time zone** (later-decisions.md) is not needed for this: every post already holds an instant.
- **No limit per workspace** is planned: the vendor is used for our own testing with two accounts (2026-12-15). Revisit before real workspaces connect.
- **Not yet run against the real service**: the adapter is tested against a fake built from the vendor's published API (docs/providers/zernio/README.md, To confirm).
- **Differences from the plan agreed 2026-12-15:** the flag is global only; a connection is read by channel, not by its id; TikTok's choices are a step after connecting, with the reason `choices_needed`; the staff view is a section of the admin's AI page, not a page of its own; `picture_refused` gave way to `picture_shape`, checked by us before sending.
- **Arabic copy** of the channels page and of the reasons needs native review, with the rest.

## Code map

<!-- code-map
start: apps/api/src/modules/core/social/domain/post-publisher.ts
files:
  apps/api/src/infra/providers/social/**
  apps/api/src/modules/core/social/**
  !apps/api/src/modules/core/social/domain/analytics*
  !apps/api/src/modules/customer/social/features/analytics/**
  !apps/api/src/modules/core/social/domain/channel-numbers.ts
  !apps/api/src/modules/core/social/domain/post-link*
  !apps/api/src/modules/core/social/domain/channel-audience.ts
  !apps/api/src/modules/core/social/domain/social-analytics.ts
  !apps/api/src/modules/core/social/jobs/social-analytics.processor.ts
  apps/api/src/modules/customer/social/**
  apps/api/src/modules/admin/social/**
  !apps/api/src/modules/admin/social/features/social-analytics/**
  apps/dashboard/src/modules/channels/**
  !apps/dashboard/src/modules/channels/features/channels/*store-links*
  apps/admin/src/modules/ai/features/social-publishing/**
  apps/admin/src/modules/ai/shared/social.service.ts
  apps/api/test/integration/social-publishing.int-spec.ts
  apps/api/test/integration/marketing-gate.int-spec.ts
  apps/dashboard/e2e/channels.spec.ts
uses:
  core/files: a post's picture, read and turned into a JPEG when its channel needs one
  core/flags: the flag social_publishing
  core/accounts: who is a member, and who is an owner or admin, of the workspace
  core/auth: the signed-in person who connects, disconnects or sends again
  core/entitlements: connecting and sending need a paying plan that includes marketing (`requireMarketing`, `marketingFor`)
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/social/domain/post-publisher.ts`. Sends each post to its channel at its time (docs/features/social-publishing.md).

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `social-publishing/social-publishing.tsx` | Social publishing, for staff (social-publishing.md): posts in each state, why posts did not go out, connected accounts by channel, and the failed, missed and stuck posts with a way to send one again. |
| `social-publishing/use-social-publishing.ts` | Social publishing for staff (social-publishing.md): reading the numbers and sending a post again. The retry answers the whole view, which is shown as saved. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `social.service.ts` | Social publishing (social-publishing.md): numbers, and the posts that need someone. Never a post's text or an account's handle. |

**`apps/api/src/infra/providers/social/`**

| File | What it is for |
| --- | --- |
| `social.port.ts` | The social capability (docs/features/social-publishing.md): connecting a workspace's social accounts and publishing a post to one of them; and reading how they do (docs/features/social-analytics.md): a channel's days, its posts with their numbers, its audience and a post's comments. |
| `social.registry.ts` | Builds the social provider `SOCIAL_PROVIDER` names. To add a provider: an adapter that passes the social contract tests, its name in SOCIAL_ADAPTER_NAMES, a case here and its settings in the env schema. |

**`apps/api/src/infra/providers/social/adapters/`**

| File | What it is for |
| --- | --- |
| `simulated-social.adapter.ts` | Pretend social provider for local work and tests: connects nothing and posts nowhere. It keeps no state: every ref says what it stands for, so the API and the worker, two programs, agree without sharing memory. |
| `standard-webhook.ts` | Returns the event id (`webhook-id`) when the request is signed with the secret and recent; throws otherwise. |
| `zernio.adapter.ts` | Zernio over its HTTP API, version 2 (docs/providers/zernio/README.md). The only file that talks to Zernio. |

**`apps/api/src/infra/providers/social/contract/`**

| File | What it is for |
| --- | --- |
| `social-webhook.contract.ts` | Every social adapter reads webhooks the same way (social-publishing.md, Failure handling). |
| `social.contract.ts` | Builds the adapter under test. |

**`apps/api/src/modules/admin/social/`**

| File | What it is for |
| --- | --- |
| `social.module.ts` | Staff's view of social publishing (docs/features/social-publishing.md): numbers, and sending a failed post again; and of social analytics (docs/features/social-analytics.md): numbers, and bringing a failed history in again. |

**`apps/api/src/modules/admin/social/features/`**

| File | What it is for |
| --- | --- |
| `social-numbers/social-numbers.controller.ts` | Social publishing, for staff (docs/features/social-publishing.md): numbers, and sending a failed post again. Never a post's text or an account's handle. |

**`apps/api/src/modules/core/social/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `retention.ts` | Days a channel's daily rows and audience readings are kept (docs/features/social-analytics.md, Data): 24 months. | `ChannelAudience`, `ChannelDay`, `ChannelPostDay` |
| `social.jobs.module.ts` | The processors of the publishing sweep and of the analytics sweep. Only the worker imports this. |  |
| `social.module.ts` | Public surface for other modules (they import only this file). |  |

**`apps/api/src/modules/core/social/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `channel-rules.ts` | What each channel accepts, and what stands in a post's way (docs/features/social-publishing.md, What each channel accepts). |  |
| `post-publisher.ts` | Sends each post to its channel at its time (docs/features/social-publishing.md). | `Post` |
| `publish-queue.ts` | One job, every minute: the publishing sweep (PostPublisher.sweep). |  |
| `social-accounts.ts` | A workspace's connected social accounts (docs/features/social-publishing.md): one per channel. | `ChannelAudience`, `ChannelDay`, `ChannelPost`, `ChannelReading`, `SocialAccount` |
| `social.dto.ts` | What the social routes take and answer (docs/features/social-publishing.md, Routes). |  |
| `social.events.ts` | Log event names for social publishing (backend-logging skill). Ids, channels, states and reasons only: never a handle, a name or a post's text. |  |

**`apps/api/src/modules/core/social/jobs/`**

| File | What it is for |
| --- | --- |
| `publish-posts.processor.ts` | Sends the posts whose time has come (docs/features/social-publishing.md). `sweep`, every minute, one at a time: what is due is read from Postgres, so a missed minute loses nothing. |

**`apps/api/src/modules/customer/social/`**

| File | What it is for |
| --- | --- |
| `social.module.ts` | Dashboard routes for a workspace's social accounts and its analytics, and the social provider's webhook. Sending a post again is with the posts (customer/team). |

**`apps/api/src/modules/customer/social/features/`**

| File | What it is for |
| --- | --- |
| `accounts/social-accounts.controller.ts` | A workspace's social accounts (docs/features/social-publishing.md): one per channel. Members see them; the owner and admins connect, choose and disconnect. |
| `social-webhook/social-webhook.controller.ts` | The social provider tells us what became of a post, when an account lost its sign-in (docs/features/social-publishing.md), and when it read an account's numbers again (docs/features/social-analytics.md). |

**`apps/dashboard/src/modules/channels/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the channels module. Other code imports only from here. |
| `messages.ts` | Channels module strings (`channels.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The channels page (social-publishing.md, Routes): a workspace's connected social accounts. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/channels/features/`**

| File | What it is for |
| --- | --- |
| `channels/channels.page.tsx` | A workspace's channels (social-publishing.md, Routes): one row per channel with the account connected to it, or a way to connect one. Members see; the owner and admins (`canManage`) connect, choose and disconnect. |
| `channels/choose-option.dialog.tsx` | One sign-in reached several places (social-publishing.md, Connecting): the person picks the Facebook Page, or the LinkedIn profile or company page, their posts go to. UI only. |
| `channels/tiktok-choices.dialog.tsx` | TikTok's choices (social-publishing.md, What each channel accepts): who may see the posts and whether people may comment, chosen by the person and never for them, with their agreement. |
| `channels/tiktok-choices.schema.ts` | The form rules of TikTok's choices. Mirrors the API's SetTiktokChoicesDto, which checks the audience against what the account allows: nothing is chosen for the person, and they must agree. |
| `channels/use-channels.ts` | A workspace's channels (social-publishing.md): its connected accounts, starting a connection (which leaves for the channel's sign-in), and disconnecting. No markup. |
| `social-messages/social-messages.page.tsx` | Reading and answering the messages people send on social (the owner's decision, 2026-12-26): not built yet. The page says what is coming and that nothing is read or sent today. |

**`apps/dashboard/src/modules/channels/shared/`**

| File | What it is for |
| --- | --- |
| `channels-queries.ts` | The cache key everything about a workspace's channels sits under. |
| `channels.service.ts` | API calls of the channels module (social-publishing.md). Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member, and who is an owner or admin, of the workspace | `CurrentMember`, `IN_USE_WORKSPACE`, `Membership`, `WhenLocked`, `WorkspaceAccess`, `assertWorkspaceInUse` |
| `core/auth` | the signed-in person who connects, disconnects or sends again | `AuthenticatedUser`, `CurrentUser` |
| `core/entitlements` | connecting and sending need a paying plan that includes marketing (`requireMarketing`, `marketingFor`) | `Entitlements` |
| `core/files` | a post's picture, read and turned into a JPEG when its channel needs one | `Files`, `VIDEO_KINDS`, `VIDEO_TYPE`, `asJpeg`, `madeByModel` |
| `core/flags` | the flag social_publishing | `FeatureFlags` |

**Tests**

- `apps/admin/src/modules/ai/features/social-publishing/social-publishing.test.tsx`
- `apps/api/src/infra/providers/social/adapters/simulated-social.adapter.spec.ts`
- `apps/api/src/infra/providers/social/adapters/zernio.adapter.spec.ts`
- `apps/api/src/modules/core/social/domain/channel-rules.spec.ts`
- `apps/api/test/integration/marketing-gate.int-spec.ts`
- `apps/api/test/integration/social-publishing.int-spec.ts`
- `apps/dashboard/e2e/channels.spec.ts`
- `apps/dashboard/src/modules/channels/features/channels/channels.page.test.tsx`
- `apps/dashboard/src/modules/channels/features/social-messages/social-messages.page.test.tsx`
<!-- /code-map -->
