# Plan and tasks

**Apps:** api, dashboard, admin
**Status:** built, behind `agents`. Built 2026-12-15 (plan 08, step 8): the Team chat's plan, editing and approving it, the worker jobs that run its tasks into drafts, reviewing a draft, and the staff's numbers, retry and cancel. Added since: 3D models and the Product designer (2026-12-16, team-roles.md), the Tasks page and auto-approve (2026-12-21, plan 15), the notices and a lost task starting again by itself (2026-12-24).

## Purpose

A campaign's work starts from a plan the person approved, so nothing runs and nothing is charged that they did not agree to. The Team chat writes the plan in one AI action; the person changes or removes tasks and approves it; each line then becomes a task for one role.


- **Ask again with a note** (plan 15, stage 6): `plan_draft` takes an optional `note` (up to 1,000 characters). With it the Team chat is given the draft as it is and what to change, and writes the plan again from both. Without it, a new plan. Every review screen now has the same three answers: rate it, approve it, or ask again with a note (a task's draft and one picture of a set, a product draft's part, a site's group, a page, a 3D preview, the plan).

## Tasks

Built 2026-12-21 (plan 15, stage 7). One page of every task the team was given (`/w/{workspaceId}/team/tasks`, "Tasks" in the menu; `task_list`, which also answers how many need you, `needsYou`): what waits for you first (a draft to review, then a failed task, then a task paused for something you can end), then what is being made, then the latest done; tabs for each with the count that waits for you, a filter by role (both kept in the address, `?group=`, `?role=`), and by campaign or chat through the API (`campaignId`, `chatId`). Each row opens its review window, and one approved by its role's auto-approve says so. Cancelled tasks are left out; up to 50 a group.

- **One name for the list** (2026-12-25, plan 17 stage 2): what waits for the person is "Waiting for you" ("مستنياك") everywhere: the Tasks tab, the Dashboard's list and the search. A task's own status keeps its word ("Needs review"), and the team room counts a role's drafts "to review": those name one task's state, not the list.
- **What is counted as waiting for you** is the API's (`needsPerson` in `task-rules.ts`, the one rule the list's groups, its order and `needsYou` read): a task in review, a failed task, and a task paused for a reason a person ends (`PERSON_ENDS_CODES`: `credits_exhausted`, `plan_required`, `brief_incomplete`). A task paused for a switch or a service that is off (`ai_unavailable`, `ai_media_closed`, `ai_video_closed`) is nobody's to settle and stays with what is being made. Before 2026-12-25 no paused task was counted.
- **Tasks in the side menu carries that count** (`TasksBadge`), like Orders and Messages, on any page and on its group when it is closed; It counts tasks only: what waits elsewhere too (a product draft, a site proposal, a draft page) is on the Dashboard's list (workspace-home.md) and in the chat's "What's waiting for me" ([ai-and-chat.md](ai-and-chat.md)).
- **A paused task says so** (2026-12-25): its badge is **Paused** (the warning tone) wherever a task's status is drawn, never "Queued", with why as a second line (`TaskStatusBadge`, `isPaused`: queued with a reason). Where the reason is the person's to end, the way is beside it (`PausedWay`, the same rules as the top bar's usage menu): for credits the owner and admins get the way to billing, a member is told who adds them; for a plan the owner gets the plans, anyone else asks the owner or is told who chooses; for the brief the owner and admins get the way to preparing the workspace.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Plans)
    participant M as text model
    D->>A: plan_get
    A-->>D: no plan, and whether the Team chat can be asked
    D->>A: plan_draft
    A->>M: one action, team.plan (brief, goal, summary, latest messages, the roles, products, the person's own direction if any)
    M-->>A: the direction and a task list in JSON, each task with its brief
    opt the answer is not a valid plan
        A->>M: the same request, once more
    end
    A-->>D: the draft plan
    loop until the person is happy
        D->>A: plan_editDirection, plan_editTask (its text and its brief), plan_removeTask (or plan_draft again)
    end
    D->>A: plan_approve
    A->>A: a task per line: queued, or waiting for another task
    A-->>D: the approved plan with its tasks
```

- **Only an approved plan creates work** (decided 2026-12-13). A draft plan is lines the person edits; tasks exist only after approval.
- **Who can be asked.** Every workspace has every role (team-roles.md), so a plan can always be asked for. The Team chat only plans: no task is for it.
- **What the Team chat reads:** the compiled brief (workspace-brief.md), the campaign's goal and working summary, the chat's latest 8 messages, the roles it may give work to (every role that makes things for a campaign; never the Product designer, the Web designer only where a landing page can be made: [custom pages](sites/custom-pages.md), and the Videographer only while videos are on, flag `ai_video`: [videos.md](videos.md), In a campaign's plan), and the brief's product names.
- **What it answers:** the campaign's direction, and at most 10 tasks, each with a role, what to make (up to 300 characters), the products it is about, at most one earlier task it waits for, and for a role that has one its brief (Briefs, below).
- **The answer is checked** (Zod). Not a plan: no JSON, no task, more than 10, a role it may not give work to, or a task waiting for one that is not before it. It is then asked for once more, told exactly what was wrong; a second failure answers `plan_failed`. A plan that reads and of which a part does not (a brief, a price with no product; 2026-12-26, stage 12) is asked for once more too, and the better of the two is kept: what is still lost is stored on its line (`dropped`, ai-and-chat.md, Proposals), said under the task on the plan page, and cleared when the person changes its brief. A product name that is not in the brief is dropped and the task stands.
- **Both attempts are charged**, and added to the campaign's credits. No cost is shown before; the plan shows the credits it used.
- **Editing a draft:** write the direction, change what a task asks for and what was decided for it, or remove it. A task that waited for a removed one waits for nothing. Removing the last task removes the plan. There is no adding a task by hand.
- **Asking again** replaces the draft, with any changes made to it.
- **Approving** makes a task of each line with the same id: `queued`, or `waiting` when it starts from another task's approved draft. On the plan page an approved plan is read only (`plan_approved`); it is changed in the campaign's chat (next line). Approving twice changes nothing.
- **One request for a plan at a time** per campaign (`plan_running`).
- **Changing an approved plan** (decided 2026-12-26, the owner: edit and approve again) is asked in the campaign's chat. With every reply the Team chat is told what the campaign has: its tasks by id and its posts with their days on Cairo's clock (`Plans.standing`). It proposes only the tasks that change or are new, a changed one naming the task it `changes`, and confirming approves the plan again (`Plans.reapprove`). A task of the same role takes the other's place: that one is cancelled and names it (`replacedById`), so its draft reads as outdated and not as discarded, and the plan no longer lists it (ai-and-chat.md, When a card is outdated); its posts that have not gone out come off the calendar at once, and what waited for it waits for the new one. A picture or a video asked for posts that stay starts from them; the words, day and time stay, and the picture is put on them once approved. One that does not say which posts it is for goes to the posts that have none, or the campaign's only ones. Until then such a post keeps its day and may go out as it is. Everything not named stays, a post that went out is never touched, and a task's posts are stored once (`posts_stored_at` on the task). The card says it changes an approved campaign (note `changes_approved`). A task no longer there is refused with `plan_changed` and nothing changes. The rule is `changedPlan` (pure), and `Plans.wouldReplace` answers by the same reading what a card still waiting would replace. A chat that started more than one campaign is told of each (at most 3).
- **A campaign's state** follows its plan and tasks (ai-and-chat.md, Campaigns): a draft until the plan is approved, being prepared while tasks are open, created once every task that was not cancelled is approved.
- **Task statuses:** queued, waiting, working, in review, approved, changes requested, failed, cancelled. Approved and changes requested are reached by reviewing a draft (below).

## Briefs

Built 2026-12-25 (plan 17, stage 3; the owner: "the plans decide everything", "add the direction and the visual brief to the plan"). A plan says **what** each piece is; the role works out **how**. Composition, light, camera movement, layout and the actual words stay the role's craft.

- **The direction** is the campaign's: a few lines everything made for it follows (the idea, the mood, the setting or occasion, the one thing to get across), at most 600 characters (`DIRECTION_MAX`). It is stored with the plan (`CampaignPlan.direction`), shown at the top of the plan page and on the chat's card, and given to every role's task in one place, right after the goal (`taskRequest`, `directionNote`); a landing page's request carries it the same way.
- **A direction the person wrote is theirs** (`plan_editDirection`, `directionEdited`): asking for the plan again keeps it, and the Team chat is given it to write the plan to. Emptied, the next plan writes one anew. An approved plan's direction is final.
- **A brief is what was decided for one task**, one shape per role, defined once (`task-brief-rules.ts`: the reader, the bounds, the DTO beside it, and the text the Team chat is told, `BRIEF_SHAPE`) and used by a plan's line and by the chat's card item alike (ai-and-chat.md, Proposals):

  | Role | Its brief | What stays the role's |
  | --- | --- | --- |
  | Designer | `{"pictures": [{"shows", "products": [{"name", "photos"}], "format"}]}`: up to 8 pictures, each with what it shows in a line (200 characters), the products it shows (none, one, or up to 5 together), each with the photos of that very product it is drawn from (file ids), and a format or none | the composition, the light and the style; pictures for posts no decided picture suits |
  | Videographer | `{"video": storyboard}` ([videos.md](videos.md), The storyboard): scenes in order, each a picture brought to life or the product in a setting, the shape, whether it loops | how each clip moves |
  | Web designer | `{"page": {"kind", "purpose", "sections"}}`: what kind of page it is ([custom-pages.md](sites/custom-pages.md), The kinds of page), what it is for, and up to 8 sections in order with a line each only where the person wants others than the kind's | the layout and the words |
  | Social manager | `{"posts": n, "mix"}`: what the posts are ([posts-and-calendar.md](posts-and-calendar.md), How posts are written) and how many posts it writes, 1 to 30 (`POSTS_PER_DRAFT_MAX`); the same post on two channels is two | every word of them, and their days and hours where the person named none |

- **The number of posts is a promise that is checked.** The Team chat always says it (a plan or a card without it is one of the things it is asked to write again), the person sees it and changes it before approving, and the Social manager is told to write exactly that many, with room to write them all (`postsTokens`). A draft that holds fewer (`missingPosts`, by the same reader that puts posts on the calendar) is asked for again once, charged, and the fuller of the two is kept. One that is still short waits for a person even where the role approves by itself, and is logged (`task.posts_missing`, numbers only). Changes a person asks for on a draft are not held to the number: they may want fewer. A task stored with no number is not counted

- **Storyboard patterns** (`STORYBOARD_IDEAS`, 2026-12-25, plan 17 stage 6; [videos.md](videos.md), Storyboards the Team chat knows): with the shape, the Team chat is told a few storyboards worth writing (an offer, a collection, a looping opener, a detail close-up, an occasion) as patterns, never kinds: a plan's video is still whatever its storyboard says.
- **One reader** (`readBrief`, `readStoryboard`): what the Team chat wrote, what a person sent and what is stored are all read by it, so what is stored is what it built. Only the role's own part is kept; a line too long is cut; a picture that says nothing, an empty section and a scene with nothing to start from are dropped alone; nothing left is no brief. A key it does not know is not stored (a picture's `on`, what is put on it, is reserved for plan 17's stage 5).
- **Photos in a brief** are the person's own. From a chat, a brief names only the photos its campaign carries (those sent in that chat). A plan asked for on the plan page names none, since the Team chat is given none there; the person adds them on the line. Edited by a person, any picture of the workspace may be named, and one that is not is refused (`validation_failed`, `brief`, `exists`).
- **Edited before approving**, on the plan page (a line opens with its text and its brief, lists as summary rows opened one at a time) and on the chat's card; `plan_editTask` takes the text and, when the brief changed, the brief (an empty one clears it; left out, it stays). A storyboard that cannot be made is refused, not trimmed. After approval a brief is read only: the task holds it (`CampaignTask.brief`).
- **What the role is told:** the Designer the decided pictures first, in order, each with its products and their photos by their place, and which product is not shown for want of a photo, and that posts none of them suits still get a picture (`briefNote`); it is given each decided picture's own photos. The Web designer what the page is for and its sections. The Videographer its storyboard, scene by scene (`storyboardNote`).
- **A draft shows its brief** where it is reviewed: the direction and what was decided, under "What was decided", closed when long (`TaskWorkDto.direction`, `brief`).
- **Who can be given work is one answer** (`PlanMakers.of`, from `makersNow`): a plan asked for on the page, a campaign a chat proposes and what the Team chat is told in both read it, so the chat is told only the roles that can work in this workspace now, and why a kind of work is not there (no page while the store has no address, no video while videos are off). A campaign confirmed with work for a role that cannot do it is refused with the reason: `plan_page_unavailable`, `plan_video_unavailable` (409), before any campaign is started.
- **The plan's answer has room for it:** at most 3,500 tokens (1,500 before), and a chat's reply 4,096 (2,048 before). Only what is written is charged; the credits held before the call grow with the cap and are given back.
- **Nothing is audited or kept apart:** editing a direction or a brief is a plan edit (`plan.edited` in the log, no text in it), and both go with their plan and task (the retention rules of `team.campaign_plans` and `team.campaign_tasks`).

### What a brief puts on a piece

A Designer's picture and a Videographer's storyboard may carry `on` (ai-media.md, What goes on; videos.md, What goes on a video): for a picture, the items and their place (a headline, a band or a corner card); for a video, the logo and an end card with its items. It is part of the brief's one shape (`task-brief-rules.ts`, read by `readPictureOn` and `readVideoOn`), so it is written by the plan or the chat, edited on the plan's line and the card before approving (each item shown with the value it would carry now, from `putOn_options`), read only after, and shown with a draft in review under "What was decided". A brief kept before 2026-12-25 has none and reads as before. An item that names nothing to read (a price with no product, an offer with no discount) is dropped by the reader.

A draft says what was chosen and is not on it (`leftOff`: the item, the picture of the set, and why), under "Left off this draft". When one picture of a set is made again, what was decided for it is read again and put on it again; the note for the others stays.

## Running the tasks

```mermaid
flowchart TD
    approve[plan_approve, plan_retryTask, staff retry] --> wake[a run job for the workspace]
    sweep[every minute: workspaces with work nobody runs] --> wake
    wake --> lock{another run of this workspace?}
    lock -- yes --> stop[ends: that run takes the work]
    lock -- no --> flag{agents on?}
    flag -- no --> wait[tasks stay queued]
    flag -- yes --> next[the oldest ready task becomes working]
    next --> make[its role writes: one AI action, credits held first]
    make --> designer{the Designer?}
    designer -- yes --> picture[a picture from that text: one media action]
    designer -- no --> draft
    picture --> draft[draft version 1, task in review]
    make -- credits, plan, brief, a switch --> paused[queued again, with the reason]
    make -- nothing usable --> failed[failed, with the reason]
    draft --> next
```

- **Tasks run in the worker, one at a time per workspace** (decided 2026-12-13): a lock per workspace in Redis, which is the run's sign of life: the run renews it every 30 seconds while its process lives, so it is gone 2 minutes after the worker dies. Several workspaces run side by side.
- **A ready task** is a queued one, or a waiting one whose task is approved (or gone). The oldest first.
- **What a role reads:** its instructions and the compiled brief (the same for every task of that role in the workspace, so the provider's cache can hit), then the campaign's goal and working summary, the task's products, the approved draft it starts from, and the task.
- **A task is one AI action by its role** (`team.task`) that ends as a draft. The Designer's is more: the role writes the descriptions, then the image model makes each picture of the set from its description (`team.design`, ai-media.md; The Designer's pictures, below).
- **A made picture is a temporary file** like every file the team makes (files-and-storage.md): kept only if someone saves it, or once a campaign's post uses it (Reviewing a draft, below).
- **Credits are held before each model is called**, by the same runners as every AI action, and what was used is added to the task, its draft and the campaign. A picture that was not made costs nothing; the writing before it does.
- **Paused, not failed,** when the reason is not the task's (`PAUSE_CODES`): no credits (`credits_exhausted`, or `plan_required` on an account with no plan), AI unavailable (`ai_unavailable`), pictures off (`ai_media_closed`, the flag `ai_media`), an incomplete brief (`brief_incomplete`). The task stays queued with the reason and is tried again by itself after 10 minutes, and whenever the workspace is woken. A person can run it again at once (**Run again** on its row, decided 2026-12-24: credits bought should not wait ten minutes); with the reason still there it pauses again.
- **Failed** when the model gave nothing usable (`failed`), or for product shots and 3D models when the photos are gone (`photo_missing`) or do not show what was asked for (`photo_mismatch`; team-roles.md; a product scene video's photos too), or for a video when one of its pictures shows a person's face (`picture_has_face`; videos.md). A person or staff run it again; it is charged like the first time.
- **Safe to run twice.** A task is taken by one run only (a single conditional update), so a job run twice makes nothing twice. A draft that comes back after staff took its task back is dropped.
- **The flag off** stops new tasks from starting; one already working finishes. Queued tasks start again when it is back on.
- **A task whose run died starts again by itself** (decided 2026-12-24, after a worker restart left the Designer "working" with nobody drawing): each minute the sweep looks for a task that is working in a workspace no run holds (`TaskRunner.recoverLost`) and queues it again, so a deploy or a crash costs a few minutes and no staff. What the dead run spent stays spent, and the work is made again from the start. A task recovered more than `TASK_RECOVERIES` (2) times in a day fails instead (`task.gave_up` in the logs): one that takes its worker down each time must not run and charge for ever. A run that was alive after all (its lock lost to a Redis fault) finds its task taken back and drops its draft, as when staff take one back.
- **Stuck:** a task working for more than 30 minutes: its run is alive and not ending, or the sweep could not recover it. Staff run it again or cancel it.
- **Cancelling** a task cancels the tasks waiting for it: they could never start.

A locked workspace ([renewing-lines.md](billing/renewing-lines.md)) is skipped: its tasks wait in the state they are in, spend nothing, and start again within a minute of it being unlocked.

## No two pictures alike

A campaign's pictures are one family and never the same picture twice (asked for by the owner). The look, the colours, the fonts and the logo stay; four things change from picture to picture, each given by code in order, as a campaign's posts get their kinds:

- **An opening post.** The first picture of every campaign is a post of words (`CAMPAIGN_OPENING`, the `type` design): the campaign's idea or its occasion in a headline, with no product, on a backdrop decorated for it. It is the first whatever design was picked for that picture (`designOf`); the Team chat is told to write its headline and name no product for it. Work asked outside a campaign has no opening post.
- **The design.** The one the Team chat or the person picked for the picture, else the look's own designs in turn after the opening (`designAt`).
- **The take.** How the product is seen: alone from the front, from a three-quarter angle, in the place it belongs, from above, from low with a long shadow (`PICTURE_TAKES` in `picture-takes.ts`), in turn among the pictures that show a product, said to the image model after the Designer's words (`takeNote`). A take changes the angle and what is around the product, never the product's state: the further a model turns a product from its photo, the more of it it invents.
- **The ground.** Every second picture stands on the other of the brand's two grounds, its main colour and its paper colour (`groundAt`); a night ground alternates with the main colour.

Tried once on a real image model: four posts from one phone snapshot of a bottle. How the accent is kept on a paper ground and how a panelled picture keeps its subject's foot clear: ai-media.md, A designed post.

## The look

One look for a whole campaign, so its pictures and its videos are one set (asked for by the owner). A direction in free words was not enough: each role read its own light and colours into it.

- **Thirteen looks** (`campaign-styles.ts`): natural daylight, clean studio, bold colour, dark and dramatic, golden hour, magazine, retro film, city night, futuristic (for electronics), fresh and icy, paper craft, handmade, festive. Each is one fixed text (the light, the setting and its materials, the colours, the lens, the finish) and a line of how a clip in it moves. All are photographed, never drawn, since videos wear them too and are realistic by rule. None says anything of the product.
- **Chosen once**: by the Team chat with the plan or the campaign it proposes (`STYLE_SHAPE`), shown on the card and on the plan under the direction, and changed there before approving. A plan that names none has `natural`. A look the person set stays with their direction when the plan is asked for again. A task added to an approved campaign keeps its look; a changed plan that names another changes it for what is made from then on.
- **Added by code, not by a role**: `styledPrompt` puts the same words, with the brand's main and accent colours, after what the Designer or the Videographer wrote for every picture and every product scene's still; `styledMovement` tells every clip to keep its first picture's look and gives it the look's movement. The roles are told it (`styleNote`) so their words do not fight it, and a draft keeps their words alone.
- **It takes the store's look's place** in a campaign (team-roles.md, The store's look), which stays for work asked directly. The landing page's Web designer is told it as well.
- **A layout with each look** (`layoutOf`, asked for by the owner): the designs its posts take in turn when none is picked for a picture, their tone (loud, calm, elite or tech), their ground (the main colour, the paper colour or a night one) and how the headline is set. How it is drawn: ai-media.md, A designed post. Fonts and colours stay the brand's.
- **Limits.** The product keeps its own colours. A photo the person sent and that a video animates as it is keeps its own look. The same words make pictures alike, not identical. Not tried on real models yet: the words are longer (about 750 characters more for a still, 300 for a clip), so check the chosen models take them.
- **Where the method comes from:** public skills for social posts were read, and only their method was taken: one fixed style block sent with every picture, the light said first, few colours, one subject, room left empty; and for the layout one equal margin, one large headline of few words, contrast of 4.5 to 1, a clear order from headline to contact, and a tall picture's top and bottom left free ([social-post-designer](https://github.com/sakibworkspace/social-post-designer-skill), [marketingskills](https://github.com/coreyhaines31/marketingskills), both MIT). Left out, as they go against our rules: words drawn by the model, cards and infographics, illustration, camera brands. The words of the looks are ours.

## The Designer's pictures

- **A Designer's task makes a set of pictures, not one** (decided 2026-12-15): up to 8, each charged like one picture. Its draft keeps every picture with what it was made from, its shape and the posts it is for (`TaskDraftPicture`).
- **After the Social manager, a picture for each post.** A Designer's task that waits for a Social manager's task is given that draft's posts, numbered as they will be stored, in place of the draft. It names the posts each picture is for. Two posts share a picture only when they say the same thing on channels that take the same shape.
- **The Team chat is told how to ask** (`PICTURES_PLAN_NOTE`): one Designer task that waits for the posts task, never one picture for many posts.
- **A plan's pictures belong to its posts, by code** (decided 2026-12-24, after a campaign stored twelve posts with no picture: the Designer had been planned beside the Social manager, not after it). When a plan is read (`parsePlan`, so a written plan and one proposed in a chat alike), a Designer line that waits for nothing, in a plan whose posts no Designer line makes pictures for, is made to wait for the Social manager's line and placed after it (`picturesAfterPosts`): it is then given the posts, and each post gets its picture. A Designer line that already waits for something is left as planned.
- **The business's logo is on every picture, at one place** (decided 2026-12-24, the owner). A workspace with a logo has it put on each picture the Designer makes for a campaign: its own file (the one its pages show, `logoToShow`; the one for dark backgrounds where that place is dark), whole and in its own shape, at the top, at one size (`LOGO_MARK`, `withLogo`), on one side for the whole campaign: the edge its headlines keep (`logoSideOf`; it was always the left before). It is put by plain image work after the model drew, never drawn by a model, so it is the same on all of them and never altered; no credits. The Designer is told (`logoPlaced`) to keep that place calm and to ask for no logo or wordmark. A logo whose file cannot be read is left off and the picture kept as drawn (`task.logo_not_placed`); a workspace with no logo gets none. Not on product shots or 3D models, nor on a store's pictures.
- **No post is left without a picture:** a task makes at most 8 pictures (`DESIGN_PICTURES_MAX`), so with more posts the Designer gives a post with none of its own the picture of the post closest to it, in a format its channel takes, and names both in that picture's heading. The Team chat is told the cap and never promises more.
- **A product is shown from its photo, or not at all** (decided 2026-12-24: a campaign's pictures showed a bottle the business does not sell, its price range read as sizes). A campaign proposed in a chat may carry the photos of the product the person sent there (`photos`, held to that chat's own pictures); they are kept on the Designer's task (`sourceFileIds`) and given to the image model with every picture, which draws the product from them, unchanged (`PRODUCT_FROM_PHOTO`). With no photo, or an image model that takes none, the pictures are generic, in the business's identity (its colours and style in a setting, light, shapes or textures), match the occasion the campaign is for by one or two signs of it, a lantern for Ramadan (`GENERIC_PICTURE`; none is added when nobody named one), carry the logo like every campaign picture, and show no product, not even a plain or unbranded one standing in for it (the owner's choice). The Designer is told so with every such task, whether or not it names a product, over whatever a post or a decided picture asks for, and says it in a note (`PRODUCT_NOT_SHOWN`); the image model is told as well, by code (`NO_PRODUCT_RULE`, `withoutProduct`). It never describes a product's look from the brief's words.
- **Several products** (the owner's choice: a business may be a marketplace, and the person decides whether products are shown apart or together). `picture-products.ts` holds the rules:
  - Each picture names its products, and each product its own photos. A picture is drawn only from the photos of the products in it, so one product never stands in for another.
  - Up to 5 products may be in one picture (`PICTURE_PRODUCTS_MAX`), and a campaign carries up to 12 photos (`CAMPAIGN_PHOTOS_MAX`). The image model is told by code which photo is which product and never to mix two (`togetherRule`).
  - When the image model takes fewer photos than there are, each product gives its first photo before any gives a second. A product there is no room for is not shown, and the Designer is told.
  - A product with no photo is in no picture. The card says so (`some_products_without_photo`) and names it under the picture, and a photo can be added there or on the plan page.
  - In a campaign about several products, a photo the Team chat tied to no product is asked about once more (`not_tied`), never guessed. About one product, its pictures are given its photos.
  - A picture the Designer adds to the decided ones shows the product only when the whole campaign is about that one. Otherwise it is generic.
  - The Designer sees at most 4 of the photos (`AI_IMAGE_MAX_COUNT`); each picture is still drawn from its own.
- **Posts have one writer:** the Social manager writes every post whole, its caption included. No role writes captions for another to post (the Copywriter, which did, was removed 2026-12-24), so a campaign of posts has one draft of them to review, not two.
- **One brief for every picture** (`PICTURE_NOTE`, the base of every picture the team makes): the Designer writes what an image model can show, in English, in a fixed order: subject, composition, setting, light, style, the brand's colours. No words are drawn on any picture (since 2026-12-26, [ai-media.md](ai-media.md), Words on a picture). A set keeps one style and never repeats a picture. No logo it was not given, no other brand, no real person, no price or claim the brief lacks.
- **Four shapes**, chosen from the post's channel: square, portrait, tall and wide, the longest side 1024. A model that does not take a shape draws it square.
- **How the Designer writes a set:** each picture is a block under `### Picture: posts <numbers> | <format>`. A draft with no such heading is one square picture.
- **A set cut short is kept:** when a picture after the first cannot be made (credits ran out, the model failed), the pictures already made are the draft (`task.set_cut_short` in the log). When the first cannot be made, the task pauses or fails as before.
- **Which picture a post gets** (`pictureForPost`): the one that names it; when no picture names any post, the picture in the same place; a set of one goes with every post. Otherwise none.
- **Reviewing** shows every picture of the set in its shape, with the posts it is for. Approving is for the whole set. Changes are asked for on the whole set, or on one picture with its own note (decided 2026-12-15): the Designer writes that one picture again from its description and the note, only it is drawn and charged, and the next version of the draft holds it with the others unchanged (`CampaignTask.changePicture`, cleared with the note).

## Reviewing a draft

- **A person decides on every draft** (built 2026-12-15): a task in review is approved, or sent back with a note of up to 1,000 characters. Anyone who can open the workspace decides.
- **Where:** the role's window in the team room (team-roles.md, The room), the task's row on the campaign's plan (**Review the draft**), a row of the Tasks page, a row of "Waiting for you" on the Dashboard (workspace-home.md), a row of the campaign's own page (ai-and-chat.md, Campaigns) and, for a 3D model, the product studio. All show the same card.
- **A draft is lean to read** (decided 2026-12-24, the owner: the drafts were a wall of text). What a person decides on is shown first and short, and the text behind it is one click away. A Social manager's draft is shown as its posts, one short row each (channel, day and time, the words, the call to action, the hashtags), read by the API with the reader that stores them (`TaskDraftDto.posts`, `splitPosts`), with **The draft as written** closed under them. A set of pictures shows the pictures, with **Made from these descriptions** closed. Any other text over 600 characters shows its start and opens in place (**Show all**).
- **A draft reads as it was written** (decided 2026-12-15): headings, lists and tables are shown formatted, by the one component every reply and draft goes through (`RichText` in the dashboard's `lib`). A wide table scrolls inside its card.
- **Approving** ends the task. A task that waited for it starts, from this draft. The last approval of a campaign creates it and puts its posts on the calendar (posts-and-calendar.md).
- **Approving says what happens next** (2026-12-25, plan 17 stage 2; `AfterApproval`), on the card, with the way there. A campaign's posts: "on your calendar" with **Open the calendar** once the campaign is created, and until then "once every task of this campaign is approved" with **Open the plan**; which of the two is the campaign's own state (`CampaignDto.state`), read from the API and never worked out from the tasks. A campaign's pictures: with those posts. A video, and shots or a full 3D model asked for directly: kept in Files, with **Open Files**. A landing page: a draft page of the store until the person publishes it, with **Open the page**. A plan whose campaign is created says so above its tasks with **Open the calendar**.
- **A failed or paused task is run again from its card** too (2026-12-25): **Run again** on the card of a campaign's task calls `plan_retryTask`, as its row on the plan does, for anyone who can open the workspace; work asked for directly keeps its own run again and discard.
- **Asking for changes** makes the task `changes_requested` and keeps the note on it. The role writes the whole draft again from its last draft and the note: the next version, charged like the first. The note is cleared once that draft is made, and is never logged.
- **What a draft used is said with it** (2026-12-25): the card shows the credits making that draft took (`TaskDraftDto.credits`: its text and whatever was made with it, as charged; that version alone, so a draft made again says its own). Nothing where nothing was charged, and never an estimate before. The plan's row keeps the task's total, every draft and failed try counted (`PlanTaskDto.credits`).
- **Only a task in review is decided** (`task_not_in_review` otherwise), so two people deciding at once cannot both win.
- **A picture that is approved is still a temporary file** until someone saves it to the library (later-decisions.md), with one exception (decided 2026-12-24): a picture a campaign's post uses is kept when the posts are stored (`Posts.keepUsed`), counted in the account's storage from then. Where storage refuses it, the post stays, the picture stays temporary and `post.picture_not_kept` is logged (posts-and-calendar.md).
- **The team makes text, pictures and short videos made from pictures** (2026-12-25; text and pictures only since 2026-12-15): every role, the Team chat's plan and the campaign chat are told so in one text (`MAKES_NOTE`). A video always starts from pictures, a clip for each, and has light instrumental music and, when asked, a voiceover (since the same day, plan 17 stage 4; videos.md, Sound); the team makes no filmed footage, nobody seen speaking, no song, no sound on its own and no long video, and for those offers the script, the shot list, the caption and a cover picture.
- **A video's storyboard carries its sound** (2026-12-25): `sound` in the Videographer's brief, music on and a voiceover off unless it says otherwise, written by the Team chat on a plan's line like the scenes, edited there before approving and shown with the draft in review. A plan stored before reads as music on, except a task whose video was already made.
- **A plan may give the Videographer a task** (2026-12-25, [videos.md](videos.md)): one video, which is whatever its storyboard says (Briefs); with none, it is made of the pictures of the Designer's task it waits for. Its draft is the video with the lines it was made from; changes make the whole video again, and it is never approved by itself. `ai_video_closed` pauses its task like the other switches.

### What approving does

Built 2026-12-26 (plan 17, stage 10). `task_approval` answers what approving the draft in review would do now, and changes nothing; the chat's card says it in words above **Approve**.

| `effect` | What happens |
| --- | --- |
| `full_model` | a 3D model's preview: the full model is made next |
| `kept` | work asked for directly is saved to the workspace's files; nothing is posted or published |
| `campaign_continues` | the campaign has other work not approved yet (`remaining`); `starts` names the roles that begin from this draft |
| `campaign_created` | the last approval: `posts` are put on the calendar, each with its channel, its time and what stands in its way (`reason`, the calendar's own answer) |
| `campaign_done` | the campaign's posts are on the calendar already, and this adds to it |

`mayApprove` says whether the caller may. It is worked out with the readers that approving itself uses (`Posts.previewOf`), so the two cannot differ.

## Notices

Decided 2026-12-24 (the owner: a toast when something was queued or done, with a link to where to view it).

- **What is told**, on any page of the workspace, as a toast at the bottom of the page: work that started ("Your team is on it"), a draft ready ("Ready for your review"), a draft approved by its role's auto-approve ("Done, and approved for you"), work that failed ("This didn't work"), and work that is paused ("Work is paused", since 2026-12-25). A "ready" toast goes as soon as its draft no longer waits, wherever it was answered (since 2026-12-26, `settleReadyToasts`): at once for one's own answer, at the next reading for a teammate's; one about several says how many are left. One task shows its role and what it makes; several of one kind at once are one toast with their count.
- **A paused task is told once per reason**: when it pauses, with why in the toast; not again each time it is tried by itself and pauses the same way, and again if the reason changes. Where the reason is credits or a plan and the person may settle it, the toast's button leads there (**Buy more** or **Billing**, **Choose a plan**); otherwise **See why** opens the Tasks page.
- **Each has the way there**: **View**, **Review** or **See why** opens the Tasks page on that group (being made, waiting for you, done), or the product studio for one 3D model. A draft that was asked for in a chat is reviewed there: its **Review** opens that chat at its card (since 2026-12-26; `/w/{workspaceId}?c=&work=`), a campaign's at the campaign's one card. A person already looking at that chat is not told: the card shows it.
- **What is not told**: what was already there when the page opened, and what the person did themselves (approving, asking for changes, approving a preview into the full model).
- **How it knows**: the dashboard reads the workspace's tasks (`task_list`) every 5 seconds while something is being made and every 30 seconds otherwise, and compares them with the last reading (`task-notice-rules.ts`); the worker that runs tasks has no live connection to speak through (realtime.md). Something the person started is seen at once, since their action reads the tasks again. Only while the tab is in view, behind `agents`, and not on the onboarding page or over a suspended account.
- **The toast itself** is shadcn's Sonner in `@orvistra/ui/ui/sonner`, drawn as the component sheet's toast: a bar in the ink colour with its action as a link (`--orvistra-toast-link`). The shell renders its place once; other work that finishes while the person is elsewhere tells it the same way: the Store manager's drafts ([store-manager.md](commerce/store-manager.md)) and a custom design request ([custom-designs.md](sites/custom-designs.md)), each with its own rules in its module and the shared cut of a title in `lib/notices.ts`.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/campaigns/{campaignId}/plan` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; flag off: a notice in its place |
| dashboard | `/w/{workspaceId}/team/tasks` (`?group=needs_you`, `working` or `done`; `?role=`) | anyone who can open the workspace | as the plan page |
| admin | `/ai`, the card "The team's tasks" | staff, `admin` | other staff: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan` | `plan_draft` | the same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_editTask` | the same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/direction` | `plan_editDirection` | the same |
| `DELETE /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}` | `plan_removeTask` | the same |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/approve` | `plan_approve` | the same |
| `POST /v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}/retry` | `plan_retryTask` | the same |
| `GET /v1/workspaces/{workspaceId}/team/tasks` (`?group=`, `?role=`, `?campaignId=`, `?chatId=`) | `task_list` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/team/tasks/{taskId}` | `task_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/approve` | `task_approve` | the same; keeping work asked directly (shots, a full 3D model): the owner and admins (team-roles.md) |
| `POST /v1/workspaces/{workspaceId}/team/tasks/{taskId}/changes` | `task_askChanges` | the same |
| `GET /v1/workspaces/{workspaceId}/team/tasks/{taskId}/approval` | `task_approval` | the same |
| `GET /v1/admin/team-tasks` | `teamTasks_get` | staff, `admin` |
| `POST /v1/admin/team-tasks/{taskId}/retry` | `teamTasks_retry` | staff, `admin` (audited) |
| `POST /v1/admin/team-tasks/{taskId}/cancel` | `teamTasks_cancel` | staff, `admin` (audited) |

Every workspace route answers `team_closed` while the flag is off; the staff routes stay open. `plan_draft` is limited to 20 an hour per person.

## Actions

```mermaid
flowchart LR
    campaign[/campaign page/] --> plan[Plan]
    plan --> ask[Ask for a plan] --> draft[draft plan]
    draft --> direction[Write the direction] --> draft
    draft --> edit[Edit a task and its brief] --> draft
    draft --> remove[Remove a task] --> draft
    draft --> again[Ask again] --> draft
    draft --> approve[Approve the plan] --> tasks[tasks with their status]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open the plan | a campaign's header, **Plan** (shown while `agents` is on); members | `plan_get` | the page's loader | no plan, the draft, or the tasks. Failed: what happened and **Try again**; a campaign that is gone: the way back to the campaigns |
| Ask for a plan | **Ask for a plan**, with a line under it that asking uses credits and the credits left; **Ask again** on a draft | `plan_draft` | the button is busy, and a line says it can take a minute | the draft's tasks. Refusals show above the plan (`plan_failed`, `credits_exhausted`, `ai_unavailable`…) |
| Write the direction | the plan's top, **Edit** or **Write one**, while the plan is a draft; members | `plan_editDirection` | **Done** is busy | the direction as saved; emptied, it is gone. Errors under the field. Read only once approved |
| Change a task | its row, **Edit**: one row open at a time, the rest wait. Its text, and under "What was decided" its brief: pictures, scenes or sections as rows, opened one at a time, added, removed and moved | `plan_editTask` | **Done** is busy | the row closes with the saved text and brief. Errors under the field; a storyboard that cannot be made is said above **Done** before sending |
| Remove a task | its row, **Remove** | `plan_removeTask` | that button is busy | the row is gone |
| Approve | **Approve the plan**; one fixed line beside it says approving starts the work and uses credits, that each draft says what it used, that nothing is posted or published until it is approved, and the credits left (`CostNote`, from `me`) | `plan_approve` | the button is busy | each task shows its status; editing is over |
| Follow the tasks | the approved plan | `plan_get`, again every 5 seconds while a task can move, every minute while one is paused | nothing: the rows change in place | each task's status, the credits it used, and why it is paused or failed |
| Run a failed or paused task again | its row, or its card in any review window, **Run again**; members | `plan_retryTask` | that button is busy | the task is queued. Refusals show above the plan, or on the card (`task_not_retryable`) |
| Open the calendar | the plan of a campaign that is created, **Open the calendar**; members | `campaigns_get` (its state) | nothing: the line shows once the state is known | the calendar |
| Read a draft | a task's row once it has a draft, **Review the draft** (in review) or **See the draft**; members | `task_get` | a loader in the window | the draft, its version, and for a picture what it was made from. Failed: what happened and **Try again** |
| Approve a draft | the draft's card, **Approve**; members | `task_approve` | the button is busy | the card and the row say Approved, and the card says what happens next with the way there (Reviewing a draft); what waited for it starts. Refused (`task_not_in_review`): said above the buttons |
| Ask for changes | the draft's card, **Ask for changes**, a note, **Send back**; members | `task_askChanges` | the button is busy | the card says Changes requested with the note, then the next draft arrives by itself. Errors show under the note |
| See every task | side menu, **Tasks**; the tabs and the role filter; members | `task_list`, again every 5 seconds while a task moves | the page's loader | the rows, each opening its review window. None: said, with **Show all** when a filter is set. Failed: what happened and **Try again** |
| Hear of work that moved | a toast on any page of the workspace (Notices); members | `task_list` | nothing | **View**, **Review** or **See why** opens the Tasks page's group, or the product studio; a paused task's toast leads to billing or the plans for who may settle it |
| See how many tasks wait | the side menu, beside **Tasks**; members | `task_list` (`needsYou`) | nothing | the count, and the list on a click. Nothing at 0, while it loads or when it did not |
| Staff: run again | admin, a failed or stuck task's row, **Run again** | `teamTasks_retry` | that button is busy | the row leaves the list. A refusal shows above the table |
| Staff: cancel | admin, a task's row, **Cancel**, then confirm | `teamTasks_cancel` | the dialog's button is busy | the row leaves the list. A refusal shows in the dialog |

## Data

```mermaid
erDiagram
    Campaign ||--o| CampaignPlan : has
    CampaignPlan ||--o{ CampaignTask : "became, on approval"
    Campaign ||--o{ CampaignTask : has
    CampaignTask ||--o{ CampaignTask : "waits for"
    CampaignTask ||--o{ TaskDraft : "made"
    TaskDraft }o--o| WorkspaceFile : "the picture (cleared when the file goes)"
    User ||--o{ CampaignPlan : "asked for, approved (cleared when the person is deleted)"
```

- `CampaignPlan`: one per campaign, with its direction and whether the person wrote it. While a draft, its lines are JSON, each with its brief; once approved the lines are emptied and the tasks carry them.
- A `CampaignTask` with no plan and no campaign is work asked for directly (team-roles.md, Product shots and 3D models): product shots, the Designer's, or a 3D model, the Product designer's (`role`, `make`): it also carries what to make, the product's photos (ids, not foreign keys), a seed, whether the full model was asked for and who asked. It goes with its workspace.
- `CampaignTask`: the role, what to make, the brief products it is about (ids, not foreign keys: a product removed from the brief is left out when shown), the task it waits for, its place, its brief (JSON, read by `readBrief`; a video asked for before storyboards has none and is read from its own columns) and its status; once it ran, the credits it used, when it last started and why it is paused or failed (a key).
- `TaskDraft`: a version of what a task made: the text, and for the Designer the descriptions and the first picture's file. `TaskDraftPicture`: each picture of that draft (rule `team.task_draft_pictures`). Version 1 is the first; each time changes are asked for adds the next.
- `TaskDraft.leftOff` (`task_drafts.left_off`, JSON read by `readLeftOff`; null when everything chosen is on the draft): what was chosen to go on the draft and is not on it, as an item, the picture of the set and a reason, all keys. No text of the person's and no value is in it. It goes with its draft, under the same rule; no new retention rule.
- Plans and tasks go with their campaign, drafts with their task (rules `team.campaign_plans`, `team.campaign_tasks`, `team.task_drafts`).

## Admin monitoring and controls

- **Kill switch:** the flag `agents` (team-roles.md). Off: the plan page is hidden, its routes refuse and no new task starts; plans, tasks and drafts stay saved. Pictures alone are stopped by `ai_media`: the Designer's tasks pause.
- **Monitoring** (admin, AI page, "The team's tasks"): tasks in each status, how many are stuck, each role's work over 30 days (tasks given, AI calls, and credits split into chat, plans, talks, tasks, sites and products; team-roles.md, The registry), and the latest 100 tasks that need someone (failed, stuck, paused) with the workspace, the reason and a link to the account. Never a task's or a draft's text.
- **Recovery:** staff admins run a failed or stuck task again, or cancel a task that has not ended. Both are audited (`task.retried`, `task.cancelled`: the status before and after, the workspace and the role).
- **Cost:** every request is an AI action (`team.plan`, `team.task`, `team.design`, and `team.product_*` for shots and 3D models), in the AI call records and the ledger like every other, under the daily cap.
- **Log:** `plan.drafted`, `plan.draft_failed`, `plan.edited`, `plan.approved`, `task.started`, `task.paused`, `task.failed`, `task.lost`, `task.recovered`, `task.gave_up`, `task.retried`, `task.cancelled`, `task.asked`, `task.full_asked`, `task.discarded`, `task.approved` (with `automatic` when a role's auto-approve did it or could not), `task.changes_asked`, `task.set_cut_short`, `task.logo_not_placed`, `draft.made`, with ids, the role, counts, credits and error keys. The goal, the messages, a task's text, a draft and a change note are never logged.

## Release

Ships with `agents` off. Drafts can be reviewed since 2026-12-15, and the Tasks page (2026-12-21) is the one place for all of them, so nothing of this feature holds it back. The worker must be running: the API only queues. To stop it, turn the flag off; nothing needs clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/team/domain/plans.ts
files:
  apps/api/src/modules/core/team/domain/plan*
  apps/api/src/modules/core/team/domain/task*
  apps/api/src/modules/core/team/domain/design*
  apps/api/src/modules/core/team/jobs/**
  apps/api/src/modules/core/team/team.jobs.module.ts
  apps/api/src/modules/customer/team/features/plan/**
  apps/api/src/modules/customer/team/features/tasks/**
  apps/dashboard/src/modules/team/shared/task*
  apps/dashboard/src/modules/team/shared/brief*
  apps/dashboard/src/modules/team/shared/use-task-review.ts
  apps/dashboard/src/modules/team/shared/change-note.schema.ts
  apps/dashboard/src/lib/flow/**
  apps/api/src/modules/admin/team/domain/team-tasks*
  apps/api/src/modules/admin/team/features/tasks/**
  apps/api/test/integration/plan.int-spec.ts
  apps/api/test/integration/tasks.int-spec.ts
  apps/admin/src/modules/ai/features/team-tasks/**
  apps/admin/src/modules/ai/shared/team-tasks.service.ts
  apps/dashboard/src/modules/team/features/plan/**
  apps/dashboard/src/modules/team/features/tasks/**
  apps/dashboard/src/modules/team/features/notices/**
  apps/dashboard/src/modules/team/shared/plan*
  apps/dashboard/e2e/plan.spec.ts
uses:
  core/social: why a post would not go out now, said before its draft is approved
  providers/ai: the shape of a turn sent to the text model
  core/ai: the plan and each task are AI actions through AiRunner, written from a campaign's goal, summary and messages; the Designer's picture is made through MediaRunner
  core/flags: `agents` off stops new tasks from starting
  core/brief: the compiled brief the plan starts from, and the products a task names
  core/accounts: who is a member of the workspace
  core/auth: the signed-in person who asks and approves
  core/brand: the brand's main and accent colours, said with a campaign's look
  core/files: the product's photos a task reads, and saving what is approved
  providers/media: the pictures sent to a model as inputs
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/team/domain/plans.ts`. A campaign's plan (docs/features/plan-and-tasks.md): the Team chat writes a task list in one AI action, the person edits and approves it, and only then do tasks exist.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `team-tasks/team-tasks.tsx` | The team's tasks, for staff (plan-and-tasks.md): how many are in each status, each role's work and what it used (team-roles.md, The registry), and the failed, stuck and paused tasks with a way to run one again or cancel it. |
| `team-tasks/use-team-tasks.ts` | The team's tasks for staff (plan-and-tasks.md): reading them, running one again and cancelling one. Each change answers the whole view, which is shown as saved. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `team-tasks.service.ts` | The team's tasks (plan-and-tasks.md): numbers, and the tasks that need someone. Never a task's text. |

**`apps/api/src/modules/admin/team/domain/`**

| File | What it is for |
| --- | --- |
| `team-tasks.dto.ts` | What the staff's task routes answer (docs/features/plan-and-tasks.md). Never a task's or a draft's text. |
| `team-tasks.ts` | Staff's view of the team's tasks (docs/features/plan-and-tasks.md): the numbers, the tasks that need someone, and running one again or cancelling it. |

**`apps/api/src/modules/admin/team/features/`**

| File | What it is for |
| --- | --- |
| `tasks/team-tasks.controller.ts` | The team's tasks, for staff (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. Never a task's text. |

**`apps/api/src/modules/core/team/`**

| File | What it is for |
| --- | --- |
| `team.jobs.module.ts` | The team's job processor: running tasks into drafts. Only the worker imports this. |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `design-rules.ts` | The rules of the Designer's pictures (docs/features/plan-and-tasks.md, The Designer's pictures): the brief every picture is written to, how the Designer marks each picture of a set, how its draft is split into pictures, and which picture goes with which post. |  |
| `plan-makers.ts` | The roles a plan of a workspace may give work to now (docs/features/plan-and-tasks.md): the one answer, read by whoever writes a plan (Plans), checks one (Plans.adopt) or tells the Team chat what it may plan in a chat (TeamProposals), so none of them offers work the others refuse. |  |
| `plan-rules.ts` | The rules of a campaign's plan (docs/features/plan-and-tasks.md): what the Team chat is asked, how its answer is checked, how a person edits the lines, and what state a line's task starts in. |  |
| `plan.dto.ts` | What the plan routes take and answer (docs/features/plan-and-tasks.md). |  |
| `plans.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Team chat writes a task list in one AI action, the person edits and approves it, and only then do tasks exist. | `CampaignPlan`, `CampaignTask`, `Post` |
| `task-approval-rules.ts` | What approving a draft does (docs/features/plan-and-tasks.md, What approving does). Pure. |  |
| `task-approval.dto.ts` | What approving a draft would do (docs/features/plan-and-tasks.md, What approving does), said before the person approves. |  |
| `task-approvals.ts` | What approving a draft in review would do (docs/features/plan-and-tasks.md, What approving does), read before the person approves and worked out by the rules approving itself follows: who may (`mayApprove`), and the posts it would store (`Posts.planned`). |  |
| `task-brief-rules.ts` | What is decided for a piece of work before it is made (docs/features/plan-and-tasks.md, Briefs; decided 2026-12-25, the owner: the plan says what, the role works out how). |  |
| `task-brief.dto.ts` | A task's brief as the routes take and answer it (docs/features/plan-and-tasks.md, Briefs): the shape of task-brief-rules.ts, documented for Swagger and checked on the way in. |  |
| `task-rules.ts` | The rules of running a task (docs/features/plan-and-tasks.md): what a role is asked, which refusals only pause a task, and when a working task counts as stuck. Pure, so each rule is tested alone. |  |
| `task-runner.ts` | Runs tasks into drafts (docs/features/plan-and-tasks.md), in the worker: one at a time per workspace, each one AI action by its role (for the Designer's pictures and product shots, the prompt and then each picture; for a 3D model, the model alone; for a video, the lines of movement and then the video, its clips and their join under one hold, with each product scene's still, a picture with its own hold, drawn before the video). | `CampaignTask`, `TaskDraft`, `TaskDraftPicture` |
| `task-work.dto.ts` | What the routes of a task's work answer (docs/features/plan-and-tasks.md, Reviewing a draft): the task, its latest draft, and what a review sends. |  |
| `tasks.ts` | A campaign's tasks once its plan is approved, and the ones asked for directly (docs/features/plan-and-tasks.md): asking the worker to run them, reviewing their drafts, running a failed one again, cancelling. | `CampaignTask` |

**`apps/api/src/modules/core/team/jobs/`**

| File | What it is for |
| --- | --- |
| `run-tasks.processor.ts` | Runs tasks into drafts (docs/features/plan-and-tasks.md). `run`: one workspace's ready tasks, one after the other. |

**`apps/api/src/modules/customer/team/features/`**

| File | What it is for |
| --- | --- |
| `plan/plan.controller.ts` | A campaign's plan (docs/features/plan-and-tasks.md): the Team chat's task list, edited and approved by a person before anything runs. Everyone who can open the workspace. |
| `tasks/task-list.controller.ts` | Every task of the workspace in one list (docs/features/plan-and-tasks.md, Tasks). Everyone who can open the workspace. |
| `tasks/tasks.controller.ts` | Reviewing a task's draft (docs/features/plan-and-tasks.md, Reviewing a draft): reading it, approving it, or sending it back with what to change. Anyone who can open the workspace. |

**`apps/dashboard/src/lib/flow/`**

| File | What it is for |
| --- | --- |
| `cost-note.tsx` | The one line beside a button that starts paid work (ai-and-chat.md, Proposals; plan-and-tasks.md): what pressing it does and costs, and the AI credits the account has left, from `me`. |
| `dropped-note.tsx` | What of the work the team wrote could not be prepared (ai-and-chat.md, Proposals): a line for each thing that is missing, on a chat's card and under a plan's task. |
| `flow-messages.ts` | What the pages of the main flow say in the same words (`flow.*`): what confirming work costs and does, what of it could not be prepared, and the way on from work that waits for credits, a plan or the brief (plan-and-tasks.md, Notices). |
| `paused-way.tsx` | The way on from work that waits for something the person can end (plan-and-tasks.md, Running the tasks): credits to add, a plan to choose, the brief to finish. |
| `use-workspace-account.ts` | The account a workspace belongs to, as `me` carries it: the person's role in it, its plan and the credits it has left. For a part of a page that is not handed the account by its route. |
| `work-ended.ts` | Some of the team's work ended, well or not: what waits for the person and the credits the account has left (`me`) are read again, wherever they show. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `notices/task-notice-rules.ts` | What to tell a person about the team's work as it moves (plan-and-tasks.md, Notices): work that started, a draft ready for their review, one approved by itself, one that failed, one that is paused. |
| `notices/task-toasts.tsx` | Tells the person, on any page of the workspace, when the team's work moves (plan-and-tasks.md, Notices): work started, a draft ready for their review, one approved by itself, one that failed, one that is paused, each as a toast with the way to where it is. |
| `plan/plan-direction.tsx` | A plan's direction (plan-and-tasks.md, The direction): the few lines everything made for the campaign follows, at the top of the plan. |
| `plan/plan-task-row.tsx` | A task of a plan as a summary row: who makes it, what, what was decided for it (its brief: the pictures, the storyboard, the page's sections), for which products and after which task. |
| `plan/plan-task.schema.ts` | The form rules of a plan task's text and of a plan's direction. Mirrors the API's EditPlanTaskDto (TASK_WHAT_MAX in plan-rules.ts) and EditPlanDirectionDto, which check again. |
| `plan/plan.page.tsx` | A campaign's plan (plan-and-tasks.md): its direction at the top, then the Team chat's tasks, each with what was decided for it, which the person edits and approves before anything runs; then the tasks with their status. |
| `plan/use-plan.ts` | A campaign's plan (plan-and-tasks.md): reading it, asking the Team chat, removing a task, approving, and running a failed task again. Every change answers the whole plan, which is shown as saved. |
| `tasks/tasks.page.tsx` | Every task of the team in one place (plan-and-tasks.md, Tasks; plan 15, stage 7): what waits for you first, then what is being made, then done, by role. Each opens its review. |

**`apps/dashboard/src/modules/team/shared/`**

| File | What it is for |
| --- | --- |
| `brief-editor.tsx` | What was decided for a task, edited before it is approved (plan-and-tasks.md, Briefs): lists as summary rows, opened one at a time. |
| `brief-view.tsx` | What was decided for a task, read only (plan-and-tasks.md, Briefs): how many posts a Social manager's task writes, the pictures of a Designer's task (what each shows, its products with their photos, its format), a video's storyboard (its shape, whether it loops, its sound, and each scene with what it starts from and what happens in it), a page's kind, purpose and sections; and what is put on a picture or a video after it is made. |
| `brief.ts` | What was decided for a task (plan-and-tasks.md, Briefs): how many posts a Social manager's task writes, the pictures of a Designer's task, the storyboard of a Videographer's, the purpose and sections of a Web designer's page. |
| `change-note.schema.ts` | The form rules of the note sent with "ask for changes". Mirrors the API's AskChangesDto (CHANGE_NOTE_MAX in task-rules.ts), which checks again. |
| `plan-queries.ts` | How often the plan is read again while its tasks move: quickly while one runs or is about to, slowly while one is paused. |
| `plan.service.ts` | API calls for a campaign's plan (plan-and-tasks.md). Hooks and queries call these, never `api` directly. |
| `task-decision.tsx` | What a person can do with a task (plan-and-tasks.md, Reviewing a draft): a draft in review is approved, or sent back with a note; work asked for directly is kept or discarded; what failed or is paused is run again, with the way to end what it waits for. |
| `task-draft.tsx` | What the team made for a task, as it is (plan-and-tasks.md, Reviewing a draft): a 3D model on its stage, a video in its shape with its lines, a set of pictures that opens large, posts as posts, a page's words; then what happens next once approved, what it used, and rating it. |
| `task-next.tsx` | What happens to a draft once it is approved, by what it is, with the way there (plan-and-tasks.md, Reviewing a draft): a campaign's posts are on the calendar once the campaign is created, which is when every task of it is approved (its state is the API's answer, read here), and its pictures go with them; work that is kept is in the files; a page is a draft of the store until a person publishes it. |
| `task-problem.tsx` | What a person should know of a task before its draft (plan-and-tasks.md, Reviewing a draft): why it failed or is paused, and which pictures show a face where that is the reason; that a video's sound alone is being made again; and the changes that were asked for. |
| `task-queries.ts` | How often work is read again while the team is on it. |
| `task-review.dialog.tsx` | One task's draft in a window (plan-and-tasks.md, Reviewing a draft), opened from a campaign's plan, the product studio or the video studio: read it, approve it or ask for changes. |
| `task-rules.ts` | What kind of work a task is (plan-and-tasks.md; videos.md, In a campaign's plan). Pure. |
| `task-status.tsx` | What a task's badge says: its status, "Paused" for one that waits with a reason, or "Outdated" for one another task took the place of: nobody discarded it. |
| `task-work.tsx` | One task's work (plan-and-tasks.md, Reviewing a draft): what was asked, where it is, its latest draft (for the Designer, every picture of the set with the posts it is for), and for a draft in review the two decisions: approve it, or ask for changes with a note. |
| `task.service.ts` | API calls for one task's work (plan-and-tasks.md, Reviewing a draft): reading its draft, approving it, asking for changes. |
| `tasks-badge.tsx` | Beside the Tasks link in the side menu (plan-and-tasks.md, Tasks): how many tasks wait for the person, as Orders and Messages count theirs: the API's count (`needsYou` of `task_list`), read with the list the notices already keep fresh. |
| `use-task-review.ts` | Reviewing one task's draft (plan-and-tasks.md, Reviewing a draft): approving it, or sending it back with a note (all of it, or one picture of a Designer's set). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace | `CurrentMember`, `IN_USE_WORKSPACE`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | the plan and each task are AI actions through AiRunner, written from a campaign's goal, summary and messages; the Designer's picture is made through MediaRunner | `AI_IMAGE_MAX_COUNT`, `AiRunner`, `AutoApprovals`, `Campaigns`, `DROPPED_PARTS`, `Drop`, `Dropped`, `DroppedPart`, `MadeBy`, `MediaRunner`, `Proposals`, `SharedText`, `SoundMade`, `WRITES_NO_WORDS`, `aiUnavailable`, `dropAt`, `droppedForLog`, `droppedLines`, `droppedParts`, `madeBy`, `nowNote`, `readDroppedParts`, `soundMakesNote`, `todayNote` |
| `core/auth` | the signed-in person who asks and approves | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the brand's main and accent colours, said with a campaign's look | `BrandKits` |
| `core/brief` | the compiled brief the plan starts from, and the products a task names | `Briefs`, `firstJsonObject` |
| `core/files` | the product's photos a task reads, and saving what is approved | `Files`, `LogoSide`, `POST_DESIGNS`, `PostDesign`, `PostLayout`, `UnreadableImage`, `artShape`, `designOf`, `fitToShape`, `logoSideOf`, `withLogo`, `wordsFirst` |
| `core/flags` | `agents` off stops new tasks from starting | `FeatureFlags` |
| `core/social` | why a post would not go out now, said before its draft is approved | `PUBLISH_REASONS`, `PublishReason`, `SocialAccounts` |
| `providers/ai` | the shape of a turn sent to the text model | `TextTurn` |
| `providers/media` | the pictures sent to a model as inputs | `MediaInput` |

**Tests**

- `apps/admin/src/modules/ai/features/team-tasks/team-tasks.test.tsx`
- `apps/api/src/modules/core/team/domain/design-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/plan-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/task-approval-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/task-brief-rules.spec.ts`
- `apps/api/src/modules/core/team/domain/task-rules.spec.ts`
- `apps/api/test/integration/plan.int-spec.ts`
- `apps/api/test/integration/tasks.int-spec.ts`
- `apps/dashboard/e2e/plan.spec.ts`
- `apps/dashboard/src/lib/flow/flow.test.tsx`
- `apps/dashboard/src/lib/flow/work-ended.test.tsx`
- `apps/dashboard/src/modules/team/features/notices/task-notice-rules.test.ts`
- `apps/dashboard/src/modules/team/features/notices/task-toasts.test.tsx`
- `apps/dashboard/src/modules/team/features/plan/plan.page.test.tsx`
- `apps/dashboard/src/modules/team/features/tasks/tasks.page.test.tsx`
- `apps/dashboard/src/modules/team/shared/brief-view.test.tsx`
- `apps/dashboard/src/modules/team/shared/brief.test.ts`
- `apps/dashboard/src/modules/team/shared/task-next.test.tsx`
- `apps/dashboard/src/modules/team/shared/task-rules.test.ts`
- `apps/dashboard/src/modules/team/shared/tasks-badge.test.tsx`
<!-- /code-map -->
