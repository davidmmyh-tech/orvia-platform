# Server setup and deploys

The Hostinger VPS behind Cloudflare (SETUP.md step 0.10). Do the setup once, in order. `<domain>` is the custom domain.

## One-time setup

1. **The tunnel.** The server has no open web port: one Cloudflare Tunnel connects out from it, and is the only way in (decided 2026-12-19; it replaced Caddy and the origin certificate). On any machine with `cloudflared`: `cloudflared tunnel login`, then `cloudflared tunnel create orvistra`. It prints the tunnel's UUID (`TUNNEL_ID` below) and writes `<UUID>.json`: save that file on the server as `/etc/orvistra/tunnel/credentials.json`, owned by user 65532 (the tunnel container's user), mode 600. Whoever holds it can run the tunnel: keep a copy with the other secrets (step 7).
2. **Cloudflare DNS.** Proxied (orange cloud) `CNAME` records for `<domain>` (the landing), `app`, `admin`, `api`, `ssh` and, for staging, `staging` and `staging-api`, each pointing at `<TUNNEL_ID>.cfargotunnel.com` (`cloudflared tunnel route dns orvistra <hostname>` writes one). Which hostname reaches which container, and the paths refused from outside, are in `tunnel/render.sh`: change it there, check it with `pnpm deploy:check`, and it is live after the next `up` of `compose.prod.yml`.
3. **SSH.** Add your key, then in `/etc/ssh/sshd_config` set `PasswordAuthentication no` and `PermitRootLogin no`. Create a sudo user for deploys.
4. **Updates and fail2ban.** `apt install unattended-upgrades fail2ban`, then enable both.
5. **Firewall.** Allow SSH from your IP only and deny every other inbound port, 80 and 443 included: nothing here listens for the web, and no compose service publishes a port. Outbound stays open (the tunnel connects out).
6. **Docker.** Install Docker Engine with the Compose plugin. Then `docker network create orvistra-edge`.
7. **Secrets.** Create `/etc/orvistra/production/` and `/etc/orvistra/staging/` (mode 700, owner root). Fill `api.env`, `landing.env`, `sites.env` and `postgres.env` in each, and `backup.env` in production, from `deploy/env/*.example`. Keep an encrypted copy (SOPS with age) somewhere off the server.
8. **Backups.** Create the R2 bucket and a token scoped to it. Create an age key pair: the public key goes in `backup.env`, the private key goes in your password manager, never on the server. The backup holds the database only: customers' files on the `storage-data` volume are not backed up yet (`docs/later-decisions.md`, Backing up customers' files).
9. **Cloudflare features.** WAF managed rules on, rate limiting rules for login and sign-up paths, Turnstile on public forms, Cloudflare Access on `admin.<domain>`.
10. **Dashboard and admin.** Static files in two containers on the server (decided 2026-12-19; they replaced Cloudflare Pages), built by CI like the other images: `app.<domain>` is the dashboard and `admin.<domain>` the admin, routed in `tunnel/render.sh`. Their `VITE_*` values are baked in at build time from the repository variable `ORVISTRA_DOMAIN` (GitHub → Settings → Secrets and variables → Actions → Variables: the brand's domain, for example `example.com`): `VITE_API_URL=https://api.<domain>` and `VITE_WEBSITE_URL=https://<domain>`. A new domain needs a new build (change a file of the app with it). In Cloudflare Zero Trust add a self-hosted Access application for `admin.<domain>`, one policy, your own email only. DNS: proxied `CNAME`s `app` and `admin` to `<TUNNEL_ID>.cfargotunnel.com`. The landing runs as a container as well (docs/features/landing-cms.md).
11. **First admin** (after the first API deploy). Set `SETUP_TOKEN` in that environment's `api.env` and restart `api`. Open `admin.<domain>/setup`, enter the token, and create your admin account. Then empty `SETUP_TOKEN` and restart. Without a token, run `node dist/scripts/staff-create.js --username <name> --name "<display name>"` in the `api` container instead (docs/features/first-time-setup.md).
12. **Landing CMS** (after the first API deploy). Every deploy runs `node dist/scripts/content-seed.js` before the API starts (the `content-seed` service, since 2026-12-24): it stores the repo's landing copy as version 1 of each entry that does not exist yet, so a release that adds an entry (a new legal page) cannot leave the landing with no published content to read; entries that exist are never touched. Set the same `LANDING_REVALIDATE_SECRET` in `api.env` and `landing.env` (docs/features/landing-cms.md).

## Stores

A store answers at `<slug>.<stores domain>` and previews at `preview.<stores domain>` (docs/features/sites/). The stores domain will be its own domain. **Until it is bought, stores may answer under the brand's domain** (owner, 2026-12-22): set `STORES_DOMAIN` to the same value as `ORVISTRA_DOMAIN`, and a store answers at `<slug>.<domain>` beside `app.`, `api.` and `admin.`. The tunnel lists every host of the brand before the stores' wildcard, so each keeps its route, and no store may take one of those labels (`RESERVED_SLUGS` in `slug-rules.ts`, whose spec reads `tunnel/render.sh`: a new host routed there must be reserved too). The brand's own Cloudflare site then needs only the `*` record of step 2; skip step 1. **Staging uses a test domain bought for it** (owner, 2026-12-19). The production stores domain is not bought, and no real merchant's store is published, before the legal questions are answered (docs/legal-questions.md 1.3 and 4.1 to 4.6): until then `STORES_DOMAIN` stays empty in production and the tunnel has no route for it.

For each stores domain (the test domain now):

1. Add the domain to Cloudflare as its own site. Its free certificate covers `*.<stores domain>`, one label deep, which is all a store and the preview host need.
2. DNS: one proxied `CNAME` named `*` pointing at `<TUNNEL_ID>.cfargotunnel.com`. No record for the bare domain: it leads nowhere. (Cloudflare's tunnel pages do not show a wildcard record; check this first, with one store, before anything else.)
3. On the server, where `compose.prod.yml` is run, set `STAGING_STORES_DOMAIN` (or `STORES_DOMAIN` for production) beside `ORVISTRA_DOMAIN` and `TUNNEL_ID`, and run its `up` again: the tunnel then routes `*.<stores domain>` to that environment's `sites`.
4. In that environment's `sites.env`: `STORES_DOMAIN`. In its `api.env`: `STORES_DOMAIN`, `STORES_PREVIEW_URL=https://preview.<stores domain>`, `SITES_REVALIDATE_URL=http://sites:3000/api/revalidate`, and the same `STOREFRONT_INTERNAL_KEY` in both.
5. In the stores domain's Cloudflare site, Rules → Transform Rules → Modify Response Header: remove `x-middleware-rewrite` from every response. It shows only the path a page has inside the app; removing it is tidiness, not protection.
6. Stores are public only once staff turn the `storefront` flag on in the admin (docs/features/sites/publishing.md).
7. The templates' sample stores answer at `demo.<stores domain>` through the stores' wildcard, with no setting (docs/features/sites/demo.md). In `landing.env`, `STORE_DEMO_URL=https://demo.<stores domain>` gives the landing's template cards their link.

### Stores at their own domains

**On the brand's domain** (owner, 2026-12-22, risks understood). While stores answer under `orvistra.com`, merchants' domains are set up in the `orvistra.com` zone too, and they point at `domains.orvistra.com`. That zone stays the Custom Hostnames zone for good, even after stores move to a domain of their own: every merchant's record names it, and moving it would ask each of them to change their DNS. What sharing the brand's domain risks, accepted for now: one store reported for phishing can get the whole `orvistra.com` (landing, dashboard, emails) flagged by a blocklist; moving the stores later changes every `<slug>.orvistra.com` address, and their redirects are not built.

Off until all of this is done (docs/features/sites/own-domains.md). Do it for staging first, with a test domain: Cloudflare's pages do not say whether a tunnel may be the fallback origin (read again 2026-12-22: they ask for a proxied `A`, `AAAA` or `CNAME` record and name no tunnel), so step 6 is also that test. Cloudflare for SaaS works on a Free plan zone: 100 custom hostnames included, then $0.10 a hostname a month (https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/); a payment method may be asked for when it is turned on.

1. In the stores domain's Cloudflare site, add a proxied `CNAME` named `domains` pointing at `<TUNNEL_ID>.cfargotunnel.com`. This is what merchants point at. The stores' wildcard (`*.<stores domain>`) already routes it to `sites`: `https://domains.<stores domain>` should answer the platform's "no store here" page. Check that before going on.
2. SSL/TLS → Custom Hostnames: turn it on (Enable Cloudflare for SaaS), and set the fallback origin to `domains.<stores domain>`. Wait until it says active.
3. My Profile → API Tokens → Create Token → Custom token: permission Zone → SSL and Certificates → Edit, zone resources: Include → Specific zone → the stores domain. Nothing else. The zone's id is on the zone's Overview page (API, right column).
4. In that environment's `api.env`: `STORE_DOMAINS_PROVIDER=cloudflare`, `STORE_DOMAINS_PROVIDER_API_KEY`, `STORE_DOMAINS_PROVIDER_ZONE` (the zone's id), `STORE_DOMAINS_TARGET=domains.<stores domain>`.
5. In `/etc/orvistra/deploy.env`: `OWN_DOMAINS_FOR=staging` or `production` (add the line: `deploy/env/deploy.env.example` does not list it yet). Any hostname the tunnel does not list then goes to that environment's `sites`; only one can have them.
6. Turn the `own_domains` flag on, connect a test domain (a second domain you own, kept on any DNS host), and check that the store opens there with a valid certificate and that its other address leads to it. Add its TXT record first and its CNAME a few minutes later: the API asks Cloudflare to check a pending hostname again at each look, and this proves it.
   - Stuck on "securing": Custom Hostnames shows the hostname's two statuses. `status` pending: the CNAME does not reach `domains.<stores domain>` yet. Certificate pending: Cloudflare could not fetch its HTTP check through the fallback origin.
   - Active, but the page is Cloudflare's error 1016 or 530, or the tunnel's 404: the fallback origin through the tunnel does not work, or `OWN_DOMAINS_FOR` is not set where the tunnel runs. Then the fallback origin must be something else (a Worker in front of the tunnel), and this is decided before going on.

A preview link holds its token in its address. The tunnel logs request addresses only at `debug`: leave `TUNNEL_LOGLEVEL` at `info`.

## Deploy the API, the landing and the stores

GitHub Actions does it (decided 2026-12-19; `.github/workflows/`). On every pull request and every push to `main`, `ci.yml` runs the checks: lint, types, unit tests, the committed API spec against the code, and the tunnel's routes. On `main` it also pushes the five images (api, landing, sites, dashboard, admin) to the registry under the commit SHA, and when every check passed it deploys that commit to production (`deploy.yml`). Only what changed is built and restarted: an image is built when the paths its Dockerfile copies changed, and otherwise the image the app already had gets the new commit's tag; the server names each service by its image's content, so a service whose image and settings are as they were keeps running through the deploy. A new base image alone rebuilds nothing: change the Dockerfile to take one. A landing copy change needs no deploy: publishing it in the CMS is enough.

A deploy is one command on the server, `orvistra-deploy <sha>` (`deploy/deploy.sh`): it takes that commit's `deploy/` folder, pulls the five images and runs `docker compose -f compose.prod.yml up`. `up` runs `migrate` (`prisma migrate deploy`) first; `api` and `worker` start only if it succeeds, and the deploy fails unless every service comes up healthy. Nothing rolls back by itself.

**Rollback:** in GitHub, Actions → Deploy → Run workflow, with the SHA of an older commit CI built on `main`. Migrations must stay backward compatible for one release, so the previous image still works.

**Before launch:** production follows every push to `main` only while there are no real users. To deploy by hand only, remove the `deploy` job from `ci.yml`; the Deploy workflow stays as the button.

**Staging** is not deployed by CI yet (production only, owner 2026-12-19). By hand, from `/opt/orvistra/release` on the server, with the variables of `/etc/orvistra/deploy.env` and the three `*_IMAGE` names exported: `docker compose -f compose.staging.yml up -d --wait`. The tunnel lives in `compose.prod.yml` and serves staging too. Staging has the API, the worker, the landing and the stores only: no dashboard or admin container, and no route for one in `tunnel/render.sh`.

### Deploys from GitHub: one-time setup

GitHub reaches the server by SSH through the tunnel (`ssh.<domain>`, in `tunnel/render.sh`), never through an open port. Three locks: Cloudflare Access lets only one service token reach the hostname, the SSH key behind it may run `orvistra-deploy` and nothing else, and that script takes a commit SHA and nothing else. The server keeps no GitHub credential: each deploy brings a token that reads the images and ends with the job.

On the server:

1. **The script and its settings.** Copy `deploy/deploy.sh` to the server and install it: `install -o root -g root -m 755 deploy.sh /usr/local/sbin/orvistra-deploy`. Fill `/etc/orvistra/deploy.env` from `deploy/env/deploy.env.example`. The installed script is not replaced by a deploy: after changing `deploy.sh`, install it again.
2. **The deploy user.** `adduser --disabled-password --gecos "" deploy`. It is in no group and may run one command as root, in `/etc/sudoers.d/orvistra-deploy` (edit with `visudo -f`):

   ```
   deploy ALL=(root) NOPASSWD: /usr/local/sbin/orvistra-deploy
   ```

3. **Its key.** On your own machine: `ssh-keygen -t ed25519 -N "" -C github-deploy -f orvistra-deploy-key`. Put the public half in `/home/deploy/.ssh/authorized_keys` (folder 700, file 600, owner `deploy`) as one line, with the command it is limited to in front:

   ```
   restrict,command="sudo /usr/local/sbin/orvistra-deploy \"$SSH_ORIGINAL_COMMAND\"" ssh-ed25519 AAAA... github-deploy
   ```

4. **Firewall.** The tunnel's container reaches the server's SSH from Docker's own networks. Allow those and nothing wider: `ufw allow from 172.16.0.0/12 to any port 22 proto tcp`. Add the same range to fail2ban's `ignoreip`, or one bad attempt through the tunnel bans every deploy.

In Cloudflare (Zero Trust), **before** the DNS record exists:

5. **The service token.** Access → Service credentials → Service Tokens → create one. Keep its Client ID and Client Secret: the secret is shown once.
6. **The application.** Access → Applications → Add → Self-hosted, for `ssh.<domain>`, with one policy: action **Service Auth**, include that service token. No other policy, so no person and no other token gets through.
7. **DNS.** `cloudflared tunnel route dns orvistra ssh.<domain>`.

In GitHub (the repository's Settings → Secrets and variables → Actions → secrets):

| Secret | Value |
| --- | --- |
| `DEPLOY_SSH_HOST` | `ssh.<domain>` |
| `DEPLOY_SSH_KEY` | The private half of the key from step 3 (the whole file). Delete your copy afterwards |
| `DEPLOY_SSH_HOST_KEY` | The server's own key, so the deploy talks to no other machine: the output of `cat /etc/ssh/ssh_host_ed25519_key.pub` on the server |
| `DEPLOY_ACCESS_CLIENT_ID` | The service token's Client ID |
| `DEPLOY_ACCESS_CLIENT_SECRET` | The service token's Client Secret |

**The first deploy is by hand**, since the SSH route exists only once the tunnel runs. Push to `main` and let CI build the images (its deploy job fails this once). On the server, with a GitHub personal token that can read packages (delete it afterwards) and the repository's `deploy/` folder copied beside you:

```bash
{ echo <token>; tar -czf - deploy; } | sudo orvistra-deploy <the commit's full sha>
```

Then start the Deploy workflow for the same commit: it should answer that production runs it.

**When a deploy fails:** the job's log shows what `up` printed and each service's state; the same is in `/var/log/orvistra-deploy.log` on the server. A service's own log never leaves the server: `docker compose -f compose.prod.yml logs <service>` in `/opt/orvistra/release`. A deploy may replace the tunnel it came through (a new tunnel version, a changed route); it then finishes on its own and the job connects again to read how it ended.

## Monthly restore drill

Restore the latest production backup into staging, then check staging works:

```bash
# The backup image (built by compose.prod.yml) joins staging's private network to reach its database.
docker run --rm --network orvistra-staging_internal \
  --env-file /etc/orvistra/production/backup.env \
  --env-file /etc/orvistra/staging/postgres.env \
  -e PGHOST=postgres -e PGUSER=orvia -e PGDATABASE=orvia -e PGPASSWORD="$STAGING_DB_PASSWORD" \
  -v /path/to/age-key.txt:/key.txt:ro \
  orvistra-production-backup restore.sh production/<file> /key.txt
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
