#!/usr/bin/env bash
# Starts the local media stack. Run from anywhere: ./infra/media/local/up.sh [down|logs|status]
set -euo pipefail
cd "$(dirname "$0")"
cmd="${1:-up}"
command -v docker >/dev/null || { echo "docker is not installed or not on PATH (install Docker Desktop or OrbStack, then start it)"; exit 1; }
docker info >/dev/null 2>&1 || { echo "docker is installed but not running: start Docker Desktop / OrbStack"; exit 1; }
case "$cmd" in
  down) docker compose down; exit 0 ;;
  logs) docker compose logs -f --tail=100 "${@:2}"; exit 0 ;;
  status) docker compose ps; exit 0 ;;
esac
[ -f .env ] || cp .env.example .env
ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
[ -n "$ip" ] || { echo "could not find the LAN address: set NODE_IP in infra/media/local/.env by hand"; exit 1; }
if grep -q '^NODE_IP=$' .env || ! grep -q "^NODE_IP=$ip$" .env; then
  grep -v '^NODE_IP=' .env > .env.tmp && echo "NODE_IP=$ip" >> .env.tmp && mv .env.tmp .env
fi
echo "LAN address (WebRTC candidate): $ip"
docker compose pull --quiet
docker compose up -d
echo
echo "waiting for livekit (7880) and egress health (9091)..."
for i in $(seq 1 40); do
  curl -fs http://localhost:7880 >/dev/null 2>&1 && curl -fs http://localhost:9091 >/dev/null 2>&1 && { echo "up"; exit 0; }
  sleep 2
done
echo "not healthy after 80 s: ./up.sh logs"; exit 1
