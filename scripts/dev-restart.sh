#!/bin/bash
# Restart the local dev server (4173 console, 4174 pass site) with the test build and a local LiveKit (R408).
# Starts `livekit-server --dev` if it is not already running (brew install livekit). Logs: .tmp/dev.log, .tmp/lk.log.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; mkdir -p .tmp
if ! lsof -ti :7880 >/dev/null 2>&1; then command -v livekit-server >/dev/null || { echo "livekit-server is not installed: brew install livekit" >&2; exit 1; }; (nohup livekit-server --dev > .tmp/lk.log 2>&1 &); sleep 2; fi
# R415 · the reference venue (a paper-money partner) runs beside the app on 4175; its events go to the console on 4173
lsof -ti :4175 2>/dev/null | xargs kill 2>/dev/null; rm -f .tmp/venue-reference.json; (EARNDUEL_URL=http://localhost:4173 nohup node venues/reference/server.mjs 4175 > .tmp/venue.log 2>&1 &)
lsof -ti :4173 -ti :4174 2>/dev/null | xargs kill 2>/dev/null
(nohup node scripts/dev.mjs 4173 --test-build --pass-port=4174 --lk-dev "$@" > .tmp/dev.log 2>&1 &); sleep 2; cat .tmp/dev.log
