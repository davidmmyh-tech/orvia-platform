# Posts and calendar

**Apps:** api, dashboard
**Status:** built 2026-12-15, behind `agents`: storing a campaign's posts on the Social manager's schedule, the calendar, changing and moving a post. Sending each post to its channel is built too, in social-publishing.md (behind its own flag, `social_publishing`); the calendar shows how that went. Not built: staff numbers of stored posts and an audit trail of changes (Admin monitoring and controls).

## Purpose

Once a campaign is created, its posts are kept as posts: one text for one channel, with its picture, on the day the Social manager planned. The calendar shows a workspace's posts by day, so the person sees what goes out when and what still has no date.

## Main flow

```mermaid
flowchart TD
    approve[The last task of a campaign is approved] --> created[The campaign is created]
    created --> store[Each approved Social manager draft is split into its posts]
    store --> month[Each post stands on its day in the calendar]
    month --> open[The person opens a post] --> day[changes its text, or moves its day and time] --> month
```

- **A post is stored when its campaign is created** (decided 2026-12-15): every task approved, cancelled ones aside. It happens once per campaign (`CampaignPlan.postsStoredAt`), so a post a person removed does not come back.
- **A post is kept in its parts** (decided 2026-12-15), so the publisher sends it to its channel without reading it again: the channel, the caption, the call to action, the hashtags (without their #), the picture and when it goes out. How the parts are joined for a channel is the publisher's job (social-publishing.md).
- **The posts come from the Social manager's approved drafts.** The Social manager is told to write each post as a block in one shape (`POSTS_NOTE`): a heading line `### Post: <channel> | <day> | <HH:MM>`, whose day is a date (`2027-01-14`), `now`, or `day <n>` of the campaign, then `**Caption:**`, `**Call to action:**` and `**Hashtags:**`. `splitPosts` reads each block into its parts and leaves out what comes before the first one (notes to the person) and what stands under any other heading (a week's title, next steps). Only the Social manager's drafts become posts (decided 2026-12-24: the team has no Copywriter). A draft with no heading is one post. A post with no caption is dropped. At most 30 posts from one draft.
- **A post holds no blank** (decided 2026-12-24, after posts were stored ending in "[link to online store]"): the Social manager is told a post goes out exactly as written, so never a placeholder or a bracket in one, a link only when the brief says where to send people, and otherwise a call to action that needs none. One that still holds a blank is not sent: it waits with the reason `fill_in_needed` (social-publishing.md).
- **What a model writes its own way is still read** (seen in real drafts, 2026-12-15): a heading like `### POST 2: A title`; a time like `6 PM`; `**Platform:**`, `**Day:**` and `**Time:**` lines, which fill what the heading left out; a block with no labels, which is all caption, with the hashtags at its end taken off as hashtags. Any other bold label inside a labelled post (a picture's description, a note) is left out with what is under it. `**Date:**` is read like `**Day:**`. A weekday name or a time left as a blank is not a day or a time.
- **A post's channel** is one of the brief's channels, kept as an enum by the database, or none when the draft did not say; the person chooses it in the post's window.
- **A post's picture** is its own: the picture, in the set of the Designer task that waited for the Social manager's task (or that it waited for), that names the post (plan-and-tasks.md, The Designer's pictures). It is a workspace file, and a picture a post uses is kept (decided 2026-12-24, the owner): when the campaign's posts are stored, each picture one of them uses is saved to the workspace's files (`Posts.keepUsed`, `Files.keepAmong`), so it is no longer deleted within days and counts in the account's storage. A picture of the set that no post uses stays temporary. Where storage refuses it (`storage_full`, or `plan_required` on an account with no plan whose base storage is full), the posts are stored all the same and the picture stays temporary, for a person to save on the Files page (`post.picture_not_kept`).
- **A post's video** (built 2026-12-25, [videos.md](videos.md), In a post) is the Videographer's, of the same campaign. Which video: the approved Videographer's task of the same chain of work (`videoTaskFor`): the one that waits for the Social manager's task, or for the Designer's task that serves it (the same pairing as a post's picture). A video tied to no Social manager's task (one made of the person's own photos, waiting for nothing) serves every post of the campaign. Which posts get it by themselves (`getsVideo`): **every post of a video-first channel (`VIDEO_FIRST_CHANNELS`: Instagram and TikTok), and on any other channel only a post that has no picture**, so it does not go out as words alone. A post with no channel gets none. A post with a video goes out as a video, and its picture is the cover (social-publishing.md). The video is kept like a picture a post uses (`keepUsed`).
- **A video approved after the posts were stored** is put on them then (`Posts.attachVideo`, called when the campaign's video task is approved): on the same posts, among those that can still be changed. A post that went out, or is going out, is never changed; and a post whose video a person took off gets it again only then, when a video is newly approved.
- **The person takes the video off a post** in its window, and the picture goes out; while the campaign has a video for the post it can be put back (`posts_save` with `video`). No other file can be picked in this stage.
- **Campaigns created before posts existed** get theirs from the worker's sweep (`Posts.catchUp`, every minute, while `agents` is on), which also covers a storing that was missed.
- **The Social manager sets the schedule, and it is used as given** (decided 2026-12-15: no step for the person, no button, no list of posts waiting for a date). Its time is the time of day (9:00 with none).
- **A day the person named is the day used** (plan 18, stage 1, agreed with the owner). "Today", "Thursday" or "the 5th" said in the chat goes into the task as a date and comes back in the heading as one, up to a year ahead (`SCHEDULE_DATE_DAYS_MAX`); a post wanted at once is `now` and goes out on approval. A date that has passed by the time it is approved stays as given: nobody's plan is moved without a word, and the calendar and the approval say the post is late (`missed`).
- **Otherwise the day is counted**: `day <n>` of the campaign, up to 90, day 1 being the day after the last approval. The clock is the business's own (Egypt's, its clock changes included), unless the person approving is on another, whose offset the app sends (`postsZone`). The worker uses the business's.
- **Every post has a day.** One the Social manager gave no day goes on the day after the post before it in its draft (day 1 for the first): `plannedInstants`.
- **The person moves what they disagree with:** `scheduledAt` is the plan, theirs to change, never to empty. While publishing is on, the post goes out to its channel at that time (social-publishing.md), on an account whose plan includes marketing; with no such plan the post stays a draft on the calendar and says `plan_required`. While publishing is off, Orvistra posts nothing and the calendar is the plan.
- **The Social manager's drafts may be 4,000 tokens long**, so a month of posts is not cut short.

## How posts are written

Asked for by the owner: the Social manager was told the shape of a post, its day and its links, and nothing of how to write one.

- **One text for every post** (`POST_CRAFT` in `post-kinds.ts`, part of `POSTS_NOTE`): one idea for one person, a first line that stands alone, one concrete detail over three adjectives, one small call to action, what differs between Instagram, Facebook, TikTok and LinkedIn, spoken Egyptian Arabic, no phrase that gives machine writing away, and nothing untrue (no invented customer, review, shortage or deadline). The brief's voice stands over all of it.
- **Eleven kinds of post** (`POST_KINDS`): a hint, something new, one detail of a product, a moment of the customer's day, a tip, a worry answered, help choosing, how it is made, a question, the offer, a last reminder. Each says what the post does and what it opens with.
- **A campaign's mix** (`mix`, beside `posts` in a social task's brief) is chosen by the Team chat or the person: `steady`, `launch`, `sale`, `season` or `hello`. The Social manager is told the kind of each post, in order (`kindsOf`, worked out by code from the mix and the number: the most needed first when posts are few, never two of a kind in a row, offers never most of five posts or more). With none, it varies them itself.
- **What stands over the mix:** what the task says of a post. Versions of one post for several channels are one kind. A kind whose facts are missing (no offer, no end date) is written as another and said in a note, never made up.
- **Nothing checks the words.** The number of posts is counted; whether a caption keeps to its kind is for the person who reviews it.
- **Where the method comes from:** public skills were read and only their method was taken: openings made of something specific, a mix of kinds, the list of tells of machine writing ([marketingskills](https://github.com/coreyhaines31/marketingskills), [social-media-skills](https://github.com/charlie947/social-media-skills), both MIT). Left out: clickbait and invented personal stories, rules of thumb about what a channel's feed rewards, and forms for channels we do not post to. The words, and all of the Arabic, are ours.
- **What was checked on the web** (where a rule has no source here, it is our judgment):
  - Instagram takes at most 5 hashtags on a post ([Social Media Today, 2025-12-18](https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/), quoting Instagram). Its [publishing reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) still says 30, so a person's own post with more is not refused; of what the Social manager writes for Instagram, the first 5 are kept (`INSTAGRAM_HASHTAGS_MAX`).
  - Facts over entertainment: in a survey of 1,300 social media users in Egypt, how informative an ad was had a significant effect on how well it worked, and how entertaining it was had none directly ([Abo El-Naga and others, 2022](https://zenodo.org/records/6579983); the abstract was read).
  - Price and quality first: Egyptians choose a brand by prices and promotions (56%) and quality (53%), before referrals (29%) ([Ipsos, January 2025](https://www.ipsos.com/sites/default/files/ct/news/documents/2025-01/Spotlight%20Egypt%20-%20Shopper%20Behaviour%20%26amp%3B%20Attitudes.pdf)).
  - The worries a post answers: fakes, sizes, refused returns, late or failed delivery ([Egyptian Streets, 2026-06-24](https://egyptianstreets.com/2026/06/24/the-rise-of-online-shopping-how-e-commerce-became-one-of-egypts-fastest-growing-industries/)).
  - The first line under 120 characters: guides put LinkedIn's cut at about 140, none of them LinkedIn's own.
  - Not found: a study of Egyptian Arabic against formal Arabic in social media ads, or numbers for hashtags on Facebook, TikTok and LinkedIn. Those rules, the list of phrases never used and the order of each mix are our judgment.
- Not tried on a real model: how natural the Egyptian Arabic comes out is to be read by a person.

## The calendar

- **A month at a time**, as whole weeks; the week starts on Saturday in Arabic and on Monday otherwise. On a narrow page the month is a list of its days that have posts.
- **A post on its day** shows only its channel and time (decided 2026-12-15), with a small mark when it goes out as a video, and its border says how its way out stands (decided 2026-12-16): red not sent or missed, yellow something stands in its way, green published, none while it waits or is going out. A tooltip says why, and the state is also read out as a word. Everything else is in its window.
- **Posts that will not go out are said above the month** (2026-12-25, plan 17 stage 2; `BlockedPosts`): a notice counts the scheduled posts of the month shown that the API gives a reason for (`publish.reason`), by where each kind is settled, with the way there: waiting for a plan that includes marketing (the owner gets the plans; with no plan anyone else can ask the owner, otherwise is told who chooses: `PlanWay`, the rule the marketing notice uses), waiting for their channel (**Open channels**), or needing a change to the post itself (opened one by one). Nothing when every post can go out. A post that waits for a plan says the same in its window, with the same way on.
- **On a narrow page the reason is written under the post** (the list a phone shows has no hover): a post that will not go out, or did not, says its sentence under itself; the wide grid keeps the tooltip.
- **A post's window says how its way out stands** (social-publishing.md, States), above its parts: published with its link; not sent, with why and **Send it now**; or what stands in its way before its time. A post that went out, or is going out, is shown and no longer changed.
- **Opening a post** shows its picture, its video (a small player with its poster that never starts by itself, its length, and **Post the picture instead** or, with no picture, **Take the video off**; once off, **Put the video back**), and its channel, caption, call to action, hashtags, day and time (on the person's own clock) to change. Removing asks once more; the draft it came from stays with its task.
- **A post is dragged to another day** on the month's grid (decided 2026-12-16). It keeps its time of day. It cannot go to a day before today, nor to today once that time has passed (`movedTo`); the days it cannot go to fade while it is dragged. A post that went out, or is going out, stays. A failed or missed post dropped on a day is scheduled again for it (social-publishing.md). The narrow list and the keyboard move a post in its window.
- **Days are the person's own:** the app sends and reads instants, and turns them into days with the browser's clock.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/calendar` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place. While the account may not go live on social, a notice stands above the page (social-publishing.md, Routes) |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/posts?from&to` | `posts_list` | anyone who can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/posts/{postId}` | `posts_save` | the same |
| `DELETE /v1/workspaces/{workspaceId}/posts/{postId}` | `posts_remove` | the same |
| `POST /v1/workspaces/{workspaceId}/posts/{postId}/publish` | `posts_publish` | the same (social-publishing.md: send a failed or missed post again) |

`posts_list` takes at most 62 days (a month's page with its edges). A post answers its `video` (the file, its size and length; null for none, and once the file is gone) and `videoAvailable` (the campaign has a video for it). Refusals: `validation_failed` under `video` (`exists`: asked to put back a video the campaign does not have), `team_closed` (the flag `agents` is off), `post_published` (changing a post that went out, or is going out), `validation_failed`, `not_found`.

## Actions

```mermaid
flowchart LR
    page[/w/id/calendar] --> turn[Previous, Next, Today] --> page
    page --> post[a post] --> window[the post's window]
    window --> save[Save] --> page
    window --> remove[Remove, then confirm] --> page
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the calendar | side bar, **Calendar** (shown while `agents` is on); members | `posts_list` | the page's loader | the month with its posts, on the days the Social manager planned. None at all: what brings posts here (a campaign asked for in the Team chat) and **Ask in the Team chat**. Failed: what happened and **Try again** |
| Turn the month | **Previous month**, **Next month**, **Today** | `posts_list` | the last month stays, under a loader | that month |
| Change or move a post | a post, then its window; members | `posts_save` | **Save** is busy; the window cannot close | the window closes and the post stands on its day. Errors show under their fields. A post that went out, or is going out, is shown locked |
| Drag a post to another day | the month's grid (a wide page), a post; members | `posts_save` | the post stands on its new day at once | it stays there. Refused: it goes back, and a message over the month says why |
| Take a post's video off, or put it back | the post's window, **Post the picture instead** (**Take the video off** with no picture), **Put the video back**; members | `posts_save` with `video` and the post as it is stored | the button is busy; the window stays open, with what was typed | the window shows the post as it now goes out. Refused: what happened, under the video. A video the browser cannot play says so in the player's place |
| Remove a post | the post's window, **Remove**, then **Remove the post**; members | `posts_remove` | the button is busy | the window closes and the post is gone. A refusal shows in the window |
| Send a post again | the window of a failed or missed post, **Send it now**; members | `posts_publish` | the button is busy | social-publishing.md, Actions |

## Data

- `Post`: the workspace and campaign, the task it came from and its place in that draft (together unique), the channel (an enum), the caption, the call to action, the hashtags, the picture's file, the video's file (`video_file_id`; null for none and once a person took it off) and when it is planned (always set). Posts go with their campaign (rule `team.posts`); a task or file that is deleted leaves the post without it.
- A post's words are the team's writing edited by people: never logged.

## Admin monitoring and controls

- **Kill switch:** the flag `agents` (team-roles.md). Off: the calendar is hidden, its routes refuse and nothing new is stored; posts stay saved.
- **Log:** `posts.stored` (the campaign, how many, and how many with the video), `posts.video_attached`, `post.saved` (with `video` when it was taken off or put back), `post.removed`, `post.picture_not_kept` (a picture or a video); ids only.
- **Not built yet:** staff numbers (posts stored, by campaign and by day) and an audit trail of who changed a post (later-decisions.md).

## Release

Ships with `agents` off, with the team. The worker must be running for campaigns created earlier to get their posts. To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/posts.ts
files:
  apps/api/src/modules/core/team/domain/post*
  apps/api/src/modules/customer/team/features/posts/**
  apps/dashboard/src/modules/calendar/**
  !apps/dashboard/src/modules/calendar/features/home/**
  apps/dashboard/e2e/calendar.spec.ts
  apps/api/test/integration/post-videos.int-spec.ts
uses:
  core/brief: a post's channel is one of the brief's channels
  core/social: each post's way out, sending one again, and which channels take a video
  core/files: a picture and a video a post uses are kept, not deleted with the temporary files
  core/accounts: who is a member of the workspace
  core/auth: the signed-in person who saves or removes a post
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/posts.ts`. A campaign's posts (docs/features/posts-and-calendar.md): stored once the campaign is created, from the Social manager's approved drafts, in its parts and on the day it planned; a person changes and moves them on the calendar.

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `post-kinds.ts` | What a post is for, how it is written, and how a campaign's posts are mixed (docs/features/posts-and-calendar.md, How posts are written). |  |
| `post-rules.ts` | The rules of a campaign's posts (docs/features/posts-and-calendar.md): how the Social manager writes each post in a draft, how an approved draft is split into posts kept in their parts, and when each goes out. |  |
| `post.dto.ts` | What the posts routes take and answer (docs/features/posts-and-calendar.md, Routes). |  |
| `posts.ts` | A campaign's posts (docs/features/posts-and-calendar.md): stored once the campaign is created, from the Social manager's approved drafts, in its parts and on the day it planned; a person changes and moves them on the calendar. | `CampaignPlan`, `CampaignTask`, `Post` |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `posts/posts.controller.ts` | A workspace's posts and their calendar (docs/features/posts-and-calendar.md): reading a stretch of days, changing a post's text and date, removing one. Anyone who can open the workspace. |

**`apps/dashboard/src/modules/calendar/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the calendar module. Other code imports only from here. |
| `messages.ts` | Calendar module strings (`calendar.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The calendar (posts-and-calendar.md, Routes): a workspace's posts by day. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/calendar/features/`**

| File | What it is for |
| --- | --- |
| `calendar/blocked-posts.tsx` | The posts of the month shown that will not go out as they are, by where each is settled: a plan that includes marketing, the channels page, or the post itself. |
| `calendar/calendar-rules.ts` | The calendar's own arithmetic (posts-and-calendar.md, The calendar): the weeks a month's page shows, the days it asks the API for, and turning a post's instant into the day and time of the person's own clock and back. |
| `calendar/calendar.page.tsx` | A workspace's calendar (posts-and-calendar.md, The calendar): a month of its posts, on the days the Social manager planned. |
| `calendar/post-status.tsx` | A post's way out, in its window (social-publishing.md, States): published with its link; going out; not sent, with why and a way to send it again; or what stands in its way before its time. |
| `calendar/post-video.tsx` | A post's video, in its window (posts-and-calendar.md, A post's video): a small player with its poster that never starts by itself, how long it is, and the one choice a person has: send the picture in its place, or put the campaign's video back on. |
| `calendar/post.dialog.tsx` | One post in full (posts-and-calendar.md, The calendar): its picture, its video with the choice to send the picture in its place (PostVideo), its channel and its parts (caption, call to action, hashtags) to change, and the day and time it is planned for, to move it. |
| `calendar/post.schema.ts` | The form rules of a post. Mirrors the API's SavePostDto (POST_CAPTION_MAX, POST_CTA_MAX, POST_HASHTAGS_MAX in post-rules.ts), which checks again and tidies the hashtags. |
| `calendar/use-calendar.ts` | A month of a workspace's posts (posts-and-calendar.md): what is planned in the weeks shown. No markup. |

**`apps/dashboard/src/modules/calendar/shared/`**

| File | What it is for |
| --- | --- |
| `post-mark.ts` | How a post's way out stands, for its chip on the calendar: the border's colour, a word for it (read out, since a colour alone says nothing to a screen reader) and the sentence of its tooltip. |
| `posts-queries.ts` | The cache key every read of a workspace's posts sits under: a saved or removed post refreshes them all. |
| `posts.service.ts` | API calls of the calendar module (posts-and-calendar.md). Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | the signed-in person who saves or removes a post | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | a post's channel is one of the brief's channels | `BriefChannel` |
| `core/files` | a picture and a video a post uses are kept, not deleted with the temporary files | `Files`, `VIDEO_KINDS` |
| `core/social` | each post's way out, sending one again, and which channels take a video | `PostPublishDto`, `PostPublisher`, `PublishReason`, `takesVideo` |

**Tests**

- `apps/api/src/modules/core/team/domain/post-kinds.spec.ts`
- `apps/api/src/modules/core/team/domain/post-rules.spec.ts`
- `apps/api/test/integration/post-videos.int-spec.ts`
- `apps/dashboard/e2e/calendar.spec.ts`
- `apps/dashboard/src/modules/calendar/features/calendar/blocked-posts.test.tsx`
- `apps/dashboard/src/modules/calendar/features/calendar/calendar-rules.test.ts`
- `apps/dashboard/src/modules/calendar/features/calendar/calendar.page.test.tsx`
<!-- /code-map -->
