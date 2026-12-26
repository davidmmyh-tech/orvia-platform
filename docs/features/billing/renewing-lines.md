# Renewing lines: extra workspaces, websites and monthly credits (billing, part F)

**Apps:** api, admin, dashboard
**Status:** design agreed 2026-12-18 with the owner; **built 2026-12-18, in the seven slices below: the API sells slots with the first purchase and inside a paid period, renews the plan and the kept slots in one payment, locks what is not paid for, and nothing runs or changes in a locked workspace. The dashboard and the admin show and sell it**. Only the simulator has charged it: xPay is built and not yet switched on
**Extra monthly credits:** built 2026-12-26 (plan 17, stage 8), on the simulator only. Where they and the slots are chosen: [customize-a-plan.md](customize-a-plan.md)
**Flag:** buying a line is behind `add_ons`, like every add-on. The website line is also behind `sites`: while it is off the dashboard hides the line, and the API refuses a website slot and switching a website on with `sites_closed`. What is already paid keeps renewing.

## Purpose

The bill is a list of workspaces (`CLAUDE.md`, Decisions). A plan covers a number of workspaces and websites. Beyond that the owner buys **lines**: a paid slot for one more workspace, or for one workspace's website, that renews with the plan. A third kind of line, a **block of extra monthly credits**, belongs to the whole plan, not to a workspace (Extra monthly credits). Extra users and credit packs stay one-time add-ons ([add-ons-and-credits.md](add-ons-and-credits.md)).

Plan: `plans/10-stages/c-billing.md`.

## Main flow

```mermaid
flowchart TD
  buy[Owner buys a line mid-period] --> price[Charge = monthly price today x days left / days in the period, rounded up]
  price --> pay{Payment confirmed?}
  pay -- no --> nothing[Nothing added]
  pay -- yes --> slot[One more slot, paid to the period's end]
  slot --> use[A workspace uses it: created, unlocked, or its website switched on]
  choice[Owner sets the renewal list: keep or stop, by workspace name] --> renewal
  slot --> renewal[The owner pays the next period: the plan and every kept line in one payment]
  renewal -- paid --> next[At the period's end: new period. Stopped lines end]
  renewal -- not paid by the end --> ends[The plan ends; lines end with the subscription]
  next --> settle[Workspaces beyond what is covered and paid are locked. Websites beyond are switched off]
```

## Extra monthly credits

Decided 2026-12-26 (plan 17, stage 8): extra credits every month are part of the plan: charged with it, in its one payment, every period until the owner changes them. The owner picks them, with extra workspaces and websites, on one page ([customize-a-plan.md](customize-a-plan.md)); the steppers stage 8 put on the packages' cards are gone.

```mermaid
flowchart TD
  card[Customise: extra workspaces, websites and credits] --> quote[The API quotes the total, its parts apart]
  quote --> first[First payment: the plan, the slots, a line per block]
  first --> grant[Every month: the package's credits plus the blocks', one allowance]
  change[Owner changes the number of blocks] --> open{Next period paid, or its payment waiting?}
  open -- yes --> fixed[Refused: line_unavailable. The page says why]
  open -- no --> chosen[Kept for the next period, no charge now]
  chosen --> pay[The owner pays the next period at that number]
  pay --> starts[The period starts: its credits are the new number's, until changed again]
```

- **One block, one line.** Staff set one block size and its monthly price, the same for every package. N blocks are N rows of the lines a slot already uses, so prices, payments, refunds, receipts and the end of a plan needed no second mechanism. A row keeps the size it was charged at (`credits`), so a new size never changes a period already paid. The apps read the blocks as one line of a bill (`groupCreditBlocks` in `@orvistra/content`).
- **Granted with the package's monthly credits, as one allowance**, so they follow the same reset, rollover and cap. Worked example: a package of 500 with 2 blocks of 500 gives 1,500 a month. With rollover up to 300 and 700 left at the month's end, 300 carry over and the next month starts with 1,800. The cap is the package's own and does not grow with the blocks. A yearly period still grants monthly, and charges 12 times the block's monthly price.
- **A change is for the next period only**, when it is paid: nothing is charged or granted inside a period. The owner sets the whole number, not a difference (`lines_setNextCredits`), and it is kept on the subscription (`next_credit_blocks`) until that period starts.
- **Fixed once the next period is paid**, like every term of it, and also while its payment waits for the provider, since that payment was opened at a number. Refunding a period paid ahead voids it, and the number can be changed again.
- **Paid plans only.** The free account is offered none, `credits` in `lines_list` is null and the API refuses it (`line_unavailable`). A package with unlimited credits offers no blocks, one with unlimited workspaces no extra workspaces.
- **Not offered while no price is set.** With no block price or size no credits are offered anywhere. While `add_ons` is off nothing can be added, blocks already paid keep renewing, and the owner can keep fewer but not more.
- **Bounds:** at most 50 extra workspaces and 50 blocks (`MAX_EXTRA_WORKSPACES`, `MAX_CREDIT_BLOCKS` in `@orvistra/content`), so a mistyped number cannot make a huge bill. The API refuses more.
- **At a first purchase an extra workspace has no name yet.** It is a free slot, as before: used by the next workspace created, and from then on the bill names that workspace. If the account already has more workspaces than the package covers, the slot is for one of those, by name.
- **Staff are warned, never stopped,** when a package plus the blocks that reach the next package's credits costs less than that package (`undercuts` of `addOnPrices_get`, worked out from saved prices for each period both are sold for).

**Not confirmed by the owner yet, and kept easy to change:** that a change of credits waits for the next period (the check is `creditRefusal` in `line-rules.ts`), and that staff set no cap, only the technical bound (the two constants).

## Data

| Table or column | Holds |
| --- | --- |
| `package_versions.websites_covered`, copied to `subscription_periods.websites_covered` | How many websites a package covers, 0 by default. A column beside the limits, not one of them: staff do not override it. With `includesMarketing` it names the package's kind, and the landing's card and the plans page list it (packages-and-prices.md) |
| `add_on_settings.credit_block_size` | The credits one block adds each month. Needed once a block has a price |
| `subscriptions.next_credit_blocks` | The blocks the owner chose for the next period. Null: as many as now. Cleared when that period starts |
| `subscription_lines.credits`, `payment_lines.credits` | On a block of extra credits: its size when it was charged. Null on a slot |
| `add_on_settings.line_prices` | `{ workspaces, websites, aiCredits }`: each the **monthly** price in EGP, in the smallest unit, or null (not sold). One price list since plan 14 (2026-12-20). The one-time `workspaces` price in `prices` is no longer read |
| `subscription_lines` | One row per paid slot: subscription, account, feature (`workspaces`, `websites` or `aiCredits`), the monthly price it was last charged at, `paidUntil`, `renews` (the owner's tick), `endedAt` |
| `payment_lines` | What one payment charged, line by line: the plan, each slot (feature, months or days, amount), with the workspace's name as it was then. A receipt reads these |
| `payments.purpose` gains `line` | A line bought mid-period: it names its subscription and its purchase key and has no package version or period (the table's check says so). A renewal or a first payment that includes lines keeps its own purpose |
| `account_add_ons` rows with `workspaces` | A workspace bought once and for good before 2026-12-18. Kept as history (the add-ons list and the payment still show it); it no longer adds to the limit |
| `workspaces.locked_at` | Set while the workspace is locked |
| `workspaces.website_on_at` | Set while the workspace's website is switched on |
| `workspaces.keep_at_renewal`, `website_keep_at_renewal` | The owner's renewal list, by workspace |

A slot is not tied to a workspace in the database. An account may have as many active workspaces as its package covers plus its paid workspace slots plus what staff gave; which workspaces those are is `locked_at`. The same holds for websites and `website_on_at`. The bill and the renewal list name workspaces by reading them in order: the oldest are the covered ones, the rest are the extra ones.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/accounts/{accountId}/billing` (the next payment line by line, and the locked workspaces) | members of the account; actions for the owner | not a member: home |
| dashboard | `/accounts/{accountId}/billing/customize` (more places, the extra monthly credits, the renewal list: [customize-a-plan.md](customize-a-plan.md)) | the owner | others: told that the owner pays |
| dashboard | every page of a locked workspace: a notice with the way to billing; the workspace is marked in the workspace menu and the workspaces list | whoever can open the workspace | — |
| admin | `/packages/add-ons` (the monthly prices, and the lines' numbers) | staff, `admin` | signed out: `/login?redirect=…`; `editor`: `/cms` |
| admin | `/packages/{packageId}` ("Websites covered") | staff, `admin` | as above |
| admin | `/accounts/{accountId}` (the account's lines and renewal list) | staff, `admin` | as above |

**API**

| Endpoint | Who | Does |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/lines` (`lines_list`) | Any member | The slots and what uses each (workspace name, or free), what the plan covers with no slot, and for each kind of line its monthly price, the charge for one more today and until when, or why it cannot be bought. Also `renewal`: the next renewal as it stands (the plan, each slot charged with its workspace's name, the total, and for each workspace in use whether it stays), and `locked`: the locked workspaces |
| `PUT /v1/accounts/{accountId}/next-credits` (`lines_setNextCredits`) | Owner | The blocks of extra credits from the next period, as a whole number. Answers the list, whose `credits` says what the plan has now, next, what a block costs, and why it cannot change |
| `GET /v1/packages/{key}/quote` (`packages_quote`) | Anyone, rate limited | What a package with extras comes to, its parts apart, for the landing's plan page and for sign-up and sign-in |
| `POST /v1/accounts/{accountId}/lines` (`lines_buy`) | Owner | Buys slots (how many `workspaces` and `websites`, at least one, and a `purchaseKey`), charged for the days left in one payment. Answers each slot |
| `POST /v1/accounts/{accountId}/subscription/change-quote` (`subscriptions_quoteChange`) | Any member | What changing a live plan would come to: due today, and the next payment. Charges and changes nothing |
| `GET /v1/accounts/{accountId}/payments` and `/payments/{id}` (existing) | Owner | Each payment gains `lines`: what it charged, line by line |
| `PUT /v1/accounts/{accountId}/renewal-list` (`lines_setRenewalList`) | Owner | Which workspaces stay, which keep their website, how many free slots renew. Answers the list |
| `PUT /v1/accounts/{accountId}/workspaces/{workspaceId}/website` (`lines_setWebsite`) | Owner | Switches a workspace's website on (into a free website place) or off. Answers the list |
| `POST /v1/accounts/{accountId}/workspaces/{workspaceId}/unlock` (`lines_unlockWorkspace`) | Owner | Unlocks a locked workspace into a free workspace place. Answers the list |
| `POST /v1/accounts/{accountId}/subscription/quote` (`subscriptions_quote`) | Any member | What a first purchase would charge: the plan and the slots asked for as one total, what one slot of each kind costs for the period, and which workspaces in use keep their place. Charges and changes nothing |
| `POST /v1/accounts/{accountId}/subscription` (`subscriptions_start`) gains `lines` and `keepWorkspaceIds` | Owner | Slots bought with the plan, in the same payment; and which workspaces to keep first when there is not room for all |
| `PUT /v1/admin/add-on-prices` (existing) | Staff, admin role | Gains `linePrices`, the monthly prices. Left out of a save, they stay as they are |
| `GET /v1/admin/customer-accounts/{accountId}/lines` (`customerAccounts_getLines`) | Staff, admin role | The same list the owner reads, shown on the account's page |
| `PATCH /v1/admin/packages/{id}` (existing) | Staff, admin role | Gains `websitesCovered`; a new package version carries it over |
| `GET /v1/auth/me` (existing) | Signed in | Each workspace gains `locked` |

In words: the billing page shows the next payment and the locked workspaces; the customise page sells places, sets the extra credits and holds the renewal list, before a plan and after ("Buy more" at the workspace limit leads there); a locked workspace is marked in the workspace menu and the workspaces list, and its own pages carry a notice with the way to billing. Admin: the add-ons page has the monthly prices, the package editor "Websites covered", and the account's page lists its lines.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Buy slots | customise page, a stepper per kind, then Pay (the charge for the days left, until when); owner | `lines_buy` | waits; button busy | one `line` payment for all of them; confirmed, the slots last until the period ends and the owner is emailed the receipt (`line_bought`); with a real provider, its page; `add_ons_closed`, `sites_closed`, `line_unavailable`, `payment_failed`, `payments_unavailable` |
| Stop or keep a workspace, or its website | customise page, What you keep, a tick per workspace; owner | `lines_setRenewalList` | optimistic: shown at once, goes back on refusal | the list and the renewal's total change; nothing else changes until the renewal; `not_found` |
| Renew free slots or not | customise page, What you keep, a switch per kind; owner | `lines_setRenewalList` | waits | as above |
| Switch a website on or off | customise page, What you keep (shown while `sites` is on); owner | `lines_setWebsite` | waits | uses or frees a website place at once; `website_not_paid`, `plan_required`, `sites_closed`, `workspace_locked`, `not_found` |
| Unlock a workspace | billing page, locked workspaces (not offered with no plan); owner | `lines_unlockWorkspace` | waits; button busy | uses a free workspace place at once; `limit_reached`, `plan_required`, `not_found` |
| Buy slots with the plan | customise page, before a plan; owner | `subscriptions_quote`, then `subscriptions_start` | the quote loads (failed: try again); paying waits | as subscribing (subscriptions-and-payments.md); `line_unavailable`, `add_ons_closed`, `sites_closed` |
| Change the extra monthly credits | customise page, stepper then Save; owner | `lines_setNextCredits` | waits; button busy | the renewal's list and total change, nothing is charged now; `line_unavailable` (the page says why: next period paid or being paid, past due, ending, not sold), `add_ons_closed` (more, while closed) |
| Set monthly prices | admin `/packages/add-ons`, Prices section (a block of credits needs its size); `admin` | `addOnPrices_update` | waits | a new purchase and the next renewal use them; audited; a warning lists packages the blocks undercut; `validation_failed`, `conflict` |

## Rules and edge cases

- **Price:** one monthly price per feature, in EGP. A period costs it times the period's months.
- **The days left:** `ceil(monthly x months x days left / days in the period)`, in whole minor units, never less than one day's worth. One pure function.
- **Today's price** for a purchase; a running line keeps the price it was charged at until the renewal, which takes the price in force then.
- **Healthy subscription only:** buying is refused (`line_unavailable`) with no subscription (the free account included), while `past_due`, with cancel-at-period-end set, or once the next period is paid (the slots it charged are fixed until it starts; the renewal list itself is not locked then: `lines_setRenewalList` still takes a change and `lines_list` still quotes a renewal). The free account buys nothing: its limits are the free account's (free-account.md). A plan with no bound on workspaces has nothing to add to, so that line is not offered either. The list says which (`no_subscription`, `past_due`, `ending`, `next_period_paid`, `unlimited`, `not_sold`).
- **A first purchase is the same list:** the plan plus the slots asked for (a number of each kind), each for the whole period at today's monthly price, in the one first payment (`subscription_start`, with its lines). The slots start with the first period. When the payment is confirmed the account is settled like after a renewal: workspaces beyond what the package and the slots make room for are locked, the ones the owner named first, then the oldest. So workspaces beyond what the plan covers are either paid for or locked, never deleted. A website slot bought then starts free: no website is on before there is a plan. At most 50 slots of each kind in one first purchase. Refused before anything is charged: a slot with no price or for a package with no bound on workspaces (`line_unavailable`), slots while lines are off (`add_ons_closed`), a website slot while `sites` is off (`sites_closed`).
- **Paid like an add-on:** the pending payment and what it charges are written before the provider is called; the slot counts once the payment is confirmed, whoever learns of it first; the same `purchaseKey` answers the same purchase; one not confirmed in 24 hours fails. A provider that confirms after the subscription ended leaves a slot recorded as ended, and a warning in the log.
- **A website slot is sold only once staff give it a price** and while `sites` is on.
- **One payment for the next period** (plan 13: the owner pays each period, nothing renews by itself): the plan plus every slot that renews, each at the monthly price in force when the owner pays. The payment's lines say what it charged: the plan, then each slot with the name of the workspace it is for. The paid period keeps the plan's own price. Not paid by the end, the plan ends and its slots with it.
- **How many slots renew** is one calculation (`RenewalQuotes`), read by the payment for the next period, the reminders to pay and the owner's list: enough for the workspaces the owner kept plus the free slots they have, less what the next package covers, and never more than the owner ticked. A slot with no price left does not renew.
- **The renewal list:** a tick for each workspace in use, a tick for each website, and how many free slots renew. Unticking a workspace the plan does not cover unticks a slot with it. The list starts again, everything kept, with each new period.
- **A stopped line** ends at the period's end. When only some workspaces can stay, the ones the owner ticked stay first, then the oldest.
- **After every renewal, and whenever a slot ends** (a refund, a lost chargeback), one function settles the account (`LineUses.settle`): workspaces beyond what is covered and paid are locked (those not kept first, then the newest), and websites beyond are switched off the same way. A locked workspace's website is switched off with it. Nothing is deleted.
- **Unlocking and the website switch** take a free place at once and are refused when there is none: `limit_reached` for a workspace, `website_not_paid` for a website (`plan_required` without a paying subscription: building is free, publishing is the paid switch). Switching a website off frees its place at once.
- **A free slot** is used by the next workspace created or unlocked, or the next website switched on, at no charge. It renews unless unticked.
- **A deleted workspace** frees its slot; the slot stays paid to the period's end.
- **A package change at renewal** that covers more drops the slots it makes unnecessary. One that covers less locks what is no longer covered unless a ticked slot covers it. Nobody is charged for a line they did not tick.
- **A locked workspace:** it is read, not changed. One check in the workspace guard refuses every workspace route that is not a read with `workspace_locked`, for every role. Two routes stay open (`@WhenLocked`), because they only take something away for good: deleting the workspace and disconnecting a channel's account. Export is the account's and still works.
- **Nothing runs there:** the worker skips a locked workspace's due posts, queued tasks and channel readings, and no AI action starts for it, whoever asks (the runners refuse before any credit is held). Staff cannot send its posts again either. Tasks wait where they are and start again once it is unlocked. A post whose time passed while it was locked becomes `missed`, like any late post, and a person sends it again.
- **A refund of a `line` payment** (or a lost chargeback on it) ends that slot at once and leaves the plan; a refund of a period's payment cancels the subscription (plan 05), and its lines end with it.
- **With no plan** (owner, 2026-12-18) one workspace stays in use and the others are locked: the ones the owner ticked to keep first, then the oldest (`NO_PLAN_WORKSPACES`; staff's override and gifts still add). Lines have ended with the subscription. A subscription that ends settles the account at once, and the daily renewal job settles any account left with no plan and more than one workspace in use (`LineUses.settleWithoutPlan`). The free account has one workspace from the start (no trial since 2026-12-21, [free-account.md](free-account.md)).
- **A plan that starts brings workspaces back:** the first purchase's quote lists every workspace, locked ones too, and when it is paid the workspaces it has room for are unlocked, the chosen ones first, then the oldest. Inside a running plan a locked workspace still waits for the owner to unlock it.
- **Members of a locked workspace still count** toward the users limit (owner, 2026-12-18): a seat is a seat, and they are back when the workspace is.
- **The reminders to pay** (`renewal_due`), 7 days and 1 day before the end, list the plan, each slot with its workspace's name, the total, and how many workspaces the next period would lock.
- **One source:** `Entitlements.plan` answers how many workspaces and websites the account may have, and which workspaces are active. Nothing else works it out.

## Admin controls

- Monthly prices for each kind of line, with the other add-on prices.
- The account's billing tab lists its slots, what uses each, and the renewal list.
- Staff can still give workspaces as gifts and override the workspaces limit. Staff can also give one workspace its website without a slot (`customerAccounts_giveWebsite`, audited; it counts only while the account pays for a plan: sites/store.md).
- The flag `add_ons` stops new purchases; lines already paid keep counting and keep renewing.
- Numbers to watch, on the add-ons page: extra workspaces and websites paid for now, how many of each are set to stop at the next renewal, and workspaces locked now. Line payments and their failures show with every other payment on `/billing/payments`.
- Nothing here runs as a job of its own: a line is charged inside the payment for the next period (subscriptions-and-payments.md).

## Audit and log events

- Audit: line prices and the block size changed (staff): `add_on_prices.updated`, with the other add-on prices.
- Log events: `line.credits_chosen`, `line.purchase_started`, `line.bought`, `line.failed`, `line.ended`, `line.renewed`, `renewal_list.changed`, `workspace.locked`, `workspace.unlocked`, `workspace.website_on`, `workspace.website_off`, `workspace.settle_failed`.

## Data retention

- `subscription_lines` go with their subscription, like its paid periods (`billing.subscription_lines`).
- `payment_lines` are kept with their payment (`billing.payment_lines`); the workspace's name on them is cleared when the account is purged (`billing.payment_line_names`).
- The new workspace columns go with the workspace.

## Build slices

Each is built, tested and reported before the next.

| # | Slice | Proves |
| --- | --- | --- |
| 1 | **Built 2026-12-18.** The pure rules (days left, a renewal's total, who keeps their place), the schema, monthly prices in the admin API | Unit tests of every rule; staff can set prices |
| 2 | **Built 2026-12-18.** Buying a slot mid-period; `Entitlements.plan` counting slots; the one-time workspace add-on removed; a line payment's text on the receipt | Through the API an owner buys a slot and can create one more workspace |
| 3 | **Built 2026-12-18.** The renewal: slots in the charge, the renewal list, settling, locking and unlocking, the website switch, the email | A renewal charges the plan and kept slots once; a stopped line locks a workspace |
| 4 | **Built 2026-12-18.** A locked workspace everywhere: API refusals, posts, tasks, AI | Nothing runs in a locked workspace |
| 5 | **Built 2026-12-18.** A first purchase with lines (from an account with more workspaces than the package covers) | The first checkout is the same list |
| 6 | **Built 2026-12-18.** Admin and dashboard screens, English and Arabic. The package editor gains "websites covered", and a new package version carries it over | The owner sees the bill by workspace name |
| 7 | **Built 2026-12-18.** Spec and client regenerated, e2e (dashboard `billing.spec.ts`, admin `line-prices.spec.ts`), the admin's numbers, the billing docs brought up to date | Definition of done |

## Decided

- Everything in `plans/10-stages/c-billing.md`, "Answered before building" (owner, 2026-12-18).
- Extra monthly credits (owner, 2026-12-26): plan 17, stage 8.
- Several places in one payment, and the customise page in place of the steppers and the dialogs (owner, 2026-12-26): plan 17, stage 11.

## Open questions

- Extra credits: whether a change waiting for the next period, and no cap set by staff, are what the owner wants (Extra monthly credits).
- Whether a receipt for a renewal with lines needs anything beyond the list (legal question 4.10).

## Links

- Plan: `plans/10-stages/c-billing.md` (local)
- One-time add-ons and credits: [add-ons-and-credits.md](add-ons-and-credits.md)
- Renewals and payments: [subscriptions-and-payments.md](subscriptions-and-payments.md)
- Limits and the free account: [free-account.md](free-account.md)

## Code map

<!-- code-map
start: apps/api/src/modules/core/billing/domain/lines/lines.ts
files:
  apps/api/src/modules/core/billing/domain/lines/**
  !apps/api/src/modules/core/billing/domain/lines/change-quotes.ts
  apps/api/src/modules/customer/billing/features/lines/**
  apps/dashboard/src/modules/billing/shared/use-line-text.ts
  apps/dashboard/src/modules/billing/shared/bill-lines.tsx
  apps/dashboard/src/modules/billing/shared/credits.rules.ts
  apps/dashboard/src/modules/billing/features/overview/locked-workspaces.tsx
  apps/dashboard/src/lib/lines-query.ts
  apps/dashboard/src/lib/locked-banner.tsx
  apps/admin/src/modules/billing/features/account-lines/**
  apps/api/test/integration/renewing-lines.int-spec.ts
  apps/api/test/integration/extra-credits.int-spec.ts
  apps/api/test/integration/locked-workspace.int-spec.ts
  apps/admin/e2e/line-prices.spec.ts
uses:
  core/auth: who the acting owner is, for the log
  providers/payments: what a payment for a slot ended as
  core/entitlements: the plan counts paid slots; a paying subscription is what a slot needs
  core/flags: `add_ons` turns buying a slot on
  core/accounts: who is a member of the account, and with which role
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/billing/domain/lines/lines.ts`. Renewing lines (renewing-lines.md): the account's paid slots and what uses each, what one more costs today, and buying one inside the paid period.

**`apps/admin/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `account-lines/account-lines.section.tsx` | An account's renewing lines on its admin page (billing/renewing-lines.md), read-only and as the owner sees them: the paid slots and the workspace that uses each, the extra monthly credits, the next renewal line by line, and the workspaces that are locked. |

**`apps/api/src/modules/core/billing/domain/lines/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `line-purchases.ts` | Applies the payment of a line bought inside a period (renewing-lines.md): a confirmed one adds its slots until the period's end, a refund ends them. | `SubscriptionLine` |
| `line-rules.ts` | Pure rules of renewing lines (docs/features/billing/renewing-lines.md): what a line costs for a period and for the days left of one, when one can be bought, and which workspaces keep their place when an account has more than it pays for. |  |
| `line-uses.ts` | Which workspaces use what the account pays for (renewing-lines.md): locking the ones beyond the plan and its slots, unlocking one into a free place, a workspace's website switch, and the owner's renewal list. | `SubscriptionLine`, `Workspace` |
| `lines.ts` | Renewing lines (renewing-lines.md): the account's paid slots and what uses each, what one more costs today, and buying one inside the paid period. |  |
| `renewal-quotes.ts` | Works out a renewal before it is charged (renewing-lines.md): how many slots it pays for, at the monthly prices in force now, which workspace each is for, and which workspaces and websites are left without a place. |  |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `lines/lines.controller.ts` | Renewing lines (renewing-lines.md): paid slots for extra workspaces and for websites, renewed with the plan. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `lines-query.ts` | The account's renewing lines (billing/renewing-lines.md): its paid slots and what uses each, what one more costs today, the next renewal and the locked workspaces. |
| `locked-banner.tsx` | Above every page of a locked workspace (billing/renewing-lines.md): the plan no longer covers it, everything in it is kept and can be read, and nothing can be changed until it is unlocked. |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `overview/locked-workspaces.tsx` | Workspaces beyond what the plan covers, each with its way back; nothing while none is locked. |

**`apps/dashboard/src/modules/billing/shared/`**

| File | What it is for |
| --- | --- |
| `bill-lines.tsx` | Those rows, inside a `<dl>`. No total. |
| `credits.rules.ts` | Whether extra monthly credits have anything to show: some paid now or next, or on sale. Pure. |
| `use-line-text.ts` | What a payment's line paid for, in words (billing/renewing-lines.md): "Extra workspace, days paid: 15". The plan's own line (no feature) has no text here: the payment names its package. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account, and with which role | `AccountAccess`, `CurrentMember`, `DuringDeletion`, `Membership`, `workspaceLocked` |
| `core/auth` | who the acting owner is, for the log | `AuthenticatedUser`, `CurrentUser` |
| `core/entitlements` | the plan counts paid slots; a paying subscription is what a slot needs | `Entitlements`, `NO_PLAN_WORKSPACES`, `PAYING_STATUSES` |
| `core/flags` | `add_ons` turns buying a slot on | `FeatureFlags` |
| `providers/payments` | what a payment for a slot ended as | `PaymentOutcome` |

**Tests**

- `apps/admin/e2e/line-prices.spec.ts`
- `apps/admin/src/modules/billing/features/account-lines/account-lines.section.test.tsx`
- `apps/api/src/modules/core/billing/domain/lines/line-rules.spec.ts`
- `apps/api/test/integration/extra-credits.int-spec.ts`
- `apps/api/test/integration/locked-workspace.int-spec.ts`
- `apps/api/test/integration/renewing-lines.int-spec.ts`
<!-- /code-map -->
