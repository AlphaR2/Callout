#!/bin/bash
# The release gate (P0): build what ships, prove it carries no test seat and no secret, and run the evals headless.
#   scripts/ci.sh            release build + checks + load evals on the release file
#   scripts/ci.sh --full     also the regression suites and the first-time walk (slow; one Chromium at a time)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PY="$ROOT/.venv/bin/python"; [ -x "$PY" ] || PY=python3
fail=0; ok(){ echo "ok    $*"; }; bad(){ echo "FAIL  $*"; fail=1; }

"$ROOT/scripts/release.sh" >/dev/null && ok "release build into public/" || bad "release build"

# secret scan 1: no Keychain value appears in any shipped or tracked file (values are compared in memory, never printed)
leak=$("$ROOT/scripts/secrets.sh" run -- python3 - "$ROOT" <<'EOF'
import os, sys, subprocess
root = sys.argv[1]; names = [l.split('\t')[0] for l in open(os.path.join(root, 'scripts/secrets.manifest')) if l.strip() and not l.startswith('#') and l.split('\t')[2] != 'config']
vals = {n: os.environ[n] for n in names if os.environ.get(n) and len(os.environ[n]) >= 8}
files = subprocess.run(['git', '-C', root, 'ls-files'], capture_output=True, text=True).stdout.split('\n') + ['public/' + f for f in os.listdir(os.path.join(root, 'public'))]
hits = set()
for f in filter(None, files):
    p = os.path.join(root, f)
    if not os.path.isfile(p) or os.path.getsize(p) > 20_000_000: continue
    t = open(p, 'rb').read()
    for n, v in vals.items():
        if v.encode() in t: hits.add('%s in %s' % (n, f))
print('\n'.join(sorted(hits)))
EOF
)
[ -z "$leak" ] && ok "no Keychain secret in any tracked or shipped file" || bad "secret found: $leak"

# secret scan 2: common key shapes in what ships
if grep -E -o '(sk_live_[0-9a-zA-Z]{16,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9a-zA-Z]{30,}|xox[baprs]-[0-9a-zA-Z-]{10,})' "$ROOT"/public/* >/dev/null 2>&1; then bad "a key-shaped string is in public/"; else ok "no key-shaped strings in public/"; fi

# the room contract and the /v1 API (memory store and real Postgres via PGlite)
r=$( { cd "$ROOT" && node --test --test-reporter=tap tests/contract/*.test.mjs 2>&1 | grep -E "^# (pass|fail)" || true; } | tr '\n' ' ')
echo "$r" | grep -q "# fail 0" && ok "contract + API tests: $r" || bad "contract + API tests: $r"

# evals headless on the release Producer
cp "$ROOT/public/index.html" "$ROOT/work/v7-release.html"
r=$(cd "$ROOT/work/sg" && "$PY" t2.py v7-release.html 2>&1 | tr '\n' ' ')
echo "$r" | grep -q "evals \([0-9]*\) / \1 \[\]" && echo "$r" | grep -q "errors \[\]" && ok "release evals: $(echo "$r" | grep -o 'evals [0-9]* / [0-9]*')" || bad "release evals: $r"

if [ "${1:-}" = "--full" ]; then
  for t in home room room2 ps show; do r=$(cd "$ROOT/work/sg" && "$PY" $t.py 2>&1 | grep -E "evals|FAIL|^errors" | tr '\n' ' '); echo "$r" | grep -q FAIL && bad "$t: $r" || ok "$t: $r"; done
  cp "$ROOT/home/producer-v7.html" "$ROOT/work/cold/perch-producer-v7.html"
  r=$(cd "$ROOT/work/cold" && "$PY" first.py 2000 722 new --live 2>&1 | grep RESULT); echo "$r" | grep -q " 0 FAIL" && ok "$r" || bad "$r"
fi
[ $fail = 0 ] && echo "CI green" || { echo "CI red"; exit 1; }
