# xPay

The Egypt payment slot (EGP), for Orvistra's own plans (plan 13, stage 3). Adapter:
`apps/api/src/infra/providers/payments/adapters/xpay.adapter.ts`. Docs: https://docs.xpay.app/en
(a site map at https://docs.xpay.app/llms.txt; the API reference has no authentication page).

## How we use it

- **One host, the key picks the mode:** `https://api.xpay.app`, `Authorization: Bearer <secret key>`.
  `sk_test_…` is test mode, `sk_live_…` live; a key never works in the other mode.
- **A payment is a hosted checkout session** (`POST /checkout/sessions`): one line with the amount in
  piasters and our description, `metadata.paymentId`, card only, the way back to the payment's page in
  the dashboard (`afterCompletion.redirect`), open for `CHECKOUT_MINUTES` (23 hours, an hour less than
  we wait). Our payment id is the `Idempotency-Key`, so a retry answers the same session (keys last
  24 hours at xPay). The session id (`cs_…`) is the payment's provider id; its `url` is where the
  owner pays.
- **Its state:** `paymentStatus: paid` is succeeded; `status: expired` is failed (`checkout_expired`);
  anything else is still on its page. `complete` alone is not paid (Fawry is paid later).
- **Events** (`POST /v1/payments/events/xpay`): `XPay-Signature: t=<seconds>,v1=<hex>`, HMAC-SHA256
  of `<t>.<raw body>` with the endpoint's secret, within 5 minutes. Read: `checkout.session.completed`,
  `.async_payment_succeeded`, `.async_payment_failed`, `.expired`. Everything else is ignored. xPay
  documents no dispute event, so a chargeback is not read.
- **Refunds:** `POST /refunds` with the session's `paymentIntentId` and the amount, keyed by our
  refund's key.
- **Without events** (no secret, or this machine): the owner coming back to the payment's page has
  the API ask xPay at once; reconciliation asks after 30 minutes; nothing is given up on without
  asking first.
- **Nothing about the card** is read or kept (plan 13).

## Settings (`apps/api/.env` only, never the repo)

| Setting | Value |
| --- | --- |
| `PAYMENTS_EGYPT_PROVIDER` | `xpay` |
| `PAYMENTS_EGYPT_PROVIDER_API_KEY` | the secret key (`sk_test_…` locally) |
| `PAYMENTS_EGYPT_PROVIDER_WEBHOOK_SECRET` | the webhook endpoint's signing secret, shown once in xPay's dashboard (Developers, Webhooks) |

The endpoint's URL is `https://<api host>/v1/payments/events/xpay`, events: the four above. It must
be https, so locally events need a public address forwarding to this machine; without one, payments
settle by the checks above.

## Recorded (test mode, 2026-12-20)

- `GET /account` with the test key: a `secret` key, mode `test`, default currency EGP.
- `POST /checkout/sessions`: 201, the session unwrapped (`id`, `url`, `status: open`,
  `paymentStatus: unpaid`, `paymentIntentId: null`, `expiresAt`); a `http://localhost` way back is
  accepted. Card's smallest amount: 50 EGP. The same key twice: the same session.
- Errors: `{ error: { type, code, message, doc_url }, request_id }`; an unknown session is 404
  `resource_missing`, a wrong key 401 `invalid_api_key`.

## Live checks still to run (test mode)

Test cards (https://docs.xpay.app/en/get-started/test-mode): `5123 4500 0000 0008`, CVV `100`; the
expiry date picks the outcome: `01/39` approved, `05/39` declined, `01/27` insufficient funds.

1. Subscribe from an Egypt account with the slot on `xpay`: pay with `01/39`; the way back shows the
   receipt, the plan is active.
2. Pay with `05/39`: the page refuses the card and the session stays open; leave it: it expires and
   the payment fails.
3. Pay the next period ahead; then refund it from the admin: the refund reaches xPay and the paid
   period is voided.
4. With the webhook endpoint and its secret: a payment settles by its event before the owner is back.
5. Recheck the refund statuses' case and the event's `data.object` against what arrives (the docs
   disagree with themselves on both).
