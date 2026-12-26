# xPay

The one payments provider (EGP), for Orvistra's own plans (plan 13, stage 3; plan 14). Adapter:
`apps/api/src/infra/providers/payments/adapters/xpay.adapter.ts`. Docs: https://docs.xpay.app/en
(a site map at https://docs.xpay.app/llms.txt; the API reference has no authentication page).
Built and run in test mode from a developer's machine; not yet switched on anywhere
(`PAYMENTS_PROVIDER` is `simulated` locally and `disabled` in the deploy example). What it is used for:
[subscriptions-and-payments.md](../../features/billing/subscriptions-and-payments.md).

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
- **Closing a page** (the owner cancels a first payment): `POST /checkout/sessions/{id}/expire`
  (https://docs.xpay.app/en/api-reference/checkout-sessions/expireCheckoutSession). Only an `open`
  session expires; any other answers 409, and the adapter reads the session for where it ended, so one
  paid just before is kept. Not yet run in test mode (live check 6).
- **Refunds:** `POST /refunds` with the session's `paymentIntentId` and the amount, keyed by our
  refund's key.
- **Without events** (no secret, or this machine): the owner coming back to the payment's page has
  the API ask xPay at once; reconciliation asks after 30 minutes; nothing is given up on without
  asking first.
- **Nothing about the card** is read or kept (plan 13).

## Settings (`apps/api/.env` only, never the repo)

| Setting | Value |
| --- | --- |
| `PAYMENTS_PROVIDER` | `xpay` |
| `PAYMENTS_PROVIDER_API_KEY` | the secret key (`sk_test_…` locally) |
| `PAYMENTS_PROVIDER_WEBHOOK_SECRET` | the webhook endpoint's signing secret, shown once in xPay's dashboard (Developers, Webhooks) |

The endpoint's URL is `https://<api host>/v1/payments/events/xpay`, events: the four above. It must
be https, so locally events need a public address forwarding to this machine (an ngrok or Cloudflare
tunnel to the API's port); without one, payments settle by the checks above. xPay's API lists the
endpoints (`GET /webhook-endpoints`), though its docs only describe the dashboard.

## Recorded (test mode, 2026-12-20)

- `GET /account` with the test key: a `secret` key, mode `test`, default currency EGP.
- `POST /checkout/sessions`: 201, the session unwrapped (`id`, `url`, `status: open`,
  `paymentStatus: unpaid`, `paymentIntentId: null`, `expiresAt`); a `http://localhost` way back is
  accepted. Card's smallest amount: 50 EGP. The same key twice: the same session. Nothing in the API
  checks a charge against that smallest amount yet: a smaller one would be refused here and end as
  `payment_failed`.
- Errors: `{ error: { type, code, message, doc_url }, request_id }`; an unknown session is 404
  `resource_missing`, a wrong key 401 `invalid_api_key`.

## Live checks (test mode, run 2026-12-20)

Test cards (https://docs.xpay.app/en/get-started/test-mode): `5123 4500 0000 0008`, CVV `100`; the
expiry date picks the outcome: `01/39` approved, `05/39` declined, `01/27` insufficient funds.

Every card payment asks for the bank's check (3-D Secure): in test mode Mastercard's "ACS Emulator"
opens in a frame, with a list of outcomes (`(Y) Authenticated` passes) and Submit.

1. **Passed.** A new owner in the dev dashboard subscribed, paid with `01/39`, passed the bank check and
   came back to the receipt; the plan was active, the payment `xpay` and not simulated, the email sent.
   With no event, the receipt page asking xPay settled it.
2. **Passed.** `05/39` passes the bank check, then the page says "Your card was declined"; the session
   stays `open` and `unpaid`, and the adapter keeps the payment pending. Left alone, it
   expires at its time and the adapter reads the payment failed (`checkout_expired`). The endpoint should
   include `checkout.session.expired`, or an expiry waits for reconciliation.
3. **Passed.** The next period paid ahead, its refund requested by the owner and approved in the admin:
   the refund reached xPay (`re_…`, `succeeded`), the subscription stayed active and the owner could pay
   ahead again. The same refund key answers the same refund; more than was paid is refused
   (`amount_invalid`, our `refund_too_large`).
4. **Passed.** With the endpoint and its secret, the owner leaving xPay's page right after the bank
   check: the signed `checkout.session.completed` arrived about two seconds later, was recorded once
   (`payment_events`) and settled the payment.
5. **Answered.** Statuses are lowercase (`succeeded`), and the event's `data.object` is the checkout
   session as `GET` answers it.
6. **To run.** Closing a page: expire an open session (it answers `expired`, and paying on the page is
   refused); expire a paid one (409, the adapter reads it paid); whether `checkout.session.expired`
   follows an expiry asked through the API (the docs do not say).

Also learnt: a session lives at least 30 minutes (`expiresAfterMinutes` under 30 is
`parameter_out_of_range`); with no `locale` sent the page follows the payer's browser; the page shows
the xPay account's name, so the account must be named Orvistra before real money.
