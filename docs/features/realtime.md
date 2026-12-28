# The live connection

**Apps:** api, sites, dashboard, admin
**Status:** built (2026-12-22): tickets, the sockets, the Redis adapter, `inbox.changed` for the dashboard, the store's chat (`chat.changed` to a shopper's bubble and the merchant's page, sites/messages.md), the Team chat (`team-chat.changed`, ai-and-chat.md), and support (`support.changed` to the user and to staff, support-chat.md).

## Purpose

What must reach a person the moment it happens (a line in a chat, a count in the top bar) comes over one WebSocket per open page. It serves three kinds of people: a shopper chatting with a store ([sites/messages.md](sites/messages.md)), a user of the dashboard (their stores' chats and messages, and support), and staff in the admin (support, [support-chat.md](support-chat.md)). What is said is always stored in Postgres first; the socket only tells who is listening that something is new.

## Main flow

```mermaid
sequenceDiagram
    participant B as Browser (store, dashboard or admin)
    participant S as sites app (stores only)
    participant A as API
    participant R as Redis
    B->>S: POST /api/chat/ticket (store's own host)
    S->>A: POST /v1/storefront/chat/ticket (internal key)
    A-->>B: ticket (60 s, used once, one store and one chat)
    Note over B,A: the dashboard and the admin ask the API directly, signed in
    B->>A: connect wss://api…/v1/realtime with the ticket
    A->>A: check the ticket, join its rooms
    A->>R: publish (another API copy stored a line)
    R-->>A: every copy hears it
    A-->>B: event: what is new (ids and counts, the line itself in a chat)
```

## Decisions

- **socket.io**, through `@nestjs/websockets` and `@nestjs/platform-socket.io`, with `@socket.io/redis-adapter` on `REDIS_URL` so any API copy reaches any socket (CLAUDE.md: no process holds state). It brings reconnection, rooms and a fallback to long polling where WebSockets are blocked.
- **One path open to the outside**: `/v1/realtime` on the API's host, which the tunnel already routes (`deploy/tunnel/render.sh`). `/v1/storefront` stays closed from outside.
- **Nothing without a ticket.** A ticket is a random value the API keeps by its hash in Redis (`REDIS_URL`, shared by every copy) for 60 seconds, read and deleted when a socket shows it, so it opens one connection. It names who holds it and which rooms it may join:
  - a shopper: one store and the chat of one browser (the chat's cookie token, by its hash);
  - a user: themselves, and the workspaces they can open at that moment;
  - staff: the support inbox (`support:staff`), for the `support` and `admin` roles.
  
  Rooms are joined only from the ticket, never from what the browser asks. Once in them the socket hears `ready`. Losing access (removed from a workspace, staff role changed) takes effect on the next ticket; a socket is closed after 15 minutes and opens again with a new ticket.
- **Events carry what to fetch, not what to show**: nothing a shopper wrote goes over a socket, and every screen reads again what it shows on `ready`, so a missed event is never a missing message. Today: `inbox.changed` `{ workspaceId }` to the workspace's room, when a shopper's message or chat line comes or one is marked, answered or closed; `chat.changed` `{ chatId }` to the chat's room (the shopper's bubble), when the merchant answers or closes it; `team-chat.changed` `{ workspaceId, conversationId }` to the workspace's room, when a Team chat has a new message, a reply begins or ends, or a card is changed or answered; `support.changed` `{ conversationId }` to the user's room and the staff room when a support conversation has a new line or closes, and to the staff room alone when it is taken, given or noted.
- **Who is here:** before emailing that support answered, the API asks the adapter whether any socket, on any copy, is in the user's room (`Realtime.isOnline`).
- **In a store** the bubble (`apps/sites/lib/use-store-chat.ts`) opens a socket only once its browser has a chat, at `REALTIME_URL` (the API's public origin), asking each ticket of its store's own host; without `REALTIME_URL`, or while no socket connects, it asks for the chat every 3 seconds.
- **In the dashboard and the admin** one socket per page, the same client from `@orvistra/api-client/realtime` given each app's ticket call (`lib/realtime.ts` in each), asking a new ticket for each connection; when the API closes it (its 15 minutes, a refused ticket) it tries again, waiting up to 30 seconds. Modules listen by event name. Counts are still asked every 5 minutes in case no socket can connect.
- **Where it is set up:** the path and origins in `infra/realtime/realtime-adapter.ts` (the API's `CORS_ORIGINS` and `ADMIN_ORIGINS`); the Redis adapter is added by `main.ts` only, so the OpenAPI script and tests need no Redis between copies. The tunnel already routes every path of the API's host but `/v1/storefront`, so `/v1/realtime` needs no route of its own.
- **Limits:** tickets are counted like any request; a socket may not send anything but its subscription (lines are sent by request, through the same rules as everything else).
- **Telemetry and logs** carry ids only, never a line's text.

## Routes

**Pages**

The live connection has no page of its own. A socket is opened by whichever page is open:

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | every signed-in page (`useLiveConnection` in `root-route.tsx`) | a signed-in user, while `ai_chat` or `support_chat` is on, or `store_messages` and `sites` both are | those flags off: no ticket is asked, no socket |
| admin | every signed-in page (`useLiveConnection` in `root-route.tsx`) | staff `support` and `admin` | `editor`: no ticket is asked, no socket |
| sites | every page of a public store, once its browser has a chat (the bubble, [sites/messages.md](sites/messages.md)) | anyone | no chat yet, or `store_messages` off: no socket |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `POST /v1/storefront/chat/ticket` | `storefront_chatTicket` | the sites app (internal key), for a browser's chat on a public store; the browser asks its store's own host (`POST /api/chat/ticket`) |
| `POST /v1/me/realtime-ticket` | `realtime_ticket` | a signed-in user |
| `POST /v1/admin/realtime/ticket` | `realtime_staffTicket` | staff `support` and `admin` |
| `wss://api…/v1/realtime` (socket.io, not in the OpenAPI spec) | none | a holder of a ticket, shown as `auth.ticket` |

## Actions

Nothing here is a button: a person never opens, closes or sees the connection. Each row is what a page does by itself.

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open the connection | any signed-in page of the dashboard; a user | `POST /v1/me/realtime-ticket`, then the socket | nothing is shown: the page works as without it | joined to the user's room and their open workspaces', then `ready`; a refused ticket or socket is tried again, waiting up to 30 s, and counts are still asked every 5 minutes; `unauthorized` |
| Open the connection | any signed-in page of the admin; staff `support`, `admin` | `POST /v1/admin/realtime/ticket`, then the socket | nothing is shown | joined to `support:staff`, then `ready`; `unauthorized`, `forbidden` (another role) |
| Open the chat's connection | a store's chat bubble, once the browser has a chat; a shopper | `POST /api/chat/ticket` on the store's host (`storefront_chatTicket`), then the socket | the chat is asked every 3 seconds until a socket connects | hears `chat.changed` for that one chat; `store_chat_not_found`, `store_messages_closed`, `rate_limited` (30 a minute) |
| Hear an event | any page with a socket | none: the API sends `ready`, `inbox.changed`, `chat.changed`, `team-chat.changed`, `support.changed` | not a wait | the module that listens reads again what it shows |
| Connect again | any page with a socket, when the API closes it (15 minutes, a refused ticket) or the network drops | a new ticket, then the socket | what is shown stays | on `ready` every screen reads again, so nothing said meanwhile is missing |

## Rules and edge cases

- The `store_messages` flag closes a store's chat: no ticket for its bubble. Staff tickets do not ask `support_chat`, as staff still read with it off.
- A user's ticket leaves out the workspaces of a suspended account or one scheduled for deletion (`openWorkspaces`, the rule `loadMe` reads too).

## Code map

<!-- code-map
start: apps/api/src/modules/core/realtime/domain/realtime.gateway.ts
files:
  apps/api/src/modules/core/realtime/**
  apps/api/src/modules/customer/realtime/**
  apps/api/src/infra/realtime/**
  apps/api/test/integration/realtime.int-spec.ts
  apps/dashboard/src/lib/realtime*
  apps/admin/src/lib/realtime*
  apps/api/src/modules/admin/support/features/live/**
  packages/api-client/src/realtime/**
uses:
  core/auth: the workspaces a person can open, for a ticket's rooms
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/realtime/domain/realtime.gateway.ts`. The live connection's sockets (docs/features/realtime.md). One is let in only with a ticket, and joins the rooms the ticket names, then hears `ready`; it sends nothing the API reads.

**`apps/admin/src/lib/`**

| File | What it is for |
| --- | --- |
| `realtime.service.ts` | A ticket to open the live connection as staff (realtime.md): used once, within a minute. |
| `realtime.ts` | The admin's live connection (docs/features/realtime.md), as staff who answer support: the support inbox's room. The socket itself is the shared one in `@orvistra/api-client/realtime`. |

**`apps/api/src/infra/realtime/`**

| File | What it is for |
| --- | --- |
| `realtime-adapter.ts` | The socket.io server of the live connection (docs/features/realtime.md): its path, the origins the dashboard and the admin come from, and, when `redis` is given, the Redis adapter that lets any copy of the API reach any socket (a process holds no state). |

**`apps/api/src/modules/admin/support/features/`**

| File | What it is for |
| --- | --- |
| `live/live.controller.ts` | A staff member's ticket for the live connection (docs/features/realtime.md): the support inbox hears new lines at once. |

**`apps/api/src/modules/core/realtime/`**

| File | What it is for |
| --- | --- |
| `realtime.module.ts` | Public surface for other modules (they import only this file). |

**`apps/api/src/modules/core/realtime/domain/`**

| File | What it is for |
| --- | --- |
| `realtime-tickets.ts` | The live connection's tickets (docs/features/realtime.md): a random value the API keeps (by its hash) in Redis for 60 seconds, read and deleted at once when a socket shows it, so it opens one connection. |
| `realtime.dto.ts` | A ticket to open the live connection (docs/features/realtime.md). |
| `realtime.events.ts` | What the live connection says (docs/features/realtime.md), and its rooms. An event names what to read again, never what to show. |
| `realtime.gateway.ts` | The live connection's sockets (docs/features/realtime.md). One is let in only with a ticket, and joins the rooms the ticket names, then hears `ready`; it sends nothing the API reads. |
| `realtime.ts` | Tells who is listening that something is new (docs/features/realtime.md). Through the Redis adapter it reaches the sockets of every copy of the API. |

**`apps/api/src/modules/customer/realtime/`**

| File | What it is for |
| --- | --- |
| `realtime.module.ts` | The dashboard's way into the live connection (docs/features/realtime.md). |

**`apps/api/src/modules/customer/realtime/features/`**

| File | What it is for |
| --- | --- |
| `ticket/ticket.controller.ts` | A signed-in person asks for a ticket to open the live connection (docs/features/realtime.md). |
| `ticket/ticket.service.ts` | A signed-in person's ticket for the live connection (docs/features/realtime.md): their own room and one per workspace they can open and use at this moment, so lost access ends with the socket. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `realtime.service.ts` | A ticket to open the live connection (realtime.md): used once, within a minute. |
| `realtime.ts` | The dashboard's live connection (docs/features/realtime.md), as the signed-in user: their own room and their workspaces'. The socket itself is the shared one in `@orvistra/api-client/realtime`. |

**`packages/api-client/src/realtime/`**

| File | What it is for |
| --- | --- |
| `index.ts` | The live connection to the API (docs/features/realtime.md), for the dashboard and the admin: one socket per open page that tells the app something changed so it reads it again. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/auth` | the workspaces a person can open, for a ticket's rooms | `AuthenticatedUser`, `CurrentUser`, `openWorkspaces` |

**Tests**

- `apps/api/test/integration/realtime.int-spec.ts`
- `apps/dashboard/src/lib/realtime.test.tsx`
<!-- /code-map -->
