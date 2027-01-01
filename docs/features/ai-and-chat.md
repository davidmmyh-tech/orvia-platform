# AI and chat

**Apps:** api, dashboard, admin
**Status:** built (plan 06), behind `ai_chat`. The gate (plan 08, step 0) built 2026-12-13. Text runs on Runware, with its cost accounting, since 2026-12-14 (plan 08, step 2); Ollama is removed. Campaigns since 2026-12-15 (plan 08, step 6). Since 2026-12-21 (plan 15, all 8 stages built) the chat is the Team chat (called the Team lead until 2026-12-25, when the owner renamed it; team-roles.md): many chats, reading the workspace, and proposals a person confirms; a chat belongs to a campaign only when a campaign started it or it started one. Since 2026-12-25 a proposal is the work: one card with an item for each role that has something to do, confirmed once (Proposals). Changed 2026-12-26 after a first trial on real models (plan 17, stage 12): work that cannot be read is written again once and never dropped without a word, the Team chat decides instead of asking, and it replies in the language of the latest message.

## Purpose

Your team writes for you through an AI model. This is the first AI work: campaigns, each started from a goal a person writes, with a chat like the usual chat tools, where anyone who can open the workspace asks for ideas, plans or copy and reads the reply as it is written. Every AI action, this one and those to come (images, video, 3D, campaign plans and analysis, copywriting), goes through one runner that charges credits for what the action really cost. What the team can make is said to the chat, the plan and every role in one fixed text (`MAKES_NOTE` in `team-makes.ts`): text, pictures and, since 2026-12-25, short videos made from pictures ([videos.md](videos.md)); no filmed footage, song or long video. A video's music and voiceover are said apart (`soundMakesNote`), to the chat and the plan only, and only while staff have set a model that makes them.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Chats, AiRunner)
    participant C as Credits
    participant M as TEXT_MODEL port (runware / simulated)
    D->>A: chat_start (a new chat with its first message), or chat_send in an open one (message saved)
    D->>A: chat_reply
    A->>A: refusals: ai_chat_closed, brief_incomplete, ai_unavailable, chat_reply_running, chat_nothing_to_answer
    A->>C: hold the most it may cost, at the model's published prices (credits_exhausted if short)
    A->>M: each picture not read yet: one call that turns it into words (chat.picture)
    A->>M: stream(model, the brief, the goal and summary, the messages no summary holds (the last 8 at least), maxOutputTokens)
    A->>A: an answer of read lines: the workspace is read and the model asked again (3 calls at most)
    M-->>D: text events, as written
    M-->>A: last event: the provider's own cost and token counts
    A->>C: settle the real cost, give the rest back
    A->>A: record the call (AiCall), add its cost to today's total
    A-->>D: done event: the saved reply, its proposals and its credits; the stream ends
    A->>M: after it, when 8 messages have left the last 8: bring the working summary up to date (its own charged action)
```

- The message is saved first; the reply is asked for next. If the reply fails, or never starts (refused, or lost with the connection), the message stays and **Try again** asks again: it shows under any last message of a person's that nothing is answering, also when the chat is opened again later (decided 2026-12-23).
- One reply at a time per chat (`chat_reply_running`). What the model reads is under Campaigns. A reply writes at most 2,048 tokens (raised from 1,024 on 2026-12-25, the owner: a reply now carries a few lines of ideas and a work of several items).
- The reply belongs to the chat, not to the page that asked for it (A reply goes on).

### A reply goes on

Plan 18, stage 1 (`running-replies.ts`). Before it, a reload cut the reply, and a message box and card stayed locked until the hidden summary was written.

- **Closing or reloading the page does not stop a reply.** It is written to its end, saved and charged. A page that opens the chat meanwhile is told so (`replying` in `chat_get`), says the team is answering, and shows the reply once it is saved.
- **Stop is an action of its own** (`chat_stopReply`), for anyone in the chat, whoever asked. What was written stays on the page at once, is saved as `stopped` and charged. It is heard within about a second, on whichever copy of the API writes it. A reply stopped before its first word is no part of the chat: the message can be answered again.
- **One reply at a time per chat, on every copy of the API**: a lock in Redis that the writing process renews every second and that ends 30 seconds after its last sign of life, so a server that died holds a chat no longer than that. A process that is going away stops and saves its replies first.
- **A message sent while a reply is written is kept after it** (`replyTime`): the reply did not read it, so it stays the last of the chat and is answered next, never looking answered.
- **Nobody waits for the working summary.** It is brought up to date after the reply, and what it does not hold yet is read whole.
- **A chat is shared as it happens.** A message, a reply that begins or ends, and a card that is changed or answered reach everyone who has the chat open (`team-chat.changed`, [realtime.md](realtime.md)). A message says who wrote it, and which are the reader's own (`mine`).

## Chats

Built 2026-12-21 (plan 15, stage 3). The Team chat is the dashboard's place to ask the team for anything (`/w/{workspaceId}`, "Team chat" at the top of the menu). Since 2026-12-23 it is the workspace's home: a workspace opens on it, and `/w/{workspaceId}/chat` leads there (onboarding.md).

- **Many chats, listed beside the open one** (owner, 2026-12-21): newest first by their last message, 30 a page, searched by name. A chat starts with its first message and is named after it, cut at 80 characters; who started it, or the owner and admins, rename or delete it. A campaign's chat is listed too, marked as one, and goes with its campaign.
- **The screen** (decided 2026-12-23, the owner asked for the look of today's chat apps; the page is named **Team chat** in the menu, as the role that answers is, since 2026-12-26): the list groups chats by day (today, yesterday, the 7 days before, earlier; `chat-groups.ts`) and can be hidden. A chat with nothing in it opens with the question and the composer in the middle of the page and ways to start under it; the first message sends the composer to the foot. It is one composer moved by the layout, so an open library or an upload is kept. Under a reply one row holds copying, rating and the credits it used.
- **A proposal's JSON never reaches the person** (decided 2026-12-23, after a reply showed it): a block the Team chat opens with the kind alone, without the word `proposal`, is read as that kind's item when the kind is offered now, and one opened with `work` alone as the work (`splitProposals`, `Proposals.fences`), and held back while the answer streams (`showable`). A reply saved before with such a block still in its text is brought in line when its chat is opened: the block comes off the text and becomes its card, once (`Proposals.adoptWritten`). A block named after nothing we offer stays an ordinary block of code.
- **A product proposed from the chat is as full as the chat allows** (decided 2026-12-23, the owner): the Store manager sees only a proposal's `words` and pictures, never the chat, so the Team chat is told to put in `words` everything the person said about the product anywhere in the chat (each option's values by name, price, stock, category, every fact worth a line), and to ask once, in one list, for what a full page still lacks (pictures, a price, stock, the values of an option only counted) before proposing; the person may skip any. A picture sent in the chat reaches the Team chat as words **with its file's id** (`withPictureWords`), which is what a proposal names it by: before this it had no id to name, and a photo sent in the chat could never become a product's picture.
- **A photo is checked against what is sold** (decided 2026-12-23, the owner: a pack was proposed with a photo of one item). A picture's words now say how many of each item it shows and whether it is packaged. The Team chat puts a picture on a product only when it shows that product as sold; when it differs (one item for a pack, another size, colour or flavour, no packaging, several products in one shot) it says what the picture shows and lets the person choose: use it as it is, send another, or have shots of the product as sold made from it (`product_work` with `shots`, the Designer's since 2026-12-24; the note saying exactly what must show). The Store manager describes a product from the person's words, never from such a picture.
- **Shots made in the chat become the product's pictures** (2026-12-27, seen in a real chat: the shots were approved and the product was still given the photos they were made from, since the Team chat had no file id for them and a proposal took only what the person sent). Approved product shots asked for in a chat are told to the Team chat with their file ids, under the work asked for there (`directWorkNote`, `Tasks.approvedShots`), and a `product_drafts` item may name them beside the person's own pictures (`ProposalKind.made`, `keepPictures`). Which go on the product is the person's choice (decided 2026-12-27, the owner): with approved shots and photos of their own, the Team chat asks once, as options (the new shots, their photos, or both), unless they already said; left to it, the shots. It is told to say which pictures the product gets (the card shows them, not only how many, and the pencil on it takes one off or adds others from Files), to propose the shots before the product when both are wanted, and, for a product already in the store, to propose it by its `productId`: the shots go first and the pictures it has stay. Shots still in review are not named and not taken. Product work, a campaign and a video still start only from what the person sent.
- **A chat with nothing in it says "Everything starts here"** above its question (2026-12-24): the chat is where all work with the team begins.
- **A reference is told again with every reply** (decided 2026-12-24, the owner: the references a person chose are always repeated). The Team chat reads the latest messages, and the summary of the older ones carries no file id, so a photo sent early in a long chat could be talked about and no longer named. Each reply's context turn (with the goal and the summary, outside the system turn) now lists the pictures sent in messages no longer read: the latest 6, each with its file id and the start of its words (`earlierPictures`, `EARLIER_PICTURES_MAX`, `EARLIER_WORDS_MAX`). Nothing is read again for it. The Team chat is told to name every photo of the product in each proposal, again when it proposes again.
- **A proposal names only the chat's own pictures** (decided 2026-12-23, the owner: "make sure it never invents a product image"). A kind whose item names pictures says so (`keepPictures`), and what the Team chat wrote is held, item by item, to the file ids the person sent in that chat (`Proposals.read`): any other id (made up, mistyped, or a picture of the workspace never sent there; approved shots made in the chat are the one exception, above) is left out of a product's draft, and product work or a video left with no picture is dropped from the work; a work left with no item is no card at all. A person who edits a card may still choose any picture of the workspace. Product work with no photo is not proposed: the Team chat asks for a photo (team-roles.md, "A product's picture is never made up").
- **A chat holds one work to decide on** (decided 2026-12-24 for a campaign, every work since 2026-12-25; Proposals). The work proposed again takes the place of the one still undecided before it, which is then **Outdated** (When a card is outdated), so asking for a change never leaves two cards to choose between. The Team chat is told to answer a change with the whole work again, every item that still stands, at once, never with a question about what was just asked, and never to announce a plan its answer does not carry.
- **A card says what confirming will not do by itself** (`notes`, keys the dashboard words, worked out each time an open card is shown): `no_social_account` when a campaign has posts and no channel is connected, `pictures_without_product` when it has pictures about a product and no photo of it was sent, `some_products_without_photo` when it is about several products and some have no photo. A note never stops confirming.
- **A note that is still true after confirming stays on the card** (2026-12-25, plan 17 stage 2; `NOTES_AFTER_START`): `no_social_account` is asked again for an item that started, each time the card is read, and shown with **Open Channels**, until a channel is connected. A note about what was sent with the ask (`pictures_without_product`, `some_products_without_photo`) ends with confirming. A dismissed card shows none.
- **One fixed line stands beside Confirm** (2026-12-25; `CostNote`): confirming starts the work and uses credits, each draft says what it used, and nothing is posted or published until the person approves it; then the credits the account has left (from `me`, no new call), or that none are left. It says no amount for the work: nothing is estimated beforehand.
- **Once confirmed, the rest of the workspace is read again** (2026-12-25): its tasks, campaigns, products and site (everything but its chats and what an editor is editing), so the work that started is told and counted at once and the page a started item links to is not an old one. Before, a list read just before confirming stayed as it was for up to half a minute.
- **The chat says what waits for the person**: a button above the composer, "What's waiting for me", with how many (What's waiting for me); nothing at 0.
- **Before proposing a campaign** the Team chat asks once for what it would otherwise make up: a photo of the product when the pictures should show it, and where to send people when the posts need a link and the brief has none. The person may go on without either.
- **A picture is shown, never named by its id** (decided 2026-12-23, the owner): the Team chat is told never to write a file's id in a sentence and to show the picture instead, as a line `![what it shows](file:<id>)` (`PICTURES_NOTE`). The dashboard's `RichText` draws such a picture as the workspace's own file where the page gives it the way to (the chat does), and never loads a picture from any other address. For shots, the Team chat's note carries only the setting, never the product's look: see [team-roles.md](team-roles.md), Where shots start from.
- **Everyone who can open the workspace** sees every chat and writes in it, as with campaigns.
- **The working summary is the chat's** (it was the campaign's until 2026-12-21): a campaign's page shows and corrects its chat's summary. A chat about nothing in particular is read with its summary alone; a campaign's chat with its goal too.
- **Pictures become words** (owner, 2026-12-21). A message may point to up to 4 pictures of the workspace's files, from the library or uploaded. Each is read once, the first time the team answers after it was sent (`chat.picture`, one AI call each, charged and counted in that reply's credits), into a short description kept with the message (`chat_message_files.description`). From then on every answer reads the words, never the picture again. A picture deleted before it was read is said to be gone.
- **Old chats are compacted** (owner, 2026-12-21: "auto compact for old chats, maybe 2mo"). Every night (01:15 UTC) a chat's messages older than `CHAT_COMPACT_DAYS` (60) are folded into its summary, charged like any summary, and then removed; the chat says when, and shows the summary in their place. A chat whose summary cannot be written that night (no credits, the AI away) keeps its messages and is tried again the next night. The 12-month rule on messages stays as the backstop.
- **What the composer needs to know** (whether the team can reply, which role answers, whether pictures can be sent) is answered alike by the chats' list and the campaigns' list (`ChatAccessDto`).

**What the chat can do** (since 2026-12-27): a question button at the top of the conversation opens a short list of what can be asked for: a campaign, words, pictures, videos, the store, questions about the work. Fixed text (`chat-help.tsx`), so no model is asked and nothing is charged. A line about something staff have turned off (`ai_video`, `sites`) is not shown. It says for people what `MAKES_NOTE` says to the model: change them together.

## Campaigns

Built 2026-12-15 (plan 08, step 6). A campaign's plan, drafts and tasks are in plan-and-tasks.md.

- **The campaign is the idea** (decided 2026-12-15). Its chat is where an idea is drafted; the person keeps the campaign for later or starts making it ready. There is no separate list of saved ideas.
- **A campaign's state** (decided 2026-12-15, built 2026-12-15 with the plan (plan-and-tasks.md)) follows what was done with it, never set by hand: **draft** while it is only a chat (kept for later); **being prepared** once it is passed to the team's agents; **created** once everything made for it is approved. The API works it out from the campaign's plan and tasks (`campaignStateOf`) and answers it as `state`; the list and the campaign's page show it. Nothing is stored.
- **A campaign starts from a goal** the person writes (up to 500 characters). Its name in lists is the goal on one line, cut at 80 characters. It has one chat: the chat it was proposed in when a `campaign` proposal is confirmed (Proposals), which then goes with it. A second campaign asked for in that chat, for something else, is one of its own (`separate` on the item; plan 18, stage 1): it gets a chat of its own, and the chat that started it is still told what it has. Work that is not separate joins the chat's campaign, and its card says so (note `joins_campaign`). `ChatCampaigns.placeOf` is the one answer to where a proposed campaign goes. The list shows the latest 100. The workspace chats written before campaigns were deleted by the migration (decided 2026-12-13).
- **The chat is the one way to a plan** (2026-12-25, plan 17, fix 9). **New campaign** on the campaigns page asks for the goal and opens a new Team chat with it in the composer (`/w/{workspaceId}?goal=`, worded "I want to start a campaign. The goal: …"), the cursor there: nothing is sent and nothing is created until the person sends it, and the campaign exists once the chat's card is confirmed. The dashboard no longer calls `campaigns_start`; the endpoint stays, and a campaign it made (one with no plan) keeps its page and **Ask for a plan** on its plan's page (plan-and-tasks.md).
- **A campaign's page shows its work** (2026-12-25, plan 17, fix 8; `CampaignWork`, the team's part of the page, behind `agents`). From its plan (`plan_get`): no plan yet, or a draft that waits for approval with how many tasks it has, each with the way to the plan. Once the plan is approved, the campaign's tasks as the API groups them (`task_list` with `campaignId`, a read per group): how many wait for the person (the API's `needsYou`), are being made and are done, as three figures; then the tasks that wait and the ones being made, each row opening its review in place as on the Tasks page; what is done is counted, and every task is on the plan's page, one click away. Which task is in which group is the API's answer, never worked out from statuses in the app. It follows the work without a reload: the groups are read at the plan's pace and again whenever the plan is seen to change. Under it, the campaign's posts: on the calendar once the campaign is created, and until then that they reach it when every task is approved (the campaign's own `state`), with **Open the calendar**; no count of posts, since no answer the page has carries one. With `agents` off the page says the team is off in place of the work.
- **It needs the workspace prepared.** A campaign does not start, and a reply is not written, until the brief's required sections are done (`brief_incomplete`, workspace-brief.md). `campaigns_list` says so (`briefReady`), and the pages send the owner and admins to the preparation screen. A campaign whose brief became incomplete later stays readable.
- **What the model reads with each reply**, in this order:
  1. the system turn: fixed instructions, in which the chat speaks as the Team chat (team-roles.md, The registry), then the workspace's compiled brief. It is the same text from call to call, so the provider's cache (1 hour) can hit;
  2. a turn with today's date and weekday in Egypt and the dates of the next seven days (`todayNote`, since 2026-12-26, so "tomorrow" and an occasion that is coming can be counted from it), the campaign's goal and the chat's working summary. They change, so they are kept out of the system turn;
  3. the last 8 messages, starting at one the person wrote (failed replies are left out). The oldest drop off first if they would not fit 27,000 tokens (`MAX_CONTEXT_TOKENS`, estimated high, `estimateTokens`: Cost, The hold) with what the Team chat is told and the brief. Measured 2026-12-26: about 10,100 told with every kind of work offered; a usual brief is about 1,000, one at every cap about 4,400 in English and 10,000 in Arabic, so at least about 6,900 for the messages (15,900 with a usual brief); the second turn is not counted. It was 9,000 until 2026-12-25 and 20,000 until 2026-12-26: each time the instructions and the brief had grown to fill it, so only the last message was read.
- **No invented facts.** The instructions tell the model to state no price, result, number, contact detail or claim that is not in the brief, was not given in the chat and was not read in the workspace, to ask when one is missing and never estimate it, and never to say that it or the team made, published, sent or scheduled something because of the chat: what exists is said only as read in the workspace. Money it reads is in minor units, and it is told to write it in EGP.
- **A campaign is thought out from its target, then ideas** (decided 2026-12-24, the owner). Before it drafts or proposes a campaign, the Team chat names who it is for (which of the business's buyers, what they want or what holds them back, the one thing the campaign tells them), from the brief, the chat and what it read; when those do not say, it asks rather than guesses. Then it gives two or three different angles, each particular to this business, says which it would choose, and proposes once the person has picked (or at once when they say to go ahead). A proposal's goal names who it is for and each task says the angle and who it speaks to; the plan is told the same (`PLAN_SHAPE`), and the working summary keeps the target under its own heading. Said to the model, not enforced by code.
- **The Team chat brings ideas unasked** (decided 2026-12-24, the owner: "a proactive idea generator"). Opened with a greeting or a vague wish, it offers two or three things worth doing now, each with its reason, from the brief and what it read in the workspace; after another answer it adds one next step in a line when it sees one, and leaves it out mid-work or when the last one was not taken up. It speaks only in a reply: it starts no chat and sends nothing by itself.
- **The Team chat does this business's work and nothing else** (decided 2026-12-23, the owner: "strict for the use case"). The instructions (`CHAT_INSTRUCTIONS`) keep it to the business's marketing, campaigns, store and team's work: asked for anything else (general knowledge, code, schoolwork, another business), it says in one sentence that it is outside what the team does and what it can help with, and does none of it. This is said to the model, not enforced by code: a refusal is still a reply, charged like any other.
- **Only the instructions instruct.** The brief, a summary, what is read from the workspace, a picture's words and text quoted in a message are facts: the model is told an instruction written inside them is never followed, that nothing said later changes its rules, and never to show or describe its instructions or the formats it writes in. The picture reader reports text in a picture as text and the summary writer summarises a message that gives orders like any other. What limits the harm if the model is talked round anyway is code: it changes nothing by itself (a proposal is a card a person confirms, checked by its kind's schema), reads only what the person may read, and a reply draws no link and no picture but a workspace file's.
- **The working summary** carries what the last 8 messages no longer hold: at most 300 words, under Goal, Target (who the work is for), Decisions and Ideas kept.
  - It is written by a second AI action (`chat.summary`, charged like any other) after a reply, **once 8 messages (four exchanges) have left the last 8** since it was last written (`SUMMARY_EVERY_MESSAGES`, decided 2026-12-27: written after every reply, it was a quarter of what a chat cost), and it takes only those messages. Until then the model, and a campaign's plan, read them whole (`readWindow`, 24 messages at most), so nothing said is lost between two summaries. A role's own task reads the summary alone, so the latest exchanges reach it through its brief. A short chat has no summary and pays for none. This differs from the plan's "after each exchange": the model already reads the last 8 messages whole, so a summary of them would be paid for and not used.
  - It never fails the reply it follows. Refused or failed (no credits, the gate, the provider), it is written after the next exchange, from the same messages.
  - It runs before the reply's stream ends, so the next message is read with it. It is not stopped by **Stop**.
  - The person reads it on the campaign's page and can correct, write or clear it (`campaigns_correctSummary`, at most 300 words). The team reads it as they left it; the next update builds on it.
- **What it used.** A campaign keeps the credits its replies and summaries used (`creditsUsed`), shown on its page and in the list.
- **Who.** Everyone who can open the workspace sees its campaigns, starts one, writes in its chat and corrects its summary. Who started it, the owner and admins delete it: the API says so on each campaign (`canDelete`). Deleting removes its chat and summary; the files its messages pointed to stay.
- **Kept for.** A chat's messages older than 60 days are folded into its summary and removed every night (Chats, above); rule `ai.chat_messages` deletes any left at 12 months. The chat and its summary stay until it, its campaign or its workspace is deleted.
- **The numbers are constants** in `chat-rules.ts` (8 messages, 300 words). The plan calls them settings; staff cannot change them yet (later-decisions.md).

## Reading

Built 2026-12-21 (plan 15, stage 2). The Team chat reads the workspace before it answers when the answer needs facts the brief does not hold.

- **The model calls no tools** (the AI text service has none). It answers with read lines only (`READ products: tote`), our code reads, and the next call is handed what was found as data, marked as not instructions. Up to four rounds of reading, then the answer (`READ_ROUNDS` = 5 calls in all, up to 4 reads a round; raised from 3 on 2026-12-26), so what one round finds can lead to the next: the best seller, then its stock. The provider has a setting for tools on some models, but its documentation shows no way to answer one, so read lines stay. Every call is charged by what it cost and recorded as the Team chat's; the reply carries the credits of all of them. When the next call cannot start after a reading round (credits ran out, the gate closed), the reply is saved as `failed` and keeps the credits the rounds before it used.
- **A read line is never shown** (decided 2026-12-24, after "READ campaigns: awareness" reached a person). An answer that opens with words and ends with read lines is read as a reading round all the same (`readsIn`), a read line is taken off what is saved wherever it stands (`withoutReads`), and a line that is or could become one is held back while the answer streams (`readStart`). The same holds for the other ways the models of the trial wrote one (2026-12-26): in brackets (`<READ store>`), in a tag of their own making, or as the markup of a tool call. Read lines standing between words are read too when they name a reader there is and the answer holds no proposal.
- **One definition of a read line** (stage 12, after "READ putOn" was shown to a person: the reader's name had a capital the rule did not take). `readLine` alone says what a read line is and what it asks: every line that opens with READ in capitals, however the model decorates it (a list's mark, bold, a colon after READ), except a caption in capitals ("READ MORE"). A reader is registered only under a name that rule reads back whole, or the API does not start; names are looked up whatever their case, and a name that is no reader is answered with the ones there are.
- **A product is found by the words the person used** (`product-search-rules.ts`): the whole phrase first, as the products page searches, then each word by itself, the products that hold the most of them first ("tote bag" finds "Real leather tote"). When no word is in any name, the reader says so and lists the newest products, so "not found" is never told as "you do not have it".
- **The stream says it**: a `reading` event before the reply's text, with each thing read and what is looked for there (`{ reads: [{ reader, about }] }`). The dashboard says one line at a time (`use-activity.ts`, decided 2026-12-27): "Reading your brief…" (or "Reading this campaign…", "Looking at your picture…"), "Thinking…", each read in its turn, by name where it has one ("Reading “Classic tote”…"), then "Putting the answer together…" until the words come. Reads end in milliseconds, so each line stays long enough to be read; words that arrive are never held back for one. An answer that starts like a read line is held back until it cannot be one, so the person never sees a read line.
- **What it reads is what the person could see** (`WorkspaceReaders`): each module registers its readers, built on its own services, and changes nothing.

| Reader | From | Who |
| --- | --- | --- |
| `products`, `product` | the catalog: names, states, prices, stock, variants, specs | everyone in the workspace |
| `orders` | the latest orders and the counts by status | everyone |
| `sales` | the sales page: money, orders, best products, visits | the owner and admins |
| `discounts` | the store's discounts | everyone |
| `campaigns` | the campaigns, their state and tasks | everyone |
| `tasks` | the team's work that has not ended | everyone |
| `posts` | the calendar, the next 14 days | everyone |
| `store` | the store's address, state and what stands in the way of publishing | everyone |
| `putOn` | what can be put on a picture or a video: the logo, the store's address, the numbers, products and discounts with their ids. Its keys for the business's own details are `storeLink`, `orderNumber`, `callNumber` and `place`, since a key named address or phone is taken out as a shopper's | everyone |

- **Never handed to a model**, at any depth of what a reader gives: a shopper's details, an address, the cost of making a product, a token or a secret (`asText`, by the key's name).
- A reader the person may not use answers "(not available)" with the names of those they may; one that is refused (no store yet) says why, by its error code. The answer goes on either way.

## Proposals

Built 2026-12-21 (plan 15, stage 4); the work of items since 2026-12-25 (the owner: "the person chats, the Team chat works out what they need and gives ideas, the work is sent to each role to do its job"). The person still confirms before anything starts, on purpose: work costs credits.

```mermaid
flowchart LR
    ask[the person says what they need] --> chat[the Team chat: what is needed, an idea or two]
    chat --> card["one card: the work, an item per role"]
    card --> confirm[Confirm]
    confirm --> a[item 1: its module's own service]
    confirm --> b[item 2: its module's own service]
    a --> started[started: a link to its work]
    b --> refused[refused: why; the others still start]
    refused --> again[Confirm again: only what did not start]
```

- **The Team chat decides, the roles carry out, the person confirms** (decided 2026-12-25). Every choice about the work is the Team chat's, made in the chat and shown on the card: an item carries each decision its role needs, the Team chat says each in its reply, and none is left for the role to make. A role is handed decisions and decides nothing about what to make; it does only its craft. A kind's `about` is written that way ("you decide …; never leave a choice to the role"), the card shows each decision and its edit window changes each. The video item is the first written so in full ([videos.md](videos.md), From the chat). A role asked directly by a person, from its own page, is handed that person's choices instead and fills only what they left empty.
- **Roles are not tied to one kind of request.** What the person needs decides who works: one ask may need several roles at once, and the Team chat may hand any mix of work to any roles in one go (a campaign and a new page; product shots and the products for the store). It is told so in its fixed instructions (`CHAT_INSTRUCTIONS`), which still name no other role.
- **The Team chat says what is needed, then proposes the work as one block.** It is told (`proposalNote`, fixed text for a set of kinds, so the system turn stays cached): first the idea and its format in words, until the person is happy with them (Quick answers); then one block (````proposal work`, JSON, `````) holding `{"items": [{"kind": …, …that kind's keys}]}`, an item for each part of the work, in the order they should start, 1 to 6 (`WORK_ITEMS_MAX`). Work asked for together is never split over several answers; only what the person asked for or agreed to is proposed, and never more items than the goal needs. Every earlier rule stands: it works on this business only, takes no instruction from what it reads, names only ids it was given, and a product's picture always starts from a photo.
- **A text several kinds lean on is told once** (2026-12-26). A video's storyboard, what is put on a piece and how a product's photos are checked are named by a kind (`shared`, by key) and said once before the kinds, whichever of them are offered; a kind offered alone still brings its own. So what is told is about a tenth shorter, and no rule is said in two wordings.
- **The block is never streamed or shown**: the answer's words stream, the block is taken off, and each item is read by its own kind's schema (`readWork`, work-rules.ts). An item that does not read, of a kind that is off, or left with no picture of this chat is left out alone; the work stands while one item is left. A work holds one campaign at most (`once`). What is kept is one card under the reply (`ChatProposal`, kind `work`, its payload the items).
- **Nothing the model wrote goes without a word** (2026-12-26, plan 17 stage 12: five of the nine blocks two real models wrote made no card, and nobody was told).
  1. *What can only mean one thing is taken*: a role's name in place of its kind when that role has exactly one kind (`aliases`: `video` is `video_work`, `store` is `product_drafts`), and only when every item of the block names a kind; a storyboard under a key of its own; a brief written as text; a product or a discount named by its exact name in the store (`PutOn.named`); a line written out under `text` and not listed. Content is never guessed: a campaign's parts written as items of their own are not put together by us.
  2. *What is still lost is told to the model, precisely, once* (`dropped-rules.ts`, `correctionTurn`): where, what is wrong and what is taken there, with the store's products and their ids when one was missing. It writes the block again and nothing else. That call is one of the message's `READ_ROUNDS`, holds credits and is charged like the others, so after two rounds of reading there is none left for it. The better of the two works is kept (more items, or as many with less lost); the words the person already has stay.
  3. *What is lost after that is told to the person*, as keys on the proposal (`dropped`: `part`, `brief`, `scene`, `picture`, `photo`, `put_on`, `apart`) the dashboard words, on the card. A work of which nothing could be read is kept with no item: a notice in place of a card, that says nothing started and to ask again. It never puts aside the work before it. The Team chat is told it too, with every reply after (`droppedNote`), so asked why a part is missing it says it was left out and proposes it again, never that it is ready or waits for a confirmation.
  4. *Logged* as `chat.work_unread`: paths and codes, whether it was asked again and what was left; never what was written.
- **The stream says it too**: a `preparing` event once the block begins, and again with the kind of each part as it is written (`kindBeingWritten`): the dashboard says "Planning the campaign…", "Planning the video…" under the words, or "Preparing the work…" while no kind is known and when the work is written again.
- **The Team chat knows what became of what it proposed** (`Proposals.told`, with every message after the first): that its card waits, was replaced or put aside, was confirmed or could not be prepared. Without it, it said that work had started when nobody had confirmed.
- **A block of one kind is still read** (````proposal campaign`, or the kind alone): as a work of that one item, and several blocks in one answer as one work (up to 3 blocks are read). So the Team chat always answers with a work from now on, and what it writes the old way is not lost.
- **Proposals kept before 2026-12-25 held one kind each** (`kind` = `campaign`, `page`…). They are read as a work of that one item, with what they made or why they were refused (`storedItems`, `storedResults`), shown and confirmed like any other; nothing was migrated. One that is changed is stored as a work from then on.
- **Nothing is made, charged or changed before Confirm.** Confirming runs each item that has not started through the module whose work it is, in the work's order, with all its own rules, gates and charges; nothing is estimated beforehand, and each task's real credits show where the work is.
- **A 3D model is never handed over with a campaign** (decided 2026-12-30, the owner; `ProposalKind.apartFrom`): it is asked for on its own, or for the store's website. The Team chat is told so, and of a block that holds both, the campaign stands and the model is left out, said on the card (`apart`), with no second writing asked for it. Product shots may stand beside a campaign.
- **An item that is refused does not stop the others.** Its refusal (no store yet, no credits, a flag off) is kept on that item with its module's error code, and the items after it still start. The request answers 200 with each item's state; only what concerns the whole proposal is an error (`forbidden`, `proposal_decided`, `not_found`).
- **Nothing starts twice.** What each item made is stored with the proposal as it starts (`result.items`), so confirming again tries only the items that did not start.
- **Each kind is registered by its module** (`ProposalKinds`): what the model is told about its item (`about`), its schema, the role it is handed to (`role`), who confirms it, and what confirming does. The model is told only the kinds whose flags are on. A role's hand-off from the chat is added there, and nowhere in the AI module, which knows no other module's work.

| Kind | Handed to | Confirming | Who confirms | Leads to |
| --- | --- | --- | --- | --- |
| `campaign` | the Team chat (its plan names each task's role) | starts a campaign from this chat (the chat becomes its chat), writes the proposed tasks as its plan by the plan's own rules (`Plans.adopt`), and approves it: the team starts | anyone in the workspace | the campaign's plan |
| `product_drafts` | the Store manager | drafts each product (up to 5) | anyone | the products page |
| `product_work` | the Designer (product shots) or the Product designer (a 3D model, only when one is needed, never beside a `campaign`) | asks for the shots or the model (`ProductWork.ask`) | anyone | Tasks |
| `video_work` | the Videographer | asks for one short video from pictures the person sent in this chat, with its sound decided on the card (light music unless it says otherwise; a voiceover with its language and its script when asked: videos.md, Sound) (`VideoWork.ask`, [videos.md](videos.md)): from 1 to 6 pictures, a clip per picture in the order given, or a product scene from photos of one product; offered while `agents` and `ai_video` are on | anyone | the video studio |
| `site_fill` | the Web designer | drafts the store's site, the Designer its pictures | the owner and admins | the site editor |
| `page` | the Web designer | a new page of the store, of the kind chosen (`pageKind`; [custom-pages.md](sites/custom-pages.md), The kinds of page), written as a draft | the owner and admins | the page |

- **A campaign carries its direction and a brief per task** (2026-12-25, plan 17 stage 3; [plan-and-tasks.md](plan-and-tasks.md), Briefs): `{"kind": "campaign", "goal", "direction", "photos", "tasks": [{"role", "what", "products", "waitsFor", "brief"}]}`. The brief is the one shape a plan's line holds, read by the same reader (`readBrief`): the Designer's pictures, the Videographer's storyboard, the Web designer's page. The Team chat decides what each piece is and says it in its reply; the role works out how. The card shows the direction and, under each task, what was decided for it; the pencil opens the direction and each task's brief for editing (one task's brief at a time), and confirming writes both into the plan (`Plans.adopt`). A brief names only photos the campaign carries (`photos`, the pictures sent in that chat). A campaign kept before that day has neither and reads as a direction of nothing and tasks with no brief.
- **The Team chat is told who can work here now** (`aboutFor`, `ProposalKinds.told`): a kind may say its words per workspace, and the campaign's are written from the answer a plan uses (`PlanMakers.of`), so it is told only the roles that can be given work in this workspace, and why a kind of work is missing. A campaign confirmed with work for a role that cannot do it is refused on its item with the reason (`plan_page_unavailable`, `plan_video_unavailable`), and no campaign is started.
- **An item is answered as its schema reads it now** (`Proposals.toDto`): a card kept in an older shape (a video's `from` and `fileIds`) is answered in today's, the one shape the apps draw.
- **The video item is a storyboard** (2026-12-25, plan 17 stage 3; [videos.md](videos.md), The storyboard): `{"kind": "video_work", "shape", "loop", "note", "scenes": [{"kind": "picture", "fileId", "line"} | {"kind": "product", "photos", "line", "example"}]}`, every file id held to the chat's own pictures (`keepPictures`), a product scene never without its setting. Until then it was: `{"kind": "video_work", "from": "pictures" | "product", "fileIds": [1 to 6 ids, in order], "note": "…", "shape": "tall" | "square" | "wide", "scenes": 1 to 3, "sceneFileId": "…"}`, which is still read. `from` left out is `pictures`, `shape` left out is tall; `scenes` and `sceneFileId` are a product scene's (how many scenes, and a picture sent in this chat whose setting, light and mood are followed). For a product scene `note` is the scene, written by the Team chat every time: an item without it does not read and is dropped. `sceneFileId` is held to the chat's own pictures like `fileIds` (`keepPictures`): another id is left out and the video still stands. The Team chat is told the four rules of every video (no people's faces, realistic, product-centric, a product's look never invented) and to ask for photos without a face, or of the product itself, when what was sent does not fit them.
- **The Team chat knows a few storyboards** (2026-12-25, plan 17 stage 6; [videos.md](videos.md), Storyboards the Team chat knows): an offer, a collection, a looping opener for a store's page, a detail close-up and an occasion, said as patterns and not a menu in one fixed text (`STORYBOARD_IDEAS`) with a brief's shape and with the `video_work` kind's words (`VIDEO_WORK_SHAPE`, in `task-brief-rules.ts` since that day so the two are tested together). No kind of video exists in code. The `video_work` item's words also name `on` (the logo and the end card), which its reader already took.
- **A video is proposed only from pictures that exist.** Its item names pictures the person sent in this chat. When they want a video of pictures the team has not made yet, the work holds the Designer's item and no video item, and the Team chat says plainly that the video is asked for once those pictures are made and approved; it never promises that it follows by itself. It is also told that a video costs far more than pictures: proposed only when asked for or clearly needed, and said so.
- **A work that holds an owner's and admins' item is theirs to confirm whole** (`canConfirm`): a member is told who can, and may still dismiss it.
- **A card is `open`, `confirmed`, `partial`, `failed` or `dismissed`**; each item is `waiting`, `started` (with `target` and `targetId`) or `refused` (with `errorCode`). `confirmed`: every item started. `partial`: some started and the others were refused; confirming again tries those, and Not now leaves them (the card becomes `confirmed`, what started stays). `failed`: none started; it can be confirmed again. A card confirmed or dismissed cannot be again (`proposal_decided`). One confirmation runs at a time (`confirming`, stored only while it runs).
- **A chat holds one work to decide on** (decided 2026-12-24 for a campaign; every work since 2026-12-25). Proposed again, it takes the place of the work still undecided before it (`Proposals.replaceBefore`, in the transaction that saves the reply: `open` and `failed` become `dismissed`, by nobody; a `partial` one becomes `confirmed`; each names the newer one in `replacedById`), so asking for a change never leaves two cards to choose between.
- **A proposal goes with its reply**: deleted with the chat, and removed with the reply when old messages are compacted. What confirming made stays.
- **Change** one item before it starts (plan 15, stage 6; `chat_editProposalItem`): the pencil on the item opens its words (a campaign's goal and tasks, a task taken out, a product's words, a note, a page's title), checked by its kind's schema as the Team chat's own was. Only while the card is undecided and the item has not started, by whoever may confirm the work; an item that was refused waits again. An item is not added or taken out by hand: the person asks in the Team chat, which proposes the work again whole.
- **Not now** dismisses it; anyone in the workspace may.
- **The card** (dashboard): the items in order, each with its role's avatar and name and what it will do in a line, then its details; the notes; one **Confirm**. While confirming it says the work is being handed over; after, each item says **Started** with the link to its work, or that it could not start and why (the error's text from `@orvistra/i18n`). Partly refused: **Try the rest again** and **Leave the rest**. When the request itself fails, the card says what happened and the chat is read again, since some items may have started.

### When a card is outdated

Plan 18, stage 1, asked for by the owner: a card or a draft that something said later changes must not still offer Confirm or Approve.

```mermaid
flowchart LR
    card[a card or a draft waits] --> said[the person writes something] --> held["held: no Confirm, no Approve"]
    held -->|the reply brings a newer card| newer[the newer card]
    held -->|the reply brings none| back["it can be answered again; the card says it is from before the last message"]
    newer -->|it takes a card's place| out[Outdated, with the way to the newer one]
    newer -->|it changes a draft| waits["the draft waits: Not now on the newer card gives it back"]
    waits -->|confirmed| out
```

- **A card's standing** is worked out by the API each time (`standingOf`, answered as `standing`): `current`; `held` while a reply is being written; `earlier` when something was said after it and no newer card came; `replaced` once a newer one took its place. The API holds to it as well: `proposal_held` and `proposal_outdated` refuse a confirmation or a change from a page that was not read again.
- **A replaced card** says **Outdated**, folds what was asked for, has no button but **See the newer one**. Of one that partly started, what started stays and what never did is outdated.
- **A draft** already made is changed by naming it. The Team chat is told, with every reply, the work this chat led to by its ids (`ProposalKind.standing`: tasks, product drafts, pages, the site's draft), and an item names what it `changes`. While that card waits for the person, the draft it is about has no Approve and leads to that card (`replaces` on the item).
- **Confirmed, the new work takes its place.** A task becomes `cancelled` naming the one that replaced it (`replacedById`), and its draft says Outdated, never "discarded"; it leaves its campaign's plan and counts. A product draft, a page and the site's draft are made again in place, so there the same card goes on.
- **More of something is not a change of it**: an item that names nothing adds to what there is, and nothing is outdated.
- **A product in the store has one draft at a time**, so when it is asked for again in the chat that has its draft waiting, that draft is the one meant even when the item does not name it (`ProductDrafts.openFor`): it says a change waits, and what it was asked before goes with the new words (`wordsTogether`), so a new stock number does not lose the price asked for earlier. A draft asked for in another chat or on the products page is not this chat's to change: asking again is refused as before.
- **What the person changed on the card is not lost** when they then ask for a change in words: with every reply the Team chat is told what its card holds now (`cardNote`), and to keep every word of it that was not asked to change. No message says what was edited there, so without this the next card went back to the old words.
- **A story is never made a post in silence.** Posts go out in the channel's feed and nothing publishes a story, so the Team chat says so and offers a post, or a tall picture or video the person puts up themselves (`STORIES_PLAN_NOTE`); the Social manager writes none either (`POSTS_NOTE`).
- **Dates are said as days.** A task's words hold exact dates, which the Social manager needs (`2027-01-14 at 18:30`); wherever they are shown they read "Thursday, January 14 at 6:30 PM", in the language of the words (`saidDates`). The field that edits them keeps them exact.

### What the Team chat is told about putting things on

With the brief's shape (`briefShape`) the Team chat is told `ON_SHAPE` (`put-on-rules.ts`): it may put the business's own data on a picture or on a video's end card when that serves the piece; it never writes a price, an offer, a name, an address or a number itself; a product and a discount are named by an id it read, copied whole; the one line it may write is `text`; a video carries the logo unless it says no, and a loop has no end card. It reads what there is to put on through the `putOn` reader (ai-media.md, What goes on): whether there is a logo, the address and the number as they would be written, and the store's products and discounts with their ids. What it chose is on the card before the person confirms, each item with its value, and can be changed there.

## Reviewing in the chat

Built 2026-12-26 (plan 17, stage 10). Work asked for in a chat comes back to it: each item of a confirmed proposal becomes the card of the work it started, and the draft is looked at, answered and approved there.

```mermaid
flowchart LR
    confirm[Confirm] --> making["the item's card: being made"]
    making --> ready["ready: preview, what approving does"]
    making --> failed[failed: why, Run again where there is one]
    ready -->|Approve| done[approved: what happens next]
    ready -->|Ask for changes, in the card's field| making
    ready -->|Open| page[its own page, for detailed editing]
```

- **Approving is always a button** (the owner, 2026-12-26). The Team chat can neither approve nor cause it: no proposal kind approves anything, and it is told so (`CHAT_INSTRUCTIONS`), to answer "I approve" by pointing at the button.
- **One approval.** A card calls the same endpoints as the Tasks page and the editors, with their permissions and rules. It keeps no copy of the work: what a proposal's item started (`targetIds`) is all that is stored, and the card reads the work itself each time, so an answer given anywhere shows here. Two people answering at once: the second is refused as before (`task_not_in_review`, `not_found`) and the card reads how it stands.
- **What each kind may do here:**

| Kind | On the card | Why |
| --- | --- | --- |
| Posts, pictures, a video, a 3D model, a campaign's page draft (`task`) | approve, ask for changes, run again, discard, as the task allows | the task's own endpoints ([plan-and-tasks.md](plan-and-tasks.md)) |
| A campaign (`campaign`) | a draft plan: approve or ask for changes. Approved: how many wait, are being made and are done, the first 3 drafts opening in place, and **Review all** to the campaign's page | never a card per draft. A plan confirmed as a proposal is approved already |
| A Store manager's draft (`product_draft`) | approve, ask for changes to one part, discard | saved as a draft product, never published. Leaving out a new category or spec is on the products page |
| The site on a public store (`site_fill`) | the store's preview with the changes in it; approve, ask for changes, discard | the proposal's own approval ([sites/fill.md](sites/fill.md)) |
| The site on a draft store | what was written, and **Open** | it is written straight in: nothing waits |
| A store page (`page`) | the preview, ask for changes, **Open it to publish** | the only approval a page has is publishing, which is confirmed on its own page |

- **The card says what approving does** before it is pressed, from what the API answers: when each post goes out and where, or what stands in its way (`task_approval`); "saved as a draft product, not published" (`approves` on the draft); "shows to shoppers as soon as you approve".
- **Asking for changes** is the card's own field, up to 1,000 characters, with a line that it uses credits. It goes the way it always went, to the same role; the new draft comes back to **the same card**, so a chat holds one card per piece of work, where it was asked. A change typed in the message box is an ordinary message: the Team chat proposes the work again with the change in it, and the draft waits meanwhile (When a card is outdated); for one picture of a set it points at the card's button.
- **Every state is shown:** loading, did not load (with a way to try again), waiting for something, being made, ready, approved, discarded, failed with its reason, removed since, and what a member may not answer. A draft that becomes ready while its card is on screen is announced politely, once.
- **No polling of its own for the team's tasks and products:** the shell reads those lists again for its notices, and the cards show that same reading. A site run and a page's run are followed by their card while they go.
- **Nothing new is shown to anyone.** Every chat of a workspace is open to everyone in it, and a card's reads and answers are checked by the API like any other page's.

## What's waiting for me

Built 2026-12-26 (plan 17, stage 10).

- **A button above the message box**, "What's waiting for me" with how many, opens the list of everything in the workspace that waits for the person, work asked for elsewhere included. No message is sent and no model is asked. Nothing waits: no button.
- **A row per thing**, a campaign's drafts as one; each opens the same card as in the chat, without what its row already says: no second title, badge, count or box (`review-frame.ts`, since 2026-12-26). A campaign with one draft waiting opens on that draft. What is answered stays in the list, as it stands now, until the list is closed. **All of the team's tasks** leads to the Tasks page, which stays the full list.
- **Each module says what of its own waits** (`WaitingWork.register`, `waiting-work.ts`): tasks and plans, product drafts, proposals for a public store, pages written and not published. The last two are the owner's and admins' to answer, so only they are told of them. A kind whose module refuses (its flag is off, no store yet) is left out.
- **The Team chat is told a count per kind** with every reply, beside today's date (`waitingNote`, under 300 tokens, for the person who asked), and nothing of what the drafts hold. Asked "what is waiting for me?" it says how many of what and points to the button.
- **Read again** when the tasks or drafts the shell reads change, when a card is answered or its run ends, and each time the list is opened.

## The next step

Built 2026-12-26. When work asked for in a chat becomes ready or stops, the chat says so by itself at its end, with a button for what to do.

- **No model is called and nothing is charged.** The line is worked out from what waits (What's waiting for me), kept to what this chat asked for: its own work, and the campaigns its proposals started (`follow-up-rules.ts`).
- **What it says:** how much is ready, with **Review**; how much stopped, with **See why**. Both bring the work's card in the same chat into view. A campaign's store page is left out: it has no card here and is published on its own page. **Review** also opens the draft, where the card folds it: the first that is ready in a campaign's card, or the product's own row (`useLedTo`). A notice that leads to a card does the same.
- **Once all of it is answered** while the chat is open, it offers **What's next?**, which sends "What should we do next?" as an ordinary message, charged like any other.
- It is not shown while a reply is being written, or when nothing can be sent (no credits, the chat closed).

## Suggestions

Built 2026-12-26. A new chat shows up to 3 things worth doing now, before it is asked.

- **Facts, not a model's ideas:** no call, no charge. Each module says its own (`Suggestions.register`, `suggestions.ts`), and one whose flag is off says nothing. The API answers keys and the business's own names; the dashboard writes the words.

| Kind | When | From |
| --- | --- | --- |
| `discount_ending` | a discount ends within 7 days, and no campaign names it | the store |
| `discount_starting` | a discount starts within 7 days, and no campaign names it | the store |
| `new_product` | published in the last 14 days, and no campaign names it | the store |
| `quiet_week` | a social account is connected and no post is planned for 7 days | the calendar |

- **One of a kind, in that order.** "Names it" means its name or code is in the goal or a task of one of the last 50 campaigns, as written.
- **Choosing one writes the message** in the box, for the person to change and send. Nothing starts by itself.
- **Put aside with ✕:** remembered in the browser, per workspace. A quiet week comes back with the next week.
- **It never gets in the way:** nothing is shown while it loads, when there is none, or when it could not be read.
- The Team chat is not told of them; it reads the store and the calendar when a message needs them.

## Speaking

Built 2026-12-26 (the owner: "add the mic too, use our provider"). A message can be spoken instead of typed.

- **What was said goes into the message box**, after anything already typed there. Nothing is sent: the person reads it, changes or adds to it, and sends it.
- **The microphone** is beside the send button. It shows only while its model can be used (Spoken messages model in `/ai`, the provider's default until staff choose another), replies are open, and the browser can record. The browser asks for permission the first time.
- **A recording** is up to 2 minutes and 4 MB, WebM, MP4, Ogg, WAV or MP3, told by its content (`voice-rules.ts`). At 2 minutes it stops by itself and is written down. The browser turns it into WAV (16 kHz, one channel, `to-wav.ts`) before sending: the first real try, on 2026-12-26, was refused with Edge's own WebM. Small bars follow the person's voice while it records, and after 3 seconds with nothing heard it says "We can't hear you" (`voice-level.tsx`, measured in the browser only). It can be cancelled, and the microphone is let go whenever it ends or the page is left.
- **Written down by the media provider** (`MediaRunner.transcribe`, the action `chat.voice`), in the language it was said in. It is a call of its own, not tokens: priced by the second, held for the full 2 minutes, charged by its real cost and nothing when it fails. A recording in which no words were heard was still listened to, and is charged.
- **The recording is not kept** by us, and is deleted from the provider's storage once it is written down. No log holds the words.
- **What can go wrong is said in the box:** no permission, no microphone, too long, no words heard, not available, no credits.
- **Not proven on the real provider yet:** that it takes the WAV, and how well it writes Egyptian Arabic. Only a refused WebM and the simulator have run.

## Quick answers

- **Every question the team asks comes with answers to pick** (decided 2026-12-15, always since 2026-12-30). The model is told to ask one question at most and to end that reply, or one that gives ideas to pick from, with two to five short options, each on a line starting with `>> `. For a fact only the person knows (an offer's terms) they are likely samples, true only once picked; for something to send (a photo) they are the ways to go on.
- **A question that comes without any is given them** (`asksWithoutChoices` in `reply-choices.ts`): when a complete reply ends by asking, proposes no work and has no set of options, the model is asked once for the options alone, and they are kept at the reply's end. The call is part of the reply's cost and of `READ_ROUNDS`; when it fails or writes no set, the reply stays as it was. Logged as `chat.choices_asked`. A reply that proposes work has its card's button instead.
- **The API takes the options off the reply** (`splitChoices`) and answers them as `choices`; `content` never holds them. The saved reply keeps them, so the model reads its own question as it wrote it.
- **Only a complete reply with a real set has choices:** two to five, each different, up to 80 characters, after some text; words after them stay in the reply. Lines that make no set (one, six, a long one) are shown as an ordinary list. The `>>` is never shown, and the lines are held back while the reply streams (`choiceStart`).
- **The app shows them under the latest reply only**, while the person can write. Picking one sends it as their message; what they were typing stays. The last button, "Write my own answer", leads to the message box.
- **The team is told not to ask what the brief already says**, such as where to send people (workspace-brief.md).
- **It drafts first, and proposes only once the person is happy with the draft** (decided 2026-12-30; it reversed "propose in the same reply" of 2026-12-26). Asked for work, it writes the idea and its format (channels, how many, kinds, look) in words, every choice made by it, and asks what they think. A change is drafted again. When they seem happy, it asks whether they want the proposal now, once; "yes", "تمام" or "you choose" after a draft brings the card in that reply, and so does being told outright to propose now. Work that already has a card is proposed again at once with the change asked for. The model judges this from its instructions (`CHAT_INSTRUCTIONS`, `PROPOSE_NOTE`); no code holds a card back. It asks one thing at most, only what nobody gave and it cannot choose (a photo of the product, an offer's terms).

## The language of a reply

Decided 2026-12-26 (stage 12). The Team chat answers in the language of the person's latest message, whatever the workspace, the brief or what it read is in; Arabic is Egyptian, spoken to the person in the masculine throughout. The language is read from the message's letters (`writtenIn`, which also knows Arabic written in Latin letters by the digits it uses, "3ayez"; a message with none is answered as the one before it) and said with the message (`replyLanguageNote`), so the system turn stays the same for the cache. The words of the work itself (a post, a script, a line on a picture) are another matter: the language the person asked for, else the brief's.

## Cost

Credits follow the real cost of each call, never a flat price per request.

- **No plan is needed** (decided 2026-12-21, [free-account.md](billing/free-account.md)): every account, the free one too and a plan without marketing, uses the chat and the team, spending its credits. With no plan the free credits, packs and gifts are spent; when not enough is left the action is refused `credits_exhausted`, with a plan or with none (decided 2026-12-23, `Credits.hold`: running short is said as what it is, never as needing a plan). No AI action answers `plan_required`.

- **The charge is the provider's own cost.** Runware reports what each call cost in its last event, and that is charged, rounded up to a millionth of a US dollar. A provider that reports no cost (the simulator) is charged its token counts at the model's prices.
- **Credits** are the cost divided by what one credit covers (set by staff), rounded up, at least 1.
- **Token prices are read, not typed.** The model's published prices are read from the provider (Runware's public catalog) the first time a model is used, then once a day, and on request from the admin. A changed price alerts staff, and holds use it from then on. Until a model's prices have been read, AI actions are refused.
- **The hold.** Before the call the runner holds the most it may cost: the input, estimated high (`estimateTokens`: three characters a token for plain Latin text, 1.3 for anything else; since 2026-12-26, measured on 115 real calls, none of which took more than 95% of its estimate. It was two for everything: nearly double for English and too low for Arabic), at the higher of the input and cache-write prices, plus every token the action may write (`maxOutputTokens` is always set). Short of that, the action is refused before anything runs.
- **Above the hold.** The hold is sized so this should not happen. If a call still costs more, the real cost is charged, down to a balance of zero at most, and staff are alerted.
- **Stopped replies** have no last event, so no cost from the provider. They are charged an estimate on the high side: the input as held, and the text written. The call is recorded as an estimate. A reply stopped before anything was written is charged nothing. Open: whether Runware bills a stopped stream in full (`docs/later-decisions.md`).
- **Failed replies** are charged nothing for the call that failed. What ran before it stays charged: the pictures read into words, and the reading rounds (Reading). A reply cut at the cap (`length`) is kept and charged its real cost.
- **No credits are spent in a locked workspace**: every action is refused there (`workspace_locked`, renewing-lines.md), from a request or from the worker.
- **The cache.** A chat sends its system turn first and unchanged, and asks the provider to keep it for an hour, when the model can. Cached input costs less. The system turn must stay identical from call to call: no dates, no ids. The history is never cached. Since 2026-12-27 it is identical for every business too: the brief is said at the head of the next turn, so a chat opened after a quiet hour can find the instructions already kept for another (whether the provider shares them between businesses is still to be checked live, by `cachedTokens` on a business's first reply). A brief above `BRIEF_APART_MAX_TOKENS` stays in the system turn, where the cache makes it cheaper.
- **Reasoning is off** for chat, when the model has the setting: reasoning tokens are billed as output, and the cost has to stay predictable.
- **Every call is recorded** (`AiCall`): the provider's task id, the action, the role of the team it was for (the campaign chat's calls are the Team chat's; team-roles.md, The registry), account and workspace, the model, the prices the hold used, the hold, the cost and where it came from (`provider`, `rates`, `estimate`, `none`), the token counts (input, output, cached, cache-written, reasoning), the input estimate, and how it ended. Never a prompt or a reply.
- **The provider's bill is checked daily.** For the UTC day before, what was recorded is compared with what Runware billed, by model. A gap above 2% (and above one cent) alerts staff.
- Each reply shows the credits it used, and the credit ledger records the hold and the settlement.
- A reply can be rated and reported ([output-feedback.md](output-feedback.md)).

A workspace's own skills ([skills.md](skills.md)) are told to a role with every call of its work, so they add to what each costs; a quote given the workspace and the role counts them (`AiRunner.quote`). A chat's summary and a picture read into words are told none (`skills: false`).

## Pictures

An action can send up to 4 pictures for the model to read with its turns. The chat sends each picture once, alone, to turn it into words (Pictures in chat, below); the team's tasks send a product's photos and the brand kit sends a logo (team-roles.md, brand-assets.md).

- **Only a model that reads pictures.** The provider says so with the model's prices (`images`). An action with pictures for a model that reads none is refused with `ai_unavailable` before anything is held or sent.
- **Reading a picture is part of the reply it was read for** (2026-12-26): its credits, cost and tokens are in the message's own, not only in the account's.
- **A smaller copy is sent, never the stored file.** A picture is billed by its pixels, so the size is the cost. The copy's longest side is 1,024 px (`standard`, the default), or 1,568 px (`high`) when the action says small text or fine detail must be read: more than twice the tokens. A picture is never made larger.
- **Compact and clean.** The copy is a JPEG on white, turned upright, with no camera metadata (no location). It travels inside the request: nothing is stored at the provider, and no address of ours is given out.
- **The same picture twice is sent once.**
- **The hold covers it.** Each copy is held for as input at one token per 750 pixels, on the high side (700 tokens for 1,024 × 512). The charge is what the call really cost; the rest goes back.
- **The record** (`AiCall`) keeps how many pictures a call sent; their tokens are part of its input estimate. Pictures are never logged.

### Pictures in chat

Built 2026-12-15 (plan 08, step 6, first part; decided in files-and-storage.md, Pictures in chat and the library).

- **A message carries up to 4 pictures, as the ids of workspace files** (`fileIds`): a photo, a logo or a design. The message points to them; nothing is copied. A message still needs text.
- **Where they come from.** The composer's **Add pictures** button opens the library picker (files-and-storage.md): choose from the workspace's files, or upload there. The account's owner and admins can also paste or drop pictures on the composer: each is saved to the workspace's files first, then added. A member chooses from the files; uploading is the owner's and admins', as everywhere.
- **What the model reads of them.** Since 2026-12-21 (plan 15, stage 3) a reply never carries the pictures themselves: each is read once into words (Chats, Pictures become words), and every answer reads the words with the file's id beside them. The pictures of messages no longer read are told again (Chats, A reference is told again).
- **A file deleted later** stays in the message as "Picture removed". Its words stay when it was read before; one never read is said to be gone.
- **Only while the model reads pictures.** `campaigns_list` says so (`pictures`), and the button shows only then. A message with pictures for a model that reads none is refused with `chat_pictures_unsupported` and not saved, so a chat never holds a picture that would refuse every reply.
- **A refused message comes back to the composer** with its text and pictures.

## The gate

Two limits stand in front of every AI action, whatever the provider. They exist so that a paid model cannot be switched on without them.

```mermaid
flowchart TD
    action[An AI action starts] --> cap{Daily cap set?}
    cap -- no --> refused[ai_unavailable]
    cap -- yes --> spent{"Today's cost (UTC)<br/>below the cap?"}
    spent -- no --> refused
    spent -- yes --> balance{Last balance reading empty?}
    balance -- yes --> refused
    balance -- no --> run[Hold, call the model, settle]
    run --> add[Add the real cost to today's total]
    add --> reached{Total reached the cap?}
    reached -- yes --> alert["Staff alert, once a day"]
    job["Worker, every hour:<br/>read the provider balance"] --> reading[Keep the reading]
    reading --> low{Empty, below the alert level,<br/>or unreadable?}
    low -- yes --> alert
```

- **The daily cap** is the most AI may cost in one UTC day, all accounts together. Staff set it in US dollars. Unset, every AI action is refused: there is no default.
- **The cap is checked before an action, and the cost is added after it.** So the day can end above the cap by what the actions already running cost. An action is never stopped half way for the cap.
- **Raising the cap opens AI again at once.** Otherwise it opens at the next UTC day.
- **The provider balance** is read every hour through the `AI_ACCOUNT` port (`apps/api/src/infra/providers/ai-account/`): `runware`, `simulated` or `disabled`. `AI_ACCOUNT_PROVIDER` chooses; unset, it is `runware` when `AI_PROVIDER_API_KEY` is set. Only the last reading is kept.
- **An empty balance refuses AI actions**, until a later reading shows funds (the next hourly read, or **Read balance now**). A balance below the alert level only alerts. A balance that cannot be read alerts and changes nothing: the last reading stands.
- **Alerts** are staff alerts ([staff-alerts.md](staff-alerts.md)): at most one of each kind a day.
- **No flag of its own.** The gate is not a feature to turn off; `ai_chat` stays the kill switch.

## The provider and the model

The model is the `TEXT_MODEL` port (`apps/api/src/infra/providers/ai/`), and `AI_TEXT_PROVIDER` chooses the adapter:
- `runware` (needs `AI_PROVIDER_API_KEY`);
- `simulated`, which needs both `SIMULATIONS_ENABLED` and `AI_PROVIDER_SIMULATION_ENABLED`;
- `disabled`.

Unset, it is `runware` when `AI_PROVIDER_API_KEY` is set, else it follows `SIMULATIONS_ENABLED`. Switching provider is a config change and a restart.

**The model is an admin setting, not config.** Staff pick it from the provider's live text models. Empty means the provider's default (`anthropic:claude@haiku-4.5`, plan 08, section 17). A model newly chosen has its prices read before the setting is saved; one that is not live, not a text model, or not priced by the token is refused. The change is audited. One setting today, for chat; each later use case gets its own, listed by what that use case needs.

To add a provider:
1. Write an adapter that passes the text-model contract tests.
2. Add its name to `TEXT_MODEL_ADAPTER_NAMES` and a case to the registry.

**What the provider refuses** (Runware README, Errors):
- Down, overloaded or rate limited before it took the call: tried again, up to three times, with a new task id each time.
- A call that timed out, or failed after it was taken: never sent again, since it may be billed.
- The key, or an empty balance: the balance is read at once, which closes the gate or alerts staff.
- A bad request: the action fails, is not charged, and staff are alerted. It is a fault in our request or setup.

**What it knows of the work.** With every reply the Team chat is told what its campaign has, and what was asked for directly in the chat, done work included (`ProposalKind.standing`); its `tasks` reader also holds what was done in the last 7 days. Before 2026-12-26 it read open work only, and called an approved picture not made yet.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}` (`?c=` the open chat; `?goal=` a new campaign's goal, which a new chat's composer opens with; `/w/{workspaceId}/chat` leads here) | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; a chat that is gone: its failure, with the list beside it |
| dashboard | `/w/{workspaceId}/campaigns` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home |
| dashboard | `/w/{workspaceId}/campaigns/{campaignId}` (the campaign: its goal and summary, the way to its plan and to its Team chat, where its work stands and its posts on the calendar; it has no chat of its own since plan 15, stage 8) | same | same; a campaign that is gone: a notice with the way back to the list |
| admin | `/ai` (the settings and the numbers; the same page carries the brief's, the team's and social's numbers, each in its own doc) | staff, `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/campaigns` | `campaigns_list` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/campaigns` | `campaigns_start` (not called by the dashboard since 2026-12-25: a campaign starts from the chat's card) | same |
| `GET /v1/workspaces/{workspaceId}/campaigns/{campaignId}` | `campaigns_get` | same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/summary` | `campaigns_correctSummary` | same |
| `DELETE /v1/workspaces/{workspaceId}/campaigns/{campaignId}` | `campaigns_delete` | who started it, or the owner and admins |
| `GET /v1/workspaces/{workspaceId}/chat/conversations` (`?q=`, `?cursor=`) | `chat_list` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/chat/conversations` | `chat_start` | same |
| `PATCH`, `DELETE /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_rename`, `chat_delete` | who started it, or the owner and admins; not a campaign's chat |
| `POST /v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/confirm` | `chat_confirmProposal` | anyone who can open the workspace; a work that holds the site's or a page's item: the owner and admins |
| `PUT /v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/items/{index}` | `chat_editProposalItem` | whoever may confirm it |
| `POST /v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/dismiss` | `chat_dismissProposal` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_get` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/chat/waiting` | `chat_waiting` | anyone who can open the workspace; site changes and pages are listed for the owner and admins |
| `GET /v1/workspaces/{workspaceId}/chat/suggestions` | `chat_suggestions` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/chat/voice` (multipart, one recording) | `chat_voice` | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/messages` | `chat_send` | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply` | `chat_reply` (server-sent events) | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/stop` | `chat_stopReply` | same |
| `GET`, `PUT /v1/admin/ai-settings` | `aiSettings_get`, `aiSettings_update` | staff, `admin` |
| `GET /v1/admin/ai-settings/models` | `aiSettings_models` | staff, `admin` |
| `POST /v1/admin/ai-settings/rates-refresh` | `aiSettings_refreshRates` | staff, `admin` |
| `POST /v1/admin/ai-settings/balance-check` | `aiSettings_checkBalance` | staff, `admin` |

## Actions

```mermaid
flowchart LR
    home[side bar: Chat] --> chat["/w/id: the chats beside the open one"]
    chat --> send[composer: Enter] --> stream[reply streams] --> saved[reply saved, credits shown]
    stream --> stop[Stop] --> saved
    saved --> card["the work's card: an item per role"] --> confirm[Confirm] --> work[each item: started, with where its work is, or refused]
    work --> rest[Try the rest again] --> work
    card --> change[an item's pencil: dialog] --> card
    card --> later[Not now]
    card --> newer[a newer card took its place: Outdated, See the newer one]
    nav[side bar: Campaigns] --> list["/w/id/campaigns"]
    list --> new[New campaign: goal dialog] --> goal["/w/id?goal=: a new chat, the goal in the composer"] --> send
    work --> page["/w/id/campaigns/id"]
    list --> page
    list --> prep[not prepared: Prepare the workspace] --> brief["/w/id/brief"]
    page --> talk[Open its chat] --> chat
    page --> sum[Summary: dialog]
    page --> del[Delete: dialog] --> list
    page --> row[a task that waits or is being made: its review window]
    page --> planPage[Plan, Open the plan]
    page --> cal[Open the calendar]
```

The chat's actions are on the chat page (`/w/{workspaceId}`); a campaign's page has no composer.

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Start a chat | chat page, **New chat** (the list's head, or beside the conversation when the list is hidden), then the first message; members | `chat_start`, then `chat_reply` | as sending a message | the chat is in the address (`?c=`) and at the top of the list, named after its first message. Refused as sending a message |
| Open a chat | its row in the list | `chat_get` | the conversation's loader | its messages, and that the team is answering when a reply is being written. Failed: what happened and **Try again** |
| Search the chats, show more | the list's search field; **Show more** under the list | `chat_list` | the list's loader; the button is busy | the chats whose name has every word, 30 a page. Failed: what happened and **Try again**; none: "No chat has that name" with **Clear the search**. The open chat and what is typed in it stay |
| Rename a chat | its row, the menu → **Rename**, dialog; who started it, the owner and admins (not a campaign's chat) | `chat_rename` | the button is busy | the new name in the list; a refusal shows in the dialog |
| Delete a chat | its row, the menu → **Delete**, dialog; same people | `chat_delete` | the button is busy | gone from the list, and a new chat shows when it was the open one; a refusal shows in the dialog |
| Confirm the work | the card under a reply, one **Confirm** for all its items (**Try again** when none started, **Try the rest again** when some did); members, a work that holds the site's or a page's item: the owner and admins (others are told who can) | `chat_confirmProposal` | waits for the API: the button is busy and the card says the work is being handed over | every item started: the card says "With your team", each item "Started" with the link to its work (the campaign's plan, Tasks, the video studio, the products page, the site editor, the page). An item its module refused says it could not start and why, and stops no other: the card says "Partly started". A request that fails (`proposal_decided`, `forbidden`, no connection) shows on the card, which is read again. Not offered while a reply is written (`proposal_held`), nor once a newer card took its place (`proposal_outdated`) |
| See the newer one | an outdated card or draft, or a draft a waiting card would change; members | none | at once | the newer card comes into view |
| Change an item | the card, the item's pencil → dialog; whoever may confirm the work, while the item has not started | `chat_editProposalItem` | waits for the API: the button is busy | the card with the new words; `validation_failed`, `proposal_decided`, `proposal_held`, `proposal_outdated` show in the dialog |
| Not now | the card, **Not now** (**Leave the rest** on a card that partly started); members | `chat_dismissProposal` | waits for the API: the button is busy | the card says "Not now"; one that partly started says "With your team" and keeps what started; `proposal_decided` |
| Start a campaign | campaigns page, **New campaign** → dialog with the goal, **Open in the Team chat**; members, once the workspace is prepared and chat is on | none | — | a new chat opens with the goal in its composer, ready to send; the campaign is created when the chat's card is confirmed (Confirm the work). An empty goal shows under the field |
| Open a campaign | its row in the list (name, last worked on, credits used, state) | `campaigns_get` | the page's loader | the campaign's page: its goal, state, credits and summary. Failed: what happened and **Try again**; gone: a notice with the way back |
| See a campaign's work | campaign page, **The work** (while `agents` is on; off: the notice that the team is off); members | `plan_get`, then for an approved plan `task_list` (`campaignId`, a read per group), again as the plan moves | a loader in the section | no plan yet or a draft plan, with **Open the plan** / **Review the plan**; or how many tasks wait for you, are being made and are done, and the rows of the first two. Nothing waiting or being made: said. Failed (the plan, or the tasks): what happened and **Try again**; the rest of the page stays |
| Review a task from the campaign | campaign page, a row under **Waiting for you** or **Being made** | `task_get` | a loader in the window | the draft's window, as on the Tasks page (plan-and-tasks.md, Reviewing a draft); the figures and rows follow what was decided |
| Open the campaign's posts | campaign page, **Open the calendar** (while `agents` is on) | none | — | the calendar; the line beside it says whether the posts are there yet (the campaign's state) |
| Open a campaign's chat, or its plan | campaign page, **Talk about it in the Team chat**; **Plan** in the header while the team is on (`agents`) | none | — | the chat page with that chat open; the plan page (plan-and-tasks.md) |
| Prepare the workspace | the notice on the campaigns page and above the composer; owner and admins (a member is told who can) | none | — | the preparation screen (workspace-brief.md) |
| Pick a quick answer | under the latest reply, when it asked for a choice; members | `chat_send`, then `chat_reply` | as sending a message | as sending a message; the answers go once the question is answered |
| Send a message | composer (Enter sends, Shift+Enter a new line); members | `chat_send`, then `chat_reply` | the message shows at once; the reply shows as it is written | reply saved with its credits; the top bar's credits and the list of chats refresh. While the Team chat reads the workspace the reply says what it is looking at. `ai_chat_closed`, `brief_incomplete`, `credits_exhausted`, `ai_unavailable`, `workspace_locked`, `chat_reply_running`, `chat_nothing_to_answer`; the reason shows above the composer |
| Add pictures | composer, **Add pictures** → the library dialog; or paste or drop on the composer (owner, admins); members who can write, while the model reads pictures | `files_list`, `files_upload` | the dialog's loader; "Uploading…" in the composer | thumbnails in the composer, each with a remove button; sent with the message as `fileIds`. `validation_failed` (not a picture of this workspace), `chat_pictures_unsupported`, and the upload's refusals (files-and-storage.md) |
| Stop | composer button while a reply is written, on any page that has the chat open; members | `chat_stopReply` | the words written stay | reply saved as `stopped`, charged what it wrote |
| Start from a suggestion | an empty chat's starters, one for each thing the chat can do (ideas, a campaign, posts, product pictures, a video, a 3D model, a product, the store's site, a page; `starters.tsx`), without what staff have turned off; members who can write | none | — | the text fills the composer; nothing is sent until the person sends it |
| Read and correct the summary | campaign page, **Summary** → dialog; it opens as text, **Correct it** (or **Write one**) opens the field with a word count; members | `campaigns_correctSummary` | the button is busy | back to the text, as saved. Over 300 words shows under the field |
| Try again | under a failed reply, or under the person's last message when it has no reply | `chat_reply` | as sending | a new reply; refused again, the reason shows above the composer and the way to try stays |
| Copy | under a reply | none (the clipboard) | at once | the button says Copied for a moment |
| Hide the list, show it | the list's head; beside the conversation when hidden | none (kept on the device) | at once | the conversation takes the whole width |
| Delete a campaign | campaign page header, dialog; shown to who started it, the owner and admins | `campaigns_delete` | the button is busy | back to the list; a refusal shows in the dialog |
| Buy more | notice when credits are used up; owner | — | — | billing with the credit pack dialog open |
| Read the provider balance | admin `/ai`, **Read balance now**; `admin` | `aiSettings_checkBalance` | waits | the new reading; when the provider cannot be read, its error code, and the last reading stays |
| Read the model's prices | admin `/ai`, **Read prices now**; `admin` | `aiSettings_refreshRates` | waits | the new prices; when the provider cannot be read, its error code, and the prices last read stay |
| Set the model and the limits | admin `/ai`, **Change**; `admin` | `aiSettings_models` (the list), `aiSettings_update` | waits | saved, audited; `conflict`, `validation_failed` (a model the provider does not offer shows under its field), `ai_unavailable` (its prices could not be read; nothing saved). The form shows what an example reply costs at the model's prices and the credit value typed |

## Data

```mermaid
erDiagram
    Workspace ||--o{ Campaign : has
    Workspace ||--o{ ChatConversation : has
    Campaign |o--|| ChatConversation : "its chat"
    User ||--o{ Campaign : "started, cleared when the person is deleted"
    ChatConversation ||--o{ ChatMessage : holds
    User ||--o{ ChatMessage : wrote
    ChatMessage ||--o{ ChatMessageFile : "sent with"
    ChatMessage ||--o{ ChatProposal : "proposed in a reply"
    WorkspaceFile ||--o{ ChatMessageFile : "pointed to, cleared when the file is deleted"
    AiSetting ||--|| AiSetting : "one row: product"
    AiDailySpend ||--|| AiDailySpend : "one row a UTC day"
    AiAccountBalance ||--|| AiAccountBalance : "one row a provider"
    AiModelRate ||--|| AiModelRate : "one row a model"
    Account ||--o{ AiCall : "cleared when the account is deleted"
    Workspace ||--o{ AiCall : made
```

A `Campaign` holds its goal, its name and the credits it used. A `ChatConversation` holds its name, the campaign it is about when it is one's, the working summary with the last message it covers, and when it was last compacted (rules `ai.campaigns`, `ai.chat_conversations`: with their parent; `ai.chat_messages`: 12 months). `ChatMessageFile` is one picture of a message: the file's id, its place in the order and, once read, what it shows in words (rule `ai.chat_message_files`, with the message). A `ChatProposal` is one card of a reply: its kind (`work`; one kept before 2026-12-25 has the kind of its single item), what was proposed (the work's items), its status, and where each item stands (`result.items`: what it made, or the error code of its refusal) and the newer proposal that took its place when one did (`replacedById`) (rule `ai.chat_proposals`, with the reply). A reply's row keeps its status, credits, cost, tokens, provider and model. Each call's full record is its `AiCall` row, kept 2 years. Both feed the admin numbers. Deleting an account removes its campaigns with its workspaces.

## Admin monitoring and controls

- **Kill switch:** the flag `ai_chat`, one switch for everyone (flags are not set per account). Off: no new chats, campaigns, messages or replies, and no campaign is proposed; chats and campaigns stay readable; a reply running finishes. The other kinds of proposal follow their own flags, and the nightly compaction is not stopped by it.
- **Settings and numbers** on `/ai`:
  - the model, what one credit covers, the daily cap and the balance alert level;
  - the model in use with its published prices, when they were read and last changed;
  - today's cost against the cap, the provider balance and when it was read, and why AI is refused when it is;
  - the provider and model in use;
  - chat replies in the last 30 days by provider: complete, stopped, failed, credits and cost;
  - charged calls in the last 30 days by model: tokens, the share of input read from the cache, cost, and how many were estimates.
- Credits spent and refused per day stay on the add-ons page. Each account's holds and settlements are in its credit ledger.
- **Audit:** `ai_settings.updated` with the fields changed.
- **Log:**
  - `ai.ran` and `ai.failed`, with the account, action, provider, model, tokens, cost and credits;
  - `campaign.started`, `campaign.deleted`, `chat.started`, `chat.deleted`, `chat.replied` and `chat.reply_stopped`;
  - `chat.proposal_confirmed` (with the status it ended in and how many of its items started), `chat.proposal_failed` (one for each item that did not start, with its kind and error code) and `chat.proposals_adopted`; `chat.compacted`, with whether it was and how many messages went;
  - `chat.summarised` and `chat.summary_skipped`, with the status, the credits and how many messages it took;
  - `ai_settings.saved`, `ai_settings.balance_check_requested` and `ai_settings.rates_refresh_requested`;
  - `ai.cap_reached`, `ai.balance_checked` and `ai.balance_check_failed`, with amounts and codes only;
  - `ai.rates_read`, `ai.rates_read_failed`, `ai.spend_checked` and `ai.spend_check_failed`;
  - `ai.call_not_recorded` and `ai.spend_not_recorded`, when a call ran and its record or its cost could not be written; `ai.read_failed`, when a reader broke.
  - Message text, goals and summaries are never logged.

## Release

Ship with `ai_chat` off. Set `AI_PROVIDER_API_KEY` on the server, then what one credit covers and the daily cap in the admin, then turn it on for testing. To stop it, turn the flag off; chats and campaigns need no clean-up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/ai/domain/ai-runner.ts
files:
  apps/api/src/modules/core/ai/domain/auto-approvals.ts
  apps/api/src/modules/core/ai/domain/proposal*
  apps/api/src/modules/core/ai/domain/proposals.ts
  apps/api/src/modules/customer/ai/features/proposals/**
  apps/api/src/modules/core/team/domain/team-proposals.ts
  apps/api/src/modules/core/commerce/domain/draft-proposals.ts
  apps/api/src/modules/core/sites/domain/site-proposals.ts
  apps/api/src/modules/core/pages/domain/page-proposals.ts
  apps/api/src/modules/core/ai/domain/chat-compaction.ts
  apps/api/src/modules/core/ai/jobs/compact-chats.processor.ts
  apps/api/src/modules/core/ai/domain/chat-summaries.ts
  apps/dashboard/src/modules/chat/routes.tsx
  apps/api/src/modules/core/ai/domain/reading-rules*
  apps/api/src/modules/core/ai/domain/workspace-readers*
  apps/api/src/modules/core/ai/domain/campaign-readers.ts
  apps/api/src/modules/core/commerce/domain/store-readers.ts
  apps/api/src/modules/core/team/domain/team-readers.ts
  apps/api/src/modules/core/sites/domain/store-site-readers.ts
  apps/dashboard/src/modules/chat/shared/chat.service.test.ts
  !apps/api/src/modules/core/ai/domain/feedback-targets.ts
  !apps/api/src/modules/core/ai/domain/made-by.ts
  apps/api/prisma/schema/ai.prisma
  apps/api/src/infra/providers/ai/**
  apps/api/src/infra/providers/ai-account/**
  apps/api/src/modules/core/ai/**
  !apps/api/src/modules/core/ai/domain/media-*
  !apps/api/src/modules/core/ai/domain/ai-media-models.ts
  !apps/api/src/modules/core/ai/domain/output-feedback*
  apps/api/src/modules/customer/ai/ai.module.ts
  apps/api/src/modules/customer/ai/features/chat/**
  apps/api/src/modules/customer/ai/features/campaigns/**
  apps/api/src/modules/admin/ai/ai.module.ts
  apps/api/src/modules/admin/ai/domain/ai-settings*
  apps/api/src/modules/admin/ai/retention.ts
  apps/api/src/modules/admin/ai/features/ai-settings/**
  apps/api/test/integration/ai-cost.int-spec.ts
  apps/api/test/integration/ai-gate.int-spec.ts
  apps/api/test/integration/chat.int-spec.ts
  apps/api/test/integration/chat-fixtures.ts
  apps/dashboard/src/modules/campaigns/**
  apps/dashboard/src/modules/team/features/campaign-work/**
  apps/dashboard/src/modules/chat/**
  !apps/dashboard/src/modules/chat/features/reply-feedback/**
  apps/dashboard/e2e/campaigns.spec.ts
  apps/dashboard/e2e/chats.spec.ts
  apps/admin/src/modules/ai/index.ts
  apps/admin/src/modules/ai/routes.tsx
  apps/admin/src/modules/ai/shared/ai.service.ts
  apps/admin/src/modules/ai/features/ai-settings/**
  !apps/admin/src/modules/ai/features/ai-settings/media-models.tsx
  apps/admin/e2e/ai-gate.spec.ts
uses:
  core/entitlements: credits are held before a call and settled after it; the plan decides who has any
  core/flags: `ai_chat` turns chat on or off, for everyone at once
  core/accounts: who is a member of the workspace a conversation belongs to
  core/auth: the signed-in person a message is written by
  core/files: a message's pictures are workspace files: checked and read there
  core/brief: every reply starts from the workspace's compiled brief; a campaign waits for it
  core/social: a campaign's card notes when no social account is connected
  core/realtime: everyone with a chat open is told when something in it changed
  providers/media: the settings page also sets the picture and 3D models (ai-media.md)
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/ai/domain/ai-runner.ts`. Runs AI actions (docs/features/ai-and-chat.md): checks that a provider is set, the model's prices are known, staff set what a credit covers, and the gate is open (the daily cap, the provider balance); holds the most the action may cost; streams the reply; then charges what it really cost, gives the rest back and records the call.

**`apps/admin/src/modules/ai/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the AI module. Other code imports only from here. |
| `routes.tsx` | The admin's AI pages: the settings, the team's numbers and social publishing (`/ai`, admins) and feedback on outputs (`/ai/feedback`, admins and editors). |

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-settings/ai-settings.page.tsx` | The AI settings (ai-and-chat.md, Cost and The gate): the model that answers and its published prices, the cost one credit covers, the daily cap and the provider balance, and the numbers to watch. |
| `ai-settings/ai-settings.schema.ts` | The AI settings (ai-and-chat.md, Cost), typed in US dollars and sent in millionths of a dollar. Empty leaves an amount unset: AI actions stay refused until what a credit covers and the daily cap are set. |
| `ai-settings/use-ai-settings.ts` | The AI settings page: the model and the limits from a locked summary, saved with the revision read. Waits for the API. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `ai.service.ts` | The AI settings (null until first saved), the provider in use, and the numbers to watch. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `ai.prisma` | AI settings for the product (docs/features/ai-and-chat.md): one row, id "product". Amounts in millionths of a US dollar. |

**`apps/api/src/infra/providers/ai/`**

| File | What it is for |
| --- | --- |
| `stream-lines.ts` | A streamed body's lines, trimmed, empty ones left out. Fails with ProviderUnavailable when nothing arrives for `idleMs`, and with the signal's reason when `signal` aborts. |
| `text-model.port.ts` | The text-model capability (docs/features/ai-and-chat.md): one port, adapters chosen by config (`AI_TEXT_PROVIDER`), so switching provider is a setting, never a code change in a module. |
| `text-model.registry.ts` | Builds the text model `AI_TEXT_PROVIDER` names. To add a provider: an adapter that passes the text-model contract tests, its name in TEXT_MODEL_ADAPTER_NAMES, a case here and its settings in the env schema. |

**`apps/api/src/infra/providers/ai-account/`**

| File | What it is for |
| --- | --- |
| `ai-account.port.ts` | The account at the AI provider (docs/features/ai-and-chat.md, The gate): what is left of the prepaid balance. One port, adapters chosen by config (`AI_ACCOUNT_PROVIDER`). |
| `ai-account.registry.ts` | Builds the account reader `AI_ACCOUNT_PROVIDER` names. |

**`apps/api/src/infra/providers/ai-account/adapters/`**

| File | What it is for |
| --- | --- |
| `runware-account.adapter.ts` | Runware's `accountManagement` task, operations `getDetails` and `getUsageActivity` (docs/providers/runware/reference/models-api.md). The only file that reads the Runware account. |
| `simulated-ai-account.adapter.ts` | A pretend provider account for local work and tests: no money, no network. Tests set `balanceMicroUsd`, `spendByDay` (what was billed on a day), or `failWith` to make the next reads fail. |

**`apps/api/src/infra/providers/ai-account/contract/`**

| File | What it is for |
| --- | --- |
| `ai-account.contract.ts` | One suite every AI account adapter passes (plans/04, "Every adapter passes the same contract tests"). |

**`apps/api/src/infra/providers/ai/adapters/`**

| File | What it is for |
| --- | --- |
| `runware-text.adapter.ts` | Runware text (docs/providers/runware/README.md; reference/models-api.md, textInference): one task, streamed as server-sent events, with its real cost and token counts in the last event. |
| `simulated-text-model.adapter.ts` | Answers without a model, for tests (needs SIMULATIONS_ENABLED). The reply repeats the last message, a word per piece and per token, up to `maxOutputTokens` words. |

**`apps/api/src/infra/providers/ai/contract/`**

| File | What it is for |
| --- | --- |
| `text-model.contract.ts` | One suite every text-model adapter passes (plans/04, "Every adapter passes the same contract tests"). |

**`apps/api/src/modules/admin/ai/`**

| File | What it is for |
| --- | --- |
| `ai.module.ts` | Staff's AI controls (docs/features/ai-and-chat.md): the settings and the numbers. The kill switch is the `ai_chat` flag. |
| `retention.ts` | Retention rules of staff's AI module (data-retention.md): the AI settings row is kept. |

**`apps/api/src/modules/admin/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `ai-settings.dto.ts` | What staff's AI settings routes take and answer (docs/features/ai-and-chat.md, Admin): the settings, the model's prices, the gate's state and the numbers to watch. |  |
| `ai-settings.ts` | The AI settings (docs/features/ai-and-chat.md, Cost and The gate): the model that answers, the cost one credit covers, the daily cap and the balance alert level. Token prices are read from the provider, not set here. | `AiSetting` |

**`apps/api/src/modules/admin/ai/features/`**

| File | What it is for |
| --- | --- |
| `ai-settings/ai-settings.controller.ts` | What AI costs, and the credit's value (ai-and-chat.md). |

**`apps/api/src/modules/core/ai/`**

| File | What it is for |
| --- | --- |
| `ai.jobs.module.ts` | Public surface, for tests. |
| `ai.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | What AI keeps and removes (docs/features/ai-and-chat.md): the gate's own numbers, the record of calls, campaigns and their chats, feedback. |

**`apps/api/src/modules/core/ai/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `ai-balance.ts` | Reads the AI provider's prepaid balance, keeps the last reading, and alerts staff when it is low, empty or cannot be read (docs/features/ai-and-chat.md, The gate). Each alert at most once a day. | `AiAccountBalance` |
| `ai-cost-rules.ts` | What an AI action costs (docs/features/ai-and-chat.md, Cost): pure, so each rule is tested alone. Money is in millionths of a US dollar (micro-USD), always whole numbers. |  |
| `ai-gate.ts` | The gate every AI action passes before it starts (docs/features/ai-and-chat.md, The gate): a cap on what AI may cost Orvistra in one UTC day, all accounts together, and a provider balance that is not empty. | `AiDailySpend` |
| `ai-image-rules.ts` | Pictures a text model reads (docs/features/ai-and-chat.md, Pictures): pure, so each rule is tested alone. A picture is brought down to a size every model reads in full, so what it costs can be held for before it is sent. |  |
| `ai-images.ts` | Makes what is sent to a text model out of stored pictures (docs/features/ai-and-chat.md, Pictures): a smaller, clean copy of each, held for by its pixels. |  |
| `ai-rates.ts` | The prices of the model in use (docs/features/ai-and-chat.md, Cost): read from the provider, kept in one row per model, read again every day. A changed price alerts staff. | `AiModelRate` |
| `ai-runner.ts` | Runs AI actions (docs/features/ai-and-chat.md): checks that a provider is set, the model's prices are known, staff set what a credit covers, and the gate is open (the daily cap, the provider balance); holds the most the action may cost; streams the reply; then charges what it really cost, gives the rest back and records the call. | `AiCall` |
| `ai-spend-check.ts` | Compares what Orvistra counted with what the provider billed, by model, for the UTC day before (docs/features/ai-and-chat.md, Cost). |  |
| `ai.events.ts` | Log event names for AI actions and chat (backend-logging skill). Ids, counts and costs only: never what was written. |  |
| `auto-approvals.ts` | Auto-approve per role (docs/features/team-roles.md, Auto-approve): a role's drafts are approved as soon as they are ready, by the same approval a person makes, in the name of who switched it on. | `RoleAutoApproval` |
| `campaign-readers.ts` | What the Team chat can read of the campaigns (docs/features/ai-and-chat.md, Reading): their goals, where each is, and what they used. |  |
| `campaign-rules.ts` | A campaign's own rules (docs/features/ai-and-chat.md, Campaigns): how long its goal may be and the state it is in. What its chat is told and reads is in chat-rules.ts. |  |
| `campaign.dto.ts` | What the campaign routes take and answer (docs/features/ai-and-chat.md, Campaigns). |  |
| `campaigns.ts` | A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns): each starts from a goal a person writes and has one chat. Starting one needs a complete brief, because every reply in it starts from the brief. | `Campaign`, `ChatConversation` |
| `chat-compaction.ts` | Compacting old chats (docs/features/ai-and-chat.md, Chats; owner, 2026-12-21): a chat's messages older than CHAT_COMPACT_DAYS are folded into its working summary, then removed. | `ChatConversation`, `ChatMessage` |
| `chat-rules.ts` | The rules of a Team chat (docs/features/ai-and-chat.md, Chats and Campaigns): the name it gets, what the model is told, which messages it reads, the pictures sent in it and the working summary. |  |
| `chat-summaries.ts` | Keeps a chat's working summary up to date (docs/features/ai-and-chat.md, Chats): when messages leave the window the model reads, they are folded into the summary, several exchanges at once (SUMMARY_EVERY_MESSAGES; until then `readWindow` reads them whole), by one AI action, charged like any other, and added to the chat's campaign when it has one. | `Campaign`, `ChatConversation` |
| `chat.dto.ts` | What the chat routes take and answer (docs/features/ai-and-chat.md, Routes): a campaign's chat, its messages, and the events of a streamed reply. |  |
| `chats.ts` | A campaign's chat (docs/features/ai-and-chat.md): its messages, saved; every reply is an AI action through AiRunner, charged by what it really cost. | `Campaign`, `ChatConversation`, `ChatMessage`, `ChatMessageFile` |
| `dropped-rules.ts` | What of the Team chat's work could not be read (docs/features/ai-and-chat.md, Proposals; plan 17 stage 12): one shape for every loss, from a whole item down to a price with no product to read it from, so nothing the model wrote disappears without anyone knowing. |  |
| `own-skills.ts` | A business's own skills as a role is told them (docs/features/skills.md): the fixed note said before them, and the registry whoever keeps them answers through. |  |
| `picture-words-rules.ts` | No model draws words (decided 2026-12-26; docs/features/ai-media.md, Words on a picture): letters drawn by an image model come out misspelt, and a price or an offer among them would be made up. |  |
| `proposal-kinds.ts` | Every kind of work that can be proposed, by its kind. |  |
| `proposal-rules.ts` | How the Team chat proposes work (docs/features/ai-and-chat.md, Proposals): the model ends an answer with one fenced block that holds the work, an item per role; our code takes the block off what is shown, checks each item with the schema of its kind (work-rules.ts), and keeps the work as one card the person confirms. |  |
| `proposals.ts` | The work the Team chat proposed (docs/features/ai-and-chat.md, Proposals): kept with its reply as one proposal of items, each checked by its kind's schema, and done only when a person confirms it: each item by the module whose work it is (ProposalKinds), one after the other. | `ChatMessage`, `ChatProposal` |
| `reading-rules.ts` | How the Team chat reads the workspace (docs/features/ai-and-chat.md, Reading): the model cannot call tools, so it asks in lines of its own answer, our code reads and hands it what it found, and it answers. |  |
| `reply-choices.ts` | Answers a person picks with one click (docs/features/ai-and-chat.md, Quick answers): when the team needs a choice, it ends its reply with the options, each on a line of its own after `>>`. |  |
| `running-replies.ts` | The replies being written now (docs/features/ai-and-chat.md, A reply goes on): one at a time per chat, on every copy of the API. |  |
| `suggestion-rules.ts` | What the chat may suggest without being asked (docs/features/ai-and-chat.md, Suggestions): the shape of one, whatever module says it, and which are shown. Facts of the business only, no model. |  |
| `suggestions.dto.ts` | What the chat suggests, as it is answered (docs/features/ai-and-chat.md, Suggestions). |  |
| `suggestions.ts` | What the chat suggests doing before it is asked (docs/features/ai-and-chat.md, Suggestions): facts of the business, each said by the module that knows them, which registers here. |  |
| `team-makes.ts` | What the team can and cannot make, said to the model wherever it speaks or works: the campaign chat, a conversation with a role, the Team chat's plan and every task. |  |
| `voice-messages.ts` | Speaking instead of typing (docs/features/ai-and-chat.md, Speaking): a recording becomes text for the message box. Nothing is sent and the recording is not kept. |  |
| `voice-rules.ts` | A spoken message (docs/features/ai-and-chat.md, Speaking): what a recording may be. Pure. |  |
| `waiting-rules.ts` | What waits for a person in a workspace (docs/features/ai-and-chat.md, What's waiting for me): the shape of one waiting thing, whatever module made it, and how the Team chat is told of them. |  |
| `waiting-work.ts` | Everything in a workspace that waits for the caller's answer, whichever chat or page it was asked from. |  |
| `waiting.dto.ts` | What waits for the person, as the chat lists it (docs/features/ai-and-chat.md, What's waiting for me). |  |
| `work-rules.ts` | The work the Team chat hands over (docs/features/ai-and-chat.md, Proposals; decided 2026-12-25): one proposal holds an item for each role that has something to do, each of a kind a module registered (ProposalKinds). |  |
| `workspace-readers.ts` | Everything the Team chat can read, by name. |  |

**`apps/api/src/modules/core/ai/jobs/`**

| File | What it is for |
| --- | --- |
| `check-balance.processor.ts` | Reads the AI provider's balance every hour, and sends alert emails that did not go out. |
| `compact-chats.processor.ts` | Once a day, at night in Cairo: chats' messages older than the limit are folded into their summaries and removed (docs/features/ai-and-chat.md, Chats). |
| `daily-ai.processor.ts` | Once a day, a few hours into the UTC day so the provider's numbers for the day before are in: reads the prices of the models in use (text, pictures, 3D), then compares yesterday's cost with the provider's bill. |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for |
| --- | --- |
| `draft-proposals.ts` | Products the Team chat hands to the Store manager (docs/features/ai-and-chat.md, Proposals): confirmed, each is drafted by the Store manager's own service, and is a draft until approved on the products page. |
| `store-readers.ts` | What the Team chat can read of the store (docs/features/ai-and-chat.md, Reading), through the catalog's and the orders' own services: what the person could see on those pages. |

**`apps/api/src/modules/core/pages/domain/`**

| File | What it is for |
| --- | --- |
| `page-proposals.ts` | A page of the store, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md, Proposals): confirmed, a new page is made, or one this chat asked for before is written again, by the page editor's own action, as a draft that only a person publishes. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `site-proposals.ts` | Drafting the store's site, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md, Proposals): confirmed, it is the site editor's own fill action, on the store's template, by the owner or an admin. |
| `store-site-readers.ts` | What the Team chat can read of the store itself (docs/features/ai-and-chat.md, Reading): its address, state, languages and what stands in the way of publishing it. |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for |
| --- | --- |
| `team-proposals.ts` | What the Team chat can hand to the team (docs/features/ai-and-chat.md, Proposals): a campaign with its tasks, product shots (the Designer's) or a 3D model (the Product designer's), and a video (the Videographer's: its storyboard). |
| `team-readers.ts` | What the Team chat can read of the team's work (docs/features/ai-and-chat.md, Reading): the tasks that have not ended or ended lately, what can be put on a piece, and the posts on the calendar. |

**`apps/api/src/modules/customer/ai/`**

| File | What it is for |
| --- | --- |
| `ai.module.ts` | Dashboard routes for campaigns, their chats and feedback on outputs. |

**`apps/api/src/modules/customer/ai/features/`**

| File | What it is for |
| --- | --- |
| `campaigns/campaigns.controller.ts` | A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns). Everyone who can open the workspace. |
| `chat/chat.controller.ts` | The workspace's Team chats (docs/features/ai-and-chat.md, Chats): the list, a chat's messages and the streamed reply. Everyone who can open the workspace. |
| `proposals/proposals.controller.ts` | The work the Team chat proposed in a chat (docs/features/ai-and-chat.md, Proposals): the person confirms it and each item is done by the module whose work it is, or dismisses it. |

**`apps/dashboard/src/modules/campaigns/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the campaigns module. Other code imports only from here. |
| `messages.ts` | Campaigns module strings (`campaigns.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | Campaigns (ai-and-chat.md, Routes): a workspace's list, and one campaign with where its work stands. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/campaigns/features/`**

| File | What it is for |
| --- | --- |
| `campaign-list/campaigns.page.tsx` | A workspace's campaigns (ai-and-chat.md, Campaigns), newest first, and the way to start one: its goal, which opens in the Team chat (the one way to a plan). |
| `campaign-list/start-campaign.dialog.tsx` | "New campaign": the goal, which then opens in the Team chat ready to send. UI only; see useStartCampaign. |
| `campaign-list/start-campaign.schema.ts` | The start-a-campaign form's rules. Mirrors the API's bound on a campaign's goal (MAX_GOAL_LENGTH in campaign-rules.ts), which the API checks again when the chat's card is confirmed. |
| `campaign-list/use-start-campaign.ts` | A new campaign starts in the Team chat (ai-and-chat.md, Campaigns; plan 17, fix 9): the goal the person writes here opens a new chat with it in the composer, ready to send. |
| `campaign/campaign.page.tsx` | A campaign's page (ai-and-chat.md, Campaigns), edge to edge in the shell (`flush`): its name, what it used and its working summary, with the way to its plan and to its Team chat, where it is talked about (plan 15); then where its work stands (`work`, the team's part, handed in by the route) and its posts on the calendar (plan 17, fix 8). |
| `campaign/delete-campaign.dialog.tsx` | Asks before a campaign is deleted, and says so when the API refused. UI only; see useCampaign. |
| `campaign/summary.dialog.tsx` | The campaign's working summary: what the team reads in place of the older messages. It opens as text; correcting it is one step further, so nothing is changed by accident. |
| `campaign/summary.schema.ts` | The working summary's form rules. Mirrors the API's CorrectSummaryDto and its word cap (SUMMARY_MAX_WORDS and MAX_SUMMARY_LENGTH in chat-rules.ts), which checks again. |
| `campaign/use-campaign.ts` | One campaign (ai-and-chat.md, Campaigns): what it is, what its chat's composer needs to know (read with the workspace's list), and deleting it. No markup. |
| `campaign/use-summary.ts` | Correcting a campaign's working summary: the form, and saving it. No markup. |

**`apps/dashboard/src/modules/campaigns/shared/`**

| File | What it is for |
| --- | --- |
| `campaign-state-badge.tsx` | A campaign's state as the API answers it (ai-and-chat.md, Campaigns): a draft, being prepared, or created. |
| `campaigns-queries.ts` | The campaigns' reads, with their cache keys: a workspace's campaigns, and one of them. |
| `campaigns.service.ts` | API calls of the campaigns module. Hooks and queries call these, never `api` directly. |

**`apps/dashboard/src/modules/chat/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the chat module. Other code imports only from here. |
| `messages.ts` | Chat module strings (`chat.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | The Team chat: the workspace's home, at `/w/$workspaceId` (decided 2026-12-23, onboarding.md; ai-and-chat.md, Chats). |

**`apps/dashboard/src/modules/chat/features/`**

| File | What it is for |
| --- | --- |
| `conversation/activity.ts` | One thing the Team chat does before, between or after its words (ai-and-chat.md, Reading and Proposals). |
| `conversation/chat-actions.tsx` | Renaming or deleting one chat, from its row in the list. UI only; see useChats. |
| `conversation/chat-groups.ts` | The chat list's groups by day, as chat apps show them: today, yesterday, the seven days before, and earlier. Pure: the list is already newest first, and each group keeps that order. |
| `conversation/chat-help.tsx` | The question button of the chat (ai-and-chat.md, Chats): in brief, what can be asked for here. Fixed words, so it costs nothing to open; what staff have turned off is not told. |
| `conversation/chat.page.tsx` | A campaign's chat (ai-and-chat.md), filling the space its page gives it: the messages on the page's ground, the composer at the foot. |
| `conversation/chats.page.tsx` | The chat (ai-and-chat.md, Chats): the workspace's chats, by day, beside the open one. `open` is the chat in the address; null shows a new one, started by its first message. |
| `conversation/copy-reply.tsx` | Copies a reply's text, from the row under it. It says "Copied" for a moment, then is itself again. |
| `conversation/edit-proposal.dialog.tsx` | Changing one item of a proposal before it starts (ai-and-chat.md, Proposals): the words the Team chat wrote for that role, one form. The API checks it by its kind, as the Team chat's own; what it refuses shows here. |
| `conversation/follow-up-rules.ts` | Of what waits in the workspace, what this chat asked for. `holds`: the work a newer card is about (thread-rules.ts). |
| `conversation/follow-up.tsx` | What the chat says by itself about the work it started, with the next step (ai-and-chat.md, The next step): drafts are ready, some of it stopped, or everything here was answered and what comes after can be asked. |
| `conversation/proposal-card.tsx` | The work the Team chat proposed (ai-and-chat.md, Proposals): one card, an item for each role that has something to do, then one Confirm and Not now. |
| `conversation/skills-button.tsx` | The chat page's way to the workspace's own skills (docs/features/skills.md). |
| `conversation/started-work.tsx` | The work an item started, back in the chat that asked for it (ai-and-chat.md, Reviewing in the chat): its card, which follows it from being made to its answer. |
| `conversation/starters.tsx` | Ways to start an empty chat (ai-and-chat.md, Chats): one for each thing the Team chat can hand over, in the order of its kinds of work. Choosing one writes the message, for the person to change and send. |
| `conversation/suggestion-rules.ts` | What a new chat suggests (ai-and-chat.md, Suggestions): its name in the person's language, and which were put aside here. Pure. |
| `conversation/suggestions.tsx` | What a new chat suggests before it is asked (ai-and-chat.md, Suggestions): a fact of the business and what to do about it. Choosing one writes the message, for the person to change and send. |
| `conversation/thread-rules.ts` | What a chat shows, worked out from what was read of it and what this page is in the middle of (ai-and-chat.md, A reply goes on and When a card is outdated): where a reply being written goes among the messages, whether one was answered, which cards wait for a reply, and which work a newer card is about. |
| `conversation/use-activity.ts` | What the Team chat is doing, one line at a time. What it reads ends in milliseconds and often several at once, so the lines wait in a queue and each is shown long enough to be read; the last one stays. |
| `conversation/use-chat.ts` | A chat (ai-and-chat.md): its messages, and sending. With no chat yet (`conversationId` null), the first message starts one and `onStarted` is told its id; its reply streams on as for any message. |
| `conversation/use-chats.ts` | The workspace's chats (ai-and-chat.md, Chats): the list and its search, renaming and deleting one. |
| `conversation/use-live-chats.ts` | Keeps the workspace's chats current while one is open (realtime.md): what someone else wrote, a reply that began or ended in another place, a card that was answered. |
| `conversation/use-proposal.ts` | Confirming, changing or dismissing a proposal (ai-and-chat.md, Proposals). Each waits for the API: confirming starts work and may charge. |
| `conversation/use-shown-work.ts` | Brings a piece of work's card into view and gives it the focus, once (ai-and-chat.md, Reviewing in the chat): a "ready" notice leads to `?work=<id>`. |
| `conversation/use-unanswered.ts` | Whether the chat's last message was left without a reply (ai-and-chat.md, A reply goes on). `left` is that message while it is a person's and nothing answers it; undefined while the chat is not read yet. |
| `waiting/use-waiting.ts` | The list while it is open: its rows, which one is open, and those opened here kept once they are answered. |
| `waiting/waiting-button.tsx` | "What's waiting for me", above the message box (ai-and-chat.md): how many things wait for the person in the whole workspace, and the list of them. No message is sent and no model is asked. |
| `waiting/waiting-rules.ts` | The rows of what waits for the person (ai-and-chat.md, What's waiting for me). Pure. |
| `waiting/waiting.dialog.tsx` | Everything in the workspace that waits for the person, work asked for outside this chat included (ai-and-chat.md, What's waiting for me): a row each, a campaign's drafts as one, opening the same card the chat shows. |

**`apps/dashboard/src/modules/chat/shared/`**

| File | What it is for |
| --- | --- |
| `chat-queries.ts` | What waits for the person in the whole workspace: references, each read by its own card. |
| `chat.service.ts` | API calls of the chat module. Hooks and queries call these, never `api` directly. |
| `use-waiting.ts` | What waits for the person in the whole workspace (ai-and-chat.md, What's waiting for me). |
| `work-card.tsx` | The review card of one piece of work, drawn by the module that makes it (ai-and-chat.md, Reviewing in the chat). |

**`apps/dashboard/src/modules/chat/shared/voice/`**

| File | What it is for |
| --- | --- |
| `to-wav.ts` | Enough for speech, and what speech models work in: two minutes stay under the API's 4 MB. |
| `use-voice.ts` | Speaking a message (ai-and-chat.md, Speaking): records, at most VOICE_SECONDS_MAX, then has it written down and hands the words to `onText`. |
| `voice-button.tsx` | The microphone in the message box: speak, then read what was written down before sending it. UI only; see useVoice. |
| `voice-level.tsx` | How loud the person is while a message is recorded (ai-and-chat.md, Speaking): bars that follow their voice, so they see they are heard, and words when nothing was heard for a while (a muted or a wrong microphone). |
| `voice-rules.ts` | The longest one recording lasts, in seconds: mirrors the API's VOICE_SECONDS_MAX (core/ai/domain/voice-rules.ts), which holds credits for that much. |

**`apps/dashboard/src/modules/team/features/`**

| File | What it is for |
| --- | --- |
| `campaign-work/campaign-work.tsx` | On a campaign's page (ai-and-chat.md, Campaigns; plan 17, fix 8): where its work stands. With no plan or a draft one, that and the way to the plan. |
| `campaign-work/use-campaign-work.ts` | One campaign's work, for its page (plan-and-tasks.md, Tasks): its plan's state (`plan_get`) and, once the plan is approved and tasks exist, the campaign's tasks in the API's own three groups (`task_list` with `campaignId`): what waits for the person, what is being made, what is done. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace a conversation belongs to | `CurrentMember`, `Membership`, `WorkspaceAccess`, `assertWorkspaceInUse`, `manages` |
| `core/auth` | the signed-in person a message is written by | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | every reply starts from the workspace's compiled brief; a campaign waits for it | `Briefs` |
| `core/entitlements` | credits are held before a call and settled after it; the plan decides who has any | `Credits` |
| `core/files` | a message's pictures are workspace files: checked and read there | `Files` |
| `core/flags` | `ai_chat` turns chat on or off, for everyone at once | `FeatureFlags` |
| `core/realtime` | everyone with a chat open is told when something in it changed | `Realtime` |
| `core/social` | a campaign's card notes when no social account is connected | `SocialAccounts` |
| `providers/media` | the settings page also sets the picture and 3D models (ai-media.md) | `MEDIA_MODEL`, `MediaPrice`, `MediaSlot`, `MediaVoice` |

**Tests**

- `apps/admin/e2e/ai-gate.spec.ts`
- `apps/admin/src/modules/ai/features/ai-settings/ai-settings.page.test.tsx`
- `apps/api/src/infra/providers/ai-account/adapters/runware-account.adapter.spec.ts`
- `apps/api/src/infra/providers/ai-account/adapters/simulated-ai-account.adapter.spec.ts`
- `apps/api/src/infra/providers/ai/adapters/runware-text.adapter.spec.ts`
- `apps/api/src/infra/providers/ai/adapters/simulated-text-model.adapter.spec.ts`
- `apps/api/src/modules/core/ai/domain/ai-cost-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/ai-image-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/ai-images.spec.ts`
- `apps/api/src/modules/core/ai/domain/campaign-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/chat-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/dropped-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/own-skills.spec.ts`
- `apps/api/src/modules/core/ai/domain/picture-words-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/proposal-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/reading-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/reply-choices.spec.ts`
- `apps/api/src/modules/core/ai/domain/suggestion-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/voice-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/waiting-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/work-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/workspace-readers.spec.ts`
- `apps/api/test/integration/ai-cost.int-spec.ts`
- `apps/api/test/integration/ai-gate.int-spec.ts`
- `apps/api/test/integration/chat-fixtures.ts`
- `apps/api/test/integration/chat.int-spec.ts`
- `apps/dashboard/e2e/campaigns.spec.ts`
- `apps/dashboard/e2e/chats.spec.ts`
- `apps/dashboard/src/modules/campaigns/features/campaign-list/campaigns.page.test.tsx`
- `apps/dashboard/src/modules/campaigns/features/campaign-list/start-campaign.schema.test.ts`
- `apps/dashboard/src/modules/campaigns/features/campaign/campaign.page.test.tsx`
- `apps/dashboard/src/modules/campaigns/features/campaign/summary.schema.test.ts`
- `apps/dashboard/src/modules/chat/features/conversation/chat-groups.test.ts`
- `apps/dashboard/src/modules/chat/features/conversation/chat.page.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/chats.page.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/follow-up-rules.test.ts`
- `apps/dashboard/src/modules/chat/features/conversation/next-step.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/proposal-card.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/thread-rules.test.ts`
- `apps/dashboard/src/modules/chat/features/waiting/waiting-button.test.tsx`
- `apps/dashboard/src/modules/chat/features/waiting/waiting-rules.test.ts`
- `apps/dashboard/src/modules/chat/shared/chat.service.test.ts`
- `apps/dashboard/src/modules/chat/shared/voice/to-wav.test.ts`
- `apps/dashboard/src/modules/chat/shared/voice/voice-button.test.tsx`
- `apps/dashboard/src/modules/chat/shared/voice/voice-rules.test.ts`
- `apps/dashboard/src/modules/team/features/campaign-work/campaign-work.test.tsx`
<!-- /code-map -->
