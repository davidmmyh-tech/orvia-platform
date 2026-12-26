# Social analytics

**Apps:** api, dashboard, admin
**Status:** built (2026-12-16), every step of the build order: the port with its adapters, the tables, the worker's sweep, the routes with the generated client, the dashboard's pages in English and Arabic, and the staff's section. Tested with the simulated provider only; the Notes list what a real key must confirm.

## Purpose

A workspace sees how its social channels are doing: each channel, each post and each campaign, in numbers and charts, over the period the person chooses. The posts a channel had before it was connected are brought in too, so the history does not start empty.

## Decided

- **On the social port** (`apps/api/src/infra/providers/social/`), like publishing: the provider reads the channels, we keep what it answers. Nothing outside the adapter depends on how the provider counts.
- **We keep our own copy, one row per day** (the owner, 2026-12-16: "make sure we have snapshotting"). Every chart is drawn from our rows, never from a live call to the provider. So any period can be shown, a period can be compared with the one before it, a change of provider loses nothing, and a page opens without waiting for a channel.
- **Posts from before the connection are brought in when a channel is connected** (the owner, 2026-12-16), with their numbers as they stand.
- **A post's picture is shown from our storage only** (the owner, 2026-12-16), never from the provider's or the channel's address. The picture of a brought-in post is copied to our storage once.
- **No flag of its own** (the owner, 2026-12-16): it is on while `social_publishing` is on, and off with it.
- **90 days of history, at most 200 posts a channel** (the owner, 2026-12-16).
- **Brought-in pictures do not count against storage, and a disconnected channel's analytics are removed** (the owner, 2026-12-16).
- **The audience, video posts and comments are in the first version** (the owner, 2026-12-16), each as far as the channels give it (The audience, Video posts, Comments).
- **The API answers every number, rate and change** (CLAUDE.md, One source of truth): the app draws what it is given and works nothing out.

## Main flow

```mermaid
flowchart TD
    connect[A channel is connected] --> history[The worker brings in its past posts, their pictures and its past days]
    history --> ready[The channel has its history]
    ready --> sync{The provider says the numbers changed, or 6 hours passed}
    sync --> read[The worker reads the channel's days and its posts' numbers]
    read --> keep[Today's rows are written again; past days stay as they were]
    keep --> sync
    keep --> page[The person opens Analytics and chooses a period]
    page --> show[Numbers, charts and posts, from our rows]
```

- **Bringing in the history** is a job of the worker, started when a channel is connected (a channel connected before this was built is taken by the worker's sweep). The analytics page says it is under way, or failed with **Try again**; once it is done the notice goes. The channels page does not say where a history stands (not built yet).
- **How far back:** the last 90 days, at most 200 posts a channel, newest first, and the channel's own days for the same 90. A LinkedIn personal profile gives no list of its past posts (the provider says so): its history starts on the day it is connected.
- **What the past holds.** A brought-in post has its totals as they stand on the day it is brought in, not how they grew day by day: the channels do not give that for the past. The channel's own days (followers, reach, interactions by day) come for those 90 days, where the channel gives them. From the day of connection on, we have every day.
- **One sweep, every minute** (queue `social.analytics`, apart from publishing's so a long history never delays a post), takes what is due: at most 5 histories, 10 channels to read and 5 audiences. One account's failure stays on that account.
- **Keeping up.** The provider refreshes a post's numbers about every 90 minutes in its first week, then every one to three days, and tells us by webhook (`analytics.synced`). We read then. A channel not heard from for 6 hours is read anyway, by the worker's sweep.
- **A post we published** is matched to its numbers by the provider's id for it. A brought-in post belongs to no campaign.
- **Days are UTC**, as the provider's are, until a workspace has its own time zone (later-decisions.md).

## What is counted

Best practice is to judge by reach and by engagement rate, not by likes alone; to compare every number with the period before; and to compare a post with its channel's usual, not with another channel.

| Number | What it is | Not given by |
| --- | --- | --- |
| Followers, and their change | the channel's audience at the end of the period, and how many it gained or lost | |
| Reach | people who saw it | TikTok (to confirm) |
| Impressions | times it was shown | TikTok (to confirm) |
| Views | times a picture or video post was viewed | |
| Engagements | likes + comments + shares + saves | |
| Likes, comments, shares, saves | each on its own | saves: Facebook, LinkedIn (to confirm) |
| Link clicks | clicks on the post's link | Instagram, TikTok (to confirm) |
| Engagement rate | engagements ÷ reach (÷ impressions where a channel gives no reach, ÷ views where it gives neither), as a percentage | |
| Posts published | how many went out in the period | |
| Average watch time, completion rate | a video post: how long people watched, and the share who watched to the end | Instagram, LinkedIn (to confirm) |

- A number a channel does not give is `null`, shown as "not given by this channel", never as 0. A total across channels says which channels it leaves out.
- The rate's rule lives in one place (`analytics-numbers.ts`, with every other sum and comparison), and the answer says which base it used (`mixed` for a rate across channels that do not give the same one: each is divided by its own).
- A rate and a share are answered as a fraction (0.05 is 5%); the page writes the percentage.
- A period's reach is the sum of its days' reach, so a person seen on two days counts twice: the channels give no count of different people over a range.
- Which channel gives what is read from the provider's catalog when the adapter is first run for real (Notes); the table above is from its published API.

## The pages

One page, **Analytics**, with a period and a channel filter that every part follows.

- **Period:** Today, last 7, 14, 30 and 90 days, and a range of the person's own between any two days, up to 366 days at a time. Every number shows its change against the period of the same length just before.
- **Channel:** all, or one of the connected ones.
- The tab, the period and the channel are in the page's address, so a view can be shared and survives a reload.
- **Overview:**
  - the numbers above as tiles, each with its change;
  - followers over time (a line per channel);
  - reach and impressions by day;
  - engagements by day, stacked by kind (likes, comments, shares, saves);
  - engagement rate by day;
  - channels side by side (a table: followers, reach, engagements, rate, posts);
  - when posts do best: a grid of weekdays by hours, coloured by the average engagement rate of the posts published then (shown once the period holds at least 10 posts);
  - what kind of post does best (picture, video, carousel, text): average reach and rate per kind;
  - the 5 best posts of the period.
- **Today** has no days to draw: it shows today's numbers so far against yesterday's, and a line of the day's readings (one each time the numbers were read, at most one every 30 minutes).
- **Posts:** every post published in the period, ours and brought-in, with its picture, channel, day, campaign and numbers; sorted by any number; filtered by channel and campaign.
- **One post:** its picture and text, its comments (Comments, below), its link on the channel, its numbers, how it grew day by day since we started keeping it, and how it stands against its channel's average over the last 90 days (above or below, by how much).
- **Audience** (a tab): The audience, below. It shows one channel at a time, with its own field to choose it, starting from the page's channel.
- **Campaigns:** each campaign with its posts published of those planned, its reach, engagements and rate. **One campaign:** the same numbers by channel, by day, and its posts ranked. A campaign's numbers are the sum of its own posts.
- **On the calendar,** a published post's window shows its main numbers and a link to its page.
- **Charts** use shadcn's chart component (it brings Recharts), in `packages/ui` (`SeriesChart`), with the brand's tokens (`design` skill). A chart's series take the five chart colours, which are the identity's agent colours (owner, 2026-12-16). Every chart has a table of the same numbers for screen readers, and reads right to left in Arabic. The followers line does not start at 0, so a small change against a large total can be seen; every other chart does.

## The audience

Who follows a channel: by age, by gender, by country and by city, each as a share. Possible on Facebook, Instagram, TikTok and LinkedIn company pages; a LinkedIn personal profile gives none, and the tab says so.

- **Read once a week and kept**, one reading per channel and week, since an audience moves slowly and the channels give it live only (the provider keeps none). The tab shows the latest reading and when it was read; older readings stay, so a change over months can be shown later.
- **The channels' own limits are shown, not hidden:** Instagram gives no audience under 100 followers, and each channel names only its largest segments. A channel that gives nothing yet says why.
- These are shares of a crowd, never a person: no name or id is read.

## Video posts

Orvistra makes no video (later-decisions.md), but a channel has them, so a brought-in video is a post like any other.

- It is kept with its **cover picture**, copied to our storage like any picture. The video itself is never copied: the post's page links to it on the channel.
- Its numbers are the usual ones plus **views, average watch time and completion rate**, where the channel gives them. Its engagement rate follows the rule above.
- "What kind of post does best" counts video as its own kind.
- Not read: how many are still watching at each second.

## Comments

A post's page lists its comments: who wrote each (the name the channel shows), the text, when, its likes and its replies, newest first, with **Show more**.

- **Read from the channel when the page is opened, and not stored** (proposed 2026-12-16): a comment is another person's words and name, so we keep no copy to look after or delete. An answer is held for 10 minutes in the cache Redis, as the provider holds its own.
- **Reading only.** Answering, hiding and deleting a comment are not in this version (later-decisions.md).
- A commenter's picture is not shown (it would come from the channel's address): their initial stands in.
- The count of comments is a number like the others, kept by day; only the words are live.
- The provider allows 1,800 comment reads an hour for all of Orvistra: past it the list says to try again shortly, and the rest of the page stands.
- TikTok gives comments only for accounts connected through TikTok for Business (to confirm); a channel that gives none says so.
- A commenter's name and words are never logged.

## States

A channel's history, kept on its account:

```mermaid
stateDiagram-v2
    [*] --> waiting: the channel is connected
    waiting --> importing: the worker takes it
    importing --> ready
    importing --> failed: three tries, an hour apart
    failed --> waiting: Try again (owner, admin, staff)
    ready --> [*]
```

A channel whose account needs a reconnect keeps its history and stops gaining days; the page says so with **Open channels**.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/analytics` (`?period`, `?from&to`, `?channel`; tabs Overview, Posts, Audience, Campaigns) | members; in the side bar while the flags `agents` and `social_publishing` are both on | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| dashboard | `/w/{workspaceId}/analytics/posts/{channelPostId}` | members | the same |
| dashboard | `/w/{workspaceId}/analytics/campaigns/{campaignId}` | members | the same |
| admin | `/ai`, a section "Social analytics" under publishing's | staff admins | |

**API** (under `/v1/workspaces/{workspaceId}/analytics`)

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET …/overview?period` or `?from&to`, `&channel` | `analytics_overview` | members |
| `GET …/patterns?…&utcOffsetMinutes` (best times in the person's time, kinds of post) | `analytics_patterns` | members |
| `GET …/posts?…&campaignId&sort&order&cursor` | `analytics_posts` | members |
| `GET …/posts/{channelPostId}` | `analytics_post` | members |
| `GET …/own-posts/{postId}` (a post we published, by our own id: for the calendar) | `analytics_ownPost` | members |
| `GET …/posts/{channelPostId}/comments?cursor` | `analytics_comments` | members |
| `GET …/audience?channel` | `analytics_audience` | members |
| `GET …/campaigns?…` | `analytics_campaigns` | members |
| `GET …/campaigns/{campaignId}` | `analytics_campaign` | members |
| `POST …/refresh` (read the channels now; once every 15 minutes) | `analytics_refresh` | owner, admin |
| `POST …/channels/{channel}/import` (bring the history in again after a failure) | `analytics_import` | owner, admin |
| `GET /v1/admin/social/analytics`, `POST /v1/admin/social/analytics/accounts/{accountId}/import` | `socialAnalytics_get`, `socialAnalytics_import` | staff admins |

Every reading route takes the same period: a name (`today`, `7d`, `14d`, `30d`, `90d`; 30 days when none is given) or two days, and answers the days it counted and the days it compared them with, so the page never works a period out itself. A picture is read through the files route that exists (`files_content`). The webhook is publishing's (`webhooks_social`), which learns one more event. Asking for a history that did not fail changes nothing and is not an error. A channel that gives no comments is an answer (`not_given`), not a refusal. Refusals: `comments_unavailable` (the channel or the provider did not answer, or the hourly limit is reached), `social_closed` (the flag is off, or no provider), `analytics_range` (more than 366 days, or the end before the start), `analytics_refreshed_recently`, `not_found`.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the analytics | side bar, **Analytics**; members | `analytics_overview`, `analytics_patterns` | the page's loader | tiles, charts and best posts. No channel connected: what to do and **Open channels**. History still coming in: a notice, and what is there so far. Nothing in the period: says so, and offers a longer period. Failed: what happened and **Try again** |
| Change the period or the channel | the bar above the page | the same | the last answer stays, under a loader | the page for that period; kept in the address, so it can be shared and survives a reload |
| Choose a range | **Custom**, a calendar of two days | the same | the same | a range over 366 days is refused under the calendar |
| See the posts | **Posts** | `analytics_posts` | the tab's loader | the list; **Show more** at its end |
| Open a post | a row, or a best post | `analytics_post` | the page's loader | the post. Gone: not found, with a way back |
| Read a post's comments | the post's page | `analytics_comments` | a loader in the comments' place; the rest of the page is shown | the comments, **Show more** at their end. None: says so. Not given by this channel: says so. Failed: what happened and **Try again** |
| See the audience | **Audience**; a channel is chosen (the first connected one at the start) | `analytics_audience` | the tab's loader | age, gender, countries and cities as bars, with when they were read. Not read yet, too few followers, or not given by this channel: says which |
| See campaigns, open one | **Campaigns** | `analytics_campaigns`, `analytics_campaign` | the tab's loader | the campaigns; one with no published post says so |
| Refresh | **Refresh**; owner, admins | `analytics_refresh` | the button is busy | "Your numbers are being read" and when it can be asked again; the button stays off until then. Too soon (`analytics_refreshed_recently`): the error's text under the button |
| Bring the history in again | the notice of a failed history, **Try again**; owner, admins | `analytics_import` | the button is busy | the notice says it is under way |
| Staff: see the numbers | admin, **AI**; staff admins | `socialAnalytics_get` | the section's loader | below |
| Staff: bring an account's history in again | **Import again** on a failed account | `socialAnalytics_import` | the button is busy | the view as it stands after |

## Data

- `SocialAccount` gains: the history's state, its tries and when it started, ended and may be tried again; when its numbers were last read, when they are next due and how many reads failed in a row; when its audience was last read, what came of it (`given`, `empty`, `not_given`) and when it is next due.
- `ChannelPost`: a post as it stands on a channel. The workspace, the account, the channel, the provider's id for it, its link, when it was published, its text, its kind (picture, video, carousel, text), its picture's file, our `Post` when we published it (else none), its latest numbers, and when they were read. One per account and provider id.
- `ChannelPostDay`: a post's numbers at the end of one day. Written only for a day on which they changed.
- `ChannelDay`: one channel's day: followers at its end, what it received that day (reach, impressions, views, likes, comments, shares, saves, clicks), and posts published.
- `ChannelAudience`: one share of one channel's audience in one weekly reading: the kind (age, gender, country, city), the segment and its share.
- Comments are not stored.
- `ChannelReading`: the day's readings behind **Today**, one per read; removed after 8 days.
- **Pictures:** one picture per brought-in post (a video's cover), copied once, encoded again as WebP (which drops its metadata) and at most 1080 pixels on its longest side, with a thumbnail, as a workspace file of a new kind (`channel_picture`): never listed on the Files page, and nobody can save or delete it there. Its address is never stored: a picture not copied yet is asked for again with the next read. Not counted against the account's storage, since nobody chose to upload it; the 200 posts a channel bound it. A picture the channel no longer serves leaves the post without one. Our own posts keep the picture they have.
- **Retention:** everything here goes with its workspace. Daily rows and audience readings older than 24 months are removed. Disconnecting a channel removes its analytics and brought-in pictures (the data was read under that sign-in, and Meta's terms ask for it). The confirm window does not say so yet (not built: it speaks of the planned posts only). Connecting another account in a channel's place does the same, and starts the history over. Connecting the same account again brings the history in again, without the days in between.
- A post's text and an account's handle are never logged and never in an audit event. The provider is asked by account id only.

## Admin monitoring and controls

- **Flag:** `social_publishing`, shared with publishing; no flag of its own. Off: nothing is read or brought in, the page and its routes are closed, and what is stored stays. It is the kill switch for both, so analytics cannot be stopped alone without a deploy.
- **Numbers:** accounts by history state; connected accounts not read for more than 24 hours; reads that worked and failed, and pictures copied and left out, over today and yesterday (UTC days, from the daily counters); posts and daily rows stored; pictures stored and their bytes; the failed histories (at most 100), each with **Import again**. Never a post's text or a handle. The numbers are read with the flag off too; **Import again** is refused then (`social_closed`).
- **Audit:** `analytics.refreshed` and `analytics.import_requested` (a person), `analytics.import_retried` (staff). Ids, channels and states only.
- **Log:** `analytics.*` events: a history's start, end and counts; each read's counts; pictures copied and refused; the provider's refusals.

## Failure handling

- Every read is bounded: a timeout, pages of 100, at most 200 posts a history. The provider's limit (`429`) is a read that failed: the account is tried again in 15 minutes.
- A history is tried three times, an hour apart, then `failed`; a fetch of past posts the provider has not finished after 30 minutes is a failed try. It can be run twice safely: posts and days are written by their own keys. A channel whose history failed is still read from then on.
- A read that fails is tried again in 15 minutes, and counted on the account until one works.
- An account whose sign-in the channel no longer takes is marked `reconnect_needed` and left alone until it is connected again.
- A picture is fetched by the adapter with a size limit (10 MB), a timeout, no redirect followed, and only over HTTPS to a public address (the name is looked up and refused when it stands for a private one); its type is read from its content and it is re-encoded like any upload. One that fails leaves the post without a picture and is tried again with the next read, three times.
- The audience is read by the worker once a week per channel; a failed read is tried again the next day, and the last good reading stays shown. A kind of account the channel gives no audience for is asked again after 30 days, in case it changed kind.
- A webhook heard twice reads twice and writes the same rows.
- Past days are never rewritten by a later read, except the last 3 days, which the channels still correct.
- A process holds no state: what is due is found from Postgres by the worker's sweep (queue `social.analytics`).

## Build order

1. The port: reading a channel's days, its posts with their numbers, its past posts, its audience, a post's comments, a picture's bytes, and the new webhook event; in the simulator (numbers made from ids, so they repeat), the real adapter and the contract tests.
2. The data, the history job, the keeping-up job, the weekly audience job, pictures, retention.
3. The reading routes and their rules (rates, changes, best times), with Swagger and the generated client.
4. The dashboard: the chart component, the page, its tabs, the post and campaign pages, the calendar's numbers; English and Arabic.
5. The admin section, audit, logs, and the tests of each part.

## Notes

- **Not in this version:** answering, hiding or deleting comments, messages, a video's second-by-second retention, stories, when followers are online, paid posts, other brands' accounts, and exporting a report (later-decisions.md).
- **To confirm with a real key** (docs/providers/zernio/README.md): that analytics is in our plan and what it costs; the provider's budget for these reads; which numbers each of the four channels gives (its catalog); how far back each channel's days go; that brought-in posts carry a picture address for every channel, and a cover for a video; which channels give an audience and which segments; which give comments, and whether the comment limit is enough.
- **Arabic copy** needs native review, with the rest.

## Code map

<!-- code-map
start: apps/api/src/modules/customer/social/features/analytics/analytics.controller.ts
files:
  apps/api/src/modules/customer/social/features/analytics/**
  apps/api/src/modules/core/social/domain/analytics*
  apps/api/src/modules/core/social/domain/channel-numbers.ts
  apps/api/src/modules/core/social/domain/channel-audience.ts
  apps/api/src/modules/core/social/domain/social-analytics.ts
  apps/api/src/modules/core/social/jobs/social-analytics.processor.ts
  apps/api/src/modules/admin/social/features/social-analytics/**
  apps/dashboard/src/modules/analytics/**
  !apps/dashboard/src/modules/analytics/features/home/**
  apps/admin/src/modules/ai/features/social-analytics/**
  apps/admin/src/modules/ai/shared/social-analytics.service.ts
  packages/ui/src/components/app/series-chart.tsx
  apps/api/test/integration/social-analytics.int-spec.ts
  apps/api/test/integration/social-analytics-routes.int-spec.ts
  apps/dashboard/e2e/analytics.spec.ts
  apps/admin/e2e/social-analytics.spec.ts
uses:
  core/accounts: who may open the workspace
  core/auth: who is asking
  providers/social: the port a channel is read through
  core/files: a brought-in post's picture, stored as ours
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/customer/social/features/analytics/analytics.controller.ts`. How a workspace's channels, posts and campaigns do (docs/features/social-analytics.md). Members read; the owner and admins ask for a refresh or for a failed history again.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `social-analytics/social-analytics.tsx` | Social analytics, for staff (social-analytics.md): where the channels' histories stand, channels read late, the reads of the last two days, what is stored, and the failed histories with a way to bring one in again. |
| `social-analytics/use-social-analytics.ts` | Social analytics for staff (social-analytics.md): reading the numbers and bringing a failed history in again. The import answers the whole view, which is shown as saved. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `social-analytics.service.ts` | Social analytics (social-analytics.md): numbers, and the histories that failed. Never a post's text or an account's handle. |

**`apps/api/src/modules/admin/social/features/`**

| File | What it is for |
| --- | --- |
| `social-analytics/social-analytics.controller.ts` | Social analytics, for staff (docs/features/social-analytics.md): numbers, and bringing a failed history in again. Never a post's text or an account's handle. |

**`apps/api/src/modules/core/social/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `analytics-numbers.ts` | How the numbers of social analytics are worked out from what was read (docs/features/social-analytics.md, What is counted): engagements, the engagement rate and its base, sums that keep "not given" apart from 0, the change against the period before, and what a period is. |  |
| `analytics-queue.ts` | One job, every minute: the analytics sweep (SocialAnalytics.sweep). |  |
| `analytics-requests.ts` | What a person may ask of the analytics sweep (docs/features/social-analytics.md, Actions): read the channels now, and bring a failed history in again. Each only marks the account; the worker's sweep does the work. | `SocialAccount` |
| `analytics-rules.ts` | The rules of social analytics that need no database and no clock of their own (docs/features/social-analytics.md): how far back a channel's past is brought in, how often its numbers are read, and what a day is. |  |
| `analytics-watch.dto.ts` | What staff are answered about social analytics (docs/features/social-analytics.md, Admin monitoring and controls). Counts, ids, channels and states only. |  |
| `analytics-watch.ts` | Social analytics as staff see it (docs/features/social-analytics.md, Admin monitoring and controls): where the histories stand, channels read late, the last two days' reads, what is stored, and the histories that failed. |  |
| `analytics.events.ts` | Log event names for social analytics (backend-logging skill). Ids, channels, states and counts only: never a post's text, a handle, a comment or a picture's address. |  |
| `channel-audience.ts` | Reads who follows a channel, once a week, and keeps each reading (docs/features/social-analytics.md, The audience): the channels give it live only. Shares of a crowd, never a person. | `ChannelAudience`, `SocialAccount` |
| `channel-numbers.ts` | Reads one channel's days and posts from the provider and keeps them (docs/features/social-analytics.md, Main flow): the same code brings a history in and keeps it up, so a read run twice writes the same rows. | `ChannelDay`, `ChannelPost`, `ChannelPostDay`, `ChannelReading`, `SocialAccount` |
| `social-analytics.ts` | Keeps every connected channel's analytics (docs/features/social-analytics.md, Main flow and States). The worker's sweep finds what is due in Postgres: histories to bring in, channels to read, audiences to read. | `SocialAccount` |

**`apps/api/src/modules/core/social/jobs/`**

| File | What it is for |
| --- | --- |
| `social-analytics.processor.ts` | Keeps the channels' analytics (docs/features/social-analytics.md). `sweep`, every minute, one at a time: what is due is read from Postgres, so a missed minute loses nothing. |

**`apps/api/src/modules/customer/social/features/`**

| File | What it is for |
| --- | --- |
| `analytics/analytics-audience.service.ts` | Who follows a channel, from the latest weekly reading that held anything (docs/features/social-analytics.md, The audience). Shares of a crowd, never a person. |
| `analytics/analytics-campaigns.service.ts` | How campaigns do (docs/features/social-analytics.md, The pages): a campaign's numbers are the sum of its own posts that went out, as they stand now. |
| `analytics/analytics-overview.service.ts` | The overview of a workspace's channels over a period, and what its posts have in common (docs/features/social-analytics.md, The pages). |
| `analytics/analytics-posts.service.ts` | The posts of a period and one post on its own (docs/features/social-analytics.md, The pages). |
| `analytics/analytics-scope.service.ts` | Reads what every analytics answer starts from (docs/features/social-analytics.md, Routes): whether analytics is open, the days asked for, and the workspace's channels. Refuses with `social_closed` and `analytics_range`. |
| `analytics/analytics.controller.ts` | How a workspace's channels, posts and campaigns do (docs/features/social-analytics.md). Members read; the owner and admins ask for a refresh or for a failed history again. |
| `analytics/analytics.dto.ts` | What the analytics routes take and answer (docs/features/social-analytics.md, Routes). Every number is worked out by the API; a number a channel does not give is null, never 0. |
| `analytics/post-comments.service.ts` | A post's comments, read from the channel when they are asked for (docs/features/social-analytics.md, Comments). No copy is kept: an answer is only held for ten minutes in the cache, which may lose it. |

**`apps/dashboard/src/modules/analytics/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the analytics module. Other code imports only from here. |
| `messages.ts` | Analytics module strings (`analytics.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The analytics pages (social-analytics.md, Routes). The tab, the period and the channel are in the address, so a view can be shared and survives a reload. |

**`apps/dashboard/src/modules/analytics/features/`**

| File | What it is for |
| --- | --- |
| `analytics/analytics.page.tsx` | The analytics page (social-analytics.md, The pages): a period and a channel that every part follows, kept in the address (`search`, changed through `onSearch`), and four tabs. |
| `analytics/audience.tsx` | The Audience tab (social-analytics.md, The audience): who follows one channel, from its latest weekly reading, by age, gender, country and city, each as a share. A channel with nothing to show says which reason it is. |
| `analytics/campaigns.tsx` | The Campaigns tab (social-analytics.md, The pages): each campaign that has posts, with how many went out in the period and the sum of their numbers. A campaign opens its own page. |
| `analytics/overview.tsx` | The Overview tab (social-analytics.md, The pages): the period's numbers as tiles, how they moved by day (or through today, when the period is one day), the channels side by side, when and what kind of post does best, and the best posts. |
| `analytics/posts.tsx` | The Posts tab (social-analytics.md, The pages): every post published in the period, ours and those made elsewhere, sorted by any number and narrowed to a campaign; more are read with Show more. UI only; see usePosts. |
| `analytics/use-analytics.ts` | The analytics page's data (social-analytics.md, Actions): the overview every part of the page reads its channels from, asking for a refresh, and asking for a failed history again. |
| `campaign/campaign.page.tsx` | One campaign (social-analytics.md, The pages), over all its time: the sum of its published posts' numbers, the same by channel and by day, and its posts ranked. One with no published post says so. |
| `post/comments.tsx` | A post's comments (social-analytics.md, Comments): read from the channel when the page opens, newest first, to read only. |
| `post/post.page.tsx` | One post (social-analytics.md, The pages): its picture from our storage, its words, its link on the channel, its numbers against its channel's usual, how they grew, and its comments. |
| `post/use-post.ts` | One post's page (social-analytics.md, The pages): the post, and its comments on their own, so a channel that does not answer leaves the rest of the page standing. No markup. |

**`apps/dashboard/src/modules/analytics/shared/`**

| File | What it is for |
| --- | --- |
| `analytics-fixtures.ts` | Answers of the analytics routes for the page tests, typed on the generated client so a changed shape fails here first. Nothing in them is real. |
| `analytics-queries.ts` | The cache key everything about a workspace's analytics sits under. |
| `analytics-search.ts` | What the analytics page keeps in its address (social-analytics.md, Routes), so a view can be shared and survives a reload: the tab, the period or the two days, and the channel. Pure. |
| `analytics.service.ts` | API calls of the analytics module (social-analytics.md, Routes). Hooks and queries call these, never `api` directly. |
| `parts.tsx` | Small pieces every analytics screen uses. UI only. |
| `post-line.tsx` | A post in a short list: its picture, its first words, where and when it went out, and its rate. It opens the post's page. |
| `post-numbers.tsx` | How a post we published is doing, for the calendar's post window (social-analytics.md, The pages): its main numbers and a link to its page. |
| `series-chart.tsx` | The shared chart card with analytics' own words: what it says when empty, and for a number a channel does not give. |
| `tile-card.tsx` | One number of the period, with how far it moved from the period before and which channels it leaves out (the Overview tab, the home). |
| `use-analytics-format.ts` | How analytics writes its numbers and days, in the page's language. The API answers a rate or a share as a fraction (0.05) and a day as a UTC day: this turns them into text, and works nothing else out. |

**`packages/ui/src/components/app/`**

| File | What it is for |
| --- | --- |
| `series-chart.tsx` | One chart in a card: lines, or bars stacked on each other, over the points given (days, or times). Under it, for screen readers, a table of the same numbers; the drawing itself is hidden from them. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who may open the workspace | `CurrentMember`, `IN_USE_WORKSPACE`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who is asking | `AuthenticatedUser`, `CurrentUser` |
| `core/files` | a brought-in post's picture, stored as ours | `Files` |
| `providers/social` | the port a channel is read through | `SOCIAL_AUDIENCE_KINDS`, `SOCIAL_CHANNELS`, `SOCIAL_METRICS`, `SOCIAL_POST_KINDS`, `SOCIAL_PROVIDER`, `SocialAccountDay`, `SocialAudienceSegment`, `SocialChannel`, `SocialChannelPost`, `SocialComment`, `SocialDay`, `SocialErrorCode`, `SocialMetrics`, `SocialProvider`, `SocialSlot` |

**Tests**

- `apps/admin/e2e/social-analytics.spec.ts`
- `apps/admin/src/modules/ai/features/social-analytics/social-analytics.test.tsx`
- `apps/api/src/modules/core/social/domain/analytics-numbers.spec.ts`
- `apps/api/src/modules/core/social/domain/analytics-rules.spec.ts`
- `apps/api/test/integration/social-analytics-routes.int-spec.ts`
- `apps/api/test/integration/social-analytics.int-spec.ts`
- `apps/dashboard/e2e/analytics.spec.ts`
- `apps/dashboard/src/modules/analytics/features/analytics/analytics.page.test.tsx`
- `apps/dashboard/src/modules/analytics/features/campaign/campaign.page.test.tsx`
- `apps/dashboard/src/modules/analytics/features/post/post.page.test.tsx`
- `apps/dashboard/src/modules/analytics/shared/analytics-search.test.ts`
- `apps/dashboard/src/modules/analytics/shared/post-numbers.test.tsx`
<!-- /code-map -->
