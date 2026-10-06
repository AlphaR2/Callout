#!/bin/bash
# Vercel's build step (vercel.json buildCommand), so a Git-connected project builds what ships by itself.
#   · a CLI deploy (scripts/deploy.sh) uploads a ready public/ → nothing to build
#   · a Git deploy has no public/ (it is git-ignored, built by scripts/release.sh) → build it here
#   · a project with ED_PUBLIC=1 is the public pass site (R301) → serve the pass build instead
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
if [ ! -f public/index.html ]; then bash scripts/release.sh; fi
if [ "${ED_PUBLIC:-}" = 1 ]; then rm -rf public; cp -R public-pass public; fi
test -f public/index.html || { echo "no public/index.html after the build" >&2; exit 1; }
