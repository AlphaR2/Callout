#!/bin/bash
# R418 · Deploy EarnDuel as one open site (no sign-in for Paper or the paper venue): the console, the guests' pages and the API
# on one Vercel project and one domain. Anyone can host; a room's own host token protects it; limits and signed venue events keep it
# from being abused (docs/DEPLOY.md). Secrets come from the Keychain over stdin, never a file or a command line.
#   scripts/deploy_open.sh            deploy to production on your project
#   scripts/deploy_open.sh --env      also (re)sync the server values to production first
# Your account: ED_VERCEL_SCOPE (team slug), ED_VERCEL_PROJECT (default earnduel), ED_PASS_ORIGIN (the public address, e.g. https://earnduel.superteam.ng).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
[ "${_ED_IN_VAULT:-}" = 1 ] || exec env _ED_IN_VAULT=1 "$ROOT/scripts/secrets.sh" run -- "$0" "$@"
[ -n "${VERCEL_TOKEN:-}" ] || { echo "VERCEL_TOKEN is not set: scripts/secrets.sh set VERCEL_TOKEN" >&2; exit 1; }
export VERCEL_TELEMETRY_DISABLED=1
SCOPE="${ED_VERCEL_SCOPE:?set ED_VERCEL_SCOPE to your Vercel team slug}"; PROJECT="${ED_VERCEL_PROJECT:-earnduel}"; ORIGIN="${ED_PASS_ORIGIN:?set ED_PASS_ORIGIN, e.g. https://earnduel.superteam.ng}"
MANAGED="DATABASE_URL UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN"
case "$ORIGIN" in https://*) ;; *) echo "ED_PASS_ORIGIN must be an https address" >&2; exit 1 ;; esac
"$ROOT/scripts/ci.sh"
[ -f .vercel/project.json ] || vercel link --yes --project "$PROJECT" --scope "$SCOPE" >/dev/null
setenv() { vercel env rm "$1" production --yes --scope "$SCOPE" >/dev/null 2>&1 || true; printf '%s' "$2" | vercel env add "$1" production --scope "$SCOPE" >/dev/null && echo "env: $1 → production"; }
if [ "${1:-}" = "--env" ]; then
  while IFS=$'\t' read -r n _ _ w _; do
    [ "$w" = server ] || continue; v="${!n:-}"; [ -n "$v" ] || continue
    case " $MANAGED " in *" $n "*) continue ;; esac
    setenv "$n" "$v"
  done < <(grep -v '^#' scripts/secrets.manifest | grep -v '^[[:space:]]*$')
  setenv ED_OPEN_ROOMS 1                 # anyone may host Paper and paper-venue rooms
  setenv ED_INVITE_ORIGIN "$ORIGIN"      # pass links in emails open on the public address
fi
out=$(vercel deploy --prod --yes --scope "$SCOPE" 2>&1)
printf '%s' "$out" | grep -q '"readyState": "READY"' || { printf '%s\n' "$out" | tail -20; echo "deploy failed" >&2; exit 1; }
# a public site: no Vercel sign-in in front of it
vercel project protection disable "$PROJECT" --sso --scope "$SCOPE" >/dev/null 2>&1 || echo "note: turn off Deployment Protection for the project in Vercel (Settings → Deployment Protection)"
echo "deployed. Add the domain once: vercel domains add ${ORIGIN#https://} --scope $SCOPE (then the DNS record Vercel shows)."
code=$(curl -s -o /dev/null -w '%{http_code}' "$ORIGIN/v1/health" || true); echo "health at $ORIGIN: $code"
