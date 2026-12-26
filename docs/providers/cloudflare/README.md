# Cloudflare for SaaS

Routes stores' own domains to us and issues their certificates ([own-domains.md](../../features/sites/own-domains.md)). Used through the `store-domains` port only. The tunnel, DNS and Access are set up by hand (`deploy/README.md`) and are not this.

Official pages, read 2026-12-21: [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/), [custom hostnames API](https://developers.cloudflare.com/api/resources/custom_hostnames/).

## What we use

| Call | For |
| --- | --- |
| `GET /zones/{zone}/custom_hostnames?hostname=` | finding one by its exact name; no id of theirs is stored |
| `POST /zones/{zone}/custom_hostnames` | adding one, certificate validated over HTTP (the merchant adds nothing for it) |
| `PATCH /zones/{zone}/custom_hostnames/{id}` | asking again for one that is not live yet: Cloudflare finishes its checks only when asked once the merchant's record points here. Sent at each look until it is live |
| `DELETE /zones/{zone}/custom_hostnames/{id}` | removing one, which ends its cost |

- Live means `status` `active` (or being redeployed) and a certificate in use; routed with no certificate yet is "securing", anything else "waiting" (`HostnameState`).
- A hostname Cloudflare refuses (any 4xx that is not a key or a limit) stops the domain (`store_domains_hostname_refused`); which of their codes says what is not documented, so their code is kept for the logs only.
- `moved` means the merchant's CNAME left; Cloudflare deletes it after 7 days.
- The request reaches us with the merchant's hostname as its `Host`.
- The records themselves are read with ordinary DNS (`dns-records.ts`), not through Cloudflare.

## Settings

`STORE_DOMAINS_PROVIDER=cloudflare`, `STORE_DOMAINS_PROVIDER_API_KEY` (a token that may edit SSL and Certificates in the one zone), `STORE_DOMAINS_PROVIDER_ZONE`, `STORE_DOMAINS_TARGET` (the fallback host: what merchants point their CNAME at). All three are required with `STORE_DOMAINS_PROVIDER=cloudflare` (the env schema refuses a start without them). Local and tests use the simulator (`SIMULATIONS_ENABLED` and `STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED`); with neither a provider nor the simulator, own domains are closed.

## Cost

100 hostnames free, then $0.10 a month each until deleted, pending ones included.

## Not confirmed

Their pages do not say whether a tunnel's hostname may be the fallback origin. Try it with one test domain first.
