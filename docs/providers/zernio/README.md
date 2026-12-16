# Zernio: how we use it

**Capability:** social (connecting a workspace's social accounts and publishing its posts to them).
**Status:** adapter built 2026-12-15 (`apps/api/src/infra/providers/social/adapters/zernio.adapter.ts`), tested against a fake of the API; not yet run against the live service. First vendor of the `social` port; Outstand is planned to follow, so nothing outside the adapter may depend on how Zernio works (`docs/features/social-publishing.md`).

Its API, copied 2026-12-15, is in `plans/providers/zernio/` (git-ignored, with the plans; 8 MB and 16 MB):

- `openapi-v2.yaml`, from `https://zernio.com/openapi-v2.yaml`: API v2 (`https://api.zernio.com/v2`). **The one we build on.**
- `openapi.yaml`, from `https://zernio.com/openapi.yaml`: API v1 (`https://zernio.com/api/v1`). Kept for reference: Zernio's docs say v1 gets no new features and is supported until 2027-03-07.

The guides are at `https://docs.zernio.com` (per platform: `/platforms/facebook`, `/platforms/instagram`, `/platforms/tiktok`, `/platforms/linkedin`, each with `/media`).

## What we use

| For | Zernio | Notes |
| --- | --- | --- |
| A workspace's accounts kept together | a profile (`POST /profiles`), one per workspace | named by the workspace's id, never by a person's or a brand's name |
| Connecting an account | `POST /connections` with our `redirectUrl`, then `GET /connections/{connectionId}`; `awaiting_selection` (a Facebook Page, a LinkedIn organization) is answered with `POST /connections/{connectionId}/complete` | the person sees only the platform's own sign-in; the choice is made on our page |
| Disconnecting | `DELETE /accounts/{accountId}` | |
| A post's picture | `POST /media/uploads`, the bytes sent by us in the one call | Zernio then serves it from its own storage to the platform. Our files stay private: no link to our storage is ever given out |
| Publishing | `POST /posts`, published at once, with an `Idempotency-Key` | **Never its scheduler** (decided 2026-12-15): our worker holds a post until its time |
| What became of a post | webhooks (`post.published`, `post.failed`, `post.partial`, `account.disconnected`), and `GET /posts/{postId}` when one does not arrive | signed with HMAC-SHA256 over the raw body; delivered at least once; hearing one twice changes nothing, since only a post still going out takes an answer |
| What TikTok allows an account | `GET /accounts/{accountId}/publishing-limits` | read when the account is connected, for the person's choice of who sees its posts |

Not used: its scheduler and queues, approvals, analytics, inbox, ads, and every platform but the four.

## To confirm with a real key, before building on it

- The v1 end date (docs: 2027-03-07) and that v2 covers everything in the table.
- What a connected account costs, and whether a workspace of ours needs a card on Zernio's side before a login opens (`402 payment_required` in the spec).
- That a v2 webhook is registered (`POST /webhooks`) at `{API}/v1/webhooks/social` for `post.published`, `post.failed`, `post.partial` and `account.disconnected`, with its secret in `SOCIAL_PROVIDER_WEBHOOK_SECRET`: v2 signs as Standard Webhooks, which is what the adapter checks. On a developer's machine the API needs a public tunnel for it; without one the worker asks instead.
- The error codes for an account that lost its sign-in (the adapter reads the ones v1 documents).
- Whether a TikTok photo post takes its text from `content` alone.
