# Choosing, customising and paying for a plan (billing, part G)

**Apps:** api, dashboard, landing
**Status:** built 2026-12-26 (plan 17, stage 11), on the simulator only

## Purpose

One way to a plan, from the landing or from inside the app: choose a package, add to it on one page with the total always in view, then pay. The same page changes a live plan later. It says apart what is paid today and what comes with the next payment.

What is sold, what it costs and when it is charged did not change with it: packages are in [packages-and-prices.md](packages-and-prices.md), payments in [subscriptions-and-payments.md](subscriptions-and-payments.md), workspaces, websites and monthly credits in [renewing-lines.md](renewing-lines.md).

## Main flow

```mermaid
flowchart TD
    cards[Landing: a card per package, one button] --> plan["Landing /plan: customise, the API's total"]
    plan -- Create your account --> up["/sign-up with the choice: step 2, the plan beside the form"]
    plan -- I have an account --> in["/sign-in with the choice"]
    up --> email[Email link, on any device]
    email --> pay["Billing, customise, last step: what was chosen, one pay button"]
    in --> live{A live plan already?}
    live -- no --> pay
    live -- yes --> change[Customise as a change of that plan]
    pay -- paid --> active[Plan active]
    pay -- left --> finish[Finish your plan, on the billing page]
    finish --> pay
    app[Dashboard: plan cards] --> buy[Customise, then pay there]
    buy --> active
```

- **Three steps, Plan, Account, Pay,** with a bar that says where the person is. It shows only on the way from the landing; inside the app there is an account already.
- **"Start free" skips all of it** and stays the landing's main button.
- **One design, two apps.** `PlanCustomizer`, `PlanPayments` and `StepsBar` (`@orvistra/ui/app`) only draw; each app gives them its own words and the data it reads its own way.

## Customising

- **Buying** (`Purchase`): the period, extra workspaces, websites (while `sites` is on) and extra monthly credits. Everything is in one payment, today. An account with more workspaces than the choice covers says which to keep and which would be locked.
- **Changing a live plan** (`Change`): each thing says when it applies.

| What | Applies | Paid |
| --- | --- | --- |
| One more workspace or website | today | today for the days left, then in each payment |
| Extra monthly credits, more or fewer | from the next period | in the next payment |
| Another package or period | from the next period | in the next payment |
| Stop paying for a workspace, a website or a free place | from the next period, by name; the workspace is locked then, nothing is deleted | no longer |

- **Two amounts, apart:** what is due today and the next payment with its date, both from `subscriptions_quoteChange`. The button carries today's amount, or says "Save" when nothing is due.
- **Several places bought together are one payment** (`lines_buy` takes a number of each, one `purchaseKey`), with a line per place on the receipt.
- **Order of saving:** the package or period, then the credits, then the payment for places last. If a step fails, the ones before it stay saved, the page says so, and what is left stays picked.
- **The switches of "What you keep" save at once,** as before; the rest waits for the button.
- **Fixed terms:** once the next period is paid, or while its payment waits, the page says so with the date and offers nothing to change.
- **Amounts are said as they are:** "+500 credits a month", never "blocks"; nothing is written for none; storage is a size (1 GB, not 1024 MB).

## The better-deal hint

The API says when another package gives at least the same for less (`betterDeal` in every quote; the rule is `better-deal-rules.ts`).

- Compared: marketing, websites, own domain, free custom designs, people, workspaces, monthly credits, rollover and storage. The owner's side counts the extras added.
- It must be on sale for the same period, give the same or more of **every** one, and cost less. One thing less, or the same price, and nothing is said.
- The other package is compared with nothing added to it. The cheapest that fits is named, with how much less and each thing there is more of.
- On a live plan it compares the next payment, since another package starts then.
- The lines staff write by hand on a card are text and are not compared.

## Billing

The billing page has three parts: **Your plan**, **Next payment** (its date, each line, the total, pay) and **Usage**. It is calm until `endsSoon` (the API's answer: within 7 days of the end, the day of the first reminder); only then does it warn that nothing renews by itself. Locked workspaces and "Finish your plan" show only when there are any.

## Low credits

- **Low** is `low` in the account's credits: what is left, monthly and packs together, is a fifth of the monthly allowance or less (`LOW_CREDITS_SHARE`); with no allowance, only when none is left; never when credits are unlimited.
- Shown where credits are already seen (the top bar's usage panel, the billing page) and where work is refused for credits.
- The owner gets "Top up once" (a pack) and "Get more every month" (customise), each only while it is on sale; with no plan, "Choose a plan". Anyone else is told the owner can, and with no plan can ask them.

## Finish your plan

- **Kept in the database,** because an address cannot follow a person who closed the page: one row per account (`chosen_plans`), holding a package key, a period and counts, never a price.
- **Kept when** a sign-up came with a choice, or the owner customised a package that is on sale (opening it from a card counts as choosing). A new choice replaces the old one.
- **Checked and priced again on every read.** A choice that cannot be bought now is not answered, and nothing shows.
- **Gone when** the first payment is confirmed, when the owner presses "I don't want it", or after 30 days (`CHOSEN_PLAN_DAYS`, the retention rule `billing.chosen_plans`). It goes with the account.
- **One email** (`plan_unfinished`), decided by the owner 2026-12-26: a day after choosing (`CHOSEN_PLAN_REMINDER_MS`), sent by the daily renewals job, so one to two days after. It says the plan and what it comes to that day, and leads to the billing page. Once per choice kept: choosing something else later sends no second one. None once paid or dismissed, while the choice cannot be bought, or while the account is suspended or being deleted.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| landing | `/plan`, `/ar/plan` with `?plan=&period=&workspaces=&websites=&blocks=` | anyone; not indexed | no such plan, or plans closed: said, with a link to the plans |
| dashboard | `/accounts/{accountId}/billing/plans` (a card per package) | the owner | others: `/accounts/{accountId}/billing` |
| dashboard | `/accounts/{accountId}/billing/customize` with the same choice; `&pay=true` is the last step of the way from the landing | members of the account | not the owner: says the owner pays, with "Ask the owner" while there is no plan |

The choice in an address is a wish, never a price. `workspaces`, `websites` and `blocks` are counts.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/packages/{key}/quote` | `packages_quote` | anyone, rate limited |
| `POST /v1/accounts/{accountId}/subscription/quote` | `subscriptions_quote` | any member |
| `POST /v1/accounts/{accountId}/subscription/change-quote` | `subscriptions_quoteChange` | any member |
| `GET`, `PUT`, `DELETE /v1/accounts/{accountId}/chosen-plan` | `chosenPlan_get`, `chosenPlan_set`, `chosenPlan_clear` | the owner |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Customise before an account | landing `/plan`, anyone | `packages_quote` through the landing's `/api/quote` | the last total stays, dimmed; the way on waits | the total and its lines; refused: said, with a link to the plans; unreachable: said, with Try again |
| Go on to the account | landing `/plan` | none: opens `/sign-up` or `/sign-in` with the choice | none | the choice is beside the form |
| Customise a first plan | customise page, owner | `subscriptions_quote`; `chosenPlan_set` keeps the choice | the last total stays, dimmed; paying waits for it | `line_unavailable`, `package_unavailable` said in place |
| Pay for a first plan | customise page, owner | `subscriptions_start` | button busy | billing, with the plan active; with a payment page, that page; `payment_failed`, `subscription_exists` |
| Change a live plan | customise page, owner | `subscriptions_scheduleChange`, `lines_setNextCredits`, `lines_buy` | button busy | billing, saying what was paid and what was saved; `line_unavailable`, `add_ons_closed`, `sites_closed`, `payment_failed` |
| Take the better deal | the hint's button | none | none | the other package on the same page, with nothing added |
| Finish or dismiss a choice | billing, "Finish your plan", owner | `chosenPlan_clear` to dismiss | button busy | the last step to pay, or the card is gone |

## Rules and edge cases

- **A price is never carried.** A changed address changes only what is asked for. The API refuses a package, period or count that is not sold. An extra the package does not offer is left out before asking.
- **Already signed in, or logging in with a choice:** no live plan, the last step to pay; a live plan, the same page as a change; a first payment waiting, that payment, to continue or cancel.
- **Not the owner:** told that the account's owner chooses the plan and pays for it.
- **The free account** is offered no extras of its own; choosing a paid package from it is a purchase.
- **A failed quote** never leaves an old total to pay: the button waits for a fresh one.
- **On a phone** the total and the button stay at the bottom of the screen.
- **Forgot your password** keeps the choice: the reset email's link carries it, on any device, back to signing in and on to paying.

## Decisions

- 2026-12-26 (the owner): the flow above, in plan 17, stage 11. It replaced stage 8's steppers on the cards and in the payment window.
- 2026-12-26 (the owner): one reminder email for a choice left unpaid; a password reset keeps the choice; no maximum set by staff on the extras.

## Links

- Plan: `plans/17-plans-decide-and-videos.md`, stage 11 (local)
- Sign-up with a choice: [sign-up-and-sign-in.md](../customer-accounts/sign-up-and-sign-in.md), A plan chosen first

## Code map

<!-- code-map
start: apps/dashboard/src/modules/billing/features/customize/customize.page.tsx
files:
  apps/api/src/modules/core/billing/domain/better-deal*
  apps/api/src/modules/core/billing/domain/chosen-plans.ts
  apps/api/src/modules/core/billing/domain/lines/change-quotes.ts
  apps/api/src/modules/customer/billing/features/chosen-plan/**
  apps/dashboard/src/modules/billing/features/customize/**
  apps/dashboard/src/modules/billing/features/plans/**
  apps/dashboard/src/modules/billing/features/overview/finish-plan.card.tsx
  apps/dashboard/src/modules/billing/features/overview/next-payment.card.tsx
  apps/dashboard/src/lib/chosen-plan*
  apps/dashboard/src/lib/credits-help.tsx
  apps/dashboard/src/lib/use-extra-text.ts
  apps/dashboard/src/modules/auth/shared/chosen-plan-card*
  apps/landing/components/plan/**
  apps/landing/lib/chosen-plan.ts
  apps/landing/lib/use-package-quote.ts
  packages/ui/src/components/app/plan-customizer*
  packages/ui/src/components/app/steps-bar*
  packages/ui/src/components/app/stepper*
  apps/api/test/integration/customize-a-plan.int-spec.ts
uses:
  core/accounts: who is a member of the account, and with which role
  core/packages: the form of a choice, and the packages on sale
  core/entitlements: what a package gives, to compare two of them
  core/flags: websites are offered only while `sites` is on
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/dashboard/src/modules/billing/features/customize/customize.page.tsx`. "Customize your plan" (billing/customize-a-plan.md): the one page where a plan is put together and paid for, whether it is the first (Purchase) or a live one (Change). Says why when neither is possible now.

**`apps/api/src/modules/core/billing/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `better-deal-rules.ts` | The better-deal hint (docs/features/billing/customize-a-plan.md): whether another package on sale gives at least everything the owner chose, for less in the same period. Pure: no database. |  |
| `better-deals.ts` | The better-deal hint for an account (docs/features/billing/customize-a-plan.md): every package on sale for the period, read as this account would have it (staff limits and gifts counted), against what it chose. |  |
| `chosen-plans.ts` | The plan an owner chose and has not paid for (docs/features/billing/customize-a-plan.md, Finish your plan): one per account, only while it has no plan. | `ChosenPlan` |

**`apps/api/src/modules/core/billing/domain/lines/`**

| File | What it is for |
| --- | --- |
| `change-quotes.ts` | What changes to a live plan come to, before anything is changed or paid (docs/features/billing/ customize-a-plan.md): the slots added are paid today for the days left; the package, the period and the extra credits count from the next period; and the next payment is quoted with all of them in it. |

**`apps/api/src/modules/customer/billing/features/`**

| File | What it is for |
| --- | --- |
| `chosen-plan/chosen-plan.controller.ts` | The plan the owner chose and has not paid for (customize-a-plan.md, Finish your plan). |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `chosen-plan.ts` | A package, a period and extras chosen on the landing or on "Customize your plan", carried as `?plan=<key>&period=<period>&workspaces=<n>&websites=<n>&blocks=<n>` through sign-up or sign-in to paying (sign-up-and-sign-in.md, A plan chosen first). |
| `credits-help.tsx` | That the credits are low, or used up, with the ways on; nothing while there are enough. `low` is the API's answer. |
| `use-extra-text.ts` | What can be added to a plan, in words: real amounts, never "blocks", and nothing for none. Here, not in billing, because sign-up and sign-in say it too. |

**`apps/dashboard/src/modules/auth/shared/`**

| File | What it is for |
| --- | --- |
| `chosen-plan-card.tsx` | The plan chosen on the landing and what it comes to, beside signing up or in (sign-up-and-sign-in.md, A plan chosen first). |

**`apps/dashboard/src/modules/billing/features/`**

| File | What it is for |
| --- | --- |
| `customize/change.rules.ts` | The plan as it stands: what it renews into, the places paid for now, and the credits of the next period. Pure. |
| `customize/change.tsx` | Changing a live plan, once what it has is known. |
| `customize/customize.page.tsx` | "Customize your plan" (billing/customize-a-plan.md): the one page where a plan is put together and paid for, whether it is the first (Purchase) or a live one (Change). Says why when neither is possible now. |
| `customize/deal.tsx` | "Growth gives you at least the same for less": what is more, how much less, and taking it. UI only. |
| `customize/plan-head.tsx` | The package being customised, its price for the period, and the ways to another period or package. UI only. |
| `customize/purchase.rules.ts` | The request for a package, a period and the extras. Nothing extra is sent when none was chosen. |
| `customize/purchase.tsx` | Buying a first plan: the package, what is added to it, and the one payment, made from here. UI only; see usePurchase. |
| `customize/renewal-list.tsx` | Giving places up, by name (billing/renewing-lines.md, What renews): each workspace, its website, and the places not in use, with what will be locked and when. Saved at once. |
| `customize/renewal.rules.ts` | The lines with one tick changed, as the list reads before the API answers. Totals follow when it does. |
| `customize/use-change.ts` | Changing a live plan (billing/customize-a-plan.md): what the owner picks over what is saved, what the API says is due today and with the next payment, and saving it. |
| `customize/use-purchase.ts` | Buying a first plan (billing/customize-a-plan.md): what the owner adds, what the API says it comes to and who keeps their place, and paying. |
| `customize/use-renewal.ts` | The owner's choice of what renews, by name (billing/renewing-lines.md, What renews). Each is saved at once and costs nothing now. |
| `overview/finish-plan.card.tsx` | "Finish your plan" (billing/customize-a-plan.md): what the owner chose and left before paying, at today's price. |
| `overview/next-payment.card.tsx` | The next payment of a live plan: when, how much and for what, who will be locked, and paying it. Calm until the last days (`endsSoon`, the API's answer): only then does it warn. |
| `plans/plan-card.tsx` | One package on the plans page: its name, price and what it includes, and one button, to customising it. UI only. |
| `plans/plans.page.tsx` | Choosing a package and period, at the prices the API answers (EGP). A card leads to customising that package, to buy it or to change a live plan. |
| `plans/use-plans.ts` | The packages on sale, and the period being looked at: the one picked here, else the one chosen on the landing while some package is sold for it, else the live plan's, else a month. No markup. |

**`apps/landing/components/plan/`**

| File | What it is for |
| --- | --- |
| `plan-customize.tsx` | Putting a plan together before having an account, drawn by the same component as the dashboard's page. The address follows the choice, so it can be kept, sent, or gone back to; the buttons take it to signing up or in. |
| `plan-page.tsx` | The step after a package's card (docs/features/billing/customize-a-plan.md): the plan from the address, what can be added to it and the total, then the account. |

**`apps/landing/lib/`**

| File | What it is for |
| --- | --- |
| `chosen-plan.ts` | What a visitor chose: a package's card, then what they added on the plan page. Never a price: the API answers every amount. |
| `use-package-quote.ts` | What the choice comes to, asked of the API through this server (app/api/quote). While a new number is on its way the last total stays, marked `loading`. |

**`packages/ui/src/components/app/`**

| File | What it is for |
| --- | --- |
| `plan-customizer.tsx` | Customising a plan, the same screen on the landing and in the dashboard: the choices, beside them a summary that stays in view, and the total with the button. |
| `stepper.tsx` | A small whole number, one step at a time: less, the number, more. It can also be typed, or moved with the up and down keys. |
| `steps-bar.tsx` | Where the person is in a short flow over several pages: "Plan, Account, Pay". Shows, never navigates. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account, and with which role | `AccountAccess`, `CurrentMember`, `Membership` |
| `core/entitlements` | what a package gives, to compare two of them | `Entitlements`, `Limits` |
| `core/flags` | websites are offered only while `sites` is on | `FeatureFlags` |
| `core/packages` | the form of a choice, and the packages on sale | `PlanChoiceDto` |

**Tests**

- `apps/api/src/modules/core/billing/domain/better-deal-rules.spec.ts`
- `apps/api/test/integration/customize-a-plan.int-spec.ts`
- `apps/dashboard/src/lib/chosen-plan.test.ts`
- `apps/dashboard/src/modules/auth/shared/chosen-plan-card.test.tsx`
- `apps/dashboard/src/modules/billing/features/customize/change.rules.test.ts`
- `apps/dashboard/src/modules/billing/features/customize/customize.page.test.tsx`
- `apps/dashboard/src/modules/billing/features/customize/purchase.rules.test.ts`
- `apps/dashboard/src/modules/billing/features/customize/renewal.rules.test.ts`
- `apps/dashboard/src/modules/billing/features/plans/plans.page.test.tsx`
- `packages/ui/src/components/app/plan-customizer.test.tsx`
- `packages/ui/src/components/app/stepper.test.tsx`
<!-- /code-map -->
