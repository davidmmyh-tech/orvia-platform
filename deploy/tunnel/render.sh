#!/bin/sh
# The server's one way in (deploy/README.md): which public hostname leads to which container,
# and the paths that are never served from outside. Prints the tunnel's config file; the
# `tunnel-config` service in compose.prod.yml runs it at every `up`, so a change here is live
# after the next deploy. The first rule that matches a request wins.
#
#   TUNNEL_ID              the tunnel's UUID (cloudflared tunnel create)
#   ORVISTRA_DOMAIN           the brand's domain: the landing, api., app. (dashboard) and admin.<domain>
#   STORES_DOMAIN          production stores answer at <slug>.<this>. Empty: no route (not bought yet)
#   STAGING_STORES_DOMAIN  staging stores answer at <slug>.<this>: a test domain. Empty: no route
#   OWN_DOMAINS_FOR        which environment's stores may be at their merchants' own domains:
#                          production, staging, or empty for none (docs/features/sites/own-domains.md)
#
# Nothing listens on the server's own ports, so these routes are all that reaches a container,
# and the last of them all that reaches the server's own SSH from outside your IP.
set -eu

: "${TUNNEL_ID:?Set TUNNEL_ID to the tunnel's UUID}"
: "${ORVISTRA_DOMAIN:?Set ORVISTRA_DOMAIN, for example example.com}"
STORES_DOMAIN="${STORES_DOMAIN:-}"
STAGING_STORES_DOMAIN="${STAGING_STORES_DOMAIN:-}"
OWN_DOMAINS_FOR="${OWN_DOMAINS_FOR:-}"
case "$OWN_DOMAINS_FOR" in
  ""|production|staging) ;;
  *) echo "render.sh: OWN_DOMAINS_FOR is production, staging or empty" >&2; exit 1 ;;
esac

# A domain is letters, digits, dots and hyphens: anything else would write a broken file.
for domain in "$ORVISTRA_DOMAIN" "$STORES_DOMAIN" "$STAGING_STORES_DOMAIN"; do
  case "$domain" in
    *[!a-z0-9.-]*) echo "render.sh: not a domain: $domain" >&2; exit 1 ;;
  esac
done
case "$TUNNEL_ID" in
  *[!a-f0-9-]*) echo "render.sh: TUNNEL_ID is not a UUID" >&2; exit 1 ;;
esac

# route <hostname> <service> [<path pattern refused from outside>]
route() {
  if [ -n "${3:-}" ]; then
    printf '  - hostname: "%s"\n    path: %s\n    service: http_status:404\n' "$1" "$3"
  fi
  printf '  - hostname: "%s"\n    service: %s\n' "$1" "$2"
}

# Only the sites app calls /v1/storefront, and only the API and the worker call /api/revalidate,
# on the internal network (docs/features/sites/request-path.md, docs/features/landing-cms.md).
# Each is guarded by its own key as well: these rules are the second lock, not the only one.
STOREFRONT='^/v1/storefront'
REVALIDATE='^/api/revalidate'

printf 'tunnel: %s\n' "$TUNNEL_ID"
printf 'credentials-file: /etc/cloudflared/credentials.json\n'
printf 'ingress:\n'
route "api.$ORVISTRA_DOMAIN" http://api-production:4000 "$STOREFRONT"
route "app.$ORVISTRA_DOMAIN" http://dashboard-production:8080
route "admin.$ORVISTRA_DOMAIN" http://admin-production:8080
route "staging-api.$ORVISTRA_DOMAIN" http://api-staging:4000 "$STOREFRONT"
route "$ORVISTRA_DOMAIN" http://landing-production:3000 "$REVALIDATE"
route "staging.$ORVISTRA_DOMAIN" http://landing-staging:3000 "$REVALIDATE"
# How a deploy reaches the server (deploy/README.md, Deploys from GitHub): SSH to the host itself,
# which the `tunnel` service names host.docker.internal. Cloudflare Access must guard this hostname
# before its DNS record exists; without the record nothing reaches this rule.
route "ssh.$ORVISTRA_DOMAIN" ssh://host.docker.internal:22
# Every store, and the preview host, is one label under the stores domain. The bare domain has no route.
# After every host above: until stores have a domain of their own they may answer under the brand's
# (STORES_DOMAIN = ORVISTRA_DOMAIN, deploy/README.md), and a rule matches in order, so api., app.,
# admin., ssh. and the rest keep theirs. No store may take one of those labels (RESERVED_SLUGS).
if [ -n "$STORES_DOMAIN" ]; then
  route "*.$STORES_DOMAIN" http://sites-production:3000 "$REVALIDATE"
fi
if [ -n "$STAGING_STORES_DOMAIN" ]; then
  route "*.$STAGING_STORES_DOMAIN" http://sites-staging:3000 "$REVALIDATE"
fi
# Any other hostname that leads to the tunnel is a merchant's own domain, let in one by one by the
# service that routes them; which store it is, or none, is the sites app's to say. The same path
# is refused there as on every store's host. With none offered, nothing else has a route.
if [ -n "$OWN_DOMAINS_FOR" ]; then
  printf '  - path: %s\n    service: http_status:404\n' "$REVALIDATE"
  printf '  - service: http://sites-%s:3000\n' "$OWN_DOMAINS_FOR"
else
  printf '  - service: http_status:404\n'
fi
