#!/bin/bash
# Build what ships (R241) into public/: the release Producer (no test seat, R229) and the watch page.
# Nothing from work/, home/, outputs/ docs, tests or scratch goes to a deploy; Vercel serves public/ and api/ only.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/work/v5"
python3 build_producer7.py --skip-v6 --release | tail -1
rm -rf "$ROOT/public"; mkdir -p "$ROOT/public"
cp "$ROOT/home/producer-v7-release.html" "$ROOT/public/index.html"
cp "$ROOT/outputs/earnduel-watch.html" "$ROOT/public/watch.html"
# the shipped files never name the test seat (Live Rooms ground rule 5)
if grep -l -E 'TESTSEAT|v7TestSeat|ed-testseat|#testseat' "$ROOT"/public/*.html; then echo "FAIL: the test seat is in a shipped file" >&2; exit 1; fi
# R301 · the public pass site: the same release, told it is the pass site (it opens boarding passes only)
rm -rf "$ROOT/public-pass"; mkdir -p "$ROOT/public-pass"
python3 - "$ROOT" <<'PY'
import sys, re; root = sys.argv[1]; h = open(root + '/public/index.html', encoding='utf-8').read()
m = re.search(r'<head[^>]*>', h); assert m, 'no <head>'
open(root + '/public-pass/index.html', 'w', encoding='utf-8').write(h[:m.end()] + '<script>var ED_PASS_SITE = true; /* R301 */</script>' + h[m.end():])
PY
# R408 · the LiveKit browser client, served from the same origin as the apps (seats and the host join rooms with it)
LK="$ROOT/node_modules/livekit-client/dist/livekit-client.umd.js"
[ -f "$LK" ] || { echo "FAIL: run npm install (livekit-client is missing)" >&2; exit 1; }
for d in public public-pass; do mkdir -p "$ROOT/$d/vendor"; cp "$LK" "$ROOT/$d/vendor/livekit-client.umd.js"; done
ls -la "$ROOT/public" "$ROOT/public-pass" | grep -v total
