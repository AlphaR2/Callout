#!/usr/bin/env bash
# One command that gathers what to send back after a run:  tools/bench/report.sh <room-id> <seats-on-camera>
# Writes bench-results/report-<room>-<seats>seats.txt (output gate, container CPU, egress warnings). Paste that file back.
set -uo pipefail
room="${1:?usage: report.sh <room-id> <seats-on-camera>}"; seats="${2:?usage: report.sh <room-id> <seats-on-camera>}"
mkdir -p bench-results; f="bench-results/report-$room-${seats}seats.txt"
{
  echo "== seats on camera: $seats   cores for Docker: $(docker info --format '{{.NCPU}}' 2>/dev/null)   $(date)"
  echo; echo "== output"; node tools/bench/measure-output.mjs "$room" 2>&1 | grep -v '^\s*$'
  echo; echo "== container load while the egress was busy"; node tools/bench/summarize-stats.mjs 2>&1
  echo; echo "== viewers (hls.js latency behind the playlist edge)"; node tools/bench/playback.mjs 2>&1
  echo; echo "== egress warnings (the newest broadcast only)"
  log="$(docker compose -f infra/media/local/docker-compose.yml logs egress --no-log-prefix 2>/dev/null)"
  start="$(printf '%s\n' "$log" | grep 'egress_active' | tail -1 | cut -f1)"
  printf '%s\n' "$log" | awk -F'\t' -v s="$start" '$1 >= s' \
    | grep -E 'high cpu|WARN|Dropped|Can.t record|egress metrics|videoBuffersDropped|ERROR' | cut -c1-120,160-420 | tail -40
} > "$f" 2>&1
cat "$f"; echo; echo "saved $f"
