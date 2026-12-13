# Server setup and deploys

The Hostinger VPS behind Cloudflare (SETUP.md step 0.10). Do the setup once, in order. `<domain>` is the custom domain.

## One-time setup

1. **Cloudflare DNS.** Proxied (orange cloud) records for `<domain>` (the landing), `staging`, `api` and `staging-api` pointing at the VPS. SSL/TLS mode: **Full (strict)**.
2. **Origin certificate.** Cloudflare → SSL/TLS → Origin Server → create a certificate for `*.<domain>` and `<domain>`. Save it on the server as `/etc/orvia/certs/origin.pem` and `origin-key.pem` (root-only).
3. **SSH.** Add your key, then in `/etc/ssh/sshd_config` set `PasswordAuthentication no` and `PermitRootLogin no`. Create a sudo user for deploys.
4. **Updates and fail2ban.** `apt install unattended-upgrades fail2ban`, then enable both.
5. **Firewall.** Allow SSH from your IP only, and ports 80 and 443 from the Cloudflare ranges only (the same list as in `Caddyfile`). Deny everything else. Docker bypasses `ufw` for published ports, so filter in the `DOCKER-USER` chain or the Hostinger firewall as well.
6. **Docker.** Install Docker Engine with the Compose plugin. Then `docker network create orvia-edge`.
7. **Secrets.** Create `/etc/orvia/production/` and `/etc/orvia/staging/` (mode 700, owner root). Fill `api.env`, `landing.env` and `postgres.env` in each, and `backup.env` in production, from `deploy/env/*.example`. Keep an encrypted copy (SOPS with age) somewhere off the server.
8. **Backups.** Create the R2 bucket and a token scoped to it. Create an age key pair: the public key goes in `backup.env`, the private key goes in your password manager, never on the server.
9. **Cloudflare features.** WAF managed rules on, rate limiting rules for login and sign-up paths, Turnstile on public forms, Cloudflare Access on `admin.<domain>`.
10. **Static apps.** In Cloudflare Pages, create one project each for dashboard and admin (and their staging previews). Build command: `pnpm --filter @orvia/<app> build`; output `apps/<app>/dist`. Set the build variables (read at build time, from `apps/<app>/.env.example`): `VITE_API_URL` for both, and `VITE_WEBSITE_URL` (the landing's address) for the dashboard, or its auth pages' logo leads to `localhost`. The landing is not on Pages: it runs as a container here (docs/features/landing-cms.md).
11. **First admin** (after the first API deploy). Set `SETUP_TOKEN` in that environment's `api.env` and restart `api`. Open `admin.<domain>/setup`, enter the token, and create your admin account. Then empty `SETUP_TOKEN` and restart. Without a token, run `node dist/scripts/staff-create.js --username <name> --name "<display name>"` in the `api` container instead (docs/features/first-time-setup.md).
12. **Landing CMS** (after the first API deploy). Run `node dist/scripts/content-seed.js` once in the `api` container: it stores the repo's landing copy as version 1 of each entry (running it again changes nothing). Until then the landing shows an error page, since it has no published content to read. Set the same `LANDING_REVALIDATE_SECRET` in `api.env` and `landing.env` (docs/features/landing-cms.md).

## Deploy the API and the landing

CI builds both images once per commit (`docker build -f apps/api/Dockerfile .` and `docker build -f apps/landing/Dockerfile .`) and pushes them with the commit SHA as the tag. A landing copy change needs no deploy: publishing it in the CMS is enough. On the server, from a checkout of `deploy/`:

```bash
export ORVIA_DOMAIN=<domain>
API_IMAGE=<registry>/orvia-api:<sha> LANDING_IMAGE=<registry>/orvia-landing:<sha> docker compose -f compose.staging.yml up -d --wait
# check staging, then:
API_IMAGE=<registry>/orvia-api:<sha> LANDING_IMAGE=<registry>/orvia-landing:<sha> docker compose -f compose.prod.yml up -d --wait
```

`up` runs `migrate` (`prisma migrate deploy`) first; `api` and `worker` start only if it succeeds.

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
