#!/bin/bash
# Start the whole app locally with the accounts you have (R412).
#   scripts/start.sh            start: the console (4173), the pass site (4174), a persistent local database, email and
#                               video from your accounts when set, local stand-ins when not
#   scripts/start.sh --check    only say what is set and what each missing value means for a run
# Values come from, in this order: the environment, then .env.local (copy of .env.example; git-ignored; only names listed in
# scripts/secrets.manifest are read, nothing is evaluated), then the macOS Keychain (scripts/secrets.sh set NAME).
# With no LIVEKIT_URL it starts `livekit-server --dev` (brew install livekit); with no RESEND_API_KEY, emails go to
# http://localhost:4173/__outbox. Nothing here is required for a local run.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; mkdir -p .tmp
NAMES="$(grep -v '^#' scripts/secrets.manifest | grep -v '^[[:space:]]*$' | cut -f1)"
if [ -f .env.local ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|\#*) continue ;; esac
    k="${line%%=*}"; v="${line#*=}"; v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
    [ -n "$v" ] || continue; echo "$NAMES" | grep -qx "$k" || continue
    [ -n "${!k:-}" ] || export "$k=$v"      # an environment value wins over the file
  done < .env.local
  echo "read .env.local (names in scripts/secrets.manifest only)"
fi
state() { n="$1"; if [ -n "${!n:-}" ]; then echo "set (env)"; elif security find-generic-password -s earnduel -a "$n" >/dev/null 2>&1; then echo "set (Keychain)"; else echo "not set"; fi; }
has() { [ "$(state "$1")" != "not set" ]; }
echo
printf '%-22s %-16s %s\n' WHAT STATE 'WITHOUT IT'
printf '%-22s %-16s %s\n' "Email (Resend)" "$(state RESEND_API_KEY)" "emails go to http://localhost:4173/__outbox, nothing is sent"
printf '%-22s %-16s %s\n' "Video (LiveKit)" "$(state LIVEKIT_URL)" "a local livekit-server --dev is started (brew install livekit)"
printf '%-22s %-16s %s\n' "Stream (Cloudflare)" "$(state CLOUDFLARE_STREAM_TOKEN)" "no live stream to the watch page; the take still records"
printf '%-22s %-16s %s\n' "Venue (reference)" "$([ -n "${VENUE_REFERENCE_URL:-}" ] && echo 'set (env)' || echo 'local')" "a paper-money venue is started on port 4175"
printf '%-22s %-16s %s\n' "Venue (NectarFi)" "$(state VENUE_NECTARFI_URL)" "shown as awaiting the partner; not selectable"
printf '%-22s %-16s %s\n' "Database" "local" "always a persistent local database in .tmp/pgdata here; DATABASE_URL (Neon) is for Vercel deploys"
printf '%-22s %-16s %s\n' "Sign-in (Privy)" "$(state PRIVY_APP_ID)" "no sign-in yet: rooms are made by the dev host"
[ "${1:-}" = "--check" ] && exit 0
LKFLAG=""
if ! has LIVEKIT_URL && [ -z "${LIVEKIT_URL:-}" ]; then
  LKFLAG="--lk-dev"
  if ! lsof -i :7880 >/dev/null 2>&1; then
    command -v livekit-server >/dev/null || { echo "livekit-server is not installed: brew install livekit  (or set LIVEKIT_URL/KEY/SECRET)" >&2; exit 1; }
    (nohup livekit-server --dev > .tmp/lk.log 2>&1 &); sleep 2; echo "started a local livekit-server (log .tmp/lk.log)"
  fi
fi
# R415 · the reference venue (a paper-money partner) beside the app, unless a venue is configured elsewhere
if [ -z "${VENUE_REFERENCE_URL:-}" ]; then lsof -ti :4175 2>/dev/null | xargs kill 2>/dev/null || true; (EARNDUEL_URL=http://localhost:4173 nohup node venues/reference/server.mjs 4175 > .tmp/venue.log 2>&1 &); sleep 1; echo "started the Reference Venue (http://localhost:4175, back office /admin)"; fi
lsof -ti :4173 -ti :4174 2>/dev/null | xargs kill 2>/dev/null || true
echo; echo "console http://localhost:4173 · pass site http://127.0.0.1:4174 · Ctrl-C stops it"; echo
exec scripts/secrets.sh run -- node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db $LKFLAG
