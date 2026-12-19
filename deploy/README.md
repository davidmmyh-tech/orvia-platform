# Server setup and deploys

The Hostinger VPS behind Cloudflare (SETUP.md step 0.10). Do the setup once, in order. `<domain>` is the custom domain.

## One-time setup

1. **The tunnel.** The server has no open web port: one Cloudflare Tunnel connects out from it, and is the only way in (decided 2026-12-19; it replaced Caddy and the origin certificate). On any machine with `cloudflared`: `cloudflared tunnel login`, then `cloudflared tunnel create orvia`. It prints the tunnel's UUID (`TUNNEL_ID` below) and writes `<UUID>.json`: save that file on the server as `/etc/orvia/tunnel/credentials.json`, owned by user 65532 (the tunnel container's user), mode 600. Whoever holds it can run the tunnel: keep a copy with the other secrets (step 7).
2. **Cloudflare DNS.** Proxied (orange cloud) `CNAME` records for `<domain>` (the landing), `staging`, `api` and `staging-api`, each pointing at `<TUNNEL_ID>.cfargotunnel.com` (`cloudflared tunnel route dns orvia <hostname>` writes one). Which hostname reaches which container, and the paths refused from outside, are in `tunnel/render.sh`: change it there, check it with `pnpm deploy:check`, and it is live after the next `up` of `compose.prod.yml`.
3. **SSH.** Add your key, then in `/etc/ssh/sshd_config` set `PasswordAuthentication no` and `PermitRootLogin no`. Create a sudo user for deploys.
4. **Updates and fail2ban.** `apt install unattended-upgrades fail2ban`, then enable both.
5. **Firewall.** Allow SSH from your IP only and deny every other inbound port, 80 and 443 included: nothing here listens for the web, and no compose service publishes a port. Outbound stays open (the tunnel connects out).
6. **Docker.** Install Docker Engine with the Compose plugin. Then `docker network create orvia-edge`.
7. **Secrets.** Create `/etc/orvia/production/` and `/etc/orvia/staging/` (mode 700, owner root). Fill `api.env`, `landing.env`, `sites.env` and `postgres.env` in each, and `backup.env` in production, from `deploy/env/*.example`. Keep an encrypted copy (SOPS with age) somewhere off the server.
8. **Backups.** Create the R2 bucket and a token scoped to it. Create an age key pair: the public key goes in `backup.env`, the private key goes in your password manager, never on the server.
9. **Cloudflare features.** WAF managed rules on, rate limiting rules for login and sign-up paths, Turnstile on public forms, Cloudflare Access on `admin.<domain>`.
10. **Static apps.** In Cloudflare Pages, create one project each for dashboard and admin (and their staging previews). Build command: `pnpm --filter @orvia/<app> build`; output `apps/<app>/dist`. Set the build variables (read at build time, from `apps/<app>/.env.example`): `VITE_API_URL` for both, and `VITE_WEBSITE_URL` (the landing's address) for the dashboard, or its auth pages' logo leads to `localhost`. The landing is not on Pages: it runs as a container here (docs/features/landing-cms.md).
11. **First admin** (after the first API deploy). Set `SETUP_TOKEN` in that environment's `api.env` and restart `api`. Open `admin.<domain>/setup`, enter the token, and create your admin account. Then empty `SETUP_TOKEN` and restart. Without a token, run `node dist/scripts/staff-create.js --username <name> --name "<display name>"` in the `api` container instead (docs/features/first-time-setup.md).
12. **Landing CMS** (after the first API deploy). Run `node dist/scripts/content-seed.js` once in the `api` container: it stores the repo's landing copy as version 1 of each entry (running it again changes nothing). Until then the landing shows an error page, since it has no published content to read. Set the same `LANDING_REVALIDATE_SECRET` in `api.env` and `landing.env` (docs/features/landing-cms.md).

## Stores

A store answers at `<slug>.<stores domain>` and previews at `preview.<stores domain>` (docs/features/sites/). The stores domain is its own domain, never the brand's. **Staging uses a test domain bought for it** (owner, 2026-12-19). The production stores domain is not bought, and no real merchant's store is published, before the legal questions are answered (docs/legal-questions.md 1.3 and 4.1 to 4.6): until then `STORES_DOMAIN` stays empty in production and the tunnel has no route for it.

For each stores domain (the test domain now):

1. Add the domain to Cloudflare as its own site. Its free certificate covers `*.<stores domain>`, one label deep, which is all a store and the preview host need.
2. DNS: one proxied `CNAME` named `*` pointing at `<TUNNEL_ID>.cfargotunnel.com`. No record for the bare domain: it leads nowhere. (Cloudflare's tunnel pages do not show a wildcard record; check this first, with one store, before anything else.)
3. On the server, where `compose.prod.yml` is run, set `STAGING_STORES_DOMAIN` (or `STORES_DOMAIN` for production) beside `ORVIA_DOMAIN` and `TUNNEL_ID`, and run its `up` again: the tunnel then routes `*.<stores domain>` to that environment's `sites`.
4. In that environment's `sites.env`: `STORES_DOMAIN`. In its `api.env`: `STORES_DOMAIN`, `STORES_PREVIEW_URL=https://preview.<stores domain>`, `SITES_REVALIDATE_URL=http://sites:3000/api/revalidate`, and the same `STOREFRONT_INTERNAL_KEY` in both.
5. In the stores domain's Cloudflare site, Rules → Transform Rules → Modify Response Header: remove `x-middleware-rewrite` from every response. It shows only the path a page has inside the app; removing it is tidiness, not protection.
6. Stores are public only once staff turn the `storefront` flag on in the admin (docs/features/sites/publishing.md).

A preview link holds its token in its address. The tunnel logs request addresses only at `debug`: leave `TUNNEL_LOGLEVEL` at `info`.

## Deploy the API, the landing and the stores

CI builds the three images once per commit (`docker build -f apps/api/Dockerfile .`, `-f apps/landing/Dockerfile` and `-f apps/sites/Dockerfile`) and pushes them with the commit SHA as the tag. A landing copy change needs no deploy: publishing it in the CMS is enough. On the server, from a checkout of `deploy/`:

```bash
export ORVIA_DOMAIN=<domain> TUNNEL_ID=<the tunnel's UUID> STAGING_STORES_DOMAIN=<the test domain>
export API_IMAGE=<registry>/orvia-api:<sha> LANDING_IMAGE=<registry>/orvia-landing:<sha> SITES_IMAGE=<registry>/orvia-sites:<sha>
docker compose -f compose.staging.yml up -d --wait
# check staging, then:
docker compose -f compose.prod.yml up -d --wait
```

`up` runs `migrate` (`prisma migrate deploy`) first; `api` and `worker` start only if it succeeds. The tunnel lives in `compose.prod.yml` and serves staging too, so the very first time production comes up before staging can be reached.

**Rollback:** run the same command with the previous SHA. Migrations must stay backward compatible for one release, so the previous image still works.

## Monthly restore drill

Restore the latest production backup into staging, then check staging works:

```bash
# The backup image (built by compose.prod.yml) joins staging's private network to reach its database.
docker run --rm --network orvia-staging_internal \
  --env-file /etc/orvia/production/backup.env \
  --env-file /etc/orvia/staging/postgres.env \
  -e PGHOST=postgres -e PGUSER=orvia -e PGDATABASE=orvia -e PGPASSWORD="$STAGING_DB_PASSWORD" \
  -v /path/to/age-key.txt:/key.txt:ro \
  orvia-production-backup restore.sh production/<file> /key.txt
```

Bring the age private key to the server only for the drill, and delete it afterwards.

## Restoring a backup

A backup holds rows that were deleted after it was taken. Every restore, the drill included, applies the retention rules again before anyone uses the app (`docs/features/data-retention.md`):

1. Stop `api` and `worker` in that environment (`docker compose -f compose.<env>.yml stop api worker`).
2. Run `restore.sh` as above.
3. Apply the migrations the backup does not have: `docker compose -f compose.<env>.yml run --rm migrate`.
4. See what the rules would remove, then apply them:

   ```bash
   docker compose -f compose.<env>.yml run --rm api node dist/scripts/retention-run.js --dry
   docker compose -f compose.<env>.yml run --rm api node dist/scripts/retention-run.js
   ```

   It prints counts only and exits 1 if it could not finish (retention paused, or a rule failed: the admin's Data retention page says which).
5. Start `api` and `worker`.

What it cannot redo: a deletion a person made at once and that no rule describes (a workspace deleted by its owner, a user with no account of their own). Those come back with the backup; delete them again by hand from the audit trail if a restore to production is ever needed.

In the drill, the purge of accounts whose 14 days have passed sends its "account deleted" emails from staging. Keep staging's email on the simulator, or turn `account_purge_paused` on in staging before step 4.
