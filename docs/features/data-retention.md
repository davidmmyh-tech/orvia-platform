# Data retention

**Apps:** api, admin
**Status:** in progress. The mechanism is built, and the two older clean-up jobs run through it (2026-12-13): expired sign-ups, links and invites, and the purge of deleted accounts. Every model has its rule; chat got its own with campaigns (2026-12-15: messages 12 months, ai-and-chat.md), so `RETENTION_EXEMPT` (`apps/api/src/bootstrap/retention.rules.ts`) is empty. Money records are kept with no end date until the accounting period is answered (`docs/later-decisions.md`).

## Purpose

Every kind of data Orvistra stores has a declared lifetime, or a written reason for being kept. One registry lists the rules, one daily run applies them, and one admin page shows what happened. It is a platform piece: features declare rules, and it has no customer-facing side.

## Main flow

```mermaid
flowchart TD
    module["A module declares rules<br/>modules/core/&lt;module&gt;/retention.ts"] --> registry["The registry<br/>src/bootstrap/retention.rules.ts"]
    registry --> test{"Enforcement test:<br/>every model covered,<br/>every rule sound?"}
    test -- no --> blocked[The change cannot merge]
    test -- yes --> daily["Worker: retention.daily<br/>once a day"]
    daily --> paused{retention_paused on?}
    paused -- yes --> skipped[Each rule: a run recorded as paused]
    paused -- no --> each["Each scheduled rule, in order:<br/>lock, batches, time budget"]
    each --> record["RetentionRun row + log + audit event<br/>counts only"]
    admin["Admin: /retention"] --> dry[Dry run: count, change nothing]
    dry --> record
```

- **A rule is a declaration, not code.** Its kind says what happens: `expire`, `age`, `withParent`, `anonymise`, `keep`, `custom`, `external`. Only `custom` carries a function, and it reports the same counts as the others. A `custom` rule may name other models its logic removes (`alsoCovers`) and may call a service of its module: the account purge is one, so its rules stay in `AccountDeletions`.
- **The daily run applies four kinds:** `expire`, `age`, `anonymise` by age, and `custom`. The others are stated in the registry and done elsewhere: `withParent` by the database (`onDelete: Cascade`, which the test checks against the schema), `anonymise` on `account-deleted` inside the account purge, `keep` and `external` by nobody.
- **A new table cannot ship without a decision.** The enforcement test reads the Prisma schema (`apps/api/prisma/schema/`) and fails while a model has neither a rule nor a line in `RETENTION_EXEMPT` with its reason. A model with a rule must leave the exempt list, so the list only shrinks.
- **A dry run is the live run's own query, as a count.** It is the way to see what a rule would do before it does it, and it works while retention is paused.

## Routes

**Pages** (admin)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/retention` | staff, `admin` | signed out: `/login?redirect=/retention`; `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/retention` | `retention_get` | staff, `admin` |
| `GET /v1/admin/retention/runs` | `retention_listRuns` | staff, `admin` |
| `POST /v1/admin/retention/rules/{ruleId}/dry-run` | `retention_dryRun` | staff, `admin` |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Dry run a rule | `/retention`, the rule's **Dry run** button, `admin`. Only on rules the daily run applies | `POST /v1/admin/retention/rules/{ruleId}/dry-run` | waits: the count is the answer | "Would delete N rows" under the button, and a row in Recent runs; audit event `retention.dry_run_requested`. `conflict` (the rule is running now), `not_found`, `forbidden`, shown under the button |
| Pause or resume every rule | `/flags`, the **Pause data retention** switch, `admin` (linked from `/retention`) | `PUT /v1/admin/flags/retention_paused` | optimistic, as every flag | `/retention` shows "Retention is paused"; audit event `flag.changed` |
| Show older runs | `/retention`, under Recent runs, `admin` | `GET /v1/admin/retention/runs` | waits | the next page of runs |

Not built yet: running a rule live from the admin, pausing one rule alone, and the per-day numbers. They were left to come with the first rules that delete customer data; such rules now run (chat messages, support conversations, closed store chats and more) and these three are still owed.

## States

```mermaid
stateDiagram-v2
    [*] --> ok: the rule ran (live or dry)
    [*] --> failed: the rule threw
    [*] --> paused: retention_paused was on
```

A `RetentionRun` is written once, when the run ends, and never changes. `ok` with `moreLeft` means the run stopped at its time budget with rows left.

## Rules and edge cases

- **Counts, never content.** A run's row, its log line and its audit event carry the rule id, the counts, the time and the status. A failed run stores an error code (`retention_rule_failed`, or the database's code), never the error text; the text goes to the log through `err` only.
- **Batches and a budget.** A rule works 500 rows at a time in id order and stops after 10 minutes, so no statement holds locks for long. What is left waits for the next day; the run says so (`moreLeft`).
- **Safe to run twice.** Deleted rows are gone, and an `anonymise` rule matches only rows that still hold a value, so a second run counts nothing.
- **One run per rule at a time**, by a lock in Redis that the run gives back when it ends. The daily run skips a locked rule; a dry run from the admin answers `conflict`.
- **One rule failing does not stop the others.** The failure is a `failed` run, shown on the page. The daily job itself does not retry: the next day's run is the retry.
- **Paused means recorded, not silent.** With `retention_paused` on, each scheduled rule gets a `paused` run per day, so the page shows that nothing ran and since when.
- **Audit:** a live run is audited (`retention.ran`, as the system for the daily run). A dry run asked by staff is audited as that person. A paused run changed nothing and is not audited; switching the flag is.
- **A rule the runner batches needs a single `id` field.** A model with a composite key uses `withParent` or `custom`; the test says so.
- **`keep` needs a reason of at least 40 characters and a review date.** When the date passes, the enforcement test fails until someone reviews the reason and sets a new date. Personal data that is only kept needs a `legalBasis`.
- **The account purge has two switches.** `retention_paused` holds it with everything else; `account_purge_paused` holds it alone, and its run then says `ok` with nothing deleted. A purge that fails, or is past the time budget, stays scheduled and the run says `moreLeft`.
- **The two queues the daily run replaced** (`customer-auth.remove-expired`, `accounts.purge-deleted`) are emptied when the worker starts, schedules included, so a server that ran them before does not keep adding jobs nobody takes.
- **Money records outlive the account.** A payment stays with its receipt number, without its account; it never held card data (plan 13). The credit ledger stays without its account. Refund requests stay with their payment. Subscriptions and their periods go with the account: what was paid for is on the payment.
- **The audit trail ages in two steps:** the before and after of a change are cleared 1 year after it, and the event is deleted after 2.
- **A hash of an email outlives the account in two places, on purpose:** the suppression list (so a bounced or complaining address is not emailed again) and the free-credit claims (so an owner's email gets the free AI credits once, [free-account.md](billing/free-account.md)). Both are `keep` rules with their reason.
- **A suspension's record goes with its account**: the schema cascades it, so it is a `withParent` rule, not a `keep`.
- **Recovery requests** go 90 days after they are decided or canceled. One whose link was never opened goes 90 days after it was sent. One waiting for staff stays until decided.
- **Outside the database:** backups (30 days), the containers' logs (capped by size), and finished jobs in Redis (7 days) are `external` rules: stated here, set where each rule says. The test fails if one of them loses its rule.
- **Retention runs clean themselves:** rule `retention.runs` deletes them 12 months after the run.
- **Backups are outside this.** A deleted row stays in a backup until the backup is pruned (30 days).
- **After a restore, the rules run again before the app opens:** `node dist/scripts/retention-run.js` repeats the daily run until no rule has rows left (`--dry` only counts). The steps are in `deploy/README.md`, "Restoring a backup". It cannot redo a deletion a person made at once that no rule describes (a workspace, a user with no account).

## Links

- Swagger operations: `retention_get`, `retention_listRuns`, `retention_dryRun`
- Code: `apps/api/src/infra/retention/` (rule kinds, checks, runner), `apps/api/src/bootstrap/retention.rules.ts` (registry and the exempt list), `apps/api/src/modules/core/retention/` (rules, jobs), `apps/api/src/modules/admin/retention/` (routes) (admin endpoints, the daily job, the module's own rule); admin `modules/retention`
- Enforcement test: `apps/api/src/bootstrap/retention.rules.spec.ts`
- Flag: `retention_paused` (staff-only)
- Audit events: `retention.ran`, `retention.dry_run_requested`
- Log events: `retention.ran`, `retention.failed`, `retention.paused`, `retention.skipped_locked`, `retention.daily_ran`

## Code map

<!-- code-map
start: apps/api/src/infra/retention/retention-runner.ts
files:
  apps/api/prisma/schema/retention.prisma
  apps/api/src/infra/retention/**
  apps/api/src/modules/core/retention/**
  apps/api/src/modules/admin/retention/**
  apps/api/src/scripts/retention-run.ts
  apps/admin/src/modules/retention/**
  apps/api/test/integration/data-retention.int-spec.ts
  apps/admin/e2e/retention.spec.ts
uses:
  core/flags: `retention_paused` stops the daily run without a deploy
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/infra/retention/retention-runner.ts`. Applies one retention rule (docs/features/data-retention.md, "The runner"): in batches, inside a time budget, one run at a time per rule, and safe to run twice.

**`apps/admin/src/modules/retention/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the retention module. Other code imports only from here. |
| `routes.tsx` | The admin's retention page, `/retention` (data-retention.md). Admins only. |

**`apps/admin/src/modules/retention/features/`**

| File | What it is for |
| --- | --- |
| `dry-run-rule/dry-run-rule.button.tsx` | The dry-run button of one rule, with its answer under it: this one, or the last one asked. UI only (see useDryRunRule). |
| `dry-run-rule/use-dry-run-rule.ts` | Counts what one rule would delete or clear now. Waits for the API: the count is the answer. |
| `rule-list/rule-list.page.tsx` | Every retention rule, what it does and its last run. Admin only (the route and the API both check). |
| `run-history/run-history.section.tsx` | The runs of every rule, newest first: counts and times only. |

**`apps/admin/src/modules/retention/shared/`**

| File | What it is for |
| --- | --- |
| `retention-format.ts` | Pure text helpers of the retention pages. English only, as the admin is. |
| `retention-queries.ts` | The retention module's reads with their cache keys: the rules, and the run history a page at a time. |
| `retention.service.ts` | API calls of the retention module. Hooks and queries call these, never `api` directly. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `retention.prisma` | Data retention (docs/features/data-retention.md). Rules are declared in code (src/retention.rules.ts). |

**`apps/api/src/infra/retention/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `check-rules.ts` | The enforcement checks (docs/features/data-retention.md, "Enforcement"): pure, so a test runs them over the real registry and the real schema with no database. |  |
| `retention-rule.ts` | Retention rules (docs/features/data-retention.md). A rule is a declaration: each module exports its rules from `modules/<module>/retention.ts`, and `src/bootstrap/retention.rules.ts` collects them. |  |
| `retention-runner.ts` | Applies one retention rule (docs/features/data-retention.md, "The runner"): in batches, inside a time budget, one run at a time per rule, and safe to run twice. | `RetentionRun` |
| `retention.events.ts` | Log event names (backend-logging skill). Counts and ids only, never row content. |  |

**`apps/api/src/modules/admin/retention/`**

| File | What it is for |
| --- | --- |
| `retention.module.ts` | Staff routes for data retention. |

**`apps/api/src/modules/admin/retention/features/`**

| File | What it is for |
| --- | --- |
| `dry-run-rule/dry-run-rule.controller.ts` | Staff admins count what one retention rule would delete or clear now, without changing anything (data-retention.md). |
| `get-retention/get-retention.controller.ts` | Staff admins read every retention rule with its last runs, and whether the daily run is paused (data-retention.md). |
| `list-runs/list-runs.controller.ts` | Staff admins read the history of retention runs, newest first, a page at a time (data-retention.md). |

**`apps/api/src/modules/core/retention/`**

| File | What it is for |
| --- | --- |
| `retention.jobs.module.ts` | Public surface, for tests. |
| `retention.module.ts` | The daily retention run and its history (docs/features/data-retention.md). The rules themselves are declared by each module; the runner is in infra/retention. |
| `retention.ts` | The retention module's own data (docs/features/data-retention.md). |

**`apps/api/src/modules/core/retention/domain/`**

| File | What it is for |
| --- | --- |
| `retention.dto.ts` | What the retention routes answer (data-retention.md): a rule as staff see it, a run, and the overview. The shapes are here so the admin group and the worker agree on them. |
| `retention.ts` | What the admin sees and does with retention (docs/features/data-retention.md), and the daily run. The rules come from the registry; applying one is the runner's job. |

**`apps/api/src/modules/core/retention/jobs/`**

| File | What it is for |
| --- | --- |
| `retention-daily.processor.ts` | Applies every scheduled retention rule once a day (docs/features/data-retention.md). |
| `retired-queues.ts` | Empties the retired queues, schedules included, when the worker starts. Safe to run every start. |

**`apps/api/src/scripts/`**

| File | What it is for |
| --- | --- |
| `retention-run.ts` | Applies every retention rule now, repeating until none has rows left (docs/features/data-retention.md). Run it after restoring a backup, before the api and worker start: the backup holds rows deleted since it was taken. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/flags` | `retention_paused` stops the daily run without a deploy | `FeatureFlags` |

**Tests**

- `apps/admin/e2e/retention.spec.ts`
- `apps/admin/src/modules/retention/features/dry-run-rule/dry-run-rule.button.test.tsx`
- `apps/admin/src/modules/retention/features/rule-list/rule-list.page.test.tsx`
- `apps/admin/src/modules/retention/shared/retention-format.test.ts`
- `apps/api/src/infra/retention/check-rules.spec.ts`
- `apps/api/test/integration/data-retention.int-spec.ts`
<!-- /code-map -->
