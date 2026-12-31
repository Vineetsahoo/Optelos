#!/usr/bin/env bash
# Checks a deployed Optelos: the page and its security header, the API's readiness, and that data needs a sign-in.
# Usage: smoke.sh BASE_URL [COMMIT]   COMMIT: wait until the API reports it is running this commit.
set -u
base=${1%/} commit=${2:-}
tries=${SMOKE_TRIES:-40} wait=${SMOKE_WAIT:-15}
headers=$(mktemp) body=$(mktemp)
trap 'rm -f "$headers" "$body"' EXIT

get() { status=$(curl -sS --max-time 60 -D "$headers" -o "$body" -w '%{http_code}' "$base$1") || status=000; }

problem() {
  get /
  [ "$status" = 200 ] && grep -q 'id="root"' "$body" || { echo "page: / answered $status without the app"; return; }
  grep -qi "^content-security-policy: default-src 'self'" "$headers" || { echo "page: the Content-Security-Policy header is missing or changed"; return; }
  get /ready
  [ "$status" = 200 ] || { echo "API not ready: /ready answered $status $(head -c 200 "$body")"; return; }
  if [ -n "$commit" ]; then
    get /health
    grep -q "\"commit\":\"$commit\"" "$body" || { echo "API commit: not yet running $commit"; return; }
  fi
  get /api/resources
  [ "$status" = 401 ] || { echo "API: a signed-out request for data answered $status, not 401"; return; }
}

# A deployment takes minutes and the free host sleeps, so retry before calling it broken
for ((i = 1; i <= tries; i++)); do
  found=$(problem)
  [ -z "$found" ] && { echo "ok: $base"; exit 0; }
  echo "try $i/$tries: $found"
  [ "$i" -lt "$tries" ] && sleep "$wait"
done
echo "::error::$found"
exit 1
