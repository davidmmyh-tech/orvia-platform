# A store's messages and live chat

**Apps:** api, sites, dashboard, admin
**Status:** built: messages (stage 1, 2026-12-22): the contact form, the dashboard's Messages page and its count in the side menu; the top bar across every workspace, kept current by the live connection (stage 2); the live chat with its hours, pictures and the dashboard's Chats (stage 3); the admin's numbers and the e2e tests in English and Arabic (stage 4).

## Purpose

A shopper can reach the merchant from the store: a message from the contact page, typed as a complaint, feedback or a question, or a live chat from a bubble at the foot of every page while the store's working hours are on. The merchant reads the messages and answers the chats in the dashboard, and sees in the top bar what is new in every workspace they can open, not only the one in front of them. A message leaves an email, a phone number or both; the merchant answers it outside Orvistra, as they choose.

## Main flow

```mermaid
flowchart TD
    shopper[Shopper on a public store] --> where{where}
    where -- contact page --> form[Form: type, message, email and/or phone]
    where -- chat bubble --> hours{chat on and within hours?}
    hours -- yes --> chat[Live chat]
    hours -- no --> away[Away: hours it is back + leave a message]
    away --> form
    form --> msg[(store_messages: new)]
    chat --> lines[(store_chats + store_chat_lines)]
    msg --> inbox[Dashboard: Messages]
    lines --> inbox
    inbox --> top[Top bar: new across all workspaces]
```

- **The contact form and the bubble are the platform's**, drawn by the `@orvistra/templates` kit in each template's look, like "Report this store": no template can leave them out or change what they ask. The contact page keeps the channels from the brief above the form.
- **Live is WebSockets** (decided 2026-12-22; the connection itself: [../realtime.md](../realtime.md)): a socket.io gateway in the API at `/v1/realtime`, with the Redis adapter so a line sent to one API copy reaches a socket on another; what is said is stored in Postgres first, the socket only tells (`chat.changed` in the chat's room, `inbox.changed` in its workspace's). It takes nothing without a ticket: used once, kept 60 seconds, for one store and one browser's chat (asked by the sites app through `/v1/storefront`), or for one user and their workspaces (asked by the dashboard). Sending a line stays a request; the socket only says something is new, and the page reads it. Where a socket cannot connect, the bubble asks for new lines every 3 seconds instead (`REALTIME_URL` empty in the sites app does the same). The top bar's counts come over the user's socket too, and are read again on reconnect.
- **A chat is tied to the shopper's browser** by a token in an HttpOnly cookie on the store's host (`orvistra_chat`; the API keeps its hash), like the cart. Closing the tab and coming back shows the same chat for 24 hours after its last line; a closed chat is not shown again, and the next line starts a new one.
- **Within hours but nobody answers:** after 5 minutes without a reply the bubble asks for an email or a phone number. Whether a chat is `unanswered` (open, and 5 minutes or more since the first shopper's line nobody answered, `waiting_since`) is worked out each time it is asked, never stored as a state; unanswered chats show first in the dashboard, the longest wait first, and the 50 most recent closed ones last.
- **Pictures in a chat** (decided 2026-12-22): a line is words, a picture or both, from the shopper or the merchant (one picture a line, JPEG, PNG or WebP, up to 10 MB, made at most 1600 px wide). A picture is a workspace file of the hidden kind `chat_picture`: never listed in the brand files, never counted against storage, and deleted with its line (`workspace_files.chat_line_id`, cascade) and so with the chat after 90 days. The shopper reaches only the pictures of their own chat, through the store's host; the dashboard reads them as any workspace file.
- **The inbox is two tabs**, Messages and Chats, each with its own count; the side menu and the top bar count both. The top bar opens a workspace's chats when only chats wait there.

## Data

```mermaid
erDiagram
    stores ||--o{ store_messages : receives
    stores ||--o{ store_chats : receives
    store_chats ||--o{ store_chat_lines : holds
    store_chat_lines ||--o| workspace_files : "picture"
    stores ||--o| store_chat_settings : has
```

- `store_messages`: kind (`complaint`, `feedback`, `question`), body, name (optional), email and/or phone (at least one), the page's language, `source` (`contact`, `chat_away`), status (`new`, `read`, `done`), when each changed and by whom.
- `store_chats`: the token's hash, status (`open`, `closed`), name, email and phone if left, the page's language, when it started, its last line, since when it waits (`waiting_since`), whether the shopper wrote since the merchant last opened it (`unread_by_merchant`), when it closed.
- `store_chat_lines`: who wrote it (`shopper` or `merchant`, and which user), text (empty for a picture alone), time; its picture is a `workspace_files` row pointing back at it.
- `store_chat_settings`: on or off, and the hours per weekday (up to two spans a day, `chatHoursSchema` in `@orvistra/templates`) in the store's time zone (Cairo's, as for its sales). No row means off.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| sites | `/contact`, `/ar/contact` (the form under the channels) | anyone, on a public store | preview and sample stores: the form is drawn and sends nothing |
| sites | every page: the chat bubble | anyone, on a public store with chat on | off, draft, preview, sample store: no bubble |
| dashboard | `/w/{workspaceId}/messages` (the Messages tab) | anyone in the workspace | another workspace: `/` |
| dashboard | `/w/{workspaceId}/messages/chats?chat={chatId}` (the Chats tab, the open chat beside the list, one at a time on a phone; the chat settings dialog) | anyone in the workspace; the settings change for the owner and admins, read only for others | another workspace: `/`; a chat that is gone: its own message and a link back |
| admin | `/stores` (its "Messages and chats" numbers, never a message) | staff admins | editors: `/cms` |

**API**

| Endpoint | Who may call it |
| --- | --- |
| `POST /v1/storefront/messages` (`storefront_sendMessage`, 5 an hour per shopper and store) | the sites app, for the store's scope |
| `GET /v1/storefront/messages/form` (`storefront_messageForm`: whether the contact page draws the form, kept with its pages) | the sites app |
| `GET /v1/storefront/chat/bubble` (`storefront_chatBubble`: whether the store draws the bubble, and its hours; kept with its pages) | the sites app |
| `GET /v1/storefront/chat` (`storefront_chat`: off, open or away, the hours, this browser's chat and its lines) | the sites app, with the browser's chat token |
| `POST /v1/storefront/chat` (`storefront_startChat`, multipart: the first line, 3 an hour) | the sites app; answers the new token, which the sites app puts in the cookie |
| `POST /v1/storefront/chat/lines` (`storefront_sayInChat`, multipart, 30 a minute) | the sites app, with the token |
| `PUT /v1/storefront/chat/contact` (`storefront_leaveChatContact`, 10 an hour) | the sites app, with the token |
| `GET /v1/storefront/chat/pictures/{fileId}` (`storefront_chatPicture`) | the sites app, with the token: only that chat's pictures |
| `POST /v1/storefront/chat/ticket` (`storefront_chatTicket`, 30 a minute) | the sites app, with the token |
| `GET /v1/workspaces/{workspaceId}/messages` (`storeMessages_list`), `GET …/messages/unread` (`storeMessages_unread`: what waits, and how many of it are chats), `PATCH …/messages/{messageId}` (`storeMessages_setStatus`) | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/chats` (`storeChats_list`), `GET …/chats/{chatId}` (`storeChats_open`, marks it read), `POST …/chats/{chatId}/lines` (`storeChats_reply`, multipart, 60 a minute), `PATCH …/chats/{chatId}` (`storeChats_setStatus`, close) | anyone in the workspace |
| `GET /v1/workspaces/{workspaceId}/chat-settings` (`chatSettings_get`), `PUT` (`chatSettings_save`, audited `store.chat_settings_changed`) | read: anyone in the workspace; change: owner and admins |
| `GET /v1/me/inbox` (`storeMessages_myInbox`: what waits per workspace the user can open, and how many of it are chats) | any signed-in user |
| `GET /v1/admin/store-messages/numbers` (`storeMessages_numbers`: messages and chats in the last 30 days, chats waiting now, stores with chat on) | staff admins |
| `POST /v1/me/realtime-ticket` (`realtime_ticket`) | a signed-in user |
| `wss://…/v1/realtime` (socket.io) | a holder of a ticket |

## Actions

| Action | Where, who | While waiting | Result, errors |
| --- | --- | --- | --- |
| Send a message | contact page or the away bubble, a shopper | button busy | "Sent. The store will reach you." ; `validation_failed` under its field, `rate_limited`, `store_messages_closed` or `store_not_open` (the store isn't taking messages) |
| Chat (words, a picture or both; a picture also dropped or pasted) | the bubble, a shopper | button busy, what was typed kept (waits for the API) | the line shows, and appears for the merchant within seconds; `store_chat_away` (the chat is off, or a first line outside hours: offers the form), `store_chat_not_found` (the chat was closed or is older than a day: the next send starts a new one), `file_too_large`, `file_type_unsupported`, `rate_limited` |
| Leave an email or phone | the bubble, after 5 minutes unanswered | button busy | a note that the store can reach them; `validation_failed` under its field |
| Mark read, mark done, open a done one again | Messages, anyone in the workspace | optimistic | status changes; the counts follow; a refusal shows under the message (`store_message_not_found`) |
| Answer a chat (words, a picture or both; Enter sends, a picture also dropped or pasted) | Chats, anyone in the workspace | button busy, what was typed kept | the line shows, and the shopper sees it within seconds; `store_chat_closed`, `store_chat_not_found`, `file_too_large`, `file_type_unsupported` |
| Close a chat | Chats, anyone in the workspace | button busy | the reply box gives way to a note; the shopper's next line starts a new chat |
| Turn chat on or off, set hours (one day open at a time, Done and Cancel) | the chat settings dialog on Chats, owner and admins | button busy | "saved"; the bubble follows when the store's pages are drawn again; `forbidden` for others |

```mermaid
flowchart LR
    chats[Chats tab] --> pick[Pick a chat] --> thread[The chat: lines and pictures]
    thread --> answer[Answer] --> thread
    thread --> close[Close]
    chats --> settings[Chat settings dialog] --> day[Edit a day] --> settings
    settings --> save[Save]
```

## Rules and edge cases

- Only a public store takes messages and chats; a draft, a suspended store, the preview and sample stores take none.
- Limits per store and shopper address: 5 messages an hour, 3 new chats an hour, 30 lines a minute, 10 contacts left an hour; a message is up to 2,000 characters, a line up to 1,000. The merchant's answers are limited to 60 a minute. A hidden field that catches simple bots is not built yet.
- An email or phone is checked for its shape only; nothing is sent to it. A phone number is an Egyptian mobile, written any usual way (`phoneOf`), checked by the form and the API; the email's shape is checked by the form only (the API bounds its length).
- Everyone in the workspace reads and answers (like orders); the settings are the owner's and admins'.
- The hours are checked by one schema (`chatHoursSchema`), which the API, the dashboard's form and the bubble read; the bubble says when the store is back in the shopper's language.
- Staff see numbers only (messages and chats of the last 30 days, chats waiting for an answer now, stores with chat on), never what a shopper wrote or sent.
- The store never sees its "Report this store" reports here; those stay the platform's (abuse-controls.md).
- All text on the store is in the page's language (Egyptian Arabic in Arabic); the dashboard shows each message with its language.

## Retention

Shopper messages and chats are personal data (decided 2026-12-22): a message, and a chat with its lines and pictures, are deleted 90 days after their last change, like the reporter's email on a store report (`inbox.store_messages`, `inbox.store_chats`; the lines and settings go with their parent); everything goes with the store when the store or its account is deleted.

## Flag

`store_messages` (decided 2026-12-22), off by default. It collects shoppers' personal data and adds frequent requests from every public store's pages, so staff can stop it without a deploy. Off: no form, no bubble, the dashboard pages say the feature is closed, and nothing stored is lost. A page kept by the sites app may show the form or the bubble until its cache ends; a message sent from it meanwhile is refused with `store_messages_closed` and a chat line with `store_chat_away`, and the form and the bubble say the store isn't taking messages.

## Tests

- API unit: `chat-rules.spec.ts` (a contact asked after 5 minutes, unanswered, found again within a day, the list's order), `message-rules.spec.ts` (an email or a phone, how each is kept).
- API integration: `store-messages.int-spec.ts` (written to a public store, read and marked, a draft store takes none, one shopper's limit, a workspace reads only its own, the flag off, deleted after 90 days), `store-chats.int-spec.ts` (a chat with a picture answered and found again, the contact asked, away and off, what is refused, settings the owner's, the flag off and deletion, staff's numbers).
- Sites: `chat-rules.test.ts` (the token's cookie, a picture checked before it is sent, what a refusal means, when the store is back); e2e `messages.spec.ts` (the contact form, a chat with a picture kept over a reload, Arabic).
- Templates and UI: `kit/contact.test.ts`, `kit/chat-hours.test.ts`; `attach-picture.test.tsx`, `week-hours.test.tsx`, `week-hours.test.ts` in `@orvistra/ui`.
- Dashboard: `messages.page.test.tsx`, `chats.page.test.tsx`, `chat-settings.dialog.test.tsx`, `chat-settings.schema.test.ts`, `inbox-menu.test.tsx`, `message-rules.test.ts`; e2e `inbox.spec.ts` (an owner reads a message, answers and closes a chat and sets the chat; Arabic).

## Code map

<!-- code-map
start: apps/api/src/modules/core/inbox/domain/store-messages.ts
files:
  apps/api/src/modules/core/inbox/**
  apps/api/src/modules/storefront/inbox/**
  apps/api/src/modules/customer/inbox/**
  apps/api/prisma/schema/inbox.prisma
  apps/api/test/integration/store-messages.int-spec.ts
  apps/api/test/integration/store-chats.int-spec.ts
  apps/api/src/modules/admin/sites/features/inbox-numbers/**
  apps/admin/src/modules/sites/features/stores/inbox-numbers.tsx
  apps/sites/e2e/messages.spec.ts
  apps/dashboard/e2e/inbox.spec.ts
  packages/templates/src/kit/contact.ts
  packages/templates/src/kit/contact-form.tsx
  packages/templates/src/kit/contact.test.ts
  packages/templates/src/kit/chat-hours.ts
  packages/templates/src/kit/chat-hours.test.ts
  packages/ui/src/components/app/attach-picture.tsx
  packages/ui/src/components/app/attach-picture.test.tsx
  packages/ui/src/components/app/chat-composer.tsx
  packages/ui/src/components/app/week-hours.tsx
  packages/ui/src/components/app/week-hours.test.tsx
  packages/ui/src/lib/week-hours.ts
  packages/ui/src/lib/week-hours.test.ts
  apps/sites/components/contact-form-for.tsx
  apps/sites/components/chat-bubble.tsx
  apps/sites/components/chat-bubble-for.tsx
  apps/sites/lib/chat-rules.ts
  apps/sites/lib/chat-rules.test.ts
  apps/sites/lib/use-store-chat.ts
  apps/sites/app/[store]/api/messages/**
  apps/sites/app/[store]/api/chat/**
  apps/dashboard/src/modules/inbox/**
uses:
  core/accounts: who may open a workspace's messages
  core/auth: who marked a message or answered a chat
  core/sites: the request's store, whether it is public, and the list cursors
  core/flags: the `store_messages` switch
  core/realtime: telling a workspace's open pages, and a shopper's bubble, that something changed
  core/commerce: the stores' country, for reading a phone number and the store's time zone; the chat token's hashing
  core/files: a chat's pictures, kept as hidden workspace files
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/inbox/domain/store-messages.ts`. A store's messages from shoppers (docs/features/sites/messages.md): written from the store's own pages while it is public, read and dealt with by anyone in its workspace.

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `stores/inbox-numbers.tsx` | Shoppers' messages and chats across every store (sites/messages.md): counts only; nothing a shopper wrote or sent is read here. The numbers keep their room while they are read, and a failure has its own way to try again. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `inbox.prisma` | What a shopper's message is about, as they chose it (docs/features/sites/messages.md). |

**`apps/api/src/modules/admin/sites/features/`**

| File | What it is for |
| --- | --- |
| `inbox-numbers/inbox-numbers.controller.ts` | Stores' messages and chats across every store, for staff (docs/features/sites/messages.md). Counts only: no message or chat is read here. |

**`apps/api/src/modules/core/inbox/`**

| File | What it is for |
| --- | --- |
| `inbox.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | How long a store's messages and chats are kept (sites/messages.md, Retention): 90 days after their last change, lines, pictures and settings going with their parent. |

**`apps/api/src/modules/core/inbox/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `chat-rules.ts` | A store's live chat, as rules (docs/features/sites/messages.md): its bounds and limits, when the shopper is asked how to reach them, and how chats are ordered for the merchant. Pure. |  |
| `chat-settings.ts` | A store's live chat settings (docs/features/sites/messages.md): whether the bubble shows, and its hours in the store's time zone. | `StoreChatSettings` |
| `chat.dto.ts` | A store's live chat as the shopper and the merchant see it, and its settings (docs/features/sites/messages.md). |  |
| `inbox-numbers.ts` | Stores' messages and chats across every store, for staff (docs/features/sites/messages.md): counts only. Nothing a shopper wrote, sent or left is read here. |  |
| `inbox.dto.ts` | What a shopper sends to a store, and what the merchant reads and changes of it (docs/features/sites/messages.md). |  |
| `inbox.events.ts` | Log event names for a store's messages and chats (backend-logging skill). Ids, the kind, the source and statuses only: never what a shopper wrote or how to reach them. |  |
| `message-rules.ts` | What a shopper's message must hold, and how what they typed is kept (docs/features/sites/messages.md). Pure: the storefront form checks the same bounds before sending (apps/sites, message-rules.ts). |  |
| `store-chats.ts` | A store's live chats (docs/features/sites/messages.md): started by a shopper within the store's hours, tied to their browser by a token whose hash is kept, answered by anyone in the workspace. | `StoreChat`, `StoreChatLine` |
| `store-messages.ts` | A store's messages from shoppers (docs/features/sites/messages.md): written from the store's own pages while it is public, read and dealt with by anyone in its workspace. | `StoreMessage` |

**`apps/api/src/modules/customer/inbox/`**

| File | What it is for |
| --- | --- |
| `inbox.module.ts` | A store's messages and live chats from shoppers, for the dashboard (docs/features/sites/messages.md). |

**`apps/api/src/modules/customer/inbox/features/`**

| File | What it is for |
| --- | --- |
| `chat-settings/chat-settings.controller.ts` | A store's live chat switch and hours (docs/features/sites/messages.md): read by anyone in the workspace, changed by the owner and admins, audited. A change shows on the store's pages at once. |
| `chats/chats.controller.ts` | A store's live chats in the dashboard (docs/features/sites/messages.md). Anyone in the workspace reads and answers them, with words, a picture or both; the shopper's browser hears at once. |
| `messages/messages.controller.ts` | A store's messages from shoppers in the dashboard (docs/features/sites/messages.md). Anyone in the workspace reads them and marks them read or done; the merchant answers outside Orvistra. |
| `my-inbox/my-inbox.controller.ts` | The top bar's messages: new ones across every workspace the person can open (sites/messages.md). |
| `my-inbox/my-inbox.service.ts` | What waits for a person across every workspace they can open (sites/messages.md, the top bar). |

**`apps/api/src/modules/storefront/inbox/`**

| File | What it is for |
| --- | --- |
| `inbox.module.ts` | What a shopper sends a store: a message, or lines in a live chat (docs/features/sites/messages.md). |

**`apps/api/src/modules/storefront/inbox/features/`**

| File | What it is for |
| --- | --- |
| `chat/chat.controller.ts` | A shopper's live chat with the store they are looking at (docs/features/sites/messages.md). |
| `chat/shopper-chat-tickets.ts` | A shopper's ticket for the live connection (docs/features/realtime.md): one room, their chat's, so their browser hears of the merchant's answers and of nothing else. |
| `messages/messages.controller.ts` | A shopper writes to the store they are looking at (docs/features/sites/messages.md). |

**`apps/dashboard/src/modules/inbox/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the inbox module (a store's messages from shoppers). Other code imports only from here. |
| `messages.ts` | Strings of a store's messages from shoppers (`inbox.*`, sites/messages.md). Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's messages and chats pages, under `/w/$workspaceId/messages` (sites/messages.md, Routes). |

**`apps/dashboard/src/modules/inbox/features/`**

| File | What it is for |
| --- | --- |
| `chat-settings/chat-settings.dialog.tsx` | The store's chat switch and hours (sites/messages.md). Members see them; the owner and admins change them. |
| `chat-settings/chat-settings.schema.ts` | The chat settings form's rules (sites/messages.md). |
| `chat-settings/use-chat-settings.ts` | The store's chat switch and hours: read, edited one day at a time, saved as one. No markup. |
| `chats/chat-thread.tsx` | One chat, open: its lines with their pictures, how to reach the shopper, an answer, and closing it. UI only; see useChats. |
| `chats/chats.page.tsx` | A store's live chats (sites/messages.md), for anyone in the workspace: the list beside the chat that is open (one at a time on a phone). Links come from the route; UI only, see useChats. |
| `chats/use-chats.ts` | A store's chats and the one open (sites/messages.md): the list, the settings' switch for the header, one chat's lines, an answer with words, a picture or both, and closing. |
| `messages/message-card.tsx` | One shopper's message: its type, who wrote and when, what they wrote, the ways to answer them (outside Orvistra), and moving it on. A refused change shows under it. |
| `messages/messages.page.tsx` | A store's messages from shoppers (sites/messages.md), for anyone in the workspace. UI only; see useMessages. |
| `messages/use-messages.ts` | The messages page's data: open or done ones, of a kind or all, and marking one read, done or open again. |
| `top-bar/inbox-menu.tsx` | The top bar's messages (sites/messages.md): how many shoppers' messages are new across every workspace the person can open, not only this one, and a way to each, named, the open one marked. |
| `top-bar/use-live-inbox.ts` | Keeps every messages count and list on screen current (realtime.md): a workspace's when the live connection says its messages changed, and all of them when the connection is back, since something may have changed while it was away. |

**`apps/dashboard/src/modules/inbox/shared/`**

| File | What it is for |
| --- | --- |
| `inbox-queries.ts` | A workspace's messages as the pages read them: the list, open or done, and the count of new ones. |
| `inbox.service.ts` | A store's messages from shoppers (sites/messages.md): the API calls. |
| `message-rules.ts` | How the merchant answers a shopper (sites/messages.md): outside Orvistra, by the email or the phone the shopper left. The links a message offers, from what it holds. |
| `messages-badge.tsx` | Beside the Messages link: how many messages are not opened yet. Nothing while it loads, when it fails or when none wait: the link itself still works, and the messages page shows every state. |
| `reach-links.tsx` | How to answer a shopper outside Orvistra: email, a call, WhatsApp, as far as they left a way. Messages and chats both show it. |

**`apps/sites/app/[store]/api/chat/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store's host's way to its chat (sites/messages.md): read the bubble's state and this browser's chat, or start one; the new chat's token goes into the HttpOnly cookie and never to the page. |

**`apps/sites/app/[store]/api/chat/contact/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store's host's way to leave an email or a phone in this browser's chat when nobody answered (sites/messages.md). |

**`apps/sites/app/[store]/api/chat/lines/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store's host's way to say a line in this browser's chat (sites/messages.md), words, a picture or both, with the chat's cookie. |

**`apps/sites/app/[store]/api/chat/pictures/[fileId]/`**

| File | What it is for |
| --- | --- |
| `route.ts` | A picture of this browser's chat, through the store's own host (sites/messages.md): the API answers only pictures of the chat the cookie names. |

**`apps/sites/app/[store]/api/chat/ticket/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store's host's way to a ticket for the live connection (realtime.md), for this browser's chat only. |

**`apps/sites/app/[store]/api/messages/`**

| File | What it is for |
| --- | --- |
| `route.ts` | The store's host's way to send a message from the contact form or the away bubble (sites/messages.md). |

**`apps/sites/components/`**

| File | What it is for |
| --- | --- |
| `chat-bubble-for.tsx` | The chat bubble a public store's layout mounts (docs/features/sites/messages.md), with the platform's words in the page's language, the store's hours, and the message form it shows while the store is away. |
| `chat-bubble.tsx` | The store's live chat (docs/features/sites/messages.md): a bubble at the foot of every page of a public store whose chat is on, mounted by the store's layout like its footer, so no template leaves it out. |
| `contact-form-for.tsx` | The message form a store's contact page hands its template (docs/features/sites/messages.md), with the platform's words in the page's language. |

**`apps/sites/lib/`**

| File | What it is for |
| --- | --- |
| `chat-rules.ts` | A store's chat bubble, as rules (docs/features/sites/messages.md): its cookie, its addresses on the store's host, what a refusal means to the shopper, and when the store is back. Pure. |
| `use-store-chat.ts` | The chat bubble's data and actions (docs/features/sites/messages.md): its state from the store's own host, lines sent with words, a picture or both, the merchant's answers heard over the live connection (or asked for every 3 seconds without one), and the ask for a contact when nobody answers. |

**`packages/templates/src/kit/`**

| File | What it is for |
| --- | --- |
| `chat-hours.ts` | A store's chat hours (docs/features/sites/messages.md): per weekday, up to two spans, in the store's time zone. |
| `contact-form.tsx` | A shopper's message to the store (docs/features/sites/messages.md): the platform's, placed by every template on its contact page, in the store's look (`.platform-page`). |
| `contact.ts` | What a shopper's message to a store holds (docs/features/sites/messages.md), checked before it is sent so the person sees what is wrong at once. |

**`packages/ui/src/components/app/`**

| File | What it is for |
| --- | --- |
| `attach-picture.tsx` | One picture to send with a line of a chat: a small "Add a picture" button, then the picture shown with a remove button. For where a drop zone is too large (a chat's reply box). |
| `chat-composer.tsx` | The box a chat's next line is written in: words where Enter sends and Shift+Enter breaks the line, and a picture by its button, dropped on the box or pasted. |
| `week-hours.tsx` | Hours per weekday as a list of summary rows, one day open at a time with Done and Cancel (the frontend skill's rule for lists in a form): a store's chat hours in the dashboard, support's hours in the admin. |

**`packages/ui/src/lib/`**

| File | What it is for |
| --- | --- |
| `week-hours.ts` | Hours per weekday, as a store's chat and Orvistra's support keep them (sites/messages.md, support-chat.md): up to two spans a day, `HH:mm`, the API's `chatHoursSchema` being the rule this mirrors so a person sees a problem before sending. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who may open a workspace's messages | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who marked a message or answered a chat | `AuthenticatedUser`, `CurrentUser`, `openWorkspaces` |
| `core/commerce` | the stores' country, for reading a phone number and the store's time zone; the chat token's hashing | `STORE_COUNTRY`, `hashSecret`, `isSecret`, `newSecret` |
| `core/files` | a chat's pictures, kept as hidden workspace files | `Files`, `OpenedFile`, `UploadInterceptor`, `UploadedBytes` |
| `core/flags` | the `store_messages` switch | `FeatureFlags` |
| `core/realtime` | telling a workspace's open pages, and a shopper's bubble, that something changed | `Realtime`, `RealtimeLog`, `RealtimeTicketDto`, `RealtimeTickets`, `TICKET_SECONDS`, `roomOf` |
| `core/sites` | the request's store, whether it is public, and the list cursors | `StoreChanges`, `StoreScope`, `Stores`, `decodeCursor`, `encodeCursor`, `inStore` |

**Tests**

- `apps/api/src/modules/core/inbox/domain/chat-rules.spec.ts`
- `apps/api/src/modules/core/inbox/domain/message-rules.spec.ts`
- `apps/api/test/integration/store-chats.int-spec.ts`
- `apps/api/test/integration/store-messages.int-spec.ts`
- `apps/dashboard/e2e/inbox.spec.ts`
- `apps/dashboard/src/modules/inbox/features/chat-settings/chat-settings.dialog.test.tsx`
- `apps/dashboard/src/modules/inbox/features/chat-settings/chat-settings.schema.test.ts`
- `apps/dashboard/src/modules/inbox/features/chats/chats.page.test.tsx`
- `apps/dashboard/src/modules/inbox/features/messages/messages.page.test.tsx`
- `apps/dashboard/src/modules/inbox/features/top-bar/inbox-menu.test.tsx`
- `apps/dashboard/src/modules/inbox/shared/message-rules.test.ts`
- `apps/sites/e2e/messages.spec.ts`
- `apps/sites/lib/chat-rules.test.ts`
- `packages/templates/src/kit/chat-hours.test.ts`
- `packages/templates/src/kit/contact.test.ts`
- `packages/ui/src/components/app/attach-picture.test.tsx`
- `packages/ui/src/components/app/week-hours.test.tsx`
- `packages/ui/src/lib/week-hours.test.ts`
<!-- /code-map -->
