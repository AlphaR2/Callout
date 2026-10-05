#!/bin/bash
# Deploy to Vercel. Secrets come from the Keychain (scripts/secrets.sh) and go to Vercel's encrypted env vars over stdin;
# none is ever written to a file, printed, or passed as a command-line argument (the CLI reads VERCEL_TOKEN from the env).
#   scripts/deploy.sh            preview deploy (protected by Vercel Authentication: only the team can open it)
#   scripts/deploy.sh --env      also (re)sync the server secrets to the preview environment first
# Which Vercel account: ED_VERCEL_SCOPE (team slug) and ED_VERCEL_PROJECT (console project); the defaults are the
# founder's team and project, so a teammate sets both once in their shell to deploy to their own account.
# Production waits for GATE 7 (R244): this script never deploys to production.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
[ "${_ED_IN_VAULT:-}" = 1 ] || exec env _ED_IN_VAULT=1 "$ROOT/scripts/secrets.sh" run -- "$0" "$@"
[ -n "${VERCEL_TOKEN:-}" ] || { echo "VERCEL_TOKEN is not set: scripts/secrets.sh set VERCEL_TOKEN" >&2; exit 1; }
export VERCEL_TELEMETRY_DISABLED=1
SCOPE="${ED_VERCEL_SCOPE:-nzubes-projects-672f23de}"; PROJECT="${ED_VERCEL_PROJECT:-earnduel}"
MANAGED="DATABASE_URL UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN"

"$ROOT/scripts/ci.sh"
[ -f .vercel/project.json ] || vercel link --yes --project "$PROJECT" --scope "$SCOPE" >/dev/null

if [ "${1:-}" = "--env" ]; then
  # server-side values only (WHERE = server in the manifest); public and ci values never go to the runtime
  while IFS=$'\t' read -r n _ _ w _; do
    [ "$w" = server ] || continue; v="${!n:-}"; [ -n "$v" ] || continue
    # the Neon and Upstash integrations own these on Vercel; never overwrite what an integration manages
    case " $MANAGED " in *" $n "*) continue ;; esac
    vercel env rm "$n" preview --yes --scope "$SCOPE" >/dev/null 2>&1 || true
    printf '%s' "$v" | vercel env add "$n" preview --scope "$SCOPE" >/dev/null && echo "env: $n → preview"
  done < <(grep -v '^#' scripts/secrets.manifest | grep -v '^[[:space:]]*$')
  # until Privy (P2), rooms can be created only on protected previews
  vercel env rm ED_ALLOW_DEV_HOST preview --yes --scope "$SCOPE" >/dev/null 2>&1 || true
  printf '1' | vercel env add ED_ALLOW_DEV_HOST preview --scope "$SCOPE" >/dev/null && echo "env: ED_ALLOW_DEV_HOST → preview"
fi

out=$(vercel deploy --yes --scope "$SCOPE" 2>&1)
url=$(printf '%s' "$out" | grep -o -E "https://$PROJECT-[a-z0-9]+-[a-z0-9-]+\\.vercel\\.app" | head -1)
[ -n "$url" ] || { printf '%s\n' "$out" | tail -20; echo "deploy failed" >&2; exit 1; }
printf '%s' "$out" | grep -q '"readyState": "READY"' || echo "warning: the deployment is not READY yet" >&2
echo "preview: $url"; echo "$url" > "$ROOT/.tmp/preview_url"
