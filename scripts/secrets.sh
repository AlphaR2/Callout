#!/bin/bash
# EarnDuel secrets: the macOS Keychain is the vault. Values never go in files, git, chat or command lines.
#
#   scripts/secrets.sh list              every name, its phase, and set / missing (never the value)
#   scripts/secrets.sh set NAME          paste the value at a hidden prompt (asked twice)
#   scripts/secrets.sh gen NAME          make a random value for a "generated" name
#   scripts/secrets.sh check [PHASE]     exit 1 and name what is missing for phases up to PHASE (default P6)
#   scripts/secrets.sh run -- CMD …      run CMD with the set secrets in its environment only
#   scripts/secrets.sh delete NAME       remove one
#
# Items live in the login keychain under service "earnduel", encrypted and unlocked with the Mac login.
set -euo pipefail
SERVICE=earnduel
DIR="$(cd "$(dirname "$0")" && pwd)"
MANIFEST="$DIR/secrets.manifest"

rows() { grep -v '^#' "$MANIFEST" | grep -v '^[[:space:]]*$'; }
field() { awk -F'\t' -v n="$1" -v c="$2" '$1 == n { print $c }' <(rows); }
known() { [ -n "$(field "$1" 1)" ] || { echo "unknown name: $1 (see scripts/secrets.manifest)" >&2; exit 2; }; }
has() { security find-generic-password -s "$SERVICE" -a "$1" >/dev/null 2>&1; }
val() { security find-generic-password -s "$SERVICE" -a "$1" -w 2>/dev/null; }
# write through security's own stdin (-i) so the value never appears in a process's arguments
put() { printf 'add-generic-password -U -s %s -a %s -w %s\n' "$SERVICE" "$1" "$2" | security -i >/dev/null; }

cmd="${1:-list}"; shift || true
case "$cmd" in
  list)
    printf '%-26s %-5s %-10s %-7s %s\n' NAME PHASE NEED WHERE STATE
    rows | while IFS=$'\t' read -r n p need w _; do
      if has "$n"; then s=set; else s=missing; fi
      printf '%-26s %-5s %-10s %-7s %s\n' "$n" "$p" "$need" "$w" "$s"
    done ;;
  set)
    n="${1:?name}"; known "$n"
    echo "$(field "$n" 5)"
    read -r -s -p "Paste $n (hidden): " a; echo
    read -r -s -p "Again to confirm: " b; echo
    [ -n "$a" ] || { echo "empty: nothing saved" >&2; exit 1; }
    [ "$a" = "$b" ] || { echo "the two entries differ: nothing saved" >&2; exit 1; }
    case "$a" in *[[:space:]]*) echo "the value has spaces or a newline: nothing saved (copy it again)" >&2; exit 1 ;; esac
    case "$a" in *[\"\'\\]*) echo "the value has a quote or backslash, which this vault cannot store safely: nothing saved (tell Claude)" >&2; exit 1 ;; esac
    put "$n" "$a"; unset a b; echo "saved $n in the Keychain" ;;
  gen)
    n="${1:?name}"; known "$n"
    [ "$(field "$n" 3)" = generated ] || { echo "$n is not a generated secret" >&2; exit 2; }
    put "$n" "$(openssl rand -hex 32)"; echo "generated $n (64 hex characters) in the Keychain" ;;
  check)
    upto="${1:-P6}"; miss=0
    while IFS=$'\t' read -r n p need _ _; do
      [ "$need" = optional ] && continue
      [[ "${p#P}" -le "${upto#P}" ]] || continue
      has "$n" || { echo "missing: $n ($p, $need)"; miss=1; }
    done < <(rows)
    [ $miss = 0 ] && echo "all required secrets up to $upto are set"; exit $miss ;;
  run)
    [ "${1:-}" = "--" ] && shift
    [ $# -gt 0 ] || { echo "usage: secrets.sh run -- CMD …" >&2; exit 2; }
    while IFS=$'\t' read -r n _ _ _ _; do
      if has "$n"; then export "$n=$(val "$n")"; fi
    done < <(rows)
    exec "$@" ;;
  delete)
    n="${1:?name}"; known "$n"
    security delete-generic-password -s "$SERVICE" -a "$n" >/dev/null 2>&1 && echo "deleted $n" || echo "$n was not set" ;;
  *) sed -n '2,12p' "$0"; exit 2 ;;
esac
