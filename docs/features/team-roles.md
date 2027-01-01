# Team roles

**Apps:** api, dashboard, admin
**Status:** built 2026-12-15 (plan 08, step 7), behind `agents`. A campaign's plan gives the team its tasks, and the worker runs them (plan-and-tasks.md). Changed 2026-12-16: letting a role go and hiring it back were removed; the Product designer and its studio were built. Changed 2026-12-21: talking to a role was removed, the Team chat (then the Team lead) left the team page, auto-approve was built. Changed 2026-12-24: the Copywriter was removed, every picture became the Designer's, and the studio asks only for 3D models. Changed 2026-12-25: the Team lead was renamed the Team chat. Owed: native review of the Arabic copy, and the live 3D checks (docs/providers/runware/README.md, Live checks owed).

## Purpose

Your team is a set of roles, and every workspace has all of them. A role is instructions plus an output shape, not an agent that acts on its own: it runs no loop and decides no next step.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Team)
    D->>A: team_get
    A-->>D: the five roles of the team page (every role but the Team chat), each with where its tasks are and its auto-approve
    D->>A: roleOutputs_list (a role)
    A-->>D: its work, to review or to look back on
```

- **Six roles**: Team chat, Social manager and Designer (decided 2026-12-13), the Product designer (decided 2026-12-16), the Store manager and the Web designer (decided 2026-12-19).
  - The Team chat (it was the Strategist until 2026-12-21, plan 15, and the Team lead until 2026-12-25; its id is `chat`, its Arabic name "شات الفريق") is the one the person talks to on behalf of the team: it speaks in the chat, hands work to the right roles, and writes a campaign's plan. Since 2026-12-25 it hands any mix of work to any roles in one go: it says what is needed with an idea or two and proposes the work as one card, an item per role, which the person confirms once (ai-and-chat.md, Proposals). No role is tied to one kind of request: a role's hand-off from the chat is a kind its own module registers (`ProposalKinds`), so each item starts through that module's services. It is not on the team page and cannot be talked to there (owner, 2026-12-21): its place is the chat.
  - There is no Copywriter (removed 2026-12-24, the owner): it wrote long copy that had nowhere to go, and in a campaign of posts the same captions the Social manager then wrote again. Posts are the Social manager's, a landing page the Web designer's, a product's words the Store manager's. Its tasks, conversations and auto-approve setting were deleted by the migration that removed it; the AI call records keep its id.
  - The Social manager writes and plans posts; it posts nothing.
  - The Designer makes every picture (decided 2026-12-24, the owner): the designs for a campaign's posts (ai-media.md), a store's pictures, and product shots from the person's photos (below).
  - The Product designer makes one thing: a 3D model of a product, from its photos, when one is needed. It has a page of its own, the product studio, and is never part of a plan (below).
  - The Store manager turns what a person says about a product into a product ready for the store, for them to approve. It is asked from the products pages and is never part of a plan ([commerce/store-manager.md](commerce/store-manager.md)). Its id is `store`.
  - The Web designer drafts the store's site: its texts, which sections show and how they are laid out. It is asked from the site's editor ([sites/fill.md](sites/fill.md)). It also writes the store's custom pages, asked from a page's editor or by a plan for a campaign's landing page ([sites/custom-pages.md](sites/custom-pages.md)). It is the design's "Web builder", under the id `web`.
- **There is no Analyst role:** analysis is asked in the Team chat (ai-and-chat.md), and the team page says so. A role's history with nothing in it says to ask in the Team chat, and leads there.
- **The Team chat decides what, a role works out how** (2026-12-25, plan 17 stage 3; [plan-and-tasks.md](plan-and-tasks.md), Briefs): a campaign has a direction every role's task is given, and a task may carry a brief: the Designer's pictures (what each shows, its product and photos, its format), the Videographer's storyboard, the Web designer's page (its purpose and sections). The Social manager has none: its task's text and the direction are its brief. Composition, light, camera movement, layout and the actual words stay the role's craft. A person asking a role directly makes those choices in the form.
- **Roles are code**, in `roles.ts`: an id, its team and abilities (The registry, below), the instructions said to the model after the brief, what a task of it ends as (a plan, a text, or a picture or 3D model) and the most tokens it writes. Every role is told the same limits as the campaign chat: work from the brief and the task, state no fact it was not given, and never say something was published. A missing fact is left as a `[bracketed]` placeholder for the person.
- **The landing shows every role** (since 2026-12-20), in two groups: for your marketing (the Team chat, the Social manager, the Designer) and for your store (the Web designer, the Store manager, the Product designer). Its words are code in `apps/landing/copy/` (landing-cms.md, The home page). The dashboard's sign-in panel and onboarding's first step show all six (`lib/roles/role-ids.ts`).
- **The apps hold the names and summaries**, keyed by the role's id (dashboard: `roles.*` in English and Arabic; admin: in place).
- **Every workspace has every role, and nobody chooses** (decided 2026-12-16, in place of letting a role go and hiring it back). A role costs nothing until it works, and no package limits the team, so the choice changed nothing a person wanted and stood in the way. Nothing about who is on a team is stored. A role's work is charged in AI credits when it runs. No plan is needed either (decided 2026-12-21, [free-account.md](billing/free-account.md)): the free account and a plan without marketing have the whole team; only going live on social needs a plan that includes marketing.

## The registry, and who the work is for

Decided 2026-12-16 (the owner): one role, the Team chat, answers in every campaign's chat, every AI call says which role it was for, and a role is added by declaring what it can do.

- **A role declares its abilities** in `roles.ts`, and code asks for an ability, never for a role's id:
  - `team_chat`: it is the Team chat, the voice of every chat, and writes a campaign's plan. Exactly one role has it: the Team chat.
  - `plan_tasks`: a plan may give it tasks.
  - `direct_work`: a person asks it for work from its own page, outside any plan (the Product designer, the Videographer). A role may have both this and `plan_tasks` (since 2026-12-25): the Videographer is asked in its studio and given a task by a plan.
  - `draft_product`: it prepares a product for the store, asked from the products pages (the Store manager). It has no tasks and no work history: its window in the team room leads to the products page.
  - `draft_site`: it drafts the store's site, asked from the site's editor (the Web designer). Its window in the team room leads to the editor first, then to its tasks (landing pages).
- **A role belongs to one team** (`team`): today only `marketing`. A role for another use case gets its own team, and each list (the room, the plan's makers, the admin's numbers) can be asked for one team.
- **Adding a role** is: an entry in `roles.ts` (id, team, abilities, output, the most it writes, its instructions), its colour in `@orvistra/brand`, and its name and summary in the apps. The type checker fails until each of these has it. Nothing else names a role's id.
- **Every AI call is recorded with the role it was for** (`ai_calls.role`; null for work that is no role's, such as preparing the brief). The campaign chat and its summaries, and the plan, are the Team chat's; a talk is the role's talked to; a task's calls, pictures and models included, are its role's.
- **What a call was** is worked out from its action in one place (`role-work-rules.ts`): chat, plan, talk, task, site (drafting a store's site: every `site.` action) or catalog (preparing a product: every `store.` action).
- **The campaign chat is the Team chat** (built 2026-12-16): it answers as the Team chat and is shown with its name and colour. A campaign has one conversation in the Team chat, its chat. Since 2026-12-21 the Team chat is not on the team page and no role is talked to there (Talking to a role, below). Analysis is still asked in the chat; it is the Team chat's.
- **Which role answers in the chat is the API's to say:** the campaign list answers it (`role`), and `team_get` answers each role's team and abilities. The dashboard shows the replies under that role's name and colour ("Your team" until it is read). `team_get` leaves out the role that can `team_chat`: its place is the chat.
- **core/ai names the chat's role and core/team owns the roles** (core/ai cannot import core/team): `CHAT_ROLE` in `chat-rules.ts` and the registry's one `team_chat` role are held equal by a test.
- **An app shows a role it has no name for by its id**, never as an empty place.

Build order:

1. The registry's abilities and team; the role on every AI call; the admin's numbers by role (plan-and-tasks.md, Admin monitoring).
2. The campaign chat as the Team chat: what it is told, how it is shown, and the one conversation per campaign.
3. The apps read which roles exist, and what each can do, from the API.

Built: all three steps (2026-12-16).

- **The dashboard asks what a role can do, never who it is** (step 3): the room offers the work window and the history to a role with work of its own (one a plan gives tasks, `plan_tasks`, or one asked directly, `direct_work`), the way to the site's editor to one that can `draft_site`, the way to the products page to one that can `draft_product`, and to a role asked directly the page this app has for it in place of the work window (`STUDIOS` in `room.page.tsx`: which pages exist is the app's to know). Two places still name a role's id: the auto-approve hint chooses its words by it (`auto-approve-switch.tsx`), and the Tasks page's role filter lists `lib/roles/role-ids.ts` without the Team chat.
- **What stays in the apps** is what only they can hold: a role's name, summary and colour, by its id. The sign-in screens, which cannot ask the API, keep their own list of ids (`lib/roles/role-ids.ts`), type-checked against the API's.

- **A workspace's own skills go after all of it.** What its people wrote about how their work should be written and look is told to the roles each skill names, at the end of what a role is told first, and stands over the craft here but never over how the team works ([skills.md](skills.md)).

## Auto-approve

Built 2026-12-21 (plan 15, stage 5; owner: "the user can flag any role as auto approve").

- **A switch per role and workspace**, in the role's panel on the team page. The owner and admins switch it (`team_setAutoApprove`, audited as `team.auto_approve_changed`); everyone in the workspace sees it.
- **On, each draft the role makes is approved as soon as it is ready**, by the same approval a person makes (`Tasks.approve`, `ProductDrafts.approve`), in the name of who switched it on, and marked `approvedAutomatically`. What waited for it starts at once. An approval that is refused leaves the draft in review for a person.
- **Which roles** (`AUTO_APPROVE_ROLES`): Social manager, Designer, Web designer (a campaign's landing page) and Store manager. Not the Product designer: approving its preview asks for the paid full 3D model, so a person decides. Not the Team chat: its proposals are always confirmed by a person. And never a Store manager's draft that replaces a price or a stock number a product already has ([commerce/store-manager.md](commerce/store-manager.md), The price and the stock).
- **The Social manager** (owner, 2026-12-21): its approved posts go on the calendar and out at their time with no one looking, planned on Cairo's clock. The switch says so.
- **The Store manager**: a product is made as a draft product; nothing is published by itself.
- **Kept with the workspace** (`role_auto_approvals`); when the person who switched it on is deleted, it stops.

## The room

- **The team page is a room in 3D** (decided 2026-12-15), edge to edge in the shell: a desk for every role and the people walking between them. Choosing a person is how someone reaches that role.
- **People are drawn in code** from simple shapes (react-three-fiber), with no model files. The shirt and the screen are the role's colour from `@orvistra/brand`; skin and hair are natural tones kept in `room-rules.ts`, which are not brand colours.
- **Every person has a name tag that is a real button**, so the room works by keyboard and screen reader. Where 3D cannot be drawn, or drawing fails, the same buttons stand as a plain list and nothing is missing.
- **The room fits the page:** one row of desks on a wide page, two columns on a phone, and the camera stands back until everyone is in view. With reduced motion nobody walks.
- **Each name tag says where that person's tasks are** (built 2026-12-15). Only drafts waiting for review ask for attention: a framed marker with a soft beat (still under reduced motion). Being made, queued, waiting for another task and failed are one quiet line under it. Someone who is making a draft stays at their desk. The API counts them (`tasks` on each role); the room reads again every 5 seconds while anyone is working or has work in line.
- The 3D library is fetched only when the room opens.

## Talking to a role

Removed 2026-12-21 (plan 15, stage 8). One place to talk to the team is the point: the Team chat (ai-and-chat.md, Chats), which reads the workspace and hands work to the right role. A role's panel shows its work, its history and its auto-approve. The talk routes are gone from the API. Talks held before stay in the database with their workspace (`RoleChat`, `RoleChatMessage`), so staff can still read a rating of one (output-feedback.md, `role_reply`); nothing new is written to them.

## Videos

The Videographer (`video`, added 2026-12-25) makes one short video with light instrumental music and, when asked, a voiceover (the sound is part of its storyboard, since the same day; videos.md, Sound), which is whatever its storyboard says: scenes in order, each a picture brought to life or a product scene (one product in a setting, the scene's opening still drawn from the person's photos of it under the product shots' own rule: the product exactly as the photos show it, never made up), mixed freely, up to 6 pictures and 3 product scenes. Every video is made under four rules (no people's faces, realistic, product-centric, a product's look never invented), and the role is handed its decisions by the Team chat or by the person's form and decides nothing about what to make. It is asked from its own studio (`direct_work`), from the chat as an item of the work the Team chat proposes (`video_work`, from pictures sent in that chat) and given a task by a campaign's plan (`plan_tasks`), and its drafts are never approved by themselves. Everything about it is in [videos.md](videos.md): the ask, how a video is made, its task in a plan, and its switch `ai_video`.

## What is put on a piece

Since 2026-12-25 (ai-media.md, What goes on): the business's logo is on every campaign picture and, unless switched off, on every video; and a brief may put the business's own data on a picture (a headline, a band or a card) or on a video's end card: a product's name and price, a discount's offer, the store's address, its order number, one free line. The Team chat or the plan decides it in the brief and a person asking directly in the form; the roles decide none of it and draw none of it. Each value is read from where it lives when the piece is made (`PutOn`), and one that is missing is left off and said on the draft. The route `putOn_options` (`GET /v1/workspaces/{id}/team/put-on/options`, any member) answers what a workspace has to put on now.

## Product shots and 3D models

```mermaid
flowchart TD
    chat[the chat: the Team chat's card, shots or a 3D model] --> ask
    studio[the product studio: a 3D model] --> ask
    ask[productWork_ask: shots or a 3D model, from photos] --> queued[a task of no campaign, queued]
    queued --> kind{what to make}
    kind -->|shots: the Designer's task| shots[the Designer describes the shots; each is drawn from the product's photos] --> review
    kind -->|3D model: the Product designer's task| alone[the product alone: cut out of each photo]
    alone --> preview[a preview: least detail, low cost]
    preview --> previewReview[in review, marked a preview]
    previewReview -->|task_previewAgain, no note| preview
    previewReview -->|task_previewAgain, with a note| alone
    previewReview -->|task_approve| full[the full model: most detail, with its textures, from the same pictures]
    full --> review[in review]
    review -->|task_approve, owner and admins| kept[approved: its files are saved to Files]
    review -->|task_askChanges, shots only| shots
    review -->|task_discard| gone[cancelled; unsaved files go on their date]
```

- **Who makes what** (decided 2026-12-24, the owner). Every picture is the Designer's, product shots included: an ask for shots is a task of the Designer (`makerOf`), written under the shots' rules in place of a campaign's pictures' (`instructionsOf`, `SHOTS_INSTRUCTIONS`), and it shows in the Designer's work. The Product designer makes only a 3D model, and only when one is needed: the Team chat proposes one when the person asked for a 3D model or for something only a model gives (the product turned on their store's page), never for pictures, in place of shots, or beside them unasked. Shots asked of the Product designer before this still run, under the same shots' rules; the studio's list names every request of the Product designer "3D model".
- **Never planned** (decided 2026-12-16), and a 3D model never with a campaign at all (decided 2026-12-30, the owner): it is asked for on its own (the studio, or a card of its own in the chat) or for the store's website; a card that would hold both keeps the campaign alone and says so (ai-and-chat.md, Proposals). No plan gives this work. It is a task with no plan and no campaign, run by the same worker under the same rules as a plan's tasks (plan-and-tasks.md, Running the tasks).
- **Asked from the chat**: the Team chat proposes product shots or a 3D model (`product_work`) from the photos sent in the chat, never from words alone, and confirming asks through the same service (`productWork_ask`). It is one item of the work's card, beside whatever else the person asked for, and the item says whose work it is: the Designer's avatar and name for shots, the Product designer's for a 3D model.
- **The product studio** (brought back 2026-12-24, the owner; it was removed 2026-12-21, when shots were also asked there): the Product designer's own page, `/w/{workspaceId}/team/product`, reached from its person in the room. It asks for a 3D model and nothing else: the photos of the product, no choice of what to make and nothing to describe. Under the form, every model asked for with where it stands (preview ready, making the full model, full model ready), each opening in the same review window as every task. Pictures are not asked there; the page says to ask in the Team chat.
- **The reference is repeated** (decided 2026-12-24, the owner). The photos the person sent are the reference for everything made of the product, and they go with the work every time: the Team chat names every photo of the product in each proposal, again when it proposes again, and is told again with every reply the pictures sent before the messages it reads (ai-and-chat.md, Pictures); a campaign's photos go to the Designer's tasks, and every picture, also one made again, is drawn from them.
- **The product comes from the workspace's files:** any pictures (PNG, JPEG, WebP), up to 6, four recommended. How many are used is what the model in use takes; `productWork_options` answers the real numbers and the page shows them. Photos are named by id, not held: one deleted before the work runs fails it with `photo_missing`.
- **A product's picture is never made up** (decided 2026-12-23, the owner; it replaced drawing a product from words). Shots and a 3D model always start from at least one photo of the product, its reference: an ask with none is refused (`validation_failed` on `fileIds`, `isNotEmpty`; `productAskProblem`), and the chat's proposal needs one too. A pack or a box of one item needs one photo, and several of that item are shown together. A set of different items needs a photo of each: every photo is a reference, each item appears as its own photo shows it, and an item with no photo is not in the set. The Team chat checks each reference before it proposes and decides: a photo that shows the product whole, sharp and well lit is used as it is; what is wrong only around the product (a hand, clutter, a shadow) is put right by the work, said in the note; what is wrong with the product in the photo (cut off, covered, blurred, too dark, another product) leaves that photo out, and the person is asked for a better one. The worker's steps for drawing a product from words are no longer reached.
- **The store's look** (decided 2026-12-23, the owner). Whoever makes a picture (the Designer, for a campaign's pictures and for product shots) is told the look of the template the workspace's store is drawn with, in the template's own words (`look` in `@orvistra/templates`), before its task (`lookNote`): where the task leaves the setting, light, mood or composition open, they come from that look; what the task asks for comes first, the brief's own colours and style still lead, and a product in a photo is never changed to fit. The store is core/sites', which builds on this module, so it registers the reader at start (`StoreLooks`, `SiteLook`); a workspace with no store is told nothing. Every store has a template (Essential until another is chosen), so this is said for every store.
- **Where shots start from** (decided 2026-12-23, the owner, after a set of shots showed three different products, none the one in the photo). A photo that shows the product as it is sold is the reference: every shot is drawn straight from it, and nothing else is made. Only when no photo shows it that way is the product drawn first from the photos, alone on a plain ground (`team.product_concept`), and every shot drawn from that one picture, which is then the set's first: when the photo shows one item and a pack, a box or a set of it is asked for (the Designer says so in a `### Product:` block, `soldAs`). An ask with no photo is refused (above), and a task left with none fails as `photo_missing`: nothing in the code draws a product from words. **The photo is the truth about the product**: the Designer never describes the product's own look, only what is around it, and each shot's description stands alone, since the image model never sees the other shots. Asked for another product, container, colour, flavour or size than the photo shows, it writes no shot: the task fails with `photo_mismatch`, nothing is drawn or charged, and only writing under a picture's heading is ever drawn (a note for the person used to be drawn as a picture).
- **A 3D model is of the product, not of the photo** (decided 2026-12-16). Before any model is made, the image model draws the product alone from each photo: the same product, with the background, hands, props, shadows and reflections removed, on a plain ground in even studio light. The 3D model is made from those pictures, so its shape and its textures are the product's own. They are drawn once and used for every preview and for the full model. With an image model that takes no picture, the photos are used as they are.
- **A 3D model is never asked for in words alone** (decided 2026-12-23, see "A product's picture is never made up"): it needs a photo, like shots.
- **A 3D model is made twice on purpose** (decided 2026-12-16): a preview at the least detail the model offers, then, only once a person approves the preview, the full model at its most detail with textures. Nothing costly runs for an attempt nobody approved.
- **Another preview takes a note** (decided 2026-12-16), which may be empty. With a note, the product is drawn again from the photos with that change, then modelled; without one, only the model is made again.
- **The full model is a new run from the same pictures**, with the preview's seed where the model has one. It can differ a little from the preview, and the review says so.
- **What is made on the way is not a file of the workspace** (decided 2026-12-16): a preview and the pictures of the product alone are never listed in Files and cannot be saved. They are shown in the review, and go on their date like any unsaved made file.
- **Every shot is square** (decided 2026-12-27, the owner; `PRODUCT_SHOT_FORMAT`). The Designer is told so and composes for it; a shot it heads with another shape, also one made again with a note, is still drawn square. The Team chat is told too, and proposes a picture needed tall or wide as a campaign's picture, whose shapes are not touched by this rule.
- **Shots are made once**, as a set of up to 4 (3 unless the note asks otherwise; `PRODUCT_SHOTS_MAX`, `PRODUCT_SHOTS_DEFAULT`), and reviewed like the Designer's set: one picture or all can be sent back with a note. An ask for shots needs a note of the setting (`validation_failed` on `note`), up to 300 characters (`PRODUCT_NOTE_MAX`).
- **Approving keeps.** Approving shots or a full model saves its files to Files, so it needs the right to save a made file (owner and admins) and room in storage; a refusal leaves the work in review. Approving a preview keeps nothing and is open to members. The Designer's auto-approve never approves shots: it is for a plan's tasks only (`Tasks.autoApprove`).
- **Discarding** cancels the work at any point. Its files were never saved, so they go on their date.
- **Downloading is on the Files page only** (decided 2026-12-16). A 3D model is a GLB; USDZ, OBJ, STL and PLY are written from it in the browser when asked for, so they exist whatever model made the file. OBJ, STL and PLY carry the shape without textures.
- **The viewer** stands the model in a photo studio's light, with a soft shadow under it, so its materials show as they are. It turns and zooms by dragging, scrolling or pinching, and by buttons for the keyboard. It is fetched only when a model is shown. Where 3D cannot be drawn it says so.
- **Credits:** each shot, each picture of the product alone, the preview and the full model are separate AI actions (`team.product_shot`, `team.product_concept`, `team.product_preview`, `team.product_model`), each charged what it cost.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/team` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| dashboard | `/w/{workspaceId}/team/{roleId}/work` | anyone who can open the workspace | as the team page; a role that does not exist: said on the page |
| dashboard | `/w/{workspaceId}/team/product` (the product studio) | anyone who can open the workspace | as the team page |

The Tasks page, `/w/{workspaceId}/team/tasks`, is in plan-and-tasks.md.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/team` | `team_get` | anyone who can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/team/roles/{roleId}/auto-approve` | `team_setAutoApprove` | the account's owner and admins (audited); a role that cannot have it: `not_found` |
| `GET /v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs` (`?status=in_review` for what waits for review) | `roleOutputs_list` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/product-work/options` | `productWork_options` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/product-work` | `productWork_ask` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/again` (another preview, with a note or none) | `task_previewAgain` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/retry` (failed or paused work that was asked directly) | `task_retryOwn` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/discard` | `task_discard` | anyone who can open the workspace |

Every customer route answers `team_closed` while the flag is off. A role id that is not one of the six answers `not_found` (`roleIdOf`). The three task routes above refuse a task that belongs to a plan: `task_not_in_review` (`task_previewAgain`, also for anything but a 3D model's preview in review), `task_not_retryable` (`task_retryOwn`, also for a task that neither failed nor is paused), `task_not_cancellable` (`task_discard`, also for a task that ended). A task of another workspace: `not_found`.

## Actions

```mermaid
flowchart LR
    nav[side bar: Your team] --> room["/w/id/team: the room"]
    room --> person[a person]
    person --> work[See their work: the drafts to review] --> plan["/w/id/campaigns/id/plan"]
    person --> history[View work history]
    person --> auto[Approve drafts by itself]
    person --> studio["/w/id/team/product: the product studio"]
    person --> editor["/w/id/website/editor or /w/id/products"]
    studio --> review[a request's review window]
    review --> files["/w/id/files: view and download"]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| See the team | side bar, **Your team** (shown while `agents` is on); members | `team_get` | the page's loader | the room, with a name tag on every person. Failed: what happened and **Try again** |
| Choose someone | a person or their name tag; members | none | — | their name, what they do, where their tasks are, and what can be done with them |
| See a role's work | **See the {role}'s work** (**Review the {role}'s work** when a draft waits), for a role with tasks of its own and no studio; members | `roleOutputs_list` (`status=in_review`) | a loader | the drafts in review, each with **Approve** and **Ask for changes**; a picture with what it was made from. None: "Nothing to review right now". Failed: what happened and **Try again** |
| Open where a role is asked | the Web designer: **Open your site's editor**; the Store manager: **Open your products**; members | none | — | `/w/{workspaceId}/website/editor`, `/w/{workspaceId}/products` |
| Switch a role's auto-approve | the role's panel, **Approve drafts by itself** (the roles in `AUTO_APPROVE_ROLES`); owner and admins switch it, members read it | `team_setAutoApprove` | optimistic: shown at once, put back on refusal | the switch stays as set. Refused: the error under the switch |
| See a role's history | **View work history**, on the person and in their work; members | `roleOutputs_list` | the page's loader | `/w/{workspaceId}/team/{roleId}/work`: every task, with its state and latest draft |
| Ask for product shots or a 3D model | in the chat: confirm the Team chat's card, where it is one item of the work (ai-and-chat.md, Proposals); members | `chat_confirmProposal`, then `productWork_ask` | the card's button is busy | the item says "Started" and links to Tasks; refused, it says why and the card's other items still start |
| Open the product studio | the Product designer in the room, **Open the product studio** (**Review in the product studio** when a model waits); members | `productWork_options`, `roleOutputs_list` | a loader in the form and in the list | the form and every model asked for. Failed: what happened and **Try again**. None: "Nothing yet", and what to do |
| Ask for a 3D model | the studio: **Add photos**, then **Ask the Product designer**; members | `productWork_ask` | the button is busy | "Asked", and the request joins the list. No photo: said under the photos. Cannot be made now: said, and the ask still waits |
| Review a preview | a request in the list, then **Make the full model**, **Try another preview** (a note, or none), **Discard**; members | `task_approve`, `task_previewAgain`, `task_discard` | the button is busy; "Making the full model" | the full model in review, a new preview, or the request gone |
| Keep a result | **Keep**; owner and admins | `task_approve` | the button is busy | **Approved**, and where to download it. `forbidden`, `storage_full`, `plan_required`: said in the window, and the work stays in review |
| Run again, or discard, work asked directly | its review window (the studio, the Tasks page, the Designer's work for shots): **Run again** on one that failed or is paused, **Discard** on one that has not ended; members | `task_retryOwn`, `task_discard` | the button is busy | queued again, or gone from the list. `task_not_retryable`, `task_not_cancellable`: said in the window |
| Look at a set of pictures | a picture of a set; members | none | — | the picture large, with **Previous** and **Next** (and the arrow keys) |
| Download a 3D model | Files, **Download** on a 3D model; members | the file | the button is busy | the file in the format chosen. Failed: said by the button |

## Data

```mermaid
erDiagram
    Workspace ||--o{ RoleChat : has
    Campaign |o--o{ RoleChat : "is about"
    RoleChat ||--o{ RoleChatMessage : has
```

Nothing is stored about who is on a team: every workspace has every role.

A `RoleChat` is a workspace's conversation with one role about one subject (`scope`: `general`, or a campaign's id), and a `RoleChatMessage` a question or an answer with the credits it used. Rules `team.role_chats` and `team.role_chat_messages`: they go with the workspace, and a conversation about a campaign goes with that campaign. Message text is never logged.

Product shots and a 3D model are each a `CampaignTask` of no campaign (plan-and-tasks.md, Data): its `role` is `designer` for shots and `product` for a 3D model, and `make` says which.

## Admin monitoring and controls

- **Kill switch:** the flag `agents`. Off: the team page is hidden and its routes refuse, and no new task starts.
- **Numbers and recovery** are the tasks' (plan-and-tasks.md): the Product designer's work is counted, run again and cancelled there like any task. There are no numbers about who is on a team, since every workspace has everyone.
- **By role, 30 days** (the same section): for each role, the tasks it was given, its AI calls, and the credits they used, in all and split into chat, plans, talks, tasks, sites and products (`role-work-rules.ts`). Read from the AI call records, so work that is not a task (the Team chat and plans, a site's draft, a product's draft) is counted; talks are only those held before 2026-12-21. Calls made before the role was recorded count only where their action names the role (the chat and the plan).
- **Log:** `task.asked` (the role, what to make, how many photos), `task.full_asked`, `task.discarded`, and the tasks' own events (plan-and-tasks.md). The note is never logged. Nothing is logged about talks any more: `role_chat.answered` and `role_chat.failed` are names with no caller.
- **Audit:** `team.auto_approve_changed`.
- **Making is stopped** by the same flag, and by the AI switches every AI action obeys (the daily cap, the provider balance, `ai_media` for pictures and 3D models). Calls are in the AI records as `team.product_*`; `team.talk` is on old records only.

## Release

Ship with `agents` off. Turn it on when drafts can be reviewed (plan-and-tasks.md, Release). To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/team.ts
files:
  !apps/api/src/modules/core/team/domain/team-proposals.ts
  !apps/api/src/modules/core/team/domain/team-readers.ts
  !apps/api/src/modules/core/team/domain/team-feedback.ts
  apps/api/prisma/schema/team.prisma
  apps/api/src/modules/core/team/**
  !apps/api/src/modules/core/team/domain/video*
  !apps/api/src/modules/core/team/domain/plan*
  !apps/api/src/modules/core/team/domain/task*
  !apps/api/src/modules/core/team/domain/post*
  !apps/api/src/modules/core/team/domain/design*
  !apps/api/src/modules/core/team/domain/skill*
  !apps/api/src/modules/core/team/jobs/**
  !apps/api/src/modules/core/team/team.jobs.module.ts
  apps/api/src/modules/customer/team/**
  !apps/api/src/modules/customer/team/features/video/**
  !apps/api/src/modules/customer/team/features/plan/**
  !apps/api/src/modules/customer/team/features/tasks/**
  !apps/api/src/modules/customer/team/features/posts/**
  !apps/api/src/modules/customer/team/features/skills/**
  apps/api/src/modules/admin/team/**
  !apps/api/src/modules/admin/team/domain/team-tasks*
  !apps/api/src/modules/admin/team/features/tasks/**
  apps/api/test/integration/team.int-spec.ts
  apps/api/test/integration/product-designer.int-spec.ts
  apps/dashboard/src/lib/model/**
  apps/dashboard/src/modules/team/**
  !apps/dashboard/src/modules/team/features/home/**
  !apps/dashboard/src/modules/team/features/plan/**
  !apps/dashboard/src/modules/team/features/tasks/**
  !apps/dashboard/src/modules/team/features/notices/**
  !apps/dashboard/src/modules/team/shared/task*
  !apps/dashboard/src/modules/team/shared/use-task-review.ts
  !apps/dashboard/src/modules/team/shared/change-note.schema.ts
  !apps/dashboard/src/modules/team/shared/plan*
  !apps/dashboard/src/modules/team/shared/brief*
  !apps/dashboard/src/modules/team/features/campaign-work/**
  !apps/dashboard/src/modules/team/features/video/**
  !apps/dashboard/src/modules/team/features/skills/**
  !apps/dashboard/src/modules/team/shared/skills*
  !apps/dashboard/src/modules/team/shared/video.service.ts
  !apps/dashboard/src/modules/team/shared/draft-video.tsx
  !apps/dashboard/src/modules/team/shared/use-video-options.ts
  !apps/dashboard/src/modules/team/shared/sound-editor.tsx
  !apps/dashboard/src/modules/team/shared/draft-sound.tsx
  !apps/dashboard/src/modules/team/shared/change-sound.dialog.tsx
  !apps/dashboard/src/modules/team/shared/use-change-sound.ts
  !apps/dashboard/src/modules/team/shared/clip-lines.ts
  apps/dashboard/src/lib/roles/**
  apps/dashboard/e2e/team.spec.ts
uses:
  core/flags: `agents` turns the team on
  core/accounts: who is a member of the workspace, and with which role
  core/auth: the signed-in person who asks
  core/ai: a role's answer is an AI action, and a conversation may be about a campaign
  core/files: the product's photos are the workspace's pictures
  core/brand: the colours and fonts that what is put on a picture or a video is written in
  core/brief: the language of the workspace's content, and its link where the store has no public address
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/team.ts`. A workspace's team (docs/features/team-roles.md). Every workspace has every role, and nothing about that is stored or chosen; what a role's work costs is charged when it runs.

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `team.prisma` | ---- The team's work (docs/features/team-roles.md, docs/features/plan-and-tasks.md): a campaign's plan, the tasks and their drafts, the posts, and the conversations with a role. |

**`apps/api/src/modules/admin/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Staff's view of the team's tasks (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. The kill switch is the `agents` flag. |

**`apps/api/src/modules/core/team/`**

| File | What it is for |
| --- | --- |
| `retention.ts` | What the team keeps (docs/features/team-roles.md, plan-and-tasks.md). |
| `team.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `campaign-styles.ts` | How each look lays a post out (docs/features/ai-media.md, A designed post): the designs its pictures take in turn, how loud they are drawn, and what the words stand on. |  |
| `chat-campaigns.ts` | The campaigns of a chat (docs/features/ai-and-chat.md, Campaigns): its own, and the ones started from it that stand by themselves. |  |
| `landing-pages.ts` | A campaign's landing page, asked for by a plan's task (docs/features/sites/custom-pages.md). The team knows no store: the pages module, which builds on this one, registers itself at start. |  |
| `made-videos.ts` | Tells the module that asked for a video that its draft is made (docs/features/videos.md, On the store). |  |
| `page-kinds.ts` | What a page of the store is for, and how it is built (docs/features/sites/custom-pages.md, The kinds of page). |  |
| `picture-products.ts` | Which products a campaign's picture shows, and from which photos (docs/features/plan-and-tasks.md, The Designer's pictures). |  |
| `picture-takes.ts` | The take of a campaign's picture: how its product is seen. |  |
| `product-rules.ts` | The rules of what is made from a product's photos (docs/features/team-roles.md, Product shots and 3D models): product shots, the Designer's, and a 3D model, the Product designer's (decided 2026-12-24, the owner: every picture is the Designer's, and the Product designer makes only a 3D model, when one is needed). |  |
| `product-work.ts` | Asking for work from a product's photos (docs/features/team-roles.md, Product shots and 3D models): product shots, which the Designer makes, or a 3D model, which the Product designer makes (`makerOf`). | `CampaignTask` |
| `put-on-rules.ts` | What may be put on a picture or a video after it is made (docs/features/ai-media.md, What goes on; decided 2026-12-25, the owner: "everything is derived from the identity, logo added, other data can be added if needed"). |  |
| `put-on.dto.ts` | What can be put on a picture or a video in a workspace now, and what was left off a draft (docs/features/ai-media.md, What goes on). |  |
| `put-on.ts` | Reads what is put on a picture or a video, and puts it on (docs/features/ai-media.md, What goes on). |  |
| `role-work-rules.ts` | What kind of work an AI call was, from its action's name (docs/features/team-roles.md, The registry): the one place that maps an action to a kind, for the numbers by role. Pure. |  |
| `roles.ts` | The roles of the marketing team (docs/features/team-roles.md): what each is told, what it gives back and the most it writes. A role is instructions plus an output shape; it runs no loop and decides no next step. |  |
| `store-looks.ts` | What a workspace's store looks like, for whoever makes a picture (docs/features/team-roles.md, The store's look): the Designer and the Product designer are told it with every task, so a picture belongs on the store's pages. |  |
| `team-suggestions.ts` | What the team's calendar gives the chat to suggest (docs/features/ai-and-chat.md, Suggestions): a connected account and nothing planned to go out for a week. |  |
| `team-waiting.ts` | The team's work that waits for a person (docs/features/ai-and-chat.md, What's waiting for me): the tasks the Tasks page lists under "needs you", by its own rule, and the campaigns' plans nobody approved yet. |  |
| `team.dto.ts` | What the team routes answer (docs/features/team-roles.md, Routes). |  |
| `team.events.ts` | Log event names for a campaign's plan. Ids, counts and credits only: never the goal or a task's text. |  |
| `team.ts` | A workspace's team (docs/features/team-roles.md). Every workspace has every role, and nothing about that is stored or chosen; what a role's work costs is charged when it runs. |  |

**`apps/api/src/modules/customer/team/`**

| File | What it is for |
| --- | --- |
| `team.module.ts` | Dashboard routes for a workspace's team: its roles, hiring and letting go, a campaign's plan, working with one role alone, the workspace's own skills, and asking the Product designer and the Videographer for work. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `product/product.controller.ts` | Asking for work from a product's photos (docs/features/team-roles.md, Product shots and 3D models): product shots, made by the Designer, or a 3D model, made by the Product designer; never from a description alone. |
| `put-on/put-on.controller.ts` | What can be put on a picture or a video in a workspace now (docs/features/ai-media.md, What goes on): read by every form that chooses it (a plan's line, the Team chat's card, the video studio). |
| `roles/roles.controller.ts` | One role of the team (docs/features/team-roles.md): its work, and its auto-approve. The role is talked to through the Team chat (plan 15); anyone in the workspace reads its work. |
| `team/team.controller.ts` | A workspace's team (docs/features/team-roles.md). Anyone who can open the workspace sees it. |

**`apps/dashboard/src/lib/model/`**

| File | What it is for |
| --- | --- |
| `load-model.ts` | Reads a GLB from the workspace's files and parses it. Three.js is large: it is fetched here, only when a model is opened. |
| `model-download.tsx` | Downloading a 3D model in the format the person needs (files-and-storage.md): the file as the team made it (GLB), or written from it in the browser for the others. |
| `model-export.ts` | A loaded model written in `format`: the file itself for GLB, and Three.js's exporters for the rest (each fetched when asked for). OBJ, STL and PLY carry the shape only, without textures. |
| `model-formats.ts` | The formats a 3D model is downloaded in. The team makes a GLB; the others are written from it in the browser, so they exist whatever model made the file. |
| `model-messages.ts` | The 3D model viewer's strings (`model.*`). Arabic copy needs native review before launch. |
| `model-panel.tsx` | A 3D model to look at (team-roles.md, The Product designer): a stage the person turns and zooms by dragging, scrolling or pinching, with the same moves as buttons. |
| `model-stage.tsx` | A 3D model on a stage the person turns and zooms (drag, scroll, pinch, or the buttons beside it). The default export of its own file: Three.js is fetched only when a model is shown. |

**`apps/dashboard/src/lib/roles/`**

| File | What it is for |
| --- | --- |
| `role-ids.ts` | The team's roles in the API's order (`ROLE_IDS` in the API's `core/team/domain/roles.ts`), for the screens shown before sign-in, which cannot ask the API. Signed in, a page shows the roles the API answers. |
| `role-messages.ts` | The team's roles, by the id the API answers (`roles.<id>.name`, `roles.<id>.summary`): the one place the dashboard names them. Arabic copy needs native review before launch. |

**`apps/dashboard/src/modules/team/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the team module. Other code imports only from here. |
| `messages.ts` | Team module strings (`team.*`); the roles' names and summaries are `roles.*`. Arabic copy needs native review before launch. |
| `routes.tsx` | Your team (team-roles.md, Routes): the team room, edge to edge in the shell. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `history/role-history.page.tsx` | One role's work history (team-roles.md, The room): every task it was given across the workspace's campaigns, with where each stands and its latest draft. |
| `product/product-ask.schema.ts` | The form rules of asking the Product designer for a 3D model. |
| `product/product-ask.tsx` | Asking the Product designer for a 3D model, as a form on the studio's page (team-roles.md, The product studio): the photos of the product, from the workspace's files. |
| `product/product.page.tsx` | The product studio (team-roles.md, The product studio): the Product designer's own page, where it is asked for a 3D model of a product from its photos, with every model asked for under it. |
| `product/use-product-ask.ts` | Asking the Product designer for a 3D model (team-roles.md, The product studio): whether one can be made now and how many photos the model in use takes, the photos chosen, and sending the ask. |
| `review/approval-note.tsx` | What approving a draft does, in plain words, from what the API answers (plan-and-tasks.md, What approving does): saved to the files, one step of its campaign, or the campaign's last one, whose posts go out where and when it says. |
| `review/campaign-review-card.tsx` | A campaign as one card in the chat (ai-and-chat.md, Reviewing in the chat), however many drafts it has: its draft plan, approved or sent back here; then, once it is approved, how many tasks wait, are being made and are done, the first drafts to review each opening in place, and "Review all" to the campaign's page. |
| `review/task-review-card.tsx` | One piece of the team's work as a card in the chat (ai-and-chat.md, Reviewing in the chat): pictures, a video, posts, a 3D model or a campaign's page, in whichever state it is in now. |
| `review/use-campaign-review.ts` | A campaign as the chat's card shows it (ai-and-chat.md, Reviewing in the chat): its plan, and once it is approved how each task stands. |
| `review/use-shown-task.ts` | A task as a card in the chat shows it (ai-and-chat.md, Reviewing in the chat): from the workspace's list, which the shell already reads again as work moves (TaskToasts), so a card adds no reading of its own; a task the list no longer shows (an old one, a discarded one) is read alone. |
| `room/auto-approve-switch.tsx` | A role's auto-approve (team-roles.md, Auto-approve): its drafts approved as soon as they are ready, in the name of who switched it on. The owner and admins switch it; others read it. |
| `room/human.tsx` | A person, built from simple shapes: head with hair and eyes, neck, shirt, arms with hands, trousers and shoes. Walks its loop (room-rules) with the arms and legs swinging, and stands at its desk in between. |
| `room/role-work.dialog.tsx` | One role's work (team-roles.md, The room): the drafts that wait for review, each with Approve and Ask for changes, and the way to its whole work history. UI only; see useRoleWork. |
| `room/room-rules.ts` | The team room's layout and motion (team-roles.md, The room): where each role's desk stands, the loop each person walks, and where a person is at a moment. Pure, so each rule is tested alone; nothing here draws. |
| `room/room-scene.tsx` | The team room in 3D (team-roles.md, The room): a floor, a back wall, a desk for every role and the people on the team walking between their desks. A person, or their name tag, opens their role. |
| `room/room.page.tsx` | Your team as a room (team-roles.md, The room): the page is the room, edge to edge, with the people on the team at their desks and walking. |
| `room/use-auto-approve.ts` | A role's auto-approve switch (team-roles.md, Auto-approve): shown at once, put back when the API refuses. No markup. |
| `room/use-role-work.ts` | What one role made (team-roles.md, Talking to a role): the drafts that wait for a person's review. No markup. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `campaign-styles.ts` | The looks a campaign can have (plan-and-tasks.md, The look), in the order they are offered. The list is the API's (campaign-styles.ts), which checks it again; the names are in messages.ts. |
| `draft-posts.tsx` | A Social manager's draft as its posts (plan-and-tasks.md, Reviewing a draft): one short row per post, as the API read it, so a person reads what will go out and not the draft's markup. |
| `draft-text.tsx` | A draft's text, kept out of the way until it is wanted (plan-and-tasks.md, Reviewing a draft). `behind`: the text is secondary (a set's descriptions, a draft already shown as its posts), so it is closed under that label. |
| `mix-select.tsx` | Picks the mix of a campaign's posts (posts-and-calendar.md, How posts are written), each by its name with a line of what it is, or leaves it to the team (null). UI only. |
| `on-editor.tsx` | Choosing what is put on a picture or a video (ai-media.md, What goes on): a closed list of items, each shown with the value it would carry now as the API answers it; a picture's place, a video's logo and end card. |
| `on-view.tsx` | What is put on a picture or a video, read only (ai-media.md, What goes on): what was decided, on a plan's line, a chat's card and a draft in review; and what was left off a draft, with why. |
| `page-kind-select.tsx` | Picks what kind of page the Web designer builds (sites/custom-pages.md, The kinds of page), each by its name with a line of what it is, or leaves it (null): to the team for a new page, as it is for one written again. |
| `page-kinds.ts` | The kinds a page of the store can be (sites/custom-pages.md, The kinds of page), in the order they are offered. The list is the API's (page-kinds.ts), which checks it again; the names are in messages.ts. |
| `picture-products.tsx` | The products one picture shows, one or several together, each with its own photos (plan-and-tasks.md, The Designer's pictures): summary rows, opened one at a time. A product with no photo says it will not be shown. |
| `post-mixes.ts` | The mixes a campaign's posts can have (posts-and-calendar.md, How posts are written), in the order they are offered. The list is the API's (post-kinds.ts), which checks it again; the names are in messages.ts. |
| `product.service.ts` | API calls for asking the Product designer (team-roles.md, The Product designer): what can be asked for now, and the ask itself. |
| `put-on.service.ts` | API call for what can be put on a picture or a video (ai-media.md, What goes on). |
| `role-queries.ts` | A role's work, read for its window and its history (team-roles.md): with its cache key, read again while the team is on it. |
| `role-tasks.tsx` | Where a role's open tasks are (team-roles.md, The room). Only what waits for the person asks for attention: a framed marker with a soft beat (still under reduced motion). |
| `role.service.ts` | API calls for one role of the team (team-roles.md): its work. |
| `shot-select.tsx` | Picks how a scene of a video is filmed (videos.md, One-shot videos), each by its name with a line of what it is, or leaves it to the team (null). UI only. |
| `storyboard-editor.tsx` | A video's storyboard, edited (videos.md, The storyboard): its scenes as summary rows in the video's order, added, moved, removed and opened one at a time. |
| `style-select.tsx` | Picks a campaign's look (plan-and-tasks.md, The look), each by its name with a line of what it is. UI only. |
| `team-queries.ts` | The team's read, with its cache key: a workspace's roles and where each one's tasks are. |
| `team.service.ts` | API calls of the team module. Hooks and queries call these, never `api` directly. |
| `use-plan-answers.ts` | The two answers to a campaign's draft plan, wherever it is read (plan-and-tasks.md): asking the Team chat for it again (`note`: what to change) and approving it. Each answers the whole plan, which is shown as saved. |
| `use-put-on-options.ts` | The query itself, for a place that shows its loading and its failure. |
| `use-team-role.ts` | One role of the workspace's team, from the team's read. Undefined while it loads, when it failed, or for an id the team has not. |
| `video-shots.ts` | The shots a scene of a video can be filmed as (videos.md, One-shot videos), in the order they are offered. The list is the API's (video-shots.ts), which checks it again; the names are in messages.ts. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/ai` | a role's answer is an AI action, and a conversation may be about a campaign | `AutoApprovals`, `CHAT_ACTIONS`, `Drop`, `MAKES_NOTE`, `MadeBy`, `MediaRunner`, `Proposals`, `SUGGEST_AHEAD_DAYS`, `Suggestions`, `WAITING_LISTED`, `WRITES_NO_WORDS`, `WaitingItem`, `WaitingState`, `WaitingWork`, `dropAt`, `weekOf` |
| `core/auth` | the signed-in person who asks | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the colours and fonts that what is put on a picture or a video is written in | `BrandKits` |
| `core/brief` | the language of the workspace's content, and its link where the store has no public address | `Briefs`, `BusinessDetails` |
| `core/files` | the product's photos are the workspace's pictures | `Files`, `LogoSide`, `MarkPalette`, `MarkValues`, `POST_DESIGNS`, `POST_DESIGN_NOTES`, `POST_LAYOUT_DEFAULT`, `PostDesign`, `PostLayout`, `endCard`, `logoOverlay`, `logoToShow`, `marksPalette`, `withHeadline`, `withMarks` |
| `core/flags` | `agents` turns the team on | `FeatureFlags` |

**Tests**

- `apps/api/src/modules/core/team/domain/campaign-styles.spec.ts`
- `apps/api/src/modules/core/team/domain/page-kinds.spec.ts`
- `apps/api/src/modules/core/team/domain/picture-products.spec.ts`
- `apps/api/src/modules/core/team/domain/picture-takes.spec.ts`
- `apps/api/src/modules/core/team/domain/product-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/put-on-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/role-work-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/roles.spec.ts`
- `apps/api/src/modules/core/team/domain/team-proposals.spec.ts`
- `apps/api/test/integration/product-designer.int-spec.ts`
- `apps/api/test/integration/team.int-spec.ts`
- `apps/dashboard/e2e/team.spec.ts`
- `apps/dashboard/src/lib/model/model-export.test.ts`
- `apps/dashboard/src/modules/team/features/history/role-history.page.test.tsx`
- `apps/dashboard/src/modules/team/features/product/product.page.test.tsx`
- `apps/dashboard/src/modules/team/features/review/campaign-review-card.test.tsx`
- `apps/dashboard/src/modules/team/features/review/task-review-card.test.tsx`
- `apps/dashboard/src/modules/team/features/room/room-rules.test.ts`
- `apps/dashboard/src/modules/team/features/room/room.page.test.tsx`
- `apps/dashboard/src/modules/team/shared/clip-lines.test.ts`
- `apps/dashboard/src/modules/team/shared/draft-video.test.tsx`
- `apps/dashboard/src/modules/team/shared/draft-views.test.tsx`
- `apps/dashboard/src/modules/team/shared/on.test.tsx`
- `apps/dashboard/src/modules/team/shared/sound.test.tsx`
- `apps/dashboard/src/modules/team/shared/storyboard-editor.test.tsx`
<!-- /code-map -->
