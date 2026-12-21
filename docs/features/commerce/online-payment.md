# Paying online on the store's own gateway

**Status:** built (plan 10, stage 19), on the simulator only. No real gateway's adapter yet. Before it is turned on for real, the lawyer answers [legal question 5.7](../../legal-questions.md).

Depends on [cart and checkout](checkout.md) and [running a store's orders](orders.md).

## What it is

A merchant connects their own payment gateway account in the dashboard. Their store's checkout then offers paying by card beside cash. The shopper pays on the gateway's own page. The money goes from the shopper to the merchant: Orvistra holds none of it, sends none of it and never sees a card. Cash on delivery needs no setup and always stays.

## Flow

```mermaid
sequenceDiagram
    participant V as shopper
    participant S as sites app
    participant A as API
    participant G as merchant's gateway
    V->>S: POST /api/orders (payment: online)
    S->>A: POST /v1/storefront/orders
    Note over A: awaiting_payment; its stock held for 30 minutes
    A->>G: start a payment (the store's keys)
    A-->>S: the order and the gateway's page
    S-->>V: on to the gateway's page
    V->>G: pays
    G->>A: POST /v1/store-payments/{storeId}/{gateway}/messages (signed)
    Note over A: signature, the store, order, amount and currency checked; marked paid once
    G-->>V: back to the store's order page
    S->>A: POST /v1/storefront/orders/{reference}/payment-check
    A->>G: where the payment stands
    A-->>S: the order, paid
```

## Rules

**Connecting.** The account's owner and admins connect a gateway on the store's payments page (`/w/{workspaceId}/products/payments`). A test call with the keys must pass before anything is kept; a refusal saves nothing. Connecting again replaces the account. Checkout offers paying online only while a gateway is connected and working, and the `store_payments` flag is on.

**Keys** (owner, 2026-12-20). Keys are sealed with AES-256-GCM under `STORE_SECRETS_KEY`, and the key's version is stored with each sealed value. No route answers a secret key, not even in part, and none is logged or audited (the audit event names the gateway only). They are removed when the gateway is disconnected or the store is deleted. Without `STORE_SECRETS_KEY`, nothing can be connected.

**The gateway is the truth.** An order is marked paid only by what the gateway says:
- in a message whose signature is checked with the store's own secret;
- or when the API asks the gateway itself, server to server with the store's keys. It asks when the shopper comes back and before a hold ends.

The return address alone marks nothing. A message's id is kept, so a repeat changes nothing. A message whose store, order, amount or currency differs from what was asked marks nothing and is logged. The message address is one per store and gateway, and rate limited. Each night the API asks the gateway about the last 3 days' payments.

**The hold** (`ONLINE_HOLD_MINUTES`, 30). An online order is placed as `awaiting_payment` and takes its stock at once.
- Paid in time: the order becomes `received` and paid, and the hold is its stock. Approving takes nothing more. The cart is emptied, and the shopper and the owner get the usual emails.
- Not paid in time, the payment failed, or the gateway could not start: the order ends (cancelled), its stock and its discount use come back, and no email is sent. The cart stays for ordering again.
- If the gateway cannot start a payment, the order ends at once, its placing key is freed and checkout offers cash.

The merchant's list, the sales page and the shoppers list leave out orders waiting for payment.

**Paid, then ended** (owner, 2026-12-20). A paid online order can still be declined or cancelled. The merchant is told to refund it in their gateway's account. The shopper's email says the store will refund them. The order shows refunded only when the gateway says so. Money that arrives after an order ended is marked paid on the ended order, so the merchant sees it and refunds it.

**Never edited** (owner, 2026-12-20). An order paid online is never edited: its total is what the shopper paid. Its payment is never set by hand either.

**A gateway that stops working.** When the gateway refuses the store's keys, the account is marked stopped, checkout offers cash only and the owner is emailed. Connecting it again with keys that work starts it again.

**Not with chat.** An order sent on WhatsApp is paid in cash.

**Stopping it.** The `store_payments` flag (off by default) stops every store from offering paying online. Orders already waiting still end or get paid. The admin's stores page counts:
- stores connected and stopped;
- orders waiting;
- the last 7 days' payments by how they ended;
- messages that did not match.

## Routes

| Method and path | Operation | Who | What |
| --- | --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/catalog/payments` | `catalog_getPayments` | owner, admin | the gateway connected and the ones offered, never a secret |
| `PUT /v1/workspaces/{workspaceId}/catalog/payments` | `catalog_connectGateway` | owner, admin | test the keys, then keep them sealed |
| `DELETE /v1/workspaces/{workspaceId}/catalog/payments` | `catalog_disconnectGateway` | owner, admin | remove the account and its keys |
| `POST /v1/store-payments/{storeId}/{gateway}/messages` | `storePayments_receiveMessage` | the gateway | a signed message about a payment |
| `POST /v1/storefront/orders/{reference}/payment-check` | `storefront_checkOrderPayment` | the sites app | ask the gateway, back from its page |
| `GET /v1/admin/catalog/payments/numbers` | `catalog_paymentNumbers` | staff | counts across every store |

## Data

`store_gateways`, `order_payments` and `store_gateway_messages` (`apps/api/prisma/schema/orders.prisma`); the order's `held_at_placing`. Gateways are a provider port, `infra/providers/store-payments/`, apart from Orvistra's own payments port; the simulator is the only adapter.

## Tests

- API unit: `online-payment-rules.spec.ts`, `order-rules.spec.ts`, `secret-box.spec.ts`, the gateway's contract tests (`simulated-store-payments.adapter.spec.ts`).
- API integration: `online-payment.int-spec.ts`:
  - paid by a signed message, once;
  - a wrong signature or amount marks nothing;
  - the hold ends after 30 minutes with the stock back;
  - cash only with no gateway or with the flag off;
  - keys never read back;
  - a refused key stops the gateway;
  - a paid order declined.
- Sites: `cart-rules.test.ts`; e2e `checkout.spec.ts` (paying on the simulator and back to the order, paid).
- Dashboard: `payments.schema.test.ts`, `payments.page.test.tsx` (English and Arabic).
- Admin: `stores.page.test.tsx`.

<!-- code-map
start: apps/api/src/modules/core/commerce/domain/online-payments.ts
files:
  apps/api/src/modules/core/commerce/domain/online-payment*
  apps/api/src/modules/core/commerce/domain/gateway-accounts.ts
  apps/api/src/modules/core/commerce/jobs/store-payments.processor.ts
  apps/api/src/infra/providers/store-payments/**
  apps/api/src/common/security/secret-box*
  apps/api/src/modules/customer/catalog/features/payments/**
  apps/api/src/modules/public/store-payments/**
  apps/api/test/integration/online-payment.int-spec.ts
  apps/dashboard/src/modules/catalog/features/payments/**
  apps/admin/src/modules/sites/features/stores/payment-numbers.tsx
uses:
  core/brief: the store's name in the owner's email
  core/flags: the store_payments switch
  core/sites: the store, its address and whether its area is open
  core/notifications: the owner's email when a gateway stops
  core/accounts: who is an owner or admin of the workspace
  core/auth: who the acting person is
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/commerce/domain/online-payments.ts`. Online orders' payments on their store's own gateway (docs/features/commerce/online-payment.md).

**`apps/admin/src/modules/sites/features/`**

| File | What it is for |
| --- | --- |
| `stores/payment-numbers.tsx` | Paying online across every store (commerce/online-payment.md): counts only, no key and no order is read here. Stopped gateways and messages that did not match are what to look into. |

**`apps/api/src/common/security/`**

| File | What it is for |
| --- | --- |
| `secret-box.ts` | The secret, or null when the box is not one this key sealed (another key, changed bytes, another shape). |

**`apps/api/src/infra/providers/store-payments/`**

| File | What it is for |
| --- | --- |
| `store-payments.port.ts` | A store's shoppers paying the merchant online, through a gateway account of the merchant's own (docs/features/commerce/online-payment.md), in our words. Apart from PAYMENT_ADAPTERS, which takes Orvistra's own plans. |
| `store-payments.registry.ts` | Builds the gateways config offers merchants. The simulator needs both of its switches, which production refuses. |

**`apps/api/src/infra/providers/store-payments/adapters/`**

| File | What it is for |
| --- | --- |
| `simulated-store-payments.adapter.ts` | A pretend gateway: takes no money and has no page. Its "page" is the return address itself, and it keeps payments in this process only, so another process (the worker) knows none of them. |

**`apps/api/src/infra/providers/store-payments/contract/`**

| File | What it is for |
| --- | --- |
| `store-payments.contract.ts` | One suite every store gateway adapter passes (docs/features/commerce/online-payment.md). |

**`apps/api/src/modules/core/commerce/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `gateway-accounts.ts` | The gateway account a store's owner connects so its shoppers can pay online (docs/features/commerce/online-payment.md). | `StoreGatewayAccount` |
| `online-payment-rules.ts` | Paying a store online (docs/features/commerce/online-payment.md). Pure: no database, no clock. |  |
| `online-payment.dto.ts` | What the API takes and answers for a store's own payment gateway (docs/features/commerce/online-payment.md). Never a secret key. |  |
| `online-payments.ts` | Online orders' payments on their store's own gateway (docs/features/commerce/online-payment.md). | `Cart`, `Order`, `OrderEvent`, `OrderPayment`, `OrderPlacing`, `StoreGatewayMessage` |

**`apps/api/src/modules/core/commerce/jobs/`**

| File | What it is for |
| --- | --- |
| `store-payments.processor.ts` | Online payments' two rounds: every minute, the orders whose hold ran out end (after asking the gateway once more); every day, the gateways are asked about the last days' payments, for messages that never came. |

**`apps/api/src/modules/customer/catalog/features/`**

| File | What it is for |
| --- | --- |
| `payments/payments.controller.ts` | The store's own payment gateway, so shoppers can pay online (docs/features/commerce/online-payment.md). The owner and admins only. |

**`apps/api/src/modules/public/store-payments/`**

| File | What it is for |
| --- | --- |
| `store-payments.module.ts` | Where stores' own gateways send their messages (docs/features/commerce/online-payment.md). |

**`apps/api/src/modules/public/store-payments/features/`**

| File | What it is for |
| --- | --- |
| `gateway-messages/gateway-messages.controller.ts` | A store's gateway tells us about its payments (docs/features/commerce/online-payment.md). |

**`apps/dashboard/src/modules/catalog/features/`**

| File | What it is for |
| --- | --- |
| `payments/payments.page.tsx` | The store's own payment account, so shoppers can pay online (commerce/online-payment.md). The account's owner and admins connect it; a member is told who can. |
| `payments/payments.schema.ts` | Each of the gateway's keys is asked for, none empty, none too long. |
| `payments/use-payments.ts` | The payments page's data and actions (commerce/online-payment.md). No markup. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is an owner or admin of the workspace | `CurrentMember`, `Membership`, `WorkspaceAccess` |
| `core/auth` | who the acting person is | `AuthenticatedUser`, `CurrentUser` |
| `core/brief` | the store's name in the owner's email | `Briefs` |
| `core/flags` | the store_payments switch | `FeatureFlags` |
| `core/notifications` | the owner's email when a gateway stops | `Notifications` |
| `core/sites` | the store, its address and whether its area is open | `StoreAddresses`, `Stores` |

**Tests**

- `apps/api/src/common/security/secret-box.spec.ts`
- `apps/api/src/infra/providers/store-payments/adapters/simulated-store-payments.adapter.spec.ts`
- `apps/api/src/modules/core/commerce/domain/online-payment-rules.spec.ts`
- `apps/api/test/integration/online-payment.int-spec.ts`
- `apps/dashboard/src/modules/catalog/features/payments/payments.page.test.tsx`
- `apps/dashboard/src/modules/catalog/features/payments/payments.schema.test.ts`
<!-- /code-map -->
