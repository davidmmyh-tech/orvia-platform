#!/bin/sh
# What a deploy from GitHub runs on the server (deploy/README.md, Deploys from GitHub). Installed
# once as /usr/local/sbin/orvistra-deploy, owned by root: it is the one command the deploy key may run.
# A change to this file reaches the server only when it is installed again by hand.
#
#   orvistra-deploy <commit sha>
#
# On its input: one line with a token that may read the images, then this commit's deploy/ folder
# as a gzipped tar. It puts that folder at /opt/orvistra/release, pulls the commit's five images and
# brings production up (compose.prod.yml), migrations first. Only a service whose image or settings
# changed restarts: an app the commit did not touch keeps running. Running it again with the same
# commit changes nothing and answers whether production is healthy.
#
# Its settings are in /etc/orvistra/deploy.env (deploy/env/deploy.env.example).
set -eu
umask 077

RELEASE=/opt/orvistra/release
LOG=/var/log/orvistra-deploy.log

fail() { echo "orvistra-deploy: $1" >&2; exit 1; }

sha="${1:-}"
case "$sha" in
  "" | *[!0-9a-f]*) fail "give one commit's full sha" ;;
esac
[ "${#sha}" -eq 40 ] || fail "give one commit's full sha"

[ -r /etc/orvistra/deploy.env ] || fail "/etc/orvistra/deploy.env is missing"
# shellcheck disable=SC1091
. /etc/orvistra/deploy.env
: "${IMAGE_REGISTRY:?Set IMAGE_REGISTRY in /etc/orvistra/deploy.env}"
: "${ORVISTRA_DOMAIN:?Set ORVISTRA_DOMAIN in /etc/orvistra/deploy.env}"
: "${TUNNEL_ID:?Set TUNNEL_ID in /etc/orvistra/deploy.env}"
export ORVISTRA_DOMAIN TUNNEL_ID
export STORES_DOMAIN="${STORES_DOMAIN:-}" STAGING_STORES_DOMAIN="${STAGING_STORES_DOMAIN:-}" OWN_DOMAINS_FOR="${OWN_DOMAINS_FOR:-}"
export API_IMAGE="$IMAGE_REGISTRY/orvistra-api:$sha"
export LANDING_IMAGE="$IMAGE_REGISTRY/orvistra-landing:$sha"
export SITES_IMAGE="$IMAGE_REGISTRY/orvistra-sites:$sha"
export DASHBOARD_IMAGE="$IMAGE_REGISTRY/orvistra-dashboard:$sha"
export ADMIN_IMAGE="$IMAGE_REGISTRY/orvistra-admin:$sha"

# The registry's host is the part before the first slash.
registry="${IMAGE_REGISTRY%%/*}"

mkdir -p "$(dirname "$RELEASE")"
incoming="$(mktemp -d "$(dirname "$RELEASE")/incoming.XXXXXX")"
# The registry login lives in a folder of its own and goes with it: the server keeps no token.
DOCKER_CONFIG="$(mktemp -d)"
export DOCKER_CONFIG
trap 'rm -rf "$incoming" "$DOCKER_CONFIG"' EXIT
# A connection lost before production is touched ends the deploy here, and the folders go with it.
trap 'exit 1' HUP INT TERM PIPE

IFS= read -r token || true
[ -n "$token" ] || fail "no token on the input"
tar -xzf - -C "$incoming" --no-same-owner --no-same-permissions || fail "the input is not the deploy folder"
[ -f "$incoming/deploy/compose.prod.yml" ] || fail "the input holds no deploy/compose.prod.yml"

# One deploy at a time: a second one waits here for the first to finish.
exec 9> /run/lock/orvistra-deploy.lock
flock 9

rm -rf "$RELEASE"
mv "$incoming/deploy" "$RELEASE"
cd "$RELEASE"
# The tunnel restarts when its routes' file changes (compose.prod.yml, ORVISTRA_ROUTES).
TUNNEL_ROUTES_SUM="$(cksum < tunnel/render.sh | cut -d' ' -f1)"
export TUNNEL_ROUTES_SUM

echo "Pulling the images of $sha"
printf '%s' "$token" | docker login "$registry" --username deploy --password-stdin > /dev/null
docker compose -f compose.prod.yml pull --quiet api landing sites dashboard admin
docker logout "$registry" > /dev/null

# Each service is named by what its image holds, not by the commit's tag. CI gives a commit that
# did not change an app the image that app already had (.github/workflows/ci.yml): the same
# content under a new tag, so the name here stays as it was and that service is left running.
pinned() {
  docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$1" | grep -m 1 "^${1%:*}@" \
    || fail "no content id for $1"
}
API_IMAGE="$(pinned "$API_IMAGE")"
LANDING_IMAGE="$(pinned "$LANDING_IMAGE")"
SITES_IMAGE="$(pinned "$SITES_IMAGE")"
DASHBOARD_IMAGE="$(pinned "$DASHBOARD_IMAGE")"
ADMIN_IMAGE="$(pinned "$ADMIN_IMAGE")"
export API_IMAGE LANDING_IMAGE SITES_IMAGE DASHBOARD_IMAGE ADMIN_IMAGE

# The connection this runs over comes through the tunnel, which this very step may replace. So the
# step runs apart from the connection and writes to a file: a dropped connection does not stop it,
# and the caller connects again to learn how it ended.
echo "Bringing production up"
trap '' HUP PIPE
: > "$LOG"
setsid --wait docker compose -f compose.prod.yml up --detach --wait --build --remove-orphans > "$LOG" 2>&1 < /dev/null &
up=$!
tail -n +1 -f --pid="$up" "$LOG" 2> /dev/null || true
status=0
wait "$up" || status=$?

docker compose -f compose.prod.yml ps --all --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}' || true
if [ "$status" -ne 0 ]; then
  fail "production did not come up healthy on $sha (the output is in $LOG; each service's own log: docker compose logs <service>)"
fi

# Images nothing runs and that are over a week old. A rollback past them pulls its images again.
docker image prune --all --force --filter until=168h > /dev/null || true
echo "Production runs $sha"
