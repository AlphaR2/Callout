#!/usr/bin/env bash
# Samples the media containers' CPU and memory every 2 s into bench-results/docker-stats-<time>.csv until Ctrl-C.
# Read the egress row: a 1080p30 composite that sits near its CPU limit will drop frames.
set -euo pipefail
mkdir -p bench-results; f="bench-results/docker-stats-$(date +%Y%m%d-%H%M%S).csv"
echo "time,name,cpu,mem" > "$f"; echo "writing $f (Ctrl-C to stop)"
while true; do
  docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' | grep -E 'egress|livekit|minio' | while IFS= read -r l; do echo "$(date +%T),$l" | tee -a "$f"; done
  sleep 2
done
