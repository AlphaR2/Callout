#!/bin/bash
# Hand the teammate line back to the founder's workspace, three ways (any one is enough):
#   1 · git:     the founder adds this repository as a remote and merges (docs.md A7). Nothing to make here.
#   2 · bundle:  one file with every commit since the base; the founder runs  git fetch <file> main:teammate && git merge teammate
#   3 · patches: a numbered patch series for  git am  (one patch per commit, messages and authors kept)
# plus SUMMARY.md: the commits, the files touched and the Teammate section of CHANGELOG.md.
#   scripts/handback.sh [BASE] [NAME]     BASE defaults to the tag handoff-v1; NAME to the newest teammate-m* tag or HEAD's short hash
# Output: .tmp/handback/<NAME>/ (git-ignored). Refuses to run with uncommitted changes, so what is handed back is what is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
BASE="${1:-handoff-v1}"
NAME="${2:-$(git describe --tags --match 'teammate-m*' --abbrev=0 2>/dev/null || git rev-parse --short HEAD)}"
git rev-parse -q --verify "$BASE^{commit}" >/dev/null || { echo "no such base: $BASE" >&2; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "uncommitted changes: commit them first (git status)" >&2; exit 1; }
n=$(git rev-list --count "$BASE..HEAD"); [ "$n" -gt 0 ] || { echo "nothing since $BASE" >&2; exit 1; }
OUT="$ROOT/.tmp/handback/$NAME"; rm -rf "$OUT"; mkdir -p "$OUT/patches"
git bundle create "$OUT/teammate.bundle" "$BASE..HEAD" HEAD >/dev/null 2>&1
git format-patch -q -o "$OUT/patches" "$BASE..HEAD"
{
  echo "# Hand-back $NAME"
  echo
  echo "$n commit(s) on top of \`$BASE\` ($(git rev-parse --short "$BASE^{commit}")), up to \`$(git rev-parse --short HEAD)\`, made $(date -u +%Y-%m-%dT%H:%MZ)."
  echo
  echo "## Apply (pick one)"
  echo
  echo '```bash'
  echo "git fetch teammate && git merge teammate/main                 # if this repository is a remote"
  echo "git fetch /path/to/teammate.bundle HEAD:teammate && git merge teammate   # from the bundle"
  echo "git am /path/to/patches/*.patch                               # from the patch series"
  echo '```'
  echo
  echo "Before merging: \`scripts/ci.sh\` on the result must say CI green."
  echo
  echo "## Commits"
  echo
  git log --reverse --format='- `%h` %s (%an, %ad)' --date=short "$BASE..HEAD"
  echo
  echo "## Files touched"
  echo
  echo '```'
  git diff --stat "$BASE" HEAD | tail -40
  echo '```'
  echo
  echo "## The teammate's changelog"
  echo
  awk '/^## Teammate — after the handoff/{on=1} on' CHANGELOG.md | grep -v '^<!--'
} > "$OUT/SUMMARY.md"
git bundle verify "$OUT/teammate.bundle" >/dev/null 2>&1 || { echo "the bundle does not verify" >&2; exit 1; }
echo "hand-back $NAME: $n commit(s) since $BASE"
echo "  $OUT/SUMMARY.md"
echo "  $OUT/teammate.bundle"
echo "  $OUT/patches/ ($(ls "$OUT/patches" | wc -l | tr -d ' ') patches)"
