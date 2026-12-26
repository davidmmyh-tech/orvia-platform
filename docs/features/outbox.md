# The outbox

**Apps:** api, admin
**Status:** built 2026-12-20 (plan 10, stage 14). Two kinds use it: a store's changes (`store.changed`) and an order's emails (`order.email`, stage 15, [commerce/orders.md](commerce/orders.md)). Exports, fills, drafts, tasks and landing refreshes still queue their jobs after the commit (see Not yet).

## Purpose

Some changes owe work outside the database: telling the stores app to show a store's new pages, queuing its picture copies, and an order's emails. Done after the commit, a crash between the two loses that work. The outbox writes it as a row in the change's own transaction, so it exists exactly when the change does, and sends it at least once.

## Main flow

```mermaid
sequenceDiagram
  participant C as A change (API)
  participant DB as Postgres
  participant O as Outbox
  participant W as Worker (every 5 s)
  participant X as Whatever receives it
  C->>DB: the change + an outbox row, one transaction
  C->>O: send(the row) after the commit
  O->>DB: claim it (no one else may)
  O->>X: send
  alt it worked
    O->>DB: sent
  else it failed
    O->>DB: attempts + 1, the failure's code, try again after a wait
  end
  Note over C,O: a crash here loses nothing: the row is in the database
  W->>DB: claim rows that are due (never sent, or waiting to be tried again)
  W->>X: send each
```

- **Instant when all is well.** The API sends the row itself right after the commit, so a change shows in milliseconds. The worker is the safety net: it leaves a fresh row to the API for `API_FIRST_MS` (10 s), then sends whatever is still due.
- **At least once.** A row can be sent twice (a send that worked but whose "sent" was not saved, a worker and the API at the same moment past a lease). Everything that receives a row accepts a repeat: clearing a store's pages twice and queuing the same picture job twice (one job id per store) change nothing, and an order's email carries its own key, so a repeat is the same email job.
- **Claimed, never sent twice at the same time.** A send first claims the row (`FOR UPDATE SKIP LOCKED`, then held for `SENDING_LEASE_MS`, 60 s); a second sender skips it. A sender that dies mid-send frees it when the lease ends.
- **Tried again with growing waits:** 5 s, doubling, at most an hour. After `MAX_ATTEMPTS` (10) failures the row stops being tried (`failed_at`) and waits for staff.
- **Ids only.** A row's payload names what it is about (a store, its addresses), never a person's data or a text.
- **A row's kind has one sender**, registered by the module that owns the work (`outbox.handle(kind, sender)`). A row whose kind has no sender on this server fails as `no_sender`.

## A row's states

A row has no status column: its state is read from `sent_at` and `failed_at` (`OutboxMessage`), and `due_at` says when a waiting row may be tried next.

```mermaid
stateDiagram-v2
    [*] --> waiting: written with the change (sent_at and failed_at empty)
    waiting --> sent: a send worked (sent_at)
    waiting --> waiting: a send failed (attempts + 1, last_error, a later due_at)
    waiting --> stopped: failure number MAX_ATTEMPTS (failed_at)
    stopped --> waiting: staff retry (monitoring_retryOutbox), attempts back to 0, due now
    stopped --> [*]: staff discard (monitoring_discardOutbox), or outbox.failed after 30 days
    sent --> [*]: outbox.sent after 7 days
```

## Rules

- A change writes its row with the same transaction client it uses for the change. A change made with no transaction of its own (a catalog change, noticed after its request, and a picture sync in the worker) writes its row right after, with the database client: it can still be lost by a crash at that exact point, and the stores app's own time limits show it within minutes.
- What a sender throws is kept as a stable code (`sites_status_503`, `sites_timeout`, `sites_unreachable`, `no_sender`), never a message, and counted in the daily counters (`outbox_send_failed`, `outbox_gave_up`).
- Staff retry or discard only a row that stopped. Retrying sends it at once, then like a new row if it fails again. Discarding deletes it unsent. Both are audited (`outbox.retried`, `outbox.discarded`, the row as the target).

**What a store's change owes** (`store.changed`, written by `StoreChanges` in `core/sites`): the stores app forgets the store's kept pages and what its addresses lead to; when the change may move its pictures (publishing, unpublishing, a suspension, an address taken back, a site saved while public, a catalog change while public), its picture sync is queued.

| Change | Addresses | Pictures |
| --- | --- | --- |
| publish, unpublish | the store's | yes |
| a new address | the old and the new | no |
| a change of languages | the store's | no |
| suspend, lift a suspension | the store's | yes |
| an address taken back | the old and the generated one | yes |
| the site saved, the store public | the store's | yes |
| the catalog changed, the store public | the store's | yes |
| a picture sync that changed what a public store shows | the store's | no |

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| admin | `/monitoring/outbox` | signed-in `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/monitoring/outbox` | `monitoring_outbox` | staff, `admin` |
| `POST /v1/admin/monitoring/outbox/{id}/retry` | `monitoring_retryOutbox` | staff, `admin` |
| `POST /v1/admin/monitoring/outbox/{id}/discard` | `monitoring_discardOutbox` | staff, `admin` |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Read | the Outbox tab, `admin` | `GET …/outbox`, every 5 s while open | the numbers keep their room, the table shows loading rows | how many wait, how many stopped, the oldest waiting, and the rows that stopped (newest 100); a failure with Try again |
| Retry | a stopped row's button | `POST …/{id}/retry` | the button loads | sent and gone from the list, or stopped again later; `outbox_not_failed`, `not_found` |
| Discard | a stopped row's button, then a confirmation | `POST …/{id}/discard` | the dialog cannot close | the row is gone; `outbox_not_failed`, `not_found` |

## Retention

A sent row is deleted after 7 days (`outbox.sent`); a row that stopped, 30 days after it stopped (`outbox.failed`). A waiting row is never deleted: it is still owed.

## Not yet

- Stock changes are not a kind: a stock movement is written in the order's own transaction and owes nothing outside the database.
- Exports, a site's fill, the Store manager's drafts, the team's tasks and the landing's refreshes still queue their job after the commit. Each moves when a lost job there would cost more than a person asking again (`docs/later-decisions.md`).

## Tests

- API unit: `outbox-rules.spec.ts` (the waits, the failure codes), `sites-cache.spec.ts` (a refusal or no answer throws its code, no key in the log).
- API integration (`outbox.int-spec.ts`): the row written with the change and sent after it; a crash between the commit and the send loses nothing, and a rolled-back change leaves no row; three senders at once send one row once; a failing send tried again with waits and stopped after ten, seen by staff and retried; discarding; an editor refused; a catalog change on a public store.
- Admin: `outbox.page.test.tsx` (filled, loading, empty, failed with Try again, retry and a refused retry, discard only after it is confirmed).

## Code map

<!-- code-map
start: apps/api/src/modules/core/outbox/domain/outbox.ts
files:
  apps/api/src/modules/core/outbox/**
  apps/api/src/modules/core/sites/domain/store-changes.ts
  apps/api/src/modules/admin/monitoring/features/outbox/**
  apps/api/test/integration/outbox.int-spec.ts
  apps/admin/src/modules/monitoring/features/outbox/**
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/outbox/domain/outbox.ts`. The outbox (docs/features/outbox.md): what a committed change still owes to something outside the database, kept in the database with the change so a crash between the two loses nothing.

**`apps/admin/src/modules/monitoring/features/`**

| File | What it is for |
| --- | --- |
| `outbox/outbox.page.tsx` | The outbox (outbox.md): what changes still owe outside the database, and the rows that stopped being tried after ten failures, to retry or discard. UI only; see useOutbox. |
| `outbox/outbox.schema.ts` | How the admin names what is in the outbox (outbox.md): each kind of row, and each failure code the API keeps. Pure. |
| `outbox/use-outbox.ts` | The outbox, followed while the page is open; retrying a row that stopped, and discarding one after it is confirmed. No markup. |

**`apps/api/src/modules/admin/monitoring/features/`**

| File | What it is for |
| --- | --- |
| `outbox/outbox.controller.ts` | Staff admins watch the outbox and act on rows that stopped being tried (docs/features/outbox.md). |

**`apps/api/src/modules/core/outbox/`**

| File | What it is for |
| --- | --- |
| `outbox.jobs.module.ts` | The worker's side of the outbox (docs/features/outbox.md): the round that sends what is left. |
| `outbox.module.ts` | The outbox (docs/features/outbox.md): what a committed change still owes outside the database, written with the change and sent at least once. |
| `retention.ts` | The outbox (docs/features/outbox.md). |

**`apps/api/src/modules/core/outbox/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `outbox-rules.ts` | The outbox's numbers and its one rule of time (docs/features/outbox.md). Pure: no database, no clock. |  |
| `outbox.dto.ts` | What staff see of the outbox (docs/features/outbox.md). |  |
| `outbox.events.ts` | Log event names for the outbox (backend-logging skill). Ids, the kind and a failure's code only. |  |
| `outbox.ts` | The outbox (docs/features/outbox.md): what a committed change still owes to something outside the database, kept in the database with the change so a crash between the two loses nothing. | `OutboxMessage` |

**`apps/api/src/modules/core/outbox/jobs/`**

| File | What it is for |
| --- | --- |
| `outbox.processor.ts` | Every few seconds: send what the API did not (docs/features/outbox.md). One round at a time, however many workers start. |

**`apps/api/src/modules/core/sites/domain/`**

| File | What it is for |
| --- | --- |
| `store-changes.ts` | What a change to a store owes the sites app (docs/features/outbox.md): to forget the store's kept pages and what its addresses lead to, and to bring its public picture copies in line. |

**Tests**

- `apps/admin/src/modules/monitoring/features/outbox/outbox.page.test.tsx`
- `apps/api/src/modules/core/outbox/domain/outbox-rules.spec.ts`
- `apps/api/test/integration/outbox.int-spec.ts`
<!-- /code-map -->
