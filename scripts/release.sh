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
ls -la "$ROOT/public" | tail -n +2
