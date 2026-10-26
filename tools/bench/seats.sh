#!/usr/bin/env bash
# Opens one Chrome window per URL, each with its own profile and a fake camera + microphone (no permission prompt), so one
# machine can be the host and four seats at once.   usage: tools/bench/seats.sh <url> [<url> ...]
# Optional: FAKE_VIDEO=/path/clip.y4m to use a real clip instead of Chrome's green test pattern.
set -euo pipefail
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[ -x "$CHROME" ] || { echo "Chrome not found at $CHROME (set CHROME=...)"; exit 1; }
[ $# -gt 0 ] || { echo "usage: $0 <url> [<url> ...]"; exit 1; }
n=0
for url in "$@"; do
  n=$((n+1)); dir="${TMPDIR:-/tmp}/ed-seat-$n"; mkdir -p "$dir"
  args=(--user-data-dir="$dir" --no-first-run --no-default-browser-check --use-fake-ui-for-media-stream
        --use-fake-device-for-media-stream --window-size=640,480 --window-position=$(( (n-1)*60 )),$(( (n-1)*40 )))
  [ -n "${FAKE_VIDEO:-}" ] && args+=(--use-file-for-fake-video-capture="$FAKE_VIDEO")
  "$CHROME" "${args[@]}" "$url" >/dev/null 2>&1 &
  echo "seat window $n -> $url"
done
wait
