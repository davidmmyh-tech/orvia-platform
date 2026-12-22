#!/bin/sh
# Checks the tunnel's routes (render.sh) with the tunnel program's own validator: the file is
# valid, and each address below matches the rule it should. Needs Docker, no credentials and no
# network beyond the image. Run from the repo root after changing render.sh: pnpm deploy:check
set -eu

here="$(cd "$(dirname "$0")" && pwd)"
# The same version as the `tunnel` service in compose.prod.yml.
image="cloudflare/cloudflared:2026.12.2"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
# mktemp makes the folder private to this user; the tunnel image runs as another one (65532) and must read it.
chmod 755 "$out"

TUNNEL_ID=00000000-0000-4000-8000-000000000001 ORVISTRA_DOMAIN=example.com \
  STORES_DOMAIN=stores.example STAGING_STORES_DOMAIN=stores-test.example \
  sh "$here/render.sh" > "$out/config.yml"
chmod 644 "$out/config.yml"

# On Windows (Git Bash) Docker needs the folder's Windows path, and the container's paths left alone.
mount="$out"
if command -v cygpath > /dev/null 2>&1; then mount="$(cygpath -m "$out")"; fi
export MSYS_NO_PATHCONV=1
ingress() { docker run --rm -v "$mount:/cfg:ro" "$image" tunnel --config /cfg/config.yml ingress "$@" 2>&1; }

ingress validate | grep -qx "OK" || { echo "The rendered config is not valid:"; ingress validate; exit 1; }

failed=0
# expect <url> <text the matched rule must hold>
expect() {
  matched="$(ingress rule "$1" | tr '\n\t' '  ')"
  case "$matched" in
    *"$2"*) echo "ok    $1" ;;
    *) echo "WRONG $1: wanted '$2', got: $matched"; failed=1 ;;
  esac
}

refused="service: http_status:404"
expect https://api.example.com/v1/auth/login "service: http://api-production:4000"
expect https://api.example.com/v1/storefront/stores/by-slug/test-store-1 "path: ^/v1/storefront  $refused"
expect https://staging-api.example.com/health "service: http://api-staging:4000"
expect https://staging-api.example.com/v1/storefront/store "path: ^/v1/storefront  $refused"
expect https://app.example.com/settings "service: http://dashboard-production:8080"
expect https://admin.example.com/ "service: http://admin-production:8080"
expect https://example.com/ar "service: http://landing-production:3000"
expect https://example.com/api/revalidate "path: ^/api/revalidate  $refused"
expect https://staging.example.com/ "service: http://landing-staging:3000"
expect https://staging.example.com/api/revalidate "path: ^/api/revalidate  $refused"
expect https://test-store-1.stores.example/report "service: http://sites-production:3000"
expect https://preview.stores.example/t/not-a-real-token "service: http://sites-production:3000"
expect https://test-store-1.stores.example/api/revalidate "path: ^/api/revalidate  $refused"
expect https://test-store-1.stores-test.example/ "service: http://sites-staging:3000"
expect https://test-store-1.stores-test.example/api/revalidate "path: ^/api/revalidate  $refused"
# A deploy's SSH goes to the server itself, not to a container.
expect https://ssh.example.com/ "service: ssh://host.docker.internal:22"
# The bare stores domain and a hostname nobody listed lead nowhere.
expect https://stores.example/ "Matched rule #15  $refused"
expect https://other.example.org/ "Matched rule #15  $refused"

# With no stores domain yet, there is no stores route at all.
TUNNEL_ID=00000000-0000-4000-8000-000000000001 ORVISTRA_DOMAIN=example.com sh "$here/render.sh" > "$out/config.yml"
chmod 644 "$out/config.yml"
ingress validate | grep -qx "OK" || { echo "Not valid without a stores domain"; failed=1; }
expect https://test-store-1.stores.example/ "Matched rule #11  $refused"

# With own domains, a hostname nobody listed is a merchant's: the sites app says whose. What is listed keeps its route.
TUNNEL_ID=00000000-0000-4000-8000-000000000001 ORVISTRA_DOMAIN=example.com STORES_DOMAIN=stores.example OWN_DOMAINS_FOR=production \
  sh "$here/render.sh" > "$out/config.yml"
chmod 644 "$out/config.yml"
ingress validate | grep -qx "OK" || { echo "Not valid with own domains:"; ingress validate; failed=1; }
expect https://www.example.org/products "service: http://sites-production:3000"
expect https://www.example.org/api/revalidate "path: ^/api/revalidate  $refused"
expect https://api.example.com/v1/storefront/store "path: ^/v1/storefront  $refused"
expect https://test-store-1.stores.example/ "service: http://sites-production:3000"
expect https://ssh.example.com/ "service: ssh://host.docker.internal:22"

# Until stores have a domain of their own they answer under the brand's: every host of the brand keeps its route.
TUNNEL_ID=00000000-0000-4000-8000-000000000001 ORVISTRA_DOMAIN=example.com STORES_DOMAIN=example.com \
  sh "$here/render.sh" > "$out/config.yml"
chmod 644 "$out/config.yml"
ingress validate | grep -qx "OK" || { echo "Not valid with stores under the brand's domain:"; ingress validate; failed=1; }
expect https://api.example.com/v1/auth/login "service: http://api-production:4000"
expect https://app.example.com/ "service: http://dashboard-production:8080"
expect https://admin.example.com/ "service: http://admin-production:8080"
expect https://staging.example.com/ "service: http://landing-staging:3000"
expect https://ssh.example.com/ "service: ssh://host.docker.internal:22"
expect https://example.com/ "service: http://landing-production:3000"
expect https://test-store-1.example.com/ "service: http://sites-production:3000"
expect https://preview.example.com/t/not-a-real-token "service: http://sites-production:3000"
expect https://test-store-1.example.com/api/revalidate "path: ^/api/revalidate  $refused"

# A value that is not a domain is refused before it reaches the file.
if TUNNEL_ID=00000000-0000-4000-8000-000000000001 ORVISTRA_DOMAIN='example.com" x' sh "$here/render.sh" > /dev/null 2>&1; then
  echo "WRONG a broken domain was accepted"; failed=1
else
  echo "ok    a broken domain is refused"
fi

exit "$failed"
