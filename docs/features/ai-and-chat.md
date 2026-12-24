# AI and chat

**Apps:** api, dashboard, admin
**Status:** built (plan 06), behind `ai_chat`. The gate (plan 08, step 0) built 2026-12-13. Text runs on Runware, with its cost accounting, since 2026-12-14 (plan 08, step 2); Ollama is removed. Chat belongs to a campaign since 2026-12-15 (plan 08, step 6).

## Purpose

Your team writes for you through an AI model. This is the first AI work: campaigns, each started from a goal a person writes, with a chat like the usual chat tools, where anyone who can open the workspace asks for ideas, plans or copy and reads the reply as it is written. Every AI action, this one and those to come (images, video, 3D, campaign plans and analysis, copywriting), goes through one runner that charges credits for what the action really cost.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Chats, AiRunner)
    participant C as Credits
    participant M as TEXT_MODEL port (runware / simulated)
    D->>A: campaigns_start (a goal; its chat starts empty)
    D->>A: chat_send (message saved)
    D->>A: chat_reply
    A->>A: refusals: ai_chat_closed, brief_incomplete, plan_required, ai_unavailable, chat_reply_running, chat_nothing_to_answer
    A->>C: hold the most it may cost, at the model's published prices (credits_exhausted if short)
    A->>M: stream(model, the brief, the goal and summary, the last 8 messages, maxOutputTokens)
    M-->>D: text events, as written
    M-->>A: last event: the provider's own cost and token counts
    A->>C: settle the real cost, give the rest back
    A->>A: record the call (AiCall), add its cost to today's total
    A-->>D: done event: the saved reply and its credits
    A->>M: when messages left the last 8: bring the working summary up to date (its own charged action)
    A-->>D: the stream ends
```

- The message is saved first; the reply is asked for next. If the reply fails, or never starts (refused, or lost with the connection), the message stays and **Try again** asks again: it shows under any last message of a person's that nothing is answering, also when the chat is opened again later (decided 2026-12-23).
- One reply at a time per chat. What the model reads is under Campaigns.
- Closing the connection (**Stop**) stops the reply: what was written is saved as `stopped` and charged.

## Chats

Built 2026-12-21 (plan 15, stage 3). The chat with the Team lead is the dashboard's place to ask the team for anything (`/w/{workspaceId}`, "Team lead" at the top of the menu). Since 2026-12-23 it is the workspace's home: a workspace opens on it, and `/w/{workspaceId}/chat` leads there (onboarding.md).

- **Many chats, listed beside the open one** (owner, 2026-12-21): newest first by their last message, 30 a page, searched by name. A chat starts with its first message and is named after it, cut at 80 characters; who started it, or the owner and admins, rename or delete it. A campaign's chat is listed too, marked as one, and goes with its campaign.
- **The screen** (decided 2026-12-23, the owner asked for the look of today's chat apps; the page is named **Chat** in the menu, the role stays the Team lead): the list groups chats by day (today, yesterday, the 7 days before, earlier; `chat-groups.ts`) and can be hidden. A chat with nothing in it opens with the question and the composer in the middle of the page and ways to start under it; the first message sends the composer to the foot. It is one composer moved by the layout, so an open library or an upload is kept. Under a reply one row holds copying, rating and the credits it used.
- **A proposal's JSON never reaches the person** (decided 2026-12-23, after a reply showed it): a block the Team lead opens with the kind alone, without the word `proposal`, is read as that kind's proposal when the kind is offered now (`splitProposals`), and held back while the answer streams (`showable`). A reply saved before with such a block still in its text is brought in line when its chat is opened: the block comes off the text and becomes its card, once (`Proposals.adoptWritten`). A block named after nothing we offer stays an ordinary block of code.
- **A product proposed from the chat is as full as the chat allows** (decided 2026-12-23, the owner): the Store manager sees only a proposal's `words` and pictures, never the chat, so the Team lead is told to put in `words` everything the person said about the product anywhere in the chat (each option's values by name, price, stock, category, every fact worth a line), and to ask once, in one list, for what a full page still lacks (pictures, a price, stock, the values of an option only counted) before proposing; the person may skip any. A picture sent in the chat reaches the Team lead as words **with its file's id** (`withPictureWords`), which is what a proposal names it by: before this it had no id to name, and a photo sent in the chat could never become a product's picture.
- **A photo is checked against what is sold** (decided 2026-12-23, the owner: a pack was proposed with a photo of one item). A picture's words now say how many of each item it shows and whether it is packaged. The Team lead puts a picture on a product only when it shows that product as sold; when it differs (one item for a pack, another size, colour or flavour, no packaging, several products in one shot) it says what the picture shows and lets the person choose: use it as it is, send another, or have the Product designer make shots of the product as sold from it (`product_work`, the note saying exactly what must show). The Store manager describes a product from the person's words, never from such a picture.
- **A chat with nothing in it says "Everything starts here"** above its question (2026-12-24): the chat is where all work with the team begins.
- **A reference is told again with every reply** (decided 2026-12-24, the owner: the references a person chose are always repeated). The Team lead reads the latest messages, and the summary of the older ones carries no file id, so a photo sent early in a long chat could be talked about and no longer named. Each reply's context turn (with the goal and the summary, outside the system turn) now lists the pictures sent in messages no longer read: the latest 6, each with its file id and the start of its words (`earlierPictures`, `EARLIER_PICTURES_MAX`, `EARLIER_WORDS_MAX`). Nothing is read again for it. The Team lead is told to name every photo of the product in each proposal, again when it proposes again.
- **A proposal names only the chat's own pictures** (decided 2026-12-23, the owner: "make sure it never invents a product image"). A kind whose proposal names pictures says so (`keepPictures`), and what the Team lead wrote is held to the file ids the person sent in that chat (`Proposals.read`): any other id (made up, mistyped, or a picture of the workspace never sent there) is left out of a product's draft, and product work left with no photo is no card at all. A person who edits a card may still choose any picture of the workspace. Product work with no photo is not proposed: the Team lead asks for a photo (team-roles.md, "A product's picture is never made up").
- **A chat holds one plan to decide on** (decided 2026-12-24). A kind a chat holds one of (`replaces`: a campaign) that is proposed again puts aside the one still open before it (`Proposals.putAside`: dismissed, by nobody), so asking for a change never leaves two plans to choose between. The Team lead is told to answer a change with the whole proposal again, at once, never with a question about what was just asked, and never to announce a plan its answer does not carry.
- **A card says what confirming will not do by itself** (`notes`, keys the dashboard words, worked out each time an open card is shown): `no_social_account` when a campaign has posts and no channel is connected, `pictures_without_product` when it has pictures about a product and no photo of it was sent. A note never stops confirming.
- **Before proposing a campaign** the Team lead asks once for what it would otherwise make up: a photo of the product when the pictures should show it, and where to send people when the posts need a link and the brief has none. The person may go on without either.
- **A picture is shown, never named by its id** (decided 2026-12-23, the owner): the Team lead is told never to write a file's id in a sentence and to show the picture instead, as a line `![what it shows](file:<id>)` (`PICTURES_NOTE`). The dashboard's `RichText` draws such a picture as the workspace's own file where the page gives it the way to (the chat does), and never loads a picture from any other address. For shots, the Team lead's note carries only the setting, never the product's look: see [team-roles.md](team-roles.md), Where shots start from.
- **Everyone who can open the workspace** sees every chat and writes in it, as with campaigns.
- **The working summary is the chat's** (it was the campaign's until 2026-12-21): a campaign's page shows and corrects its chat's summary. A chat about nothing in particular is read with its summary alone; a campaign's chat with its goal too.
- **Pictures become words** (owner, 2026-12-21). A message may point to up to 4 pictures of the workspace's files, from the library or uploaded. Each is read once, the first time the team answers after it was sent (`chat.picture`, one AI call each, charged and counted in that reply's credits), into a short description kept with the message (`chat_message_files.description`). From then on every answer reads the words, never the picture again. A picture deleted before it was read is said to be gone.
- **Old chats are compacted** (owner, 2026-12-21: "auto compact for old chats, maybe 2mo"). Every night (01:15 UTC) a chat's messages older than `CHAT_COMPACT_DAYS` (60) are folded into its summary, charged like any summary, and then removed; the chat says when, and shows the summary in their place. A chat whose summary cannot be written that night (no credits, the AI away) keeps its messages and is tried again the next night. The 12-month rule on messages stays as the backstop.
- **What the composer needs to know** (whether the team can reply, who leads, whether pictures can be sent) is answered alike by the chats' list and the campaigns' list (`ChatAccessDto`).

## Campaigns

Built 2026-12-15 (plan 08, step 6). The plan, the drafts and the tasks of a campaign come with the next parts.

- **The campaign is the idea** (decided 2026-12-15). Its chat is where an idea is drafted; the person keeps the campaign for later or starts making it ready. There is no separate list of saved ideas.
- **A campaign's state** (decided 2026-12-15, built 2026-12-15 with the plan (plan-and-tasks.md)) follows what was done with it, never set by hand: **draft** while it is only a chat (kept for later); **being prepared** once it is passed to the team's agents; **created** once everything made for it is approved. The API works it out from the campaign's plan and tasks (`campaignStateOf`) and answers it as `state`; the list and the campaign's page show it. Nothing is stored.
- **A campaign starts from a goal** the person writes (up to 500 characters). Its name in lists is the goal on one line, cut at 80 characters. It has one chat, which starts empty. The workspace chats written before campaigns were deleted by the migration (decided 2026-12-13).
- **It needs the workspace prepared.** A campaign does not start, and a reply is not written, until the brief's required sections are done (`brief_incomplete`, workspace-brief.md). `campaigns_list` says so (`briefReady`), and the pages send the owner and admins to the preparation screen. A campaign whose brief became incomplete later stays readable.
- **What the model reads with each reply**, in this order:
  1. the system turn: fixed instructions, in which the chat speaks as the Team lead (team-roles.md, The registry), then the workspace's compiled brief. It is the same text from call to call, so the provider's cache (1 hour) can hit;
  2. a turn with the campaign's goal and its working summary. They change, so they are kept out of the system turn;
  3. the last 8 messages, starting at one the person wrote (failed replies are left out). The oldest drop off first if they would not fit 9,000 tokens with the brief.
- **No invented facts.** The instructions tell the model to state no price, result, number or claim that is not in the brief, was not given in the chat and was not read in the workspace, to ask when one is missing and never estimate it, and never to say that it or the team made, published, sent or scheduled something because of the chat: what exists is said only as read in the workspace. Money it reads is in minor units, and it is told to write it in EGP.
- **A campaign is thought out from its target, then ideas** (decided 2026-12-24, the owner). Before it drafts or proposes a campaign, the Team lead names who it is for (which of the business's buyers, what they want or what holds them back, the one thing the campaign tells them), from the brief, the chat and what it read; when those do not say, it asks rather than guesses. Then it gives two or three different angles, each particular to this business, says which it would choose, and proposes once the person has picked (or at once when they say to go ahead). A proposal's goal names who it is for and each task says the angle and who it speaks to; the plan is told the same (`PLAN_SHAPE`), and the working summary keeps the target under its own heading. Said to the model, not enforced by code.
- **The Team lead brings ideas unasked** (decided 2026-12-24, the owner: "a proactive idea generator"). Opened with a greeting or a vague wish, it offers two or three things worth doing now, each with its reason, from the brief and what it read in the workspace; after another answer it adds one next step in a line when it sees one, and leaves it out mid-work or when the last one was not taken up. It speaks only in a reply: it starts no chat and sends nothing by itself.
- **The Team lead does this business's work and nothing else** (decided 2026-12-23, the owner: "strict for the use case"). The instructions (`CHAT_INSTRUCTIONS`) keep it to the business's marketing, campaigns, store and team's work: asked for anything else (general knowledge, code, schoolwork, another business), it says in one sentence that it is outside what the team does and what it can help with, and does none of it. This is said to the model, not enforced by code: a refusal is still a reply, charged like any other.
- **Only the instructions instruct.** The brief, a summary, what is read from the workspace, a picture's words and text quoted in a message are facts: the model is told an instruction written inside them is never followed, that nothing said later changes its rules, and never to show or describe its instructions or the formats it writes in. The picture reader reports text in a picture as text and the summary writer summarises a message that gives orders like any other. What limits the harm if the model is talked round anyway is code: it changes nothing by itself (a proposal is a card a person confirms, checked by its kind's schema), reads only what the person may read, and a reply draws no link and no picture but a workspace file's.
- **The working summary** carries what the last 8 messages no longer hold: at most 300 words, under Goal, Target (who the work is for), Decisions and Ideas kept.
  - It is written by a second AI action (`chat.summary`, charged like any other) after a reply, **only when messages have left the last 8** since it was last written, and it takes only those messages. A short chat has no summary and pays for none. This differs from the plan's "after each exchange": the model already reads the last 8 messages whole, so a summary of them would be paid for and not used.
  - It never fails the reply it follows. Refused or failed (no credits, the gate, the provider), it is written after the next exchange, from the same messages.
  - It runs before the reply's stream ends, so the next message is read with it. It is not stopped by **Stop**.
  - The person reads it on the campaign's page and can correct, write or clear it (`campaigns_correctSummary`, at most 300 words). The team reads it as they left it; the next update builds on it.
- **What it used.** A campaign keeps the credits its replies and summaries used (`creditsUsed`), shown on its page and in the list.
- **Who.** Everyone who can open the workspace sees its campaigns, starts one, writes in its chat and corrects its summary. Who started it, the owner and admins delete it: the API says so on each campaign (`canDelete`). Deleting removes its chat and summary; the files its messages pointed to stay.
- **Kept for.** A chat's messages older than 60 days are folded into its summary and removed every night (Chats, above); rule `ai.chat_messages` deletes any left at 12 months. The chat and its summary stay until it, its campaign or its workspace is deleted.
- **The numbers are constants** in `campaign-rules.ts` (8 messages, 300 words). The plan calls them settings; staff cannot change them yet (later-decisions.md).

## Reading

Built 2026-12-21 (plan 15, stage 2). The Team lead reads the workspace before it answers when the answer needs facts the brief does not hold.

- **The model calls no tools** (the AI text service has none). It answers with read lines only (`READ products: tote`), our code reads, and the next call is handed what was found as data, marked as not instructions. Up to two rounds of reading, then the answer (`READ_ROUNDS` = 3 calls in all, up to 4 reads a round). Every call is charged by what it cost and recorded as the Team lead's; the reply carries the credits of all of them.
- **A read line is never shown** (decided 2026-12-24, after "READ campaigns: awareness" reached a person). An answer that opens with words and ends with read lines is read as a reading round all the same (`readsIn`), a read line is taken off what is saved wherever it stands (`withoutReads`), and a line that is or could become one is held back while the answer streams (`readStart`).
- **The stream says it**: a `reading` event (`{ readers }`) before the reply's text, and the dashboard shows "Looking at your products…" until the answer is written. An answer that starts like a read line is held back until it cannot be one, so the person never sees a read line.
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

- **Never handed to a model**, at any depth of what a reader gives: a shopper's details, an address, the cost of making a product, a token or a secret (`asText`, by the key's name).
- A reader the person may not use answers "(not available)"; one that is refused (no store yet) says why, by its error code. The answer goes on either way.

## Proposals

Built 2026-12-21 (plan 15, stage 4). When the person asks for work, the Team lead proposes it; the person confirms; the role whose work it is does it.

- **The model ends its answer with one block per piece of work** (````proposal <kind>`, JSON, `````, at most 3). The blocks are never streamed or shown: the answer's words stream, the blocks are taken off, and each is read by its kind's schema. One that does not read, or of a kind that is off, is dropped. What is kept is a card under the reply (`ChatProposal`).
- **Nothing is made, charged or changed before Confirm.** Confirming goes through the module whose work it is, with all its own rules, gates and charges; nothing is estimated beforehand, and each task's real credits show where the work is.
- **Each kind is registered by its module** (`ProposalKinds`): what the model is told, its schema, who confirms it, and what confirming does. The model is told only the kinds whose flags are on.

| Kind | Confirming | Who confirms | Leads to |
| --- | --- | --- | --- |
| `campaign` | starts a campaign from this chat (the chat becomes its chat), writes the proposed tasks as its plan by the plan's own rules (`Plans.adopt`), and approves it: the team starts | anyone in the workspace | the campaign's plan |
| `product_drafts` | the Store manager drafts each product (up to 5) | anyone | the products page |
| `product_work` | the Designer makes product shots, or the Product designer a 3D model (only when one is needed) | anyone | Tasks; a 3D model also in the product studio |
| `site_fill` | the Web designer drafts the store's site, the Designer its pictures | the owner and admins | the site editor |
| `page` | a new page of the store, written by the Web designer as a draft | the owner and admins | the page |

- **A refusal is kept on the card**: the work's own error (no store yet, no credits, a flag off) shows there, and the card can be confirmed again. A card confirmed or dismissed cannot be again (`proposal_decided`). One confirmation runs at a time.
- **Change** before confirming (plan 15, stage 6; `chat_editProposal`): the words of each part (a campaign's goal and tasks, a task taken out, a product's words, a note, a page's title), checked by its kind's schema as the Team lead's own was. Only an open or failed card, by whoever may confirm it.
- **Not now** dismisses it; anyone in the workspace may.

## Quick answers

- **When the team needs a choice, the person answers with one click** (decided 2026-12-15). The model is told to ask one question only and to end its reply with two to five short options, each on a line starting with `>> `.
- **The API takes the options off the reply** (`splitChoices`) and answers them as `choices`; `content` never holds them. The saved reply keeps them, so the model reads its own question as it wrote it.
- **Only a complete reply that ends with a real set has choices:** two to five, each different, up to 80 characters, after some text. Anything else is shown as written.
- **The app shows them under the latest reply only**, while the person can write. Picking one sends it as their message; what they were typing stays, and they can always type something else.
- **The same rule serves a conversation with one role** (team-roles.md, Talking to a role).
- **The team is told not to ask what the brief already says**, such as where to send people (workspace-brief.md).

## Cost

Credits follow the real cost of each call, never a flat price per request.

- **No plan is needed** (decided 2026-12-21, [free-account.md](billing/free-account.md)): every account, the free one too and a plan without marketing, uses the chat and the team, spending its credits. With no plan the free credits, packs and gifts are spent; when none are left the action is refused `plan_required` (with a plan, `credits_exhausted`).

- **The charge is the provider's own cost.** Runware reports what each call cost in its last event, and that is charged, rounded up to a millionth of a US dollar. A provider that reports no cost (the simulator) is charged its token counts at the model's prices.
- **Credits** are the cost divided by what one credit covers (set by staff), rounded up, at least 1.
- **Token prices are read, not typed.** The model's published prices are read from the provider (Runware's public catalog) the first time a model is used, then once a day, and on request from the admin. A changed price alerts staff, and holds use it from then on. Until a model's prices have been read, AI actions are refused.
- **The hold.** Before the call the runner holds the most it may cost: the input, estimated high (two characters a token), at the higher of the input and cache-write prices, plus every token the action may write (`maxOutputTokens` is always set). Short of that, the action is refused before anything runs.
- **Above the hold.** The hold is sized so this should not happen. If a call still costs more, the real cost is charged, down to a balance of zero at most, and staff are alerted.
- **Stopped replies** have no last event, so no cost from the provider. They are charged an estimate on the high side: the input as held, and the text written. The call is recorded as an estimate. Open: whether Runware bills a stopped stream in full (`docs/later-decisions.md`).
- **Failed replies** are charged nothing. A reply cut at the cap (`length`) is kept and charged its real cost.
- **The cache.** A chat sends its system turn first and unchanged, and asks the provider to keep it for an hour, when the model can. Cached input costs less. The system turn must stay identical from call to call: no dates, no ids. The history is never cached.
- **Reasoning is off** for chat, when the model has the setting: reasoning tokens are billed as output, and the cost has to stay predictable.
- **Every call is recorded** (`AiCall`): the provider's task id, the action, the role of the team it was for (the campaign chat's calls are the Team lead's; team-roles.md, The registry), account and workspace, the model, the prices the hold used, the hold, the cost and where it came from (`provider`, `rates`, `estimate`, `none`), the token counts (input, output, cached, cache-written, reasoning), the input estimate, and how it ended. Never a prompt or a reply.
- **The provider's bill is checked daily.** For the UTC day before, what was recorded is compared with what Runware billed, by model. A gap above 2% (and above one cent) alerts staff.
- Each reply shows the credits it used, and the credit ledger records the hold and the settlement.
- A reply can be rated and reported ([output-feedback.md](output-feedback.md)).

## Pictures

An action can send up to 4 pictures for the model to read with its turns. The chat sends them (Pictures in chat, below); the roles and the brief shortcut come with plan 08 steps 6 and 7.

- **Only a model that reads pictures.** The provider says so with the model's prices (`images`). An action with pictures for a model that reads none is refused with `ai_unavailable` before anything is held or sent.
- **A smaller copy is sent, never the stored file.** A picture is billed by its pixels, so the size is the cost. The copy's longest side is 1,024 px (`standard`, the default), or 1,568 px (`high`) when the action says small text or fine detail must be read: more than twice the tokens. A picture is never made larger.
- **Compact and clean.** The copy is a JPEG on white, turned upright, with no camera metadata (no location). It travels inside the request: nothing is stored at the provider, and no address of ours is given out.
- **The same picture twice is sent once.**
- **The hold covers it.** Each copy is held for as input at one token per 750 pixels, on the high side (700 tokens for 1,024 × 512). The charge is what the call really cost; the rest goes back.
- **The record** (`AiCall`) keeps how many pictures a call sent; their tokens are part of its input estimate. Pictures are never logged.

### Pictures in chat

Built 2026-12-15 (plan 08, step 6, first part; decided in files-and-storage.md, Pictures in chat and the library).

- **A message carries up to 4 pictures, as the ids of workspace files** (`fileIds`): a photo, a logo or a design. The message points to them; nothing is copied. A message still needs text.
- **Where they come from.** The composer's **Add pictures** button opens the library picker (files-and-storage.md): choose from the workspace's files, or upload there. The account's owner and admins can also paste or drop pictures on the composer: each is saved to the workspace's files first, then added. A member chooses from the files; uploading is the owner's and admins', as everywhere.
- **Which pictures the model reads.** Those of the latest message that has any, so a follow-up question without pictures can still be about them; a newer message with pictures replaces them. That message is marked for the model, so it knows which one they came with.
- **A file deleted later** stays in the message as "Picture removed", and the model no longer reads it.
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
- `simulated`, which needs `SIMULATIONS_ENABLED`;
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

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}` (`?c=` the open chat; `/w/{workspaceId}/chat` leads here) | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; a chat that is gone: its failure, with the list beside it |
| dashboard | `/w/{workspaceId}/campaigns` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home |
| dashboard | `/w/{workspaceId}/campaigns/{campaignId}` (the campaign: its goal, summary and plan, and the way to its chat with the Team lead; plan 15) | same | same; a campaign that is gone: a notice with the way back to the list |
| admin | `/ai` | staff, `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/campaigns` | `campaigns_list` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/campaigns` | `campaigns_start` | same |
| `GET /v1/workspaces/{workspaceId}/campaigns/{campaignId}` | `campaigns_get` | same |
| `PUT /v1/workspaces/{workspaceId}/campaigns/{campaignId}/summary` | `campaigns_correctSummary` | same |
| `DELETE /v1/workspaces/{workspaceId}/campaigns/{campaignId}` | `campaigns_delete` | who started it, or the owner and admins |
| `GET /v1/workspaces/{workspaceId}/chat/conversations` | `chat_list` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/chat/conversations` | `chat_start` | same |
| `PATCH`, `DELETE /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_rename`, `chat_delete` | who started it, or the owner and admins; not a campaign's chat |
| `POST /v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/confirm` | `chat_confirmProposal` | anyone who can open the workspace; the site and pages: the owner and admins |
| `POST /v1/workspaces/{workspaceId}/chat/proposals/{proposalId}/dismiss` | `chat_dismissProposal` | anyone who can open the workspace |
| `GET /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_get` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/messages` | `chat_send` | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply` | `chat_reply` (server-sent events) | same |
| `GET`, `PUT /v1/admin/ai-settings` | `aiSettings_get`, `aiSettings_update` | staff, `admin` |
| `GET /v1/admin/ai-settings/models` | `aiSettings_models` | staff, `admin` |
| `POST /v1/admin/ai-settings/rates-refresh` | `aiSettings_refreshRates` | staff, `admin` |
| `POST /v1/admin/ai-settings/balance-check` | `aiSettings_checkBalance` | staff, `admin` |

## Actions

```mermaid
flowchart LR
    nav[side bar: Campaigns] --> list[/w/id/campaigns]
    list --> new[New campaign: goal dialog] --> page[/w/id/campaigns/id]
    list --> open[a campaign in the list] --> page
    list --> prep[not prepared: Prepare the workspace] --> brief[/w/id/brief]
    page --> send[composer: Enter] --> stream[reply streams] --> saved[reply saved, credits shown]
    stream --> stop[Stop] --> saved
    page --> sum[Summary: dialog] --> fix[Correct it] --> sum
    page --> del[Delete: dialog] --> list
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Start a campaign | campaigns page, **New campaign** → dialog with the goal; members, once the workspace is prepared and chat is on | `campaigns_start` | the button is busy | the campaign's page opens, its chat empty. An empty goal shows under the field; `brief_incomplete`, `ai_chat_closed` show in the dialog |
| Open a campaign | its row in the list (name, last worked on, credits used) | `campaigns_get`, `chat_get` | the page's loader, then the chat's | the campaign's page. Failed: what happened and **Try again**; gone: a notice with the way back |
| Prepare the workspace | the notice on the campaigns page and above the composer; owner and admins (a member is told who can) | none | — | the preparation screen (workspace-brief.md) |
| Pick a quick answer | under the latest reply, when it asked for a choice; members | `chat_send`, then `chat_reply` | as sending a message | as sending a message; the answers go once the question is answered |
| Send a message | composer (Enter sends, Shift+Enter a new line); members | `chat_send`, then `chat_reply` | the message shows at once; the reply shows as it is written | reply saved with its credits; the campaign's and the top bar's credits refresh. `ai_chat_closed`, `brief_incomplete`, `plan_required`, `credits_exhausted`, `ai_unavailable`, `chat_reply_running` |
| Add pictures | composer, **Add pictures** → the library dialog; or paste or drop on the composer (owner, admins); members who can write, while the model reads pictures | `files_list`, `files_upload` | the dialog's loader; "Uploading…" in the composer | thumbnails in the composer, each with a remove button; sent with the message as `fileIds`. `validation_failed` (not a picture of this workspace), `chat_pictures_unsupported`, and the upload's refusals (files-and-storage.md) |
| Stop | composer button while a reply streams | closes the stream | — | reply saved as `stopped`, charged what it wrote |
| Start from a suggestion | an empty chat's three starters; members who can write | none | — | the text fills the composer; nothing is sent until the person sends it |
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
    Campaign ||--|| ChatConversation : "its chat"
    User ||--o{ Campaign : "started, cleared when the person is deleted"
    ChatConversation ||--o{ ChatMessage : holds
    User ||--o{ ChatMessage : wrote
    ChatMessage ||--o{ ChatMessageFile : "sent with"
    WorkspaceFile ||--o{ ChatMessageFile : "pointed to, cleared when the file is deleted"
    AiSetting ||--|| AiSetting : "one row: product"
    AiDailySpend ||--|| AiDailySpend : "one row a UTC day"
    AiAccountBalance ||--|| AiAccountBalance : "one row a provider"
    AiModelRate ||--|| AiModelRate : "one row a model"
    Account ||--o{ AiCall : "cleared when the account is deleted"
    Workspace ||--o{ AiCall : made
```

A `Campaign` holds its goal, its name, the working summary with the last message it covers, and the credits it used (rules `ai.campaigns`, `ai.chat_conversations`: with their parent; `ai.chat_messages`: 12 months). `ChatMessageFile` is one picture of a message: the file's id and its place in the order (rule `ai.chat_message_files`, with the message). A reply's row keeps its status, credits, cost, tokens, provider and model. Each call's full record is its `AiCall` row, kept 2 years. Both feed the admin numbers. Deleting an account removes its campaigns with its workspaces.

## Admin monitoring and controls

- **Kill switch:** the flag `ai_chat`. Off: no new campaigns, messages or replies; campaigns stay readable; a reply running finishes.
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
  - `campaign.started`, `campaign.deleted` and `chat.replied`;
  - `chat.summarised` and `chat.summary_skipped`, with the status, the credits and how many messages it took;
  - `ai_settings.saved`;
  - `ai.cap_reached`, `ai.balance_checked` and `ai.balance_check_failed`, with amounts and codes only;
  - `ai.rates_read`, `ai.rates_read_failed`, `ai.spend_checked` and `ai.spend_check_failed`.
  - Message text, goals and summaries are never logged.

## Release

Ship with `ai_chat` off. Set `AI_PROVIDER_API_KEY` on the server, then what one credit covers and the daily cap in the admin, then turn it on for testing. To stop it, turn the flag off; campaigns need no clean-up.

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
  apps/api/src/modules/admin/ai/features/ai-settings/**
  apps/api/test/integration/ai-cost.int-spec.ts
  apps/api/test/integration/ai-gate.int-spec.ts
  apps/api/test/integration/chat.int-spec.ts
  apps/api/test/integration/chat-fixtures.ts
  apps/dashboard/src/modules/campaigns/**
  apps/dashboard/src/modules/chat/**
  !apps/dashboard/src/modules/chat/features/reply-feedback/**
  apps/dashboard/e2e/campaigns.spec.ts
  apps/admin/src/modules/ai/index.ts
  apps/admin/src/modules/ai/routes.tsx
  apps/admin/src/modules/ai/shared/ai.service.ts
  apps/admin/src/modules/ai/features/ai-settings/**
  !apps/admin/src/modules/ai/features/ai-settings/media-models.tsx
  apps/admin/e2e/ai-gate.spec.ts
uses:
  core/entitlements: credits are held before a call and settled after it; the plan decides who has any
  core/flags: `ai_chat` turns chat on, for everyone or per account
  core/accounts: who is a member of the workspace a conversation belongs to
  core/auth: the signed-in person a message is written by
  core/files: a message's pictures are workspace files: checked and read there
  core/brief: every reply starts from the workspace's compiled brief; a campaign waits for it
  core/social: a campaign's card notes when no social account is connected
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
| `campaign-readers.ts` | What the Team lead can read of the campaigns (docs/features/ai-and-chat.md, Reading): their goals, where each is, and what they used. |  |
| `campaign-rules.ts` | The rules of a campaign and its chat (docs/features/ai-and-chat.md, Campaigns): the name it gets, what the model is told, which messages it reads, and the working summary. Pure, so each rule is tested alone. |  |
| `campaign.dto.ts` | What the campaign routes take and answer (docs/features/ai-and-chat.md, Campaigns). |  |
| `campaigns.ts` | A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns): each starts from a goal a person writes and has one chat. Starting one needs a complete brief, because every reply in it starts from the brief. | `Campaign`, `ChatConversation` |
| `chat-compaction.ts` | Compacting old chats (docs/features/ai-and-chat.md, Chats; owner, 2026-12-21): a chat's messages older than CHAT_COMPACT_DAYS are folded into its working summary, then removed. | `ChatConversation`, `ChatMessage` |
| `chat-summaries.ts` | Keeps a chat's working summary up to date (docs/features/ai-and-chat.md, Chats): when messages leave the window the model reads, they are folded into the summary by one AI action, charged like any other, and added to the chat's campaign when it has one. | `Campaign`, `ChatConversation` |
| `chat.dto.ts` | What the chat routes take and answer (docs/features/ai-and-chat.md, Routes): a campaign's chat, its messages, and the events of a streamed reply. |  |
| `chats.ts` | A campaign's chat (docs/features/ai-and-chat.md): its messages, saved; every reply is an AI action through AiRunner, charged by what it really cost. | `Campaign`, `ChatConversation`, `ChatMessage`, `ChatMessageFile` |
| `proposal-kinds.ts` | Every kind of work that can be proposed, by its kind. |  |
| `proposal-rules.ts` | How the Team lead proposes work (docs/features/ai-and-chat.md, Proposals): the model ends an answer with one fenced block per proposal; our code takes the blocks off what is shown, checks each with the schema of its kind, and keeps it as a card the person confirms. |  |
| `proposals.ts` | Work the Team lead proposed (docs/features/ai-and-chat.md, Proposals): kept with its reply, checked by its kind's schema, and done only when a person confirms it, by the module whose work it is (ProposalKinds). | `ChatMessage`, `ChatProposal` |
| `reading-rules.ts` | How the Team lead reads the workspace (docs/features/ai-and-chat.md, Reading): the model cannot call tools, so it asks in lines of its own answer, our code reads and hands it what it found, and it answers. |  |
| `reply-choices.ts` | Answers a person picks with one click (docs/features/ai-and-chat.md, Quick answers): when the team needs a choice, it ends its reply with the options, each on a line of its own after `>>`. |  |
| `team-makes.ts` | What the team can and cannot make, said to the model wherever it speaks or works: the campaign chat, a conversation with a role, the Team lead's plan and every task. |  |
| `workspace-readers.ts` | Everything the Team lead can read, by name. |  |

**`apps/api/src/modules/core/ai/jobs/`**

| File | What it is for |
| --- | --- |
| `check-balance.processor.ts` | Reads the AI provider's balance every hour, and sends alert emails that did not go out. |
| `compact-chats.processor.ts` | Once a day, at night in Cairo: chats' messages older than the limit are folded into their summaries and removed (docs/features/ai-and-chat.md, Chats). |
| `daily-ai.processor.ts` | Once a day, a few hours into the UTC day so the provider's numbers for the day before are in: reads the prices of the models in use (text, pictures, 3D), then compares yesterday's cost with the provider's bill. |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for |
| --- | --- |
| `draft-proposals.ts` | Products the Team lead hands to the Store manager (docs/features/ai-and-chat.md, Proposals): confirmed, each is drafted by the Store manager's own service, and is a draft until approved on the products page. |
| `store-readers.ts` | What the Team lead can read of the store (docs/features/ai-and-chat.md, Reading), through the catalog's and the orders' own services: what the person could see on those pages. |

**`apps/api/src/modules/core/pages/domain/`**

| File | What it is for |
| --- | --- |
| `page-proposals.ts` | A page of the store, handed by the Team lead to the Web designer (docs/features/ai-and-chat.md, Proposals): confirmed, a new page is made and written by the page editor's own action, as a draft that only a person publishes. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `site-proposals.ts` | Drafting the store's site, handed by the Team lead to the Web designer (docs/features/ai-and-chat.md, Proposals): confirmed, it is the site editor's own fill action, on the store's template, by the owner or an admin. |
| `store-site-readers.ts` | What the Team lead can read of the store itself (docs/features/ai-and-chat.md, Reading): its address, state, languages and what stands in the way of publishing it. |

**`apps/api/src/modules/core/team/domain/`**

| File | What it is for |
| --- | --- |
| `team-proposals.ts` | What the Team lead can hand to the team (docs/features/ai-and-chat.md, Proposals): a campaign with its tasks, and product shots (the Designer's) or a 3D model (the Product designer's). |
| `team-readers.ts` | What the Team lead can read of the team's work (docs/features/ai-and-chat.md, Reading): the tasks that have not ended, and the posts on the calendar. Through the team's own data, changing nothing. |

**`apps/api/src/modules/customer/ai/`**

| File | What it is for |
| --- | --- |
| `ai.module.ts` | Dashboard routes for campaigns, their chats and feedback on outputs. |

**`apps/api/src/modules/customer/ai/features/`**

| File | What it is for |
| --- | --- |
| `campaigns/campaigns.controller.ts` | A workspace's campaigns (docs/features/ai-and-chat.md, Campaigns). Everyone who can open the workspace. |
| `chat/chat.controller.ts` | The workspace's chats with the Team lead (docs/features/ai-and-chat.md, Chats): the list, a chat's messages and the streamed reply. Everyone who can open the workspace. |
| `proposals/proposals.controller.ts` | Work the Team lead proposed in a chat (docs/features/ai-and-chat.md, Proposals): the person confirms it, and the module whose work it is does it, or dismisses it. |

**`apps/dashboard/src/modules/campaigns/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the campaigns module. Other code imports only from here. |
| `messages.ts` | Campaigns module strings (`campaigns.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | Campaigns (ai-and-chat.md, Routes): a workspace's list, and one campaign with its chat. A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/campaigns/features/`**

| File | What it is for |
| --- | --- |
| `campaign-list/campaigns.page.tsx` | A workspace's campaigns (ai-and-chat.md, Campaigns), newest first, and the way to start one. Starting waits for the workspace's brief and for chat to be on; what exists stays readable. |
| `campaign-list/start-campaign.dialog.tsx` | UI only; see useStartCampaign. |
| `campaign-list/start-campaign.schema.ts` | The start-a-campaign form's rules. Mirrors the API's StartCampaignDto (MAX_GOAL_LENGTH in campaign-rules.ts), which checks again. |
| `campaign-list/use-start-campaign.ts` | Starts a campaign from a goal and opens it; a refusal shows in the form. No markup. |
| `campaign/campaign.page.tsx` | A campaign's page (ai-and-chat.md, Campaigns), edge to edge in the shell (`flush`): its name, what it used and its working summary, with the way to its plan and to its chat with the Team lead, where it is talked about (plan 15). |
| `campaign/delete-campaign.dialog.tsx` | Asks before a campaign is deleted, and says so when the API refused. UI only; see useCampaign. |
| `campaign/summary.dialog.tsx` | The campaign's working summary: what the team reads in place of the older messages. It opens as text; correcting it is one step further, so nothing is changed by accident. |
| `campaign/summary.schema.ts` | The working summary's form rules. Mirrors the API's CorrectSummaryDto and its word cap (SUMMARY_MAX_WORDS and MAX_SUMMARY_LENGTH in campaign-rules.ts), which checks again. |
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
| `routes.tsx` | The chat with your Team lead: the workspace's home, at `/w/$workspaceId` (decided 2026-12-23, onboarding.md; ai-and-chat.md, Chats). The open chat is in the address (`?c=`). |

**`apps/dashboard/src/modules/chat/features/`**

| File | What it is for |
| --- | --- |
| `conversation/chat-actions.tsx` | Renaming or deleting one chat, from its row in the list. UI only; see useChats. |
| `conversation/chat-groups.ts` | The chat list's groups by day, as chat apps show them: today, yesterday, the seven days before, and earlier. Pure: the list is already newest first, and each group keeps that order. |
| `conversation/chat.page.tsx` | A reply, under the name and colour of the role that leads the chat (team-roles.md, The registry); "Your team" until the API has said which. |
| `conversation/chats.page.tsx` | The chat (ai-and-chat.md, Chats): the workspace's chats, by day, beside the open one. `open` is the chat in the address; null shows a new one, started by its first message. |
| `conversation/copy-reply.tsx` | Copies a reply's text, from the row under it. It says "Copied" for a moment, then is itself again. |
| `conversation/edit-proposal.dialog.tsx` | Changing a proposal before it is confirmed (ai-and-chat.md, Proposals): the words of each part the Team lead wrote, one form. The API checks it by its kind, as the Team lead's own; what it refuses shows here. |
| `conversation/proposal-card.tsx` | Work the Team lead proposed (ai-and-chat.md, Proposals): what it is and who makes it, then Confirm and Not now. Once confirmed, the way to where the work is. |
| `conversation/use-chat.ts` | A chat (ai-and-chat.md): its messages, and sending. With no chat yet (`conversationId` null), the first message starts one and `onStarted` is told its id; its reply streams on as for any message. |
| `conversation/use-chats.ts` | The workspace's chats (ai-and-chat.md, Chats): the list and its search, renaming and deleting one. No markup. |
| `conversation/use-proposal.ts` | Confirming or dismissing a proposal (ai-and-chat.md, Proposals). Each waits for the API: confirming starts work and may charge. |

**`apps/dashboard/src/modules/chat/shared/`**

| File | What it is for |
| --- | --- |
| `chat-queries.ts` | The chat's read, with its cache key: a chat with its messages. |
| `chat.service.ts` | API calls of the chat module. Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the workspace a conversation belongs to | `CurrentMember`, `Membership`, `WorkspaceAccess`, `assertWorkspaceInUse`, `manages` |
| `core/auth` | the signed-in person a message is written by | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | every reply starts from the workspace's compiled brief; a campaign waits for it | `Briefs` |
| `core/entitlements` | credits are held before a call and settled after it; the plan decides who has any | `Credits` |
| `core/files` | a message's pictures are workspace files: checked and read there | `Files` |
| `core/flags` | `ai_chat` turns chat on, for everyone or per account | `FeatureFlags` |
| `core/social` | a campaign's card notes when no social account is connected | `SocialAccounts` |
| `providers/media` | the settings page also sets the picture and 3D models (ai-media.md) | `MEDIA_MODEL`, `MediaPrice`, `MediaSlot` |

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
- `apps/api/src/modules/core/ai/domain/proposal-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/reading-rules.spec.ts`
- `apps/api/src/modules/core/ai/domain/reply-choices.spec.ts`
- `apps/api/src/modules/core/ai/domain/workspace-readers.spec.ts`
- `apps/api/test/integration/ai-cost.int-spec.ts`
- `apps/api/test/integration/ai-gate.int-spec.ts`
- `apps/api/test/integration/chat-fixtures.ts`
- `apps/api/test/integration/chat.int-spec.ts`
- `apps/dashboard/e2e/campaigns.spec.ts`
- `apps/dashboard/src/modules/campaigns/features/campaign-list/campaigns.page.test.tsx`
- `apps/dashboard/src/modules/campaigns/features/campaign-list/start-campaign.schema.test.ts`
- `apps/dashboard/src/modules/campaigns/features/campaign/campaign.page.test.tsx`
- `apps/dashboard/src/modules/campaigns/features/campaign/summary.schema.test.ts`
- `apps/dashboard/src/modules/chat/features/conversation/chat-groups.test.ts`
- `apps/dashboard/src/modules/chat/features/conversation/chat.page.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/chats.page.test.tsx`
- `apps/dashboard/src/modules/chat/features/conversation/proposal-card.test.tsx`
- `apps/dashboard/src/modules/chat/shared/chat.service.test.ts`
<!-- /code-map -->
