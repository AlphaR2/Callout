"""Puts the local media settings into apps/server/.env, or puts the old file back. Prints no values.

  python3 tools/bench/apply-env.py            apply infra/media/local/server.env.snippet (backs the file up first)
  python3 tools/bench/apply-env.py --restore  put back the newest backup

Applying replaces every LIVEKIT_*, R2_* and media test line, so real LiveKit Cloud or R2 keys would be lost without the
backup: it goes to apps/server/.env.before-media-<time> (git ignores it) before anything is written.
"""
import glob
import os
import re
import shutil
import sys
import time

P = 'apps/server/.env'
SNIPPET = 'infra/media/local/server.env.snippet'
KEYS = re.compile(
    r'(LIVEKIT_URL|LIVEKIT_API_KEY|LIVEKIT_API_SECRET|R2_[A-Z_]+|ED_EGRESS_HEALTH_URL|ED_PLAYBACK_TELEMETRY|'
    r'ED_PLAYBACK_SAMPLE|ED_STAGE_BENCH)='
)

if '--restore' in sys.argv:
    backups = sorted(glob.glob(P + '.before-media-*'))
    if not backups:
        sys.exit('no backup to restore (apps/server/.env.before-media-*)')
    shutil.copyfile(backups[-1], P)
    print('restored', os.path.basename(backups[-1]))
    sys.exit(0)

if not os.path.exists(P):
    sys.exit('apps/server/.env does not exist: copy apps/server/.env.example first')
backup = P + '.before-media-' + time.strftime('%Y%m%d-%H%M%S')
shutil.copyfile(P, backup)
keep = [l for l in open(P).read().split('\n') if not KEYS.match(l)]
add = [l for l in open(SNIPPET).read().split('\n') if l and not l.startswith('#')]
open(P, 'w').write('\n'.join(keep).rstrip('\n') + '\n\n' + '\n'.join(add) + '\n')
print('ok,', len(add), 'lines applied; backup:', os.path.basename(backup))
