#!/bin/bash
# R301 · Deploy the public pass site (Vercel project "earnduel-pass"): invitees open their boarding pass and take their
# seat without a Vercel account. It serves the pass build and only the invitee API (ED_PUBLIC=1); room creation and every
# host action stay on the protected console. Same Neon database, same signing secret, all from the Keychain over stdin.
# Then it tells the console where passes live (ED_INVITE_ORIGIN on the console's previews) and redeploys the console.
# Which Vercel account: ED_VERCEL_SCOPE, ED_VERCEL_PASS_PROJECT (default earnduel-pass) and, when the project's address
# is not https://<project>.vercel.app (a custom domain), ED_PASS_ORIGIN.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
[ "${_ED_IN_VAULT:-}" = 1 ] || exec env _ED_IN_VAULT=1 "$ROOT/scripts/secrets.sh" run -- "$0" "$@"
export VERCEL_TELEMETRY_DISABLED=1
SCOPE="${ED_VERCEL_SCOPE:-nzubes-projects-672f23de}"; PROJ="${ED_VERCEL_PASS_PROJECT:-earnduel-pass}"; STAGE="$ROOT/.tmp/passsite"
for n in DATABASE_URL ROOM_SIGNING_SECRET; do [ -n "${!n:-}" ] || { echo "$n is not set" >&2; exit 1; }; done

"$ROOT/scripts/ci.sh" >/dev/null && echo "CI green"
rm -rf "$STAGE"; mkdir -p "$STAGE/public"
cp "$ROOT/public-pass/index.html" "$STAGE/public/index.html"; cp -R "$ROOT/public-pass/vendor" "$STAGE/public/vendor" # R408: the LiveKit client
cp -R "$ROOT/api" "$ROOT/server" "$STAGE/"; cp "$ROOT/package.json" "$ROOT/package-lock.json" "$ROOT/vercel.json" "$STAGE/"
cd "$STAGE"
[ -f .vercel/project.json ] || { [ -f "$ROOT/.tmp/passsite.project.json" ] && mkdir -p .vercel && cp "$ROOT/.tmp/passsite.project.json" .vercel/project.json || vercel link --yes --project "$PROJ" --scope "$SCOPE" >/dev/null; }
cp .vercel/project.json "$ROOT/.tmp/passsite.project.json"

if [ "${1:-}" = "--env" ] || [ ! -f "$ROOT/.tmp/passsite.env.done" ]; then
  setenv(){ vercel env rm "$1" production --yes --scope "$SCOPE" >/dev/null 2>&1 || true; printf '%s' "$2" | vercel env add "$1" production --scope "$SCOPE" >/dev/null && echo "env: $1 → $PROJ"; }
  setenv DATABASE_URL "$DATABASE_URL"; setenv ROOM_SIGNING_SECRET "$ROOM_SIGNING_SECRET"; setenv ED_PUBLIC 1
  for n in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET RESEND_API_KEY ED_MAIL_FROM VENUE_REFERENCE_URL VENUE_REFERENCE_PUBLIC_URL VENUE_REFERENCE_SECRET VENUE_NECTARFI_URL VENUE_NECTARFI_PUBLIC_URL VENUE_NECTARFI_WIDGET_PATH VENUE_NECTARFI_SECRET EARNDUEL_LAUNCH_PRIVATE_KEY; do # R416: the pass site links guests to a venue, takes a venue's signed events and signs launch tokens [ -n "${!n:-}" ] && setenv "$n" "${!n}"; done
  touch "$ROOT/.tmp/passsite.env.done"
fi

out=$(vercel deploy --prod --yes --scope "$SCOPE" 2>&1)
printf '%s' "$out" | grep -q '"readyState": "READY"' || { printf '%s\n' "$out" | tail -20; echo "pass site deploy failed" >&2; exit 1; }
# a public site: no Vercel sign-in in front of it (the API behind it answers only the invitee)
vercel project protection disable "$PROJ" --sso --scope "$SCOPE" >/dev/null 2>&1 || true
ORIGIN="${ED_PASS_ORIGIN:-https://$PROJ.vercel.app}"
code=$(curl -s -o /dev/null -w '%{http_code}' "$ORIGIN/v1/health"); echo "pass site: $ORIGIN (health $code without sign-in)"

cd "$ROOT"
vercel env rm ED_INVITE_ORIGIN preview --yes --scope "$SCOPE" >/dev/null 2>&1 || true
printf '%s' "$ORIGIN" | vercel env add ED_INVITE_ORIGIN preview --scope "$SCOPE" >/dev/null && echo "env: ED_INVITE_ORIGIN → earnduel previews"
echo "$ORIGIN" > "$ROOT/.tmp/pass_origin"
