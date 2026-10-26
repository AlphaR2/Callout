#!/usr/bin/env bash
# Sets up the media stack on a fresh Ubuntu 24.04 server and starts it. Run as root, from the folder it lives in (copied to
# /opt/earnduel-media), after both names point at this server:
#
#   ./bootstrap.sh --livekit-domain media.example.com --turn-domain turn.example.com --api-origin https://api.example.com
#
# It installs Docker and a firewall, makes the SFU's key and secret once (kept in .env, mode 600), renders the configs, starts
# everything, and prints the three settings to give the app server. Safe to run again: it keeps the key and only re-renders.
set -euo pipefail
cd "$(dirname "$0")"

LIVEKIT_DOMAIN="" TURN_DOMAIN="" API_ORIGIN=""
while [ $# -gt 0 ]; do
  case "$1" in
    --livekit-domain) LIVEKIT_DOMAIN="$2"; shift 2 ;;
    --turn-domain) TURN_DOMAIN="$2"; shift 2 ;;
    --api-origin) API_ORIGIN="${2%/}"; shift 2 ;;
    *) echo "unknown option $1"; exit 2 ;;
  esac
done
[ "$(id -u)" = 0 ] || { echo "run as root (sudo ./bootstrap.sh ...)"; exit 1; }
[ -n "$LIVEKIT_DOMAIN" ] && [ -n "$TURN_DOMAIN" ] && [ -n "$API_ORIGIN" ] || {
  echo "usage: ./bootstrap.sh --livekit-domain media.example.com --turn-domain turn.example.com --api-origin https://api.example.com"
  exit 2
}
case "$API_ORIGIN" in https://*) ;; *) echo "--api-origin must be the app server's https address (LiveKit posts its webhooks there)"; exit 2 ;; esac

ip="$(curl -fs4 https://api.ipify.org || true)"
for d in "$LIVEKIT_DOMAIN" "$TURN_DOMAIN"; do
  seen="$(getent ahostsv4 "$d" | awk '{print $1; exit}' || true)"
  if [ -n "$ip" ] && [ "$seen" != "$ip" ]; then
    echo "WARNING: $d points at '${seen:-nothing}', this server is $ip. Caddy cannot get a certificate until it does."
  fi
done

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq docker.io docker-compose-v2 ufw gettext-base curl jq openssl >/dev/null
systemctl enable --now docker >/dev/null

echo "== firewall (everything closed except what the media stack needs)"
ufw --force reset >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow 22/tcp >/dev/null # ssh
ufw allow 80/tcp >/dev/null # certificate issuance
ufw allow 443/tcp >/dev/null # wss and TURN over TLS
ufw allow 7881/tcp >/dev/null # WebRTC over TCP
ufw allow 3478/udp >/dev/null # TURN over UDP
ufw allow 50000:60000/udp >/dev/null # WebRTC over UDP
ufw --force enable >/dev/null
# 9091 (the recorder's health page) and 6379 (Redis) are deliberately NOT opened.

echo "== keys and configs"
if [ ! -f .env ]; then
  umask 077
  {
    echo "LIVEKIT_API_KEY=API$(openssl rand -hex 6)"
    echo "LIVEKIT_API_SECRET=$(openssl rand -hex 24)"
  } > .env
fi
set -a
# shellcheck disable=SC1091
. ./.env
set +a
export LIVEKIT_DOMAIN TURN_DOMAIN API_ORIGIN
vars='${LIVEKIT_DOMAIN} ${TURN_DOMAIN} ${API_ORIGIN} ${LIVEKIT_API_KEY} ${LIVEKIT_API_SECRET}'
for f in livekit egress caddy; do
  envsubst "$vars" < "$f.yaml.tmpl" > "$f.yaml"
  chmod 600 "$f.yaml"
done
mkdir -p caddy_data

echo "== start"
docker compose pull --quiet
docker compose up -d

echo "== waiting for the SFU"
for i in $(seq 1 30); do
  curl -fs http://127.0.0.1:7880 >/dev/null 2>&1 && break
  sleep 2
done
curl -fs http://127.0.0.1:7880 >/dev/null 2>&1 && echo "the SFU answers" || echo "the SFU did not answer in 60 s: docker compose logs livekit"
curl -fs http://127.0.0.1:9091 >/dev/null 2>&1 && echo "the recorder is up" || echo "the recorder did not answer yet: docker compose logs egress"

cat <<EOF

== Give the APP SERVER these three settings (Render / Railway), then restart it:

LIVEKIT_URL=wss://${LIVEKIT_DOMAIN}
LIVEKIT_API_KEY=${LIVEKIT_API_KEY}
LIVEKIT_API_SECRET=${LIVEKIT_API_SECRET}

Check from your own computer (the certificate can take a minute):
  curl -sI https://${LIVEKIT_DOMAIN} | head -1      # any HTTP answer means TLS works
  host ${TURN_DOMAIN}                                # must show ${ip:-this server's address}
Look at it here:
  docker compose ps ; docker compose logs --tail 50 caddy
EOF
