# Providers

Outside services the product calls: AI models, email, payments, and file storage. One folder per
provider, with:

- `README.md`: how we use it. Only what we use and how.
- The provider's full API, so we know what is available: `openapi.yaml` where the vendor publishes
  one, or the vendor's generic reference (Runware, in `reference/`). Large, changing copies such
  as Runware's per-model OpenAPI documents live in `plans/providers/` instead, which git ignores.
  Each copy says where it came from and when.

## Rule: a port, an adapter, a registry

Modules inject a port and never import a vendor's SDK or URL (lint-enforced). Code lives in
`apps/api/src/infra/providers/<capability>/`:

| Part | File | What it does |
| --- | --- | --- |
| Port | `<capability>.port.ts` | The interface modules use, and the injection token |
| Adapters | `adapters/<name>.adapter.ts` | One per vendor, plus the simulator; only these touch the vendor |
| Registry | `<capability>.registry.ts` | Builds the adapter named by config; the only switch on names |
| Contract | `<capability>/contract/*.contract.ts` | Tests every adapter, the simulator included, against the same expectations |
| Errors | `provider-error.ts` | Vendor errors mapped to our codes, with `retryable` set |

Every call goes through `callProvider` (`call-provider.ts`): timeout, retries with a limit for
retryable errors, and a log line per call (provider, operation, outcome, duration; never a secret or
a person's text).

## Switching a provider

A config change and a restart. Adding one:

1. Write an adapter that passes the contract tests.
2. Add its name to the capability's adapter-name list and a case to the registry.
3. Add its settings to the env schema (secrets are never logged).
4. Write its folder here.

## Simulators

Every capability has a simulator. It needs two switches, both on: its own
`<CAPABILITY>_PROVIDER_SIMULATION_ENABLED=true` (email, payments, AI, storage, social, store payments, store domains) and `SIMULATIONS_ENABLED=true`, which is off by default and
refused in production. Local development and the tests use it.

`SIMULATIONS_DELAY_MS` makes every simulator wait before each call answers, to see loading states.
The AI text simulator also has `AI_SIMULATOR_DELAY_MS`, the wait between the first 300 pieces of one reply.

## Cost

Every AI call has a cost in US dollars, and `AiRunner` charges it as credits (`docs/features/ai-and-chat.md`).
Two kinds of provider:

- Reports its own cost per call (Runware, with `includeCost`): the adapter returns it as
  `costMicroUsd` and the runner charges that.
- Reports tokens only (the simulator): the runner prices the tokens at the model's prices.

A model's prices are read from the provider, never typed by staff. They size the hold before a call.
Media (images, 3D) is priced per output, from the same published prices.

## Current providers

| Capability | Provider | Status | Folder |
| --- | --- | --- | --- |
| Text model | Runware text models | built 2026-12-14 (plan 08, step 2); checked live by the owner 2026-12-14, the other live checks are owed (its README) | [runware](runware/README.md) |
| AI account (balance, daily bill) | Runware | built 2026-12-13 and 2026-12-14 | [runware](runware/README.md) |
| Media: images and 3D | Runware | port, simulator and adapter built 2026-12-14 (plan 08, step 5; `docs/features/ai-media.md`); not yet run against the live service | [runware](runware/README.md) |
| Social: connecting accounts and publishing posts | Zernio first, Outstand planned after it | port, simulator and adapter built 2026-12-15; not yet run against the live service (`docs/features/social-publishing.md`) | [zernio](zernio/README.md) |
| Email | Resend | built (plan 04) | `apps/api/src/infra/providers/email/` |
| Stores' own domains | Cloudflare for SaaS | adapter built 2026-12-21 (plan 10, stage 23); not yet run against the live service | [cloudflare](cloudflare/README.md) |
| Store payments: a merchant's own gateway | none yet; Paymob is next | port and simulator built (`docs/features/commerce/online-payment.md`); no gateway adapter | `apps/api/src/infra/providers/store-payments/` |
| Payments (EGP) | xPay | adapter built 2026-12-20 (plan 13, stage 3); live checks passed in test mode 2026-12-20 (paid, declined, expired, refunded, settled by its event); not switched on anywhere yet | [xpay](xpay/README.md) |
| Marketplaces: a store's products on Jumia, noon and Amazon, Egypt only | Jumia, noon, Amazon | planned 2026-12-23 (plan 16), nothing built; the docs are read and copied. Jumia first; noon only on its approved route (integrator and OAuth), waiting on noon; Amazon last | [jumia](jumia/README.md), [noon](noon/README.md), [amazon](amazon/README.md) |
| File storage | Local disk | port, local-disk adapter and simulator built (`docs/features/files-and-storage.md`); files stay on the server's own disk, no object storage (decided 2026-12-19) | `apps/api/src/infra/providers/storage/` |

Decisions and open items for each provider live in its own README and in `docs/later-decisions.md`.
